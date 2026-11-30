import { useEffect, useRef, useState } from 'react';
import { ArrowDown, MessageCircle, X } from 'lucide-react';
import { resolveImageUrl } from '../config/env';
import type { ChatMessage, MessageImage } from '../types/chat';
import { MessageBubble } from './MessageBubble';

interface MessageListProps {
  messages: ChatMessage[];
  currentDisplayName: string;
  isLoadingHistory: boolean;
  historyError: string | null;
  scrollToBottomTrigger?: number;
  onRetry: (clientMessageId: string) => void;
  onDismissFailed: (clientMessageId: string) => void;
}

export function MessageList({
  messages,
  currentDisplayName,
  isLoadingHistory,
  historyError,
  scrollToBottomTrigger = 0,
  onRetry,
  onDismissFailed,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const [previewImage, setPreviewImage] = useState<MessageImage | null>(null);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceToBottom < 140;
    isNearBottomRef.current = near;
    setShowScrollBottomBtn(!near);
  };

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    isNearBottomRef.current = true;
    setShowScrollBottomBtn(false);
  };

  useEffect(() => {
    if (isNearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (scrollToBottomTrigger > 0) {
      isNearBottomRef.current = true;
      setShowScrollBottomBtn(false);
      requestAnimationFrame(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  }, [scrollToBottomTrigger]);

  return (
    <>
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={containerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 sm:px-6 space-y-3.5 chat-canvas-bg transition-colors"
        >
          {isLoadingHistory && messages.length === 0 && (
            <div className="flex h-full items-center justify-center text-sm text-stone-500 dark:text-stone-400">
              Đang tải tin nhắn...
            </div>
          )}

          {historyError && (
            <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {historyError}
            </div>
          )}

          {!isLoadingHistory && !historyError && messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-stone-400 dark:text-stone-500">
              <MessageCircle className="h-10 w-10 stroke-1.5" />
              <p className="text-sm">
                Chưa có tin nhắn nào trong phòng này. Hãy gửi lời chào đầu tiên!
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <MessageBubble
              key={msg.clientMessageId}
              message={msg}
              isOwn={msg.displayName === currentDisplayName}
              onRetry={onRetry}
              onDismissFailed={onDismissFailed}
              onPreviewImage={setPreviewImage}
            />
          ))}
          <div ref={bottomRef} />
        </div>

        {showScrollBottomBtn && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label="Cuộn xuống tin nhắn mới nhất"
            className="absolute bottom-4 right-5 inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-stone-700 shadow-md hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800/95 dark:text-stone-200 cursor-pointer transition"
          >
            <ArrowDown className="h-3.5 w-3.5 text-accent-700 dark:text-accent-400" />
            <span>Xuống cuối</span>
          </button>
        )}
      </div>

      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-2xs"
          onClick={() => setPreviewImage(null)}
        >
          <button
            type="button"
            aria-label="Đóng xem ảnh"
            onClick={() => setPreviewImage(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={resolveImageUrl(previewImage.url)}
            alt="Xem ảnh phóng to"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
