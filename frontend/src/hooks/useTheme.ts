import { useCallback, useEffect, useState } from 'react';

export type ThemeColor = 'amber' | 'blue' | 'emerald' | 'violet' | 'rose';
export type ChatBgId = 'default' | 'cream' | 'sage' | 'sky' | 'rose' | 'slate';
export type ChatFontSizeId = 'sm' | 'md' | 'lg' | 'xl';

export interface ThemeOption {
  id: ThemeColor;
  label: string;
  swatchHex: string;
}

export interface ChatBgOption {
  id: ChatBgId;
  label: string;
  lightHex: string;
  darkHex: string;
}

export interface ChatFontSizeOption {
  id: ChatFontSizeId;
  label: string;
  px: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'amber', label: 'Hổ phách', swatchHex: '#92400e' },
  { id: 'blue', label: 'Xanh dương', swatchHex: '#1e40af' },
  { id: 'emerald', label: 'Ngọc lục bảo', swatchHex: '#065f46' },
  { id: 'violet', label: 'Tím', swatchHex: '#5b21b6' },
  { id: 'rose', label: 'Hồng san hô', swatchHex: '#9f1239' },
];

export const CHAT_BG_OPTIONS: ChatBgOption[] = [
  { id: 'default', label: 'Mặc định', lightHex: '#f5f5f4', darkHex: '#0c0a09' },
  { id: 'cream', label: 'Giấy kem ấm', lightHex: '#f7f1e6', darkHex: '#17130e' },
  { id: 'sage', label: 'Xanh bạc hà', lightHex: '#ecf3ee', darkHex: '#0c1711' },
  { id: 'sky', label: 'Xanh băng', lightHex: '#edf3f8', darkHex: '#0b141c' },
  { id: 'rose', label: 'Hồng phấn', lightHex: '#faf0f2', darkHex: '#190d11' },
  { id: 'slate', label: 'Xám tuyết', lightHex: '#eef2f6', darkHex: '#0f141a' },
];

export const CHAT_FONT_SIZE_OPTIONS: ChatFontSizeOption[] = [
  { id: 'sm', label: 'Nhỏ', px: '13px' },
  { id: 'md', label: 'Vừa', px: '14.5px' },
  { id: 'lg', label: 'Lớn', px: '16px' },
  { id: 'xl', label: 'Rất lớn', px: '18px' },
];

const NIGHT_SHIFT_STORAGE_KEY = 'chat_night_shift';
const THEME_COLOR_STORAGE_KEY = 'chat_theme_color';
const CHAT_BG_STORAGE_KEY = 'chat_bg_color';
const CHAT_FONT_SIZE_STORAGE_KEY = 'chat_font_size';

const VALID_THEME_IDS = new Set<ThemeColor>(THEME_OPTIONS.map((t) => t.id));
const VALID_BG_IDS = new Set<ChatBgId>(CHAT_BG_OPTIONS.map((b) => b.id));
const VALID_FONT_IDS = new Set<ChatFontSizeId>(CHAT_FONT_SIZE_OPTIONS.map((f) => f.id));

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

  const [chatBg, setChatBgState] = useState<ChatBgId>(() => {
    try {
      const saved = localStorage.getItem(CHAT_BG_STORAGE_KEY) as ChatBgId | null;
      return saved && VALID_BG_IDS.has(saved) ? saved : 'cream';
    } catch {
      return 'cream';
    }
  });

  const [fontSize, setFontSizeState] = useState<ChatFontSizeId>(() => {
    try {
      const saved = localStorage.getItem(CHAT_FONT_SIZE_STORAGE_KEY) as ChatFontSizeId | null;
      return saved && VALID_FONT_IDS.has(saved) ? saved : 'md';
    } catch {
      return 'md';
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
      // ignore
    }
  }, [isNightShift]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeColor);
    try {
      localStorage.setItem(THEME_COLOR_STORAGE_KEY, themeColor);
    } catch {
      // ignore
    }
  }, [themeColor]);

  useEffect(() => {
    const opt = CHAT_BG_OPTIONS.find((b) => b.id === chatBg) ?? CHAT_BG_OPTIONS[0];
    const root = document.documentElement;
    root.setAttribute('data-chat-bg', chatBg);
    root.style.setProperty('--chat-bg-light', opt.lightHex);
    root.style.setProperty('--chat-bg-dark', opt.darkHex);
    try {
      localStorage.setItem(CHAT_BG_STORAGE_KEY, chatBg);
    } catch {
      // ignore
    }
  }, [chatBg]);

  useEffect(() => {
    const opt =
      CHAT_FONT_SIZE_OPTIONS.find((f) => f.id === fontSize) ?? CHAT_FONT_SIZE_OPTIONS[1];
    document.documentElement.style.setProperty('--chat-font-size', opt.px);
    try {
      localStorage.setItem(CHAT_FONT_SIZE_STORAGE_KEY, fontSize);
    } catch {
      // ignore
    }
  }, [fontSize]);

  const toggleNightShift = useCallback(() => {
    setIsNightShift((prev) => !prev);
  }, []);

  const setThemeColor = useCallback((color: ThemeColor) => {
    setThemeColorState(color);
  }, []);

  const setChatBg = useCallback((bg: ChatBgId) => {
    setChatBgState(bg);
  }, []);

  const setFontSize = useCallback((size: ChatFontSizeId) => {
    setFontSizeState(size);
  }, []);

  return {
    isNightShift,
    toggleNightShift,
    themeColor,
    setThemeColor,
    chatBg,
    setChatBg,
    fontSize,
    setFontSize,
  };
}
