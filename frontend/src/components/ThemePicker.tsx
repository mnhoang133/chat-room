import { useEffect, useRef, useState } from 'react';
import { Moon, Settings, Sun, Type } from 'lucide-react';
import {
  CHAT_FONT_SIZE_OPTIONS,
  type ChatFontSizeId,
} from '../hooks/useTheme';

interface ThemePickerProps {
  isNightShift: boolean;
  onToggleNightShift: () => void;
  fontSize?: ChatFontSizeId;
  onSelectFontSize?: (size: ChatFontSizeId) => void;
}

export function ThemePicker({
  isNightShift,
  onToggleNightShift,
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        title="Cài đặt hiển thị"
        aria-label="Cài đặt"
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 shadow-2xs hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer transition"
      >
        <Settings className="h-3.5 w-3.5 text-accent-700 dark:text-accent-400" />
        <span className="hidden sm:inline">Cài đặt</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xl dark:border-stone-700 dark:bg-stone-900 z-50 space-y-4">
          {/* 1. Chế độ Sáng / Tối */}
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
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-amber-300'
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
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-amber-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5 text-amber-400" />
                <span>Tối</span>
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
        </div>
      )}
    </div>
  );
}
