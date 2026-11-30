import { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Palette,
  X,
} from 'lucide-react';
import { resolveImageUrl } from '../config/env';
import {
  ROOM_THEME_PRESETS,
  type ChatBgId,
  type RoomThemePresetId,
  type ThemeColor,
} from '../hooks/useTheme';
import type { ChatMessage, MessageImage, Room } from '../types/chat';
import { extractLinksFromMessages } from '../utils/messageLinks';

type DetailsTab = 'theme' | 'images' | 'links';

interface RoomDetailsPanelProps {
  room: Room | undefined;
  messages: ChatMessage[];
  isOpen: boolean;
  isNightShift: boolean;
  themeColor: ThemeColor;
  chatBg: ChatBgId;
  onClose: () => void;
  onSelectRoomThemePreset: (presetId: RoomThemePresetId) => void;
}

export function RoomDetailsPanel({
  room,
  messages,
  isOpen,
  isNightShift,
  themeColor,
  chatBg,
  onClose,
  onSelectRoomThemePreset,
}: RoomDetailsPanelProps) {
  const [activeTab, setActiveTab] = useState<DetailsTab>('theme');
  const [previewImage, setPreviewImage] = useState<MessageImage | null>(null);

  const sharedImages = useMemo(() => {
    const list: { key: string; image: MessageImage; displayName: string }[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.status !== 'failed' && msg.image) {
        list.push({
          key: msg.clientMessageId,
          image: msg.image,
          displayName: msg.displayName,
        });
      }
    }
    return list;
  }, [messages]);

  const sharedLinks = useMemo(
    () => extractLinksFromMessages(messages),
    [messages],
  );

  if (!isOpen) return null;

  const cleanRoomName = (room?.name ?? 'Phòng chat').replace(/^#\s*/, '');

  const panelBody = (
    <div className="flex h-full w-76 flex-col border-l border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900 transition-colors">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-stone-800">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
            Chi tiết cuộc trò chuyện
          </div>
          <div className="text-xs text-stone-400 dark:text-stone-500 truncate">
            # {cleanRoomName}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết cuộc trò chuyện"
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 3 tab con: Chủ đề, Ảnh, Liên kết */}
      <div className="grid grid-cols-3 gap-1 border-b border-stone-200 p-2 dark:border-stone-800">
        <button
          type="button"
          onClick={() => setActiveTab('theme')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
            activeTab === 'theme'
              ? 'bg-accent-800 text-white dark:bg-accent-700'
              : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
          }`}
        >
          <Palette className="h-3.5 w-3.5" />
          <span>Chủ đề</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('images')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
            activeTab === 'images'
              ? 'bg-accent-800 text-white dark:bg-accent-700'
              : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
          }`}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span>Ảnh ({sharedImages.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('links')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
            activeTab === 'links'
              ? 'bg-accent-800 text-white dark:bg-accent-700'
              : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>Link ({sharedLinks.length})</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar p-3.5">
        {activeTab === 'theme' && (
          <div className="space-y-3">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Chọn chủ đề riêng cho phòng{' '}
              <span className="font-semibold text-stone-700 dark:text-stone-200">
                #{cleanRoomName}
              </span>{' '}
              (gộp màu chủ đạo và màu nền).
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {ROOM_THEME_PRESETS.map((preset) => {
                const isActive =
                  preset.themeColor === themeColor && preset.chatBg === chatBg;
                const bgPreview = isNightShift
                  ? preset.darkBgHex
                  : preset.lightBgHex;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectRoomThemePreset(preset.id)}
                    className={`flex flex-col gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      isActive
                        ? 'border-accent-700 bg-accent-50/70 ring-2 ring-accent-700/20 dark:border-accent-500 dark:bg-accent-950/50'
                        : 'border-stone-200 bg-white hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800/70 dark:hover:bg-stone-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex h-7 w-12 overflow-hidden rounded-lg border border-black/10 dark:border-white/10">
                        <span
                          className="h-full w-1/2"
                          style={{ backgroundColor: bgPreview }}
                        />
                        <span
                          className="h-full w-1/2"
                          style={{ backgroundColor: preset.accentHex }}
                        />
                      </div>
                      {isActive && (
                        <Check className="h-4 w-4 text-accent-700 dark:text-accent-400" />
                      )}
                    </div>
                    <span className="text-xs font-medium text-stone-800 dark:text-stone-200">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'images' && (
          <div>
            {sharedImages.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-400 dark:text-stone-500">
                Chưa có hình ảnh nào được gửi trong phòng này.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {sharedImages.map(({ key, image, displayName }) => (
                  <button
                    key={key}
                    type="button"
                    title={`Gửi bởi ${displayName}`}
                    onClick={() => setPreviewImage(image)}
                    className="aspect-square overflow-hidden rounded-lg bg-stone-100 dark:bg-stone-800 cursor-zoom-in hover:opacity-90 transition"
                  >
                    <img
                      src={resolveImageUrl(image.url)}
                      alt={`Ảnh từ ${displayName}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'links' && (
          <div>
            {sharedLinks.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-400 dark:text-stone-500">
                Chưa có liên kết nào được chia sẻ trong phòng này.
              </div>
            ) : (
              <div className="space-y-2">
                {sharedLinks.map((link) => (
                  <a
                    key={link.key}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/70 p-2.5 hover:border-accent-600 hover:bg-white dark:border-stone-800 dark:bg-stone-800/60 dark:hover:border-accent-500 dark:hover:bg-stone-800 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-accent-800 dark:text-accent-300">
                        {link.label}
                      </div>
                      <div className="truncate text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {link.hostname} · {link.displayName}
                      </div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-stone-400 mt-0.5" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{panelBody}</aside>

      <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
        <div className="fixed inset-0 bg-stone-900/50" onClick={onClose} />
        <aside className="relative z-10 h-full">{panelBody}</aside>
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
