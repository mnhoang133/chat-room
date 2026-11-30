/**
 * Cấu hình kết nối thông minh tới Backend (Hỗ trợ chạy 1 máy hoặc 2 máy qua LAN / Radmin VPN):
 * Thứ tự ưu tiên:
 * 1. Tham số trên thanh địa chỉ ?api=http://<IP>:4000 (hoặc đã lưu trong sessionStorage)
 * 2. Biến môi trường VITE_API_URL hoặc VITE_API_BASE_URL trong frontend/.env
 * 3. Tự động lấy theo hostname trên thanh địa chỉ trình duyệt (http://${window.location.hostname}:4000)
 * 4. Tự động dò (Auto-fallback) sang danh sách IP LAN / Radmin VPN của máy Backend nếu localhost:4000 không phản hồi
 */

const DISCOVERED_API_STORAGE_KEY = 'chat_active_api_base_url';

const DEFAULT_FALLBACK_HOSTS = [
  'http://10.122.3.129:4000',
  'http://26.42.151.91:4000',
  'http://localhost:4000',
];

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function getQueryOrStoredApiUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('api');
    if (fromQuery && /^https?:\/\//i.test(fromQuery)) {
      const normalized = stripTrailingSlash(fromQuery);
      sessionStorage.setItem(DISCOVERED_API_STORAGE_KEY, normalized);
      return normalized;
    }
    const fromStorage = sessionStorage.getItem(DISCOVERED_API_STORAGE_KEY);
    if (fromStorage && /^https?:\/\//i.test(fromStorage)) {
      return stripTrailingSlash(fromStorage);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
  return null;
}

const DEFAULT_API_HOST =
  typeof window !== 'undefined' && window.location.hostname
    ? `http://${window.location.hostname}:4000`
    : 'http://localhost:4000';

const EXPLICIT_ENV_API =
  import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '';

let activeApiBaseUrl = stripTrailingSlash(
  getQueryOrStoredApiUrl() || EXPLICIT_ENV_API || DEFAULT_API_HOST,
);

export const API_BASE_URL = activeApiBaseUrl;

export function getApiBaseUrl(): string {
  return activeApiBaseUrl;
}

export function setActiveApiBaseUrl(newBaseUrl: string): void {
  const normalized = stripTrailingSlash(newBaseUrl);
  activeApiBaseUrl = normalized;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(DISCOVERED_API_STORAGE_KEY, normalized);
    } catch {
      // ignore
    }
  }
}

export function getCandidateApiUrls(): string[] {
  const envFallbacks = (import.meta.env.VITE_FALLBACK_API_URLS || '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);

  const rawList = [
    activeApiBaseUrl,
    EXPLICIT_ENV_API,
    DEFAULT_API_HOST,
    ...envFallbacks,
    ...DEFAULT_FALLBACK_HOSTS,
  ]
    .filter(Boolean)
    .map(stripTrailingSlash);

  return Array.from(new Set(rawList));
}

export function getWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  return `${activeApiBaseUrl.replace(/^http/, 'ws')}/ws`;
}

export const WS_URL = getWsUrl();

export function getStaticImageBaseUrl(): string {
  return import.meta.env.VITE_STATIC_IMAGE_BASE_URL || activeApiBaseUrl;
}

export const STATIC_IMAGE_BASE_URL = getStaticImageBaseUrl();

/**
 * Ghép đường dẫn tương đối của ảnh (vd: /uploads/9f3c2a1b.webp) với base URL hiện hành của Backend.
 */
export function resolveImageUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const base = stripTrailingSlash(getStaticImageBaseUrl());
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${base}${path}`;
}
