import type { ChatMessage, ServerMessage } from '../types/chat';

/**
 * Chuyển đổi một bản ghi ServerMessage chuẩn sang ChatMessage ở trạng thái 'sent'.
 */
export function serverToChatMessage(msg: ServerMessage): ChatMessage {
  return {
    id: msg.id,
    roomId: msg.roomId,
    clientMessageId: msg.clientMessageId,
    displayName: msg.displayName,
    content: msg.content,
    format: msg.format,
    version: msg.version,
    image: msg.image,
    createdAt: msg.createdAt,
    status: 'sent',
  };
}

/**
 * Sắp xếp danh sách tin nhắn:
 * - Các tin nhắn đã có id từ server sắp xếp tăng dần theo a.id - b.id.
 * - Các tin nhắn đang pending / failed (id === null) giữ nguyên thứ tự tương đối ở cuối danh sách.
 */
export function sortMessages(messages: ChatMessage[]): ChatMessage[] {
  const confirmed: ChatMessage[] = [];
  const unconfirmed: ChatMessage[] = [];

  for (const msg of messages) {
    if (msg.id !== null) {
      confirmed.push(msg);
    } else {
      unconfirmed.push(msg);
    }
  }

  confirmed.sort((a, b) => (a.id as number) - (b.id as number));
  return [...confirmed, ...unconfirmed];
}

/**
 * Cập nhật hoặc thêm mới một tin nhắn nhận từ server (qua message:ack hoặc message:new).
 * Khử trùng theo cả clientMessageId lẫn id để không tạo 2 bong bóng cho cùng 1 tin nhắn.
 */
export function upsertServerMessage(
  current: ChatMessage[],
  serverMsg: ServerMessage,
): ChatMessage[] {
  const nextItem = serverToChatMessage(serverMsg);
  const idx = current.findIndex(
    (m) =>
      (m.id !== null && m.id === serverMsg.id) ||
      m.clientMessageId === serverMsg.clientMessageId,
  );

  if (idx === -1) {
    return sortMessages([...current, nextItem]);
  }

  const updated = [...current];
  updated[idx] = nextItem;
  return sortMessages(updated);
}

/**
 * Hợp nhất lịch sử tin nhắn tải từ HTTP (GET /messages hoặc ?after=lastId)
 * với danh sách hiện tại trên client.
 * Giữ lại các tin nhắn pending/failed chưa được server xác nhận, khử trùng theo id và clientMessageId.
 */
export function mergeHistoryMessages(
  current: ChatMessage[],
  serverMsgs: ServerMessage[],
): ChatMessage[] {
  const byClientId = new Map<string, ChatMessage>();
  const byServerId = new Map<number, ChatMessage>();

  for (const msg of current) {
    if (msg.id !== null) {
      byServerId.set(msg.id, msg);
    }
    byClientId.set(msg.clientMessageId, msg);
  }

  for (const srv of serverMsgs) {
    const converted = serverToChatMessage(srv);
    byServerId.set(srv.id, converted);
    byClientId.set(srv.clientMessageId, converted);
  }

  // Giữ tin nhắn chưa có id nếu serverMsgs chưa chứa clientMessageId tương ứng
  const serverClientIds = new Set(serverMsgs.map((m) => m.clientMessageId));
  const pendingOrFailed = current.filter(
    (m) => m.id === null && !serverClientIds.has(m.clientMessageId),
  );

  // Loại trùng nếu cùng clientMessageId nhưng id đã được cập nhật từ serverMsgs
  const confirmedList = Array.from(byServerId.values());
  const seenClientIds = new Set(confirmedList.map((m) => m.clientMessageId));
  const dedupedUnconfirmed = pendingOrFailed.filter(
    (m) => !seenClientIds.has(m.clientMessageId),
  );

  return sortMessages([...confirmedList, ...dedupedUnconfirmed]);
}

/**
 * Lấy id lớn nhất trong các tin nhắn đã được server xác nhận.
 * Dùng cho query ?after=lastId khi reconnect.
 */
export function getLastConfirmedId(messages: ChatMessage[]): number | undefined {
  let maxId: number | undefined;
  for (const msg of messages) {
    if (msg.id !== null && (maxId === undefined || msg.id > maxId)) {
      maxId = msg.id;
    }
  }
  return maxId;
}
