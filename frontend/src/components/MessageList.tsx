import { useEffect, useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { resolveImageUrl } from '../config/env';
import type { ChatMessage, MessageImage } from '../types/chat';
import { MessageBubble } from './MessageBubble';

interface MessageListProps {
  messages: ChatMessage[];
  currentDisplayName: string;
  isLoadingHistory: boolean;
  historyError: string | null;
  onRetry: (clientMessageId: string) => void;
  onDismissFailed: (clientMessageId: string) => void;
}

export function MessageList({
  messages,
  currentDisplayName,
  isLoadingHistory,
  historyError,
  onRetry,
  onDismissFailed,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const [previewImage, setPreviewImage] = useState<MessageImage | null>(null);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceToBottom < 120;
  };

  useEffect(() => {
    if (isNearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  return (
    <>
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4 bg-stone-100/70 dark:bg-stone-950 transition-colors"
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

      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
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
