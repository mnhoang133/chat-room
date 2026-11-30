import type { ChatMessage } from '../types/chat';

export interface SharedLinkItem {
  key: string;
  href: string;
  label: string;
  hostname: string;
  displayName: string;
  createdAt: string;
}

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Trích xuất toàn bộ liên kết an toàn (http/https/mailto) từ danh sách tin nhắn của phòng.
 * Trả về theo thứ tự mới nhất lên đầu.
 */
export function extractLinksFromMessages(
  messages: ChatMessage[],
): SharedLinkItem[] {
  const results: SharedLinkItem[] = [];
  const parser = new DOMParser();

  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.status === 'failed' || !msg.content) continue;

    const doc = parser.parseFromString(
      `<!doctype html><body>${msg.content}</body>`,
      'text/html',
    );
    const anchors = doc.body.querySelectorAll('a[href]');

    anchors.forEach((a, idx) => {
      const rawHref = (a.getAttribute('href') ?? '').trim();
      if (!rawHref) return;

      try {
        const parsed = new URL(rawHref);
        if (!SAFE_PROTOCOLS.has(parsed.protocol)) return;

        const text = (a.textContent ?? '').trim();
        const hostname =
          parsed.protocol === 'mailto:'
            ? parsed.pathname
            : parsed.hostname.replace(/^www\./, '');

        results.push({
          key: `${msg.clientMessageId}-${idx}-${rawHref}`,
          href: parsed.href,
          label: text || rawHref,
          hostname,
          displayName: msg.displayName,
          createdAt: msg.createdAt,
        });
      } catch {
        // Bỏ qua URL không hợp lệ
      }
    });
  }

  return results;
}
