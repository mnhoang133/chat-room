import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Settings, Sun, Type } from 'lucide-react';
import {
  CHAT_BG_OPTIONS,
  CHAT_FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type ChatBgId,
  type ChatFontSizeId,
  type ThemeColor,
} from '../hooks/useTheme';

interface ThemePickerProps {
  isNightShift: boolean;
  onToggleNightShift: () => void;
  themeColor: ThemeColor;
  onSelectTheme: (color: ThemeColor) => void;
  chatBg?: ChatBgId;
  onSelectChatBg?: (bg: ChatBgId) => void;
  fontSize?: ChatFontSizeId;
  onSelectFontSize?: (size: ChatFontSizeId) => void;
}

export function ThemePicker({
  isNightShift,
  onToggleNightShift,
  themeColor,
  onSelectTheme,
  chatBg = 'cream',
  onSelectChatBg,
  fontSize = 'md',
  onSelectFontSize,
}: ThemePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const currentTheme =
    THEME_OPTIONS.find((t) => t.id === themeColor) ?? THEME_OPTIONS[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        title="Cài đặt giao diện (Màu sắc, Nền, Cỡ chữ, Chế độ sáng/tối)"
        aria-label="Cài đặt giao diện"
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer transition"
      >
        <Settings className="h-3.5 w-3.5 text-accent-700 dark:text-accent-400" />
        <span
          className="h-2.5 w-2.5 rounded-full border border-black/15"
          style={{ backgroundColor: currentTheme.swatchHex }}
        />
        <span className="hidden sm:inline">Giao diện</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xl dark:border-stone-700 dark:bg-stone-900 z-50 space-y-4">
          {/* 1. Chế độ Sáng / Night Shift */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
              <span>Chế độ hiển thị</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1 dark:bg-stone-800">
              <button
                type="button"
                onClick={() => {
                  if (isNightShift) onToggleNightShift();
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                  !isNightShift
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-700 dark:text-white'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                }`}
              >
                <Sun className="h-3.5 w-3.5 text-amber-500" />
                <span>Sáng</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isNightShift) onToggleNightShift();
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                  isNightShift
                    ? 'bg-stone-900 text-amber-300 shadow-xs dark:bg-stone-950'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
                }`}
              >
                <Moon className="h-3.5 w-3.5 text-amber-400" />
                <span>Night Shift</span>
              </button>
            </div>
          </div>

          {/* 2. Cỡ chữ tin nhắn */}
          {onSelectFontSize && (
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                <Type className="h-3 w-3" />
                <span>Cỡ chữ tin nhắn</span>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-stone-100 p-1 dark:bg-stone-800">
                {CHAT_FONT_SIZE_OPTIONS.map((opt) => {
                  const active = opt.id === fontSize;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectFontSize(opt.id)}
                      className={`rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'bg-accent-800 text-white shadow-xs dark:bg-accent-700'
                          : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Màu chủ đạo (Accent) */}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
              <Palette className="h-3 w-3" />
              <span>Màu chủ đạo</span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {THEME_OPTIONS.map((opt) => {
                const active = opt.id === themeColor;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => onSelectTheme(opt.id)}
                    className={`group flex flex-col items-center gap-1 rounded-xl p-1.5 text-[10px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-accent-50 text-accent-900 ring-1 ring-accent-700/40 dark:bg-accent-950/60 dark:text-accent-200'
                        : 'text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800'
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full border border-black/15 shadow-2xs"
                      style={{ backgroundColor: opt.swatchHex }}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-white" />}
                    </span>
                    <span className="truncate max-w-full">{opt.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Màu nền khung chat (Background) */}
          {onSelectChatBg && (
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                Màu nền khung chat
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {CHAT_BG_OPTIONS.map((bg) => {
                  const active = bg.id === chatBg;
                  const swatch = isNightShift ? bg.darkHex : bg.lightHex;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onSelectChatBg(bg.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'border-accent-700 bg-accent-50/70 text-accent-900 dark:border-accent-500 dark:bg-accent-950/50 dark:text-accent-200'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-stone-300 dark:border-stone-600"
                        style={{ backgroundColor: swatch }}
                      />
                      <span className="truncate">{bg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
