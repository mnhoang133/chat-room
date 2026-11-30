import { useCallback, useEffect, useState } from 'react';

export type ThemeColor = 'amber' | 'blue' | 'emerald' | 'violet' | 'rose';

export interface ThemeOption {
  id: ThemeColor;
  label: string;
  swatchHex: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'amber', label: 'Hổ phách', swatchHex: '#92400e' },
  { id: 'blue', label: 'Xanh dương', swatchHex: '#1e40af' },
  { id: 'emerald', label: 'Ngọc lục bảo', swatchHex: '#065f46' },
  { id: 'violet', label: 'Tím', swatchHex: '#5b21b6' },
  { id: 'rose', label: 'Hồng san hô', swatchHex: '#9f1239' },
];

const NIGHT_SHIFT_STORAGE_KEY = 'chat_night_shift';
const THEME_COLOR_STORAGE_KEY = 'chat_theme_color';

const VALID_THEME_IDS = new Set<ThemeColor>(THEME_OPTIONS.map((t) => t.id));

export function useTheme() {
  const [isNightShift, setIsNightShift] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NIGHT_SHIFT_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [themeColor, setThemeColorState] = useState<ThemeColor>(() => {
    try {
      const saved = localStorage.getItem(THEME_COLOR_STORAGE_KEY) as ThemeColor | null;
      return saved && VALID_THEME_IDS.has(saved) ? saved : 'amber';
    } catch {
      return 'amber';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isNightShift) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(NIGHT_SHIFT_STORAGE_KEY, String(isNightShift));
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage
    }
  }, [isNightShift]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeColor);
    try {
      localStorage.setItem(THEME_COLOR_STORAGE_KEY, themeColor);
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage
    }
  }, [themeColor]);

  const toggleNightShift = useCallback(() => {
    setIsNightShift((prev) => !prev);
  }, []);

  const setThemeColor = useCallback((color: ThemeColor) => {
    setThemeColorState(color);
  }, []);

  return { isNightShift, toggleNightShift, themeColor, setThemeColor };
}
