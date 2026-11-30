import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { THEME_OPTIONS, type ThemeColor } from '../hooks/useTheme';

interface ThemePickerProps {
  themeColor: ThemeColor;
  onSelectTheme: (color: ThemeColor) => void;
}

export function ThemePicker({ themeColor, onSelectTheme }: ThemePickerProps) {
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

  const current =
    THEME_OPTIONS.find((t) => t.id === themeColor) ?? THEME_OPTIONS[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        title="Đổi màu giao diện"
        aria-label="Đổi màu giao diện"
        aria-expanded={isOpen}
        className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer transition"
      >
        <Palette className="h-3.5 w-3.5 text-accent-700 dark:text-accent-400" />
        <span
          className="h-2.5 w-2.5 rounded-full border border-black/15"
          style={{ backgroundColor: current.swatchHex }}
        />
        <span className="hidden md:inline">Màu sắc</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-44 rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg dark:border-stone-700 dark:bg-stone-900 z-50">
          <div className="px-2.5 py-1 text-[11px] font-medium text-stone-400 dark:text-stone-500">
            Chọn màu chủ đạo
          </div>
          {THEME_OPTIONS.map((opt) => {
            const active = opt.id === themeColor;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onSelectTheme(opt.id);
                  setIsOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-accent-50 text-accent-900 dark:bg-accent-950/60 dark:text-accent-200'
                    : 'text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-black/15"
                    style={{ backgroundColor: opt.swatchHex }}
                  />
                  <span>{opt.label}</span>
                </span>
                {active && (
                  <Check className="h-3.5 w-3.5 text-accent-700 dark:text-accent-400" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
