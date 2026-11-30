const sanitizeHtml = require('sanitize-html');

const MAX_MESSAGE_BYTES = parseInt(process.env.MAX_MESSAGE_BYTES || '10240', 10);

// Allowlist đúng yêu cầu đề bài: Đoạn văn (p, br), đậm (strong), nghiêng (em), gạch chân (u), danh sách (ul, ol, li), link (a)
const ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'a'];
const ALLOWED_SCHEMES = ['http', 'https', 'mailto'];

const SANITIZE_OPTIONS = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href'],
  },
  allowedSchemes: ALLOWED_SCHEMES,
  allowedSchemesByTag: {
    a: ALLOWED_SCHEMES,
  },
  allowProtocolRelative: false,
  // Chuyển các thẻ đồng nghĩa về thẻ chuẩn trong allowlist
  transformTags: {
    b: 'strong',
    i: 'em',
  },
  // Các thẻ nguy hiểm bị xóa cả thẻ lẫn nội dung bên trong
  nonTextTags: ['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript'],
};

/**
 * Làm sạch chuỗi HTML theo allowlist của Server
 * @param {string} rawHtml
 * @returns {string}
 */
function cleanHtml(rawHtml) {
  if (typeof rawHtml !== 'string') return '';
  return sanitizeHtml(rawHtml, SANITIZE_OPTIONS).trim();
}

/**
 * Trích xuất văn bản thuần từ HTML để kiểm tra tin nhắn rỗng
 * @param {string} html
 * @returns {string}
 */
function extractPlainText(html) {
  if (typeof html !== 'string') return '';
  const stripped = sanitizeHtml(html, {
    allowedTags: [],
    allowedAttributes: {},
    nonTextTags: ['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript'],
  });
  return stripped.replace(/\u00a0/g, ' ').trim();
}

/**
 * Validate và Sanitize nội dung tin nhắn trước khi lưu DB và trước khi phát WebSocket
 * @param {object} params
 * @param {string} params.content - Chuỗi HTML từ client
 * @param {string} [params.format='html']
 * @param {number} [params.version=1]
 * @param {boolean} [params.hasImage=false] - Tin nhắn có đính kèm imageId hay không
 */
function validateAndSanitizeMessage({ content, format = 'html', version = 1, hasImage = false }) {
  if (format !== 'html' || Number(version) !== 1) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      message: 'Server chỉ chấp nhận định dạng chuẩn format="html", version=1.',
    };
  }

  const rawContent = typeof content === 'string' ? content : '';
  const byteLength = Buffer.byteLength(rawContent, 'utf8');

  if (byteLength > MAX_MESSAGE_BYTES) {
    return {
      ok: false,
      code: 'CONTENT_TOO_LARGE',
      message: `Nội dung tin nhắn vượt quá giới hạn cho phép (${MAX_MESSAGE_BYTES} bytes).`,
    };
  }

  const sanitizedHtml = cleanHtml(rawContent);
  const plainText = extractPlainText(sanitizedHtml);

  // Nếu không có chữ (ví dụ "<p></p>", "<p>   </p>") và cũng không có ảnh -> Từ chối
  if (plainText.length === 0 && !hasImage) {
    return {
      ok: false,
      code: 'EMPTY_MESSAGE',
      message: 'Tin nhắn không được để trống (phải có nội dung văn bản hoặc ảnh đính kèm).',
    };
  }

  // Nếu chỉ có ảnh mà phần chữ rỗng (VD: "<p></p>") thì lưu chuỗi rỗng để không tạo khoảng trắng thừa
  const finalContent = plainText.length === 0 ? '' : sanitizedHtml;

  return {
    ok: true,
    sanitizedHtml: finalContent,
    plainText,
    format: 'html',
    version: 1,
  };
}

module.exports = {
  ALLOWED_TAGS,
  ALLOWED_SCHEMES,
  MAX_MESSAGE_BYTES,
  cleanHtml,
  extractPlainText,
  validateAndSanitizeMessage,
};
