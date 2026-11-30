import DOMPurify from 'dompurify';

const ALLOWED_TAGS = ['p', 'br', 'strong', 'em', 'u', 'ul', 'ol', 'li', 'a'];
const ALLOWED_ATTR = ['href', 'target', 'rel'];
const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export const MAX_CONTENT_BYTES = 10 * 1024;

function isSafeHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed, 'https://example.invalid');
    // Chỉ cho phép URL có scheme rõ ràng nằm trong allowlist (chặn relative path hoặc javascript:/data:)
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return false;
    }
    return SAFE_URL_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Làm sạch HTML rich text theo allowlist nghiêm ngặt bằng DOMPurify.
 * Chỉ giữ lại p, br, strong, em, ul, ol, li, a (href http/https/mailto).
 */
export function sanitizeRichHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';

  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<!doctype html><body>${clean}</body>`, 'text/html');

  doc.body.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? '';
    if (!isSafeHref(href)) {
      anchor.removeAttribute('href');
      anchor.removeAttribute('target');
      anchor.removeAttribute('rel');
    } else {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });

  return doc.body.innerHTML;
}

/**
 * Trích xuất phần chữ thuần từ HTML để kiểm tra tin nhắn rỗng.
 */
export function extractPlainText(html: string): string {
  if (!html) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<!doctype html><body>${html}</body>`, 'text/html');
  const text = doc.body.textContent ?? '';
  return text.replace(/\u00a0/g, ' ').trim();
}

/**
 * Chuẩn hóa HTML trước khi gửi lên Server:
 * nếu không có chữ nào (vd: chỉ có <p></p> hoặc khoảng trắng), trả về chuỗi rỗng "".
 */
export function normalizeOutgoingHtml(html: string): string {
  if (extractPlainText(html).length === 0) {
    return '';
  }
  return sanitizeRichHtml(html);
}

/**
 * Kiểm tra tin nhắn có rỗng hoàn toàn không (không có chữ lẫn không có ảnh).
 */
export function isMessageEmpty(html: string, hasImage: boolean): boolean {
  if (hasImage) return false;
  return extractPlainText(html).length === 0;
}

/**
 * Kiểm tra kích thước chuỗi HTML theo UTF-8 bytes (mặc định tối đa 10 KB).
 */
export function isByteSizeExceeded(
  html: string,
  maxBytes: number = MAX_CONTENT_BYTES,
): boolean {
  return new TextEncoder().encode(html).length > maxBytes;
}
