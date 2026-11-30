import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../services/api';
import type { ClientWsFrame, ServerMessage, ServerWsFrame } from '../../types/chat';
import { useChatRoom } from '../useChatRoom';

class MockWebSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSED = 3;
  static instances: MockWebSocket[] = [];

  readyState = MockWebSocket.CONNECTING;
  sentFrames: ClientWsFrame[] = [];
  private listeners = new Map<string, Set<EventListener>>();

  constructor(_url: string) {
    MockWebSocket.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  send(raw: string) {
    this.sentFrames.push(JSON.parse(raw) as ClientWsFrame);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
  }

  emitOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.listeners.get('open')?.forEach((fn) => fn(new Event('open')));
  }

  emitServerFrame(frame: ServerWsFrame) {
    const evt = new MessageEvent('message', { data: JSON.stringify(frame) });
    this.listeners.get('message')?.forEach((fn) => fn(evt));
  }

  emitClose() {
    this.readyState = MockWebSocket.CLOSED;
    this.listeners.get('close')?.forEach((fn) => fn(new Event('close')));
  }
}

const makeSrvMsg = (
  id: number,
  roomId: string,
  clientMessageId: string,
): ServerMessage => ({
  id,
  roomId,
  clientMessageId,
  displayName: 'An',
  content: `<p>Tin ${id}</p>`,
  format: 'html',
  version: 1,
  image: null,
  createdAt: '2026-11-30T10:00:00.000Z',
});

describe('useChatRoom', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockWebSocket.instances = [];
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('gửi room:join khi mở kết nối, room:leave + room:join khi đổi phòng', async () => {
    const getRoomMessagesSpy = vi
      .spyOn(api, 'getRoomMessages')
      .mockResolvedValue([makeSrvMsg(101, 'chung', 'c-init')]);

    const { result, rerender } = renderHook(
      ({ roomId, displayName }) => useChatRoom({ roomId, displayName }),
      { initialProps: { roomId: 'chung', displayName: 'An' } },
    );

    await act(async () => {
      await Promise.resolve();
    });

    const ws = MockWebSocket.instances[0];
    expect(ws).toBeDefined();

    act(() => {
      ws.emitOpen();
    });

    expect(result.current.connectionStatus).toBe('connected');
    expect(ws.sentFrames[0]).toEqual({
      type: 'room:join',
      payload: { roomId: 'chung', displayName: 'An' },
    });

    getRoomMessagesSpy.mockResolvedValueOnce([
      makeSrvMsg(201, 'web', 'c-web-1'),
    ]);

    rerender({ roomId: 'web', displayName: 'An' });
    await act(async () => {
      await Promise.resolve();
    });

    expect(ws.sentFrames).toContainEqual({
      type: 'room:leave',
      payload: { roomId: 'chung' },
    });
    expect(ws.sentFrames).toContainEqual({
      type: 'room:join',
      payload: { roomId: 'web', displayName: 'An' },
    });
    expect(result.current.messages.map((m) => m.id)).toEqual([201]);
  });

  it('mất mạng chuyển pending sang failed và retry giữ nguyên clientMessageId & imageId', async () => {
    vi.spyOn(api, 'getRoomMessages').mockResolvedValue([]);

    const { result } = renderHook(() =>
      useChatRoom({ roomId: 'chung', displayName: 'An' }),
    );

    const ws1 = MockWebSocket.instances[0];
    act(() => {
      ws1.emitOpen();
    });

    act(() => {
      result.current.sendMessage({
        html: '<p>Test retry</p>',
        image: {
          id: 'img_abc',
          url: '/uploads/abc.webp',
          mimeType: 'image/webp',
          width: 100,
          height: 100,
        },
      });
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].status).toBe('pending');
    const firstClientId = result.current.messages[0].clientMessageId;

    // Đứt kết nối trước khi nhận ack
    act(() => {
      ws1.emitClose();
    });

    expect(result.current.connectionStatus).toBe('reconnecting');
    expect(result.current.messages[0].status).toBe('failed');

    // Chờ backoff 1s để mở socket mới
    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });

    const ws2 = MockWebSocket.instances[1];
    expect(ws2).toBeDefined();

    act(() => {
      ws2.emitOpen();
    });

    // Bấm gửi lại
    act(() => {
      result.current.retryMessage(firstClientId);
    });

    expect(result.current.messages[0].status).toBe('pending');
    const retryFrame = ws2.sentFrames.find((f) => f.type === 'message:send');
    expect(retryFrame).toEqual({
      type: 'message:send',
      payload: {
        roomId: 'chung',
        clientMessageId: firstClientId,
        displayName: 'An',
        content: '<p>Test retry</p>',
        format: 'html',
        version: 1,
        imageId: 'img_abc',
      },
    });

    // Server trả ack -> chuyển sang sent, không nhân đôi
    act(() => {
      ws2.emitServerFrame({
        type: 'message:ack',
        payload: {
          clientMessageId: firstClientId,
          message: makeSrvMsg(1050, 'chung', firstClientId),
        },
      });
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].status).toBe('sent');
    expect(result.current.messages[0].id).toBe(1050);
  });

  it('reconnect tự động gọi GET ?after=lastId để bù tin nhắn bỏ lỡ', async () => {
    const getRoomMessagesSpy = vi
      .spyOn(api, 'getRoomMessages')
      .mockResolvedValueOnce([makeSrvMsg(104, 'chung', 'c-104')])
      .mockResolvedValueOnce([
        makeSrvMsg(105, 'chung', 'c-105'),
        makeSrvMsg(106, 'chung', 'c-106'),
      ]);

    const { result } = renderHook(() =>
      useChatRoom({ roomId: 'chung', displayName: 'An' }),
    );

    await act(async () => {
      await Promise.resolve();
    });

    const ws1 = MockWebSocket.instances[0];
    act(() => {
      ws1.emitOpen();
    });

    expect(result.current.messages.map((m) => m.id)).toEqual([104]);

    act(() => {
      ws1.emitClose();
    });

    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });

    const ws2 = MockWebSocket.instances[1];
    await act(async () => {
      ws2.emitOpen();
      await Promise.resolve();
    });

    expect(getRoomMessagesSpy).toHaveBeenLastCalledWith('chung', {
      after: 104,
      signal: expect.any(AbortSignal),
    });
    expect(result.current.messages.map((m) => m.id)).toEqual([104, 105, 106]);
  });
});
