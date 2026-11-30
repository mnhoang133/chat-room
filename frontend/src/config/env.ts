/**
 * Cấu hình kết nối tới Backend:
 * - Ưu tiên VITE_API_URL (hoặc VITE_API_BASE_URL) trong file .env / .env.local
 * - Nếu không có thì tự lấy theo hostname trên thanh địa chỉ trình duyệt + cổng 4000
 */
const DEFAULT_API_HOST =
  typeof window !== 'undefined'
    ? `http://${window.location.hostname}:4000`
    : 'http://localhost:4000';

const rawApiBase =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  DEFAULT_API_HOST;

export const API_BASE_URL = rawApiBase.replace(/\/+$/, '');

export const WS_URL =
  import.meta.env.VITE_WS_URL ||
  `${API_BASE_URL.replace(/^http/, 'ws')}/ws`;

export const STATIC_IMAGE_BASE_URL =
  import.meta.env.VITE_STATIC_IMAGE_BASE_URL || API_BASE_URL;

/**
 * Ghép đường dẫn tương đối của ảnh (vd: /uploads/9f3c2a1b.webp) với STATIC_IMAGE_BASE_URL.
 */
export function resolveImageUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const base = STATIC_IMAGE_BASE_URL.replace(/\/+$/, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${base}${path}`;
}
