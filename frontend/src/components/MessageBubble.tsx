import { useMemo } from 'react';
import { AlertCircle, CheckCheck, Clock, RotateCcw, Trash2 } from 'lucide-react';
import { resolveImageUrl } from '../config/env';
import type { ChatMessage, MessageImage } from '../types/chat';
import { sanitizeRichHtml } from '../utils/sanitize';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  onRetry: (clientMessageId: string) => void;
  onDismissFailed: (clientMessageId: string) => void;
  onPreviewImage: (image: MessageImage) => void;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitial(name: string): string {
  return (name.trim()[0] || '?').toUpperCase();
}

export function MessageBubble({
  message,
  isOwn,
  onRetry,
  onDismissFailed,
  onPreviewImage,
}: MessageBubbleProps) {
  const safeHtml = useMemo(() => {
    if (!message.content) return '';
    return sanitizeRichHtml(message.content);
  }, [message.content]);

  const timeLabel = formatTime(message.createdAt);
  const isFailed = message.status === 'failed';
  const isPending = message.status === 'pending';

  return (
    <div className={`flex gap-2.5 ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {!isOwn && (
        <div
          title={message.displayName}
          className="mt-5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-xs font-bold text-accent-800 shadow-2xs dark:border-stone-700 dark:bg-stone-800 dark:text-accent-300"
        >
          {getInitial(message.displayName)}
        </div>
      )}

      <div className={`flex max-w-[84%] sm:max-w-[70%] flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        <div className="mb-1 flex items-baseline gap-2 px-1">
          <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
            {isOwn ? `${message.displayName} (Bạn)` : message.displayName}
          </span>
          {timeLabel && (
            <span className="text-[11px] text-stone-400 dark:text-stone-500">
              {timeLabel}
            </span>
          )}
        </div>

        {isFailed ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-stone-900 shadow-xs dark:border-red-900/60 dark:bg-red-950/40 dark:text-stone-100">
            {safeHtml && (
              <div
                className="rich-content leading-relaxed break-words [&_a]:text-accent-700 dark:[&_a]:text-accent-300"
                dangerouslySetInnerHTML={{ __html: safeHtml }}
              />
            )}
            {message.image && (
              <button
                type="button"
                onClick={() => onPreviewImage(message.image!)}
                className={`block overflow-hidden rounded-xl cursor-zoom-in ${
                  safeHtml ? 'mt-2' : ''
                }`}
              >
                <img
                  src={resolveImageUrl(message.image.url)}
                  alt="Ảnh đính kèm"
                  width={message.image.width}
                  height={message.image.height}
                  loading="lazy"
                  className="max-h-72 w-auto max-w-full object-contain"
                />
              </button>
            )}
          </div>
        ) : (
          <div
            className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} ${
              isPending ? 'opacity-75' : ''
            }`}
          >
            {safeHtml && (
              <div
                className={`px-4 py-2.5 shadow-xs transition-colors ${
                  message.image ? 'rounded-t-2xl rounded-b-sm' : 'rounded-2xl'
                } ${
                  isOwn
                    ? 'bg-accent-800 text-white dark:bg-accent-700'
                    : 'border border-stone-200/90 bg-white text-stone-900 dark:border-stone-800 dark:bg-stone-800/95 dark:text-stone-100'
                }`}
              >
                <div
                  className={`rich-content leading-relaxed break-words ${
                    isOwn
                      ? '[&_a]:text-amber-100 [&_a]:decoration-white/90 [&_u]:decoration-white/90'
                      : '[&_a]:text-accent-700 dark:[&_a]:text-accent-300'
                  }`}
                  dangerouslySetInnerHTML={{ __html: safeHtml }}
                />
              </div>
            )}

            {message.image && (
              <button
                type="button"
                onClick={() => onPreviewImage(message.image!)}
                className={`block overflow-hidden shadow-xs cursor-zoom-in ${
                  safeHtml ? 'rounded-b-2xl rounded-t-sm' : 'rounded-2xl'
                }`}
              >
                <img
                  src={resolveImageUrl(message.image.url)}
                  alt="Ảnh đính kèm"
                  width={message.image.width}
                  height={message.image.height}
                  loading="lazy"
                  className="block max-h-72 w-auto max-w-full object-contain"
                />
              </button>
            )}
          </div>
        )}

        {isOwn && !isFailed && (
          <div className="mt-1 flex items-center gap-1 px-1 text-[11px] text-stone-400 dark:text-stone-500">
            {isPending ? (
              <>
                <Clock className="h-3 w-3 animate-pulse" />
                <span>Đang gửi...</span>
              </>
            ) : (
              <>
                <CheckCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Đã gửi</span>
              </>
            )}
          </div>
        )}

        {isFailed && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1">
            <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {message.errorMessage ?? 'Không gửi được tin nhắn.'}
            </span>
            <button
              type="button"
              onClick={() => onRetry(message.clientMessageId)}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2 py-0.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Gửi lại
            </button>
            <button
              type="button"
              onClick={() => onDismissFailed(message.clientMessageId)}
              title="Xóa tin nhắn lỗi"
              className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
