import { describe, expect, it } from 'vitest';
import type { ChatMessage, ServerMessage } from '../../types/chat';
import {
  getLastConfirmedId,
  mergeHistoryMessages,
  sortMessages,
  upsertServerMessage,
} from '../messageMerge';

const makeServerMsg = (
  id: number,
  clientMessageId: string,
  createdAt = '2026-11-30T10:00:00.000Z',
): ServerMessage => ({
  id,
  roomId: 'chung',
  clientMessageId,
  displayName: 'An',
  content: `<p>Msg ${id}</p>`,
  format: 'html',
  version: 1,
  image: null,
  createdAt,
});

describe('sortMessages', () => {
  it('sắp xếp theo id server (bỏ qua lệch đồng hồ client) và giữ pending/failed ở cuối', () => {
    const items: ChatMessage[] = [
      {
        id: null,
        roomId: 'chung',
        clientMessageId: 'c-pending',
        displayName: 'An',
        content: '<p>Đang gửi</p>',
        format: 'html',
        version: 1,
        image: null,
        createdAt: '2026-11-30T09:00:00.000Z',
        status: 'pending',
      },
      {
        ...makeServerMsg(1043, 'c-2', '2026-11-30T09:14:58.000Z'),
        status: 'sent',
      },
      {
        ...makeServerMsg(1042, 'c-1', '2026-11-30T09:15:01.000Z'),
        status: 'sent',
      },
    ];

    const sorted = sortMessages(items);
    expect(sorted.map((m) => m.id)).toEqual([1042, 1043, null]);
  });
});

describe('upsertServerMessage', () => {
  it('cập nhật bong bóng pending thành sent mà không tạo trùng khi nhận ack và new', () => {
    const pending: ChatMessage = {
      id: null,
      roomId: 'chung',
      clientMessageId: 'c-uuid-1',
      displayName: 'An',
      content: '<p>Hello</p>',
      format: 'html',
      version: 1,
      image: null,
      pendingImageId: null,
      createdAt: '2026-11-30T10:00:00.000Z',
      status: 'pending',
    };

    const serverMsg = makeServerMsg(1042, 'c-uuid-1');

    const afterAck = upsertServerMessage([pending], serverMsg);
    expect(afterAck).toHaveLength(1);
    expect(afterAck[0].id).toBe(1042);
    expect(afterAck[0].status).toBe('sent');

    // Khi message:new cũng tới sau đó với cùng id/clientMessageId
    const afterNew = upsertServerMessage(afterAck, serverMsg);
    expect(afterNew).toHaveLength(1);
    expect(afterNew[0].id).toBe(1042);
  });
});

describe('mergeHistoryMessages & getLastConfirmedId', () => {
  it('hợp nhất tin nhắn sau khi reconnect (?after=lastId) không mất, không trùng', () => {
    const current: ChatMessage[] = [
      { ...makeServerMsg(101, 'c-101'), status: 'sent' },
      { ...makeServerMsg(104, 'c-104'), status: 'sent' },
      {
        id: null,
        roomId: 'chung',
        clientMessageId: 'c-local-failed',
        displayName: 'An',
        content: '<p>Lỗi mạng</p>',
        format: 'html',
        version: 1,
        image: null,
        createdAt: '2026-11-30T10:05:00.000Z',
        status: 'failed',
      },
    ];

    expect(getLastConfirmedId(current)).toBe(104);

    const missed: ServerMessage[] = [
      makeServerMsg(104, 'c-104'),
      makeServerMsg(105, 'c-105'),
      makeServerMsg(106, 'c-106'),
    ];

    const merged = mergeHistoryMessages(current, missed);
    expect(merged.map((m) => m.id)).toEqual([101, 104, 105, 106, null]);
    expect(merged[4].clientMessageId).toBe('c-local-failed');
  });
});
