import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../../types/chat';
import { extractLinksFromMessages } from '../messageLinks';

const makeMsg = (
  id: number | null,
  content: string,
  status: ChatMessage['status'] = 'sent',
): ChatMessage => ({
  id,
  roomId: 'chung',
  clientMessageId: `c-${id ?? 'fail'}`,
  displayName: 'An',
  content,
  format: 'html',
  version: 1,
  image: null,
  createdAt: '2026-11-30T10:00:00.000Z',
  status,
});

describe('extractLinksFromMessages', () => {
  it('trích xuất link hợp lệ theo thứ tự mới nhất lên đầu và bỏ qua link javascript: / tin lỗi', () => {
    const messages: ChatMessage[] = [
      makeMsg(1, '<p>Đọc <a href="https://developer.mozilla.org">MDN</a></p>'),
      makeMsg(
        2,
        '<p><a href="javascript:alert(1)">XSS</a> và <a href="mailto:hi@example.com">Email</a></p>',
      ),
      makeMsg(null, '<p><a href="https://fail.example.com">Lỗi</a></p>', 'failed'),
    ];

    const links = extractLinksFromMessages(messages);
    expect(links).toHaveLength(2);
    expect(links[0].label).toBe('Email');
    expect(links[0].href).toBe('mailto:hi@example.com');
    expect(links[1].label).toBe('MDN');
    expect(links[1].hostname).toBe('developer.mozilla.org');
  });
});
