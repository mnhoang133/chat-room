const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../db/pool');

const router = express.Router();

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const MAX_IMAGE_BYTES = parseInt(process.env.MAX_IMAGE_BYTES || String(5 * 1024 * 1024), 10);
const ALLOWED_FORMATS = {
  jpeg: { mimeType: 'image/jpeg', ext: 'jpg' },
  png: { mimeType: 'image/png', ext: 'png' },
  webp: { mimeType: 'image/webp', ext: 'webp' },
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
});

/**
 * Xử lý buffer ảnh bằng Sharp:
 * - Kiểm tra định dạng thật từ magic bytes / cấu trúc ảnh (không tin tên file hay MIME của client)
 * - Tự xoay ảnh theo EXIF Orientation rồi xóa sạch toàn bộ EXIF/GPS nhạy cảm
 * - Lưu xuống thư mục api/uploads/ với storageKey ngẫu nhiên
 */
async function processAndStoreImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error('Tệp ảnh rỗng.');
    err.code = 'INVALID_IMAGE_FILE';
    throw err;
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    const err = new Error('Dung lượng ảnh vượt quá giới hạn 5 MB.');
    err.code = 'FILE_TOO_LARGE';
    throw err;
  }

  let metadata;
  try {
    metadata = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch (e) {
    const err = new Error('Tệp tải lên không phải ảnh hợp lệ (chỉ chấp nhận JPEG, PNG, WebP).');
    err.code = 'INVALID_IMAGE_FILE';
    throw err;
  }

  const fmtInfo = ALLOWED_FORMATS[metadata.format];
  if (!fmtInfo || !metadata.width || !metadata.height) {
    const err = new Error('Định dạng ảnh không được hỗ trợ (chỉ chấp nhận JPEG, PNG, WebP).');
    err.code = 'INVALID_IMAGE_FILE';
    throw err;
  }

  // Chuẩn hóa ảnh & xóa sạch EXIF/GPS (Sharp mặc định loại bỏ EXIF khi xuất buffer mới)
  let pipeline = sharp(buffer, { failOn: 'error' }).rotate();
  if (metadata.format === 'jpeg') {
    pipeline = pipeline.jpeg({ quality: 88, mozjpeg: true });
  } else if (metadata.format === 'png') {
    pipeline = pipeline.png({ compressionLevel: 8 });
  } else if (metadata.format === 'webp') {
    pipeline = pipeline.webp({ quality: 88 });
  }

  const { data: cleanBuffer, info } = await pipeline.toBuffer({ resolveWithObject: true });

  const randomHex = uuidv4().replace(/-/g, '');
  const imageId = `img_${randomHex.slice(0, 16)}`;
  const storageKey = `${randomHex}.${fmtInfo.ext}`;
  const filePath = path.join(UPLOADS_DIR, storageKey);

  await fs.promises.writeFile(filePath, cleanBuffer);

  try {
    const insertRes = await pool.query(
      `INSERT INTO images (id, storage_key, mime_type, size_bytes, width, height, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'unattached')
       RETURNING id, storage_key, mime_type, size_bytes, width, height, status, created_at`,
      [imageId, storageKey, fmtInfo.mimeType, cleanBuffer.length, info.width, info.height]
    );

    const row = insertRes.rows[0];
    return {
      id: row.id,
      url: `/uploads/${row.storage_key}`,
      storageKey: row.storage_key,
      mimeType: row.mime_type,
      width: row.width,
      height: row.height,
      sizeBytes: row.size_bytes,
      status: row.status,
      createdAt: row.created_at,
    };
  } catch (dbErr) {
    // Nếu ghi DB lỗi thì xóa file vật lý vừa tạo để không để lại file rác
    await fs.promises.unlink(filePath).catch(() => {});
    throw dbErr;
  }
}

/**
 * Dọn dẹp các ảnh đã upload nhưng không được gắn vào tin nhắn (status = 'unattached' quá hạn)
 * @param {number} ttlSeconds - Thời gian hết hạn tính bằng giây
 */
async function cleanupUnattachedImages(ttlSeconds = 24 * 3600) {
  const safeSeconds = Math.max(0, Number(ttlSeconds) || 0);
  const res = await pool.query(
    `DELETE FROM images
     WHERE status = 'unattached'
       AND created_at <= NOW() - ($1 * INTERVAL '1 second')
     RETURNING id, storage_key`,
    [safeSeconds]
  );

  for (const row of res.rows) {
    const filePath = path.join(UPLOADS_DIR, row.storage_key);
    await fs.promises.unlink(filePath).catch(() => {});
  }

  return {
    deletedCount: res.rowCount,
    deletedIds: res.rows.map((r) => r.id),
  };
}

// POST /api/images
router.post('/', (req, res) => {
  upload.single('image')(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: {
            code: 'FILE_TOO_LARGE',
            message: 'Dung lượng ảnh vượt quá giới hạn tối đa 5 MB.',
          },
        });
      }
      return res.status(400).json({
        error: {
          code: 'UPLOAD_ERROR',
          message: err.message || 'Lỗi tải tệp lên.',
        },
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: {
          code: 'NO_FILE_UPLOADED',
          message: 'Vui lòng đính kèm tệp ảnh trong trường "image".',
        },
      });
    }

    try {
      // Nếu client đang thay thế ảnh nháp cũ chưa gửi (previousImageId), tự động xóa ảnh nháp cũ để không tạo rác
      const prevId = typeof req.body?.previousImageId === 'string' ? req.body.previousImageId.trim() : '';
      if (prevId) {
        const delPrev = await pool.query(
          `DELETE FROM images WHERE id = $1 AND status = 'unattached' RETURNING storage_key`,
          [prevId]
        );
        for (const r of delPrev.rows) {
          await fs.promises.unlink(path.join(UPLOADS_DIR, r.storage_key)).catch(() => {});
        }
      }

      const image = await processAndStoreImageBuffer(req.file.buffer);
      return res.status(201).json({
        image: {
          id: image.id,
          url: image.url,
          mimeType: image.mimeType,
          width: image.width,
          height: image.height,
          sizeBytes: image.sizeBytes,
          status: image.status,
        },
      });
    } catch (procErr) {
      if (procErr.code === 'FILE_TOO_LARGE') {
        return res.status(413).json({
          error: {
            code: 'FILE_TOO_LARGE',
            message: procErr.message,
          },
        });
      }
      if (procErr.code === 'INVALID_IMAGE_FILE') {
        return res.status(400).json({
          error: {
            code: 'INVALID_IMAGE_FILE',
            message: procErr.message,
          },
        });
      }
      console.error('[POST /api/images] Error:', procErr);
      return res.status(500).json({
        error: {
          code: 'IMAGE_SAVE_FAILED',
          message: 'Không thể lưu hình ảnh trên máy chủ.',
        },
      });
    }
  });
});

// DELETE /api/images/:imageId (Xóa ngay ảnh nháp unattached khi người dùng bấm gỡ ảnh trên ô soạn thảo)
router.delete('/:imageId', async (req, res) => {
  const { imageId } = req.params;
  try {
    const delRes = await pool.query(
      `DELETE FROM images WHERE id = $1 AND status = 'unattached' RETURNING id, storage_key`,
      [imageId]
    );
    if (delRes.rowCount === 0) {
      return res.status(404).json({
        error: {
          code: 'IMAGE_NOT_FOUND_OR_ATTACHED',
          message: 'Ảnh không tồn tại hoặc đã được gắn vào tin nhắn.',
        },
      });
    }
    const filePath = path.join(UPLOADS_DIR, delRes.rows[0].storage_key);
    await fs.promises.unlink(filePath).catch(() => {});
    return res.status(200).json({ deleted: true, id: imageId });
  } catch (err) {
    console.error('[DELETE /api/images/:imageId] Error:', err);
    return res.status(500).json({
      error: {
        code: 'DELETE_IMAGE_FAILED',
        message: 'Không thể xóa ảnh nháp.',
      },
    });
  }
});

// POST /api/images/cleanup (Dọn ảnh mồ côi unattached quá hạn)
router.post('/cleanup', async (req, res) => {
  try {
    const defaultTtl = parseInt(process.env.UNATTACHED_IMAGE_TTL_HOURS || '24', 10) * 3600;
    const ttlSeconds = req.body && req.body.ttlSeconds !== undefined ? Number(req.body.ttlSeconds) : defaultTtl;
    const result = await cleanupUnattachedImages(ttlSeconds);
    return res.status(200).json(result);
  } catch (err) {
    console.error('[POST /api/images/cleanup] Error:', err);
    return res.status(500).json({
      error: {
        code: 'CLEANUP_FAILED',
        message: 'Lỗi khi dọn ảnh chưa gắn tin nhắn.',
      },
    });
  }
});

module.exports = {
  router,
  UPLOADS_DIR,
  processAndStoreImageBuffer,
  cleanupUnattachedImages,
};
