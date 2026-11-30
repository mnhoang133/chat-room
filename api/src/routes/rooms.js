const express = require('express');
const { pool } = require('../db/pool');

const router = express.Router();

/**
 * Chuẩn hóa dòng dữ liệu từ PostgreSQL (messages LEFT JOIN images)
 * về đúng cấu trúc đối tượng Message trong CONTRACT.md
 */
function formatMessageRow(row) {
  return {
    id: Number(row.id),
    roomId: row.room_id,
    clientMessageId: row.client_message_id,
    displayName: row.display_name,
    content: row.content,
    format: row.format,
    version: Number(row.version),
    image: row.image_id
      ? {
          id: row.image_id,
          url: `/uploads/${row.storage_key}`,
          mimeType: row.mime_type,
          width: Number(row.width),
          height: Number(row.height),
        }
      : null,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
  };
}

// GET /api/rooms
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, name FROM rooms ORDER BY id ASC');
    return res.status(200).json({
      rooms: result.rows.map((r) => ({
        id: r.id,
        name: r.name,
      })),
    });
  } catch (err) {
    console.error('[GET /api/rooms] Error:', err);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Không thể tải danh sách phòng chat.',
      },
    });
  }
});

// GET /api/rooms/:roomId/messages?after=<lastId>&limit=50
router.get('/:roomId/messages', async (req, res) => {
  const { roomId } = req.params;
  const afterRaw = req.query.after;
  const limitRaw = parseInt(req.query.limit || '50', 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 50;

  try {
    const roomCheck = await pool.query('SELECT id FROM rooms WHERE id = $1', [roomId]);
    if (roomCheck.rowCount === 0) {
      return res.status(404).json({
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Phòng chat không tồn tại.',
        },
      });
    }

    let messagesResult;
    if (afterRaw !== undefined && afterRaw !== '') {
      const afterId = Number(afterRaw);
      if (!Number.isFinite(afterId) || afterId < 0) {
        return res.status(400).json({
          error: {
            code: 'INVALID_CURSOR',
            message: 'Tham số after phải là số nguyên hợp lệ.',
          },
        });
      }

      // Đồng bộ bù sau khi reconnect: lấy các tin có id > afterId theo thứ tự id tăng dần
      messagesResult = await pool.query(
        `SELECT m.id, m.room_id, m.client_message_id, m.display_name, m.content,
                m.format, m.version, m.image_id, m.created_at,
                i.storage_key, i.mime_type, i.width, i.height
         FROM messages m
         LEFT JOIN images i ON m.image_id = i.id
         WHERE m.room_id = $1 AND m.id > $2
         ORDER BY m.id ASC
         LIMIT $3`,
        [roomId, afterId, limit]
      );
    } else {
      // Tải lịch sử khi mới vào phòng: lấy N tin gần nhất nhưng sắp xếp lại theo id tăng dần
      messagesResult = await pool.query(
        `SELECT * FROM (
           SELECT m.id, m.room_id, m.client_message_id, m.display_name, m.content,
                  m.format, m.version, m.image_id, m.created_at,
                  i.storage_key, i.mime_type, i.width, i.height
           FROM messages m
           LEFT JOIN images i ON m.image_id = i.id
           WHERE m.room_id = $1
           ORDER BY m.id DESC
           LIMIT $2
         ) sub
         ORDER BY sub.id ASC`,
        [roomId, limit]
      );
    }

    return res.status(200).json({
      roomId,
      messages: messagesResult.rows.map(formatMessageRow),
    });
  } catch (err) {
    console.error('[GET /api/rooms/:roomId/messages] Error:', err);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Không thể tải lịch sử tin nhắn.',
      },
    });
  }
});

module.exports = {
  router,
  formatMessageRow,
};
