import { useCallback, useEffect, useRef, useState } from 'react';
import { getWsUrl } from '../config/env';
import { getRoomMessages } from '../services/api';
import type {
  ChatMessage,
  ClientWsFrame,
  ConnectionStatus,
  MessageImage,
  ServerWsFrame,
} from '../types/chat';
import {
  getLastConfirmedId,
  mergeHistoryMessages,
  sortMessages,
  upsertServerMessage,
} from '../utils/messageMerge';
import {
  isByteSizeExceeded,
  isMessageEmpty,
  normalizeOutgoingHtml,
} from '../utils/sanitize';

const ACK_TIMEOUT_MS = 10_000;
const INITIAL_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 5_000;

export interface UseChatRoomOptions {
  roomId: string | null;
  displayName: string | null;
}

export interface SendMessageInput {
  html: string;
  image: MessageImage | null;
}

export interface UseChatRoomResult {
  messages: ChatMessage[];
  connectionStatus: ConnectionStatus;
  connectionId: string | null;
  isLoadingHistory: boolean;
  historyError: string | null;
  sendMessage: (input: SendMessageInput) => void;
  retryMessage: (clientMessageId: string) => void;
  dismissFailedMessage: (clientMessageId: string) => void;
  reconnectNow: () => void;
}

function generateClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `c-${crypto.randomUUID()}`;
  }
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useChatRoom({
  roomId,
  displayName,
}: UseChatRoomOptions): UseChatRoomResult {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [reconnectTrigger, setReconnectTrigger] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const activeRoomRef = useRef<string | null>(roomId);
  const joinedRoomRef = useRef<string | null>(null);
  const displayNameRef = useRef<string | null>(displayName);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const hasConnectedOnceRef = useRef(false);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ackTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const historyAbortRef = useRef<AbortController | null>(null);

  messagesRef.current = messages;
  displayNameRef.current = displayName;

  const clearAckTimer = useCallback((clientMessageId: string) => {
    const timer = ackTimersRef.current.get(clientMessageId);
    if (timer) {
      clearTimeout(timer);
      ackTimersRef.current.delete(clientMessageId);
    }
  }, []);

  const clearAllAckTimers = useCallback(() => {
    ackTimersRef.current.forEach((timer) => clearTimeout(timer));
    ackTimersRef.current.clear();
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const sendFrame = useCallback((frame: ClientWsFrame): boolean => {
    const ws = socketRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(JSON.stringify(frame));
    return true;
  }, []);

  const fetchHistory = useCallback(
    async (targetRoomId: string, afterId?: number) => {
      historyAbortRef.current?.abort();
      const controller = new AbortController();
      historyAbortRef.current = controller;

      if (afterId === undefined) {
        setIsLoadingHistory(true);
      }
      setHistoryError(null);

      try {
        const fetched = await getRoomMessages(targetRoomId, {
          after: afterId,
          signal: controller.signal,
        });
        if (controller.signal.aborted || activeRoomRef.current !== targetRoomId) {
          return;
        }
        setMessages((prev) => mergeHistoryMessages(prev, fetched));
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể tải lịch sử tin nhắn.';
        setHistoryError(msg);
      } finally {
        if (!controller.signal.aborted && activeRoomRef.current === targetRoomId) {
          setIsLoadingHistory(false);
        }
      }
    },
    [],
  );

  const markPendingAsFailed = useCallback(
    (errorMessage: string) => {
      clearAllAckTimers();
      setMessages((prev) =>
        prev.map((m) =>
          m.status === 'pending'
            ? { ...m, status: 'failed', errorMessage }
            : m,
        ),
      );
    },
    [clearAllAckTimers],
  );

  const scheduleAckTimeout = useCallback(
    (clientMessageId: string) => {
      clearAckTimer(clientMessageId);
      const timer = setTimeout(() => {
        ackTimersRef.current.delete(clientMessageId);
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === clientMessageId && m.status === 'pending'
              ? {
                  ...m,
                  status: 'failed',
                  errorMessage: 'Không nhận được phản hồi từ máy chủ.',
                }
              : m,
          ),
        );
      }, ACK_TIMEOUT_MS);
      ackTimersRef.current.set(clientMessageId, timer);
    },
    [clearAckTimer],
  );

  const reconnectNow = useCallback(() => {
    clearReconnectTimer();
    reconnectAttemptRef.current = 0;
    setReconnectTrigger((n) => n + 1);
  }, [clearReconnectTimer]);

  // Effect 1: Quản lý vòng đời kết nối WebSocket (chỉ phụ thuộc displayName & reconnectTrigger)
  const hasSession = Boolean(roomId && displayName);
  useEffect(() => {
    if (!hasSession) {
      hasConnectedOnceRef.current = false;
      joinedRoomRef.current = null;
      setConnectionStatus('disconnected');
      setConnectionId(null);
      return;
    }

    let isDisposed = false;
    setConnectionStatus(
      hasConnectedOnceRef.current ? 'reconnecting' : 'connecting',
    );

    const ws = new WebSocket(getWsUrl());
    socketRef.current = ws;

    const handleOpen = () => {
      if (isDisposed) return;
      const isReconnect = hasConnectedOnceRef.current;
      hasConnectedOnceRef.current = true;
      reconnectAttemptRef.current = 0;
      setConnectionStatus('connected');

      const currentRoom = activeRoomRef.current;
      const currentName = displayNameRef.current;
      if (currentRoom && currentName) {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            payload: { roomId: currentRoom, displayName: currentName },
          } satisfies ClientWsFrame),
        );
        joinedRoomRef.current = currentRoom;

        if (isReconnect) {
          const lastId = getLastConfirmedId(messagesRef.current);
          void fetchHistory(currentRoom, lastId);
        }
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (isDisposed || typeof event.data !== 'string') return;
      let frame: ServerWsFrame;
      try {
        frame = JSON.parse(event.data) as ServerWsFrame;
      } catch {
        return;
      }

      switch (frame.type) {
        case 'room:joined': {
          setConnectionId(frame.payload.connectionId);
          break;
        }
        case 'room:left': {
          break;
        }
        case 'message:ack': {
          const { clientMessageId, message } = frame.payload;
          clearAckTimer(clientMessageId);
          if (message.roomId === activeRoomRef.current) {
            setMessages((prev) => upsertServerMessage(prev, message));
          }
          break;
        }
        case 'message:new': {
          const { message } = frame.payload;
          clearAckTimer(message.clientMessageId);
          if (message.roomId === activeRoomRef.current) {
            setMessages((prev) => upsertServerMessage(prev, message));
          }
          break;
        }
        case 'error': {
          const { clientMessageId, code, message } = frame.payload;
          if (clientMessageId) {
            clearAckTimer(clientMessageId);
            setMessages((prev) =>
              prev.map((m) =>
                m.clientMessageId === clientMessageId
                  ? {
                      ...m,
                      status: 'failed',
                      errorCode: code,
                      errorMessage: message,
                    }
                  : m,
              ),
            );
          }
          break;
        }
      }
    };

    const handleClose = () => {
      if (isDisposed) return;
      socketRef.current = null;
      joinedRoomRef.current = null;
      setConnectionId(null);
      markPendingAsFailed('Mất kết nối mạng. Vui lòng thử gửi lại.');
      setConnectionStatus('reconnecting');

      const delay = Math.min(
        INITIAL_RECONNECT_DELAY_MS * 2 ** reconnectAttemptRef.current,
        MAX_RECONNECT_DELAY_MS,
      );
      reconnectAttemptRef.current += 1;

      clearReconnectTimer();
      reconnectTimerRef.current = setTimeout(() => {
        if (!isDisposed) {
          setReconnectTrigger((n) => n + 1);
        }
      }, delay);
    };

    const handleOnline = () => {
      if (isDisposed) return;
      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
        reconnectNow();
      }
    };

    ws.addEventListener('open', handleOpen);
    ws.addEventListener('message', handleMessage);
    ws.addEventListener('close', handleClose);
    window.addEventListener('online', handleOnline);

    return () => {
      isDisposed = true;
      clearReconnectTimer();
      clearAllAckTimers();
      ws.removeEventListener('open', handleOpen);
      ws.removeEventListener('message', handleMessage);
      ws.removeEventListener('close', handleClose);
      window.removeEventListener('online', handleOnline);
      if (
        ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING
      ) {
        ws.close();
      }
      if (socketRef.current === ws) {
        socketRef.current = null;
      }
    };
  }, [
    hasSession,
    reconnectTrigger,
    clearAckTimer,
    clearAllAckTimers,
    clearReconnectTimer,
    fetchHistory,
    markPendingAsFailed,
    reconnectNow,
  ]);

  // Effect 2: Quản lý chuyển phòng & tải lịch sử phòng mới
  useEffect(() => {
    const prevRoomId = activeRoomRef.current;
    activeRoomRef.current = roomId;

    if (!roomId || !displayName) {
      setMessages([]);
      return;
    }

    if (prevRoomId && prevRoomId !== roomId) {
      clearAllAckTimers();
      if (joinedRoomRef.current === prevRoomId) {
        sendFrame({
          type: 'room:leave',
          payload: { roomId: prevRoomId },
        });
      }
      setMessages([]);
    }

    if (
      socketRef.current?.readyState === WebSocket.OPEN &&
      joinedRoomRef.current !== roomId
    ) {
      sendFrame({
        type: 'room:join',
        payload: { roomId, displayName },
      });
      joinedRoomRef.current = roomId;
    }

    void fetchHistory(roomId);

    return () => {
      historyAbortRef.current?.abort();
    };
  }, [roomId, displayName, clearAllAckTimers, fetchHistory, sendFrame]);

  const sendMessage = useCallback(
    ({ html, image }: SendMessageInput) => {
      const currentRoom = activeRoomRef.current;
      const currentName = displayNameRef.current;
      if (!currentRoom || !currentName) return;

      const normalizedContent = normalizeOutgoingHtml(html);
      if (isMessageEmpty(normalizedContent, Boolean(image))) {
        return;
      }

      const clientMessageId = generateClientMessageId();
      const nowIso = new Date().toISOString();

      if (isByteSizeExceeded(normalizedContent)) {
        const oversizedMsg: ChatMessage = {
          id: null,
          roomId: currentRoom,
          clientMessageId,
          displayName: currentName,
          content: normalizedContent,
          format: 'html',
          version: 1,
          image,
          pendingImageId: image?.id ?? null,
          createdAt: nowIso,
          status: 'failed',
          errorCode: 'CONTENT_TOO_LARGE',
          errorMessage: 'Nội dung tin nhắn vượt quá giới hạn 10 KB.',
        };
        setMessages((prev) => sortMessages([...prev, oversizedMsg]));
        return;
      }

      const sent = sendFrame({
        type: 'message:send',
        payload: {
          roomId: currentRoom,
          clientMessageId,
          displayName: currentName,
          content: normalizedContent,
          format: 'html',
          version: 1,
          imageId: image?.id ?? null,
        },
      });

      const optimistic: ChatMessage = {
        id: null,
        roomId: currentRoom,
        clientMessageId,
        displayName: currentName,
        content: normalizedContent,
        format: 'html',
        version: 1,
        image,
        pendingImageId: image?.id ?? null,
        createdAt: nowIso,
        status: sent ? 'pending' : 'failed',
        errorMessage: sent
          ? undefined
          : 'Chưa có kết nối tới máy chủ. Vui lòng thử gửi lại.',
      };

      setMessages((prev) => sortMessages([...prev, optimistic]));
      if (sent) {
        scheduleAckTimeout(clientMessageId);
      }
    },
    [scheduleAckTimeout, sendFrame],
  );

  const retryMessage = useCallback(
    (clientMessageId: string) => {
      const target = messagesRef.current.find(
        (m) => m.clientMessageId === clientMessageId && m.status === 'failed',
      );
      if (!target) return;

      const sent = sendFrame({
        type: 'message:send',
        payload: {
          roomId: target.roomId,
          clientMessageId: target.clientMessageId,
          displayName: target.displayName,
          content: target.content,
          format: 'html',
          version: 1,
          imageId: target.pendingImageId ?? target.image?.id ?? null,
        },
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId
            ? {
                ...m,
                status: sent ? 'pending' : 'failed',
                errorCode: undefined,
                errorMessage: sent
                  ? undefined
                  : 'Chưa có kết nối tới máy chủ. Vui lòng thử gửi lại.',
              }
            : m,
        ),
      );

      if (sent) {
        scheduleAckTimeout(clientMessageId);
      }
    },
    [scheduleAckTimeout, sendFrame],
  );

  const dismissFailedMessage = useCallback(
    (clientMessageId: string) => {
      clearAckTimer(clientMessageId);
      setMessages((prev) =>
        prev.filter((m) => m.clientMessageId !== clientMessageId),
      );
    },
    [clearAckTimer],
  );

  return {
    messages,
    connectionStatus,
    connectionId,
    isLoadingHistory,
    historyError,
    sendMessage,
    retryMessage,
    dismissFailedMessage,
    reconnectNow,
  };
}
