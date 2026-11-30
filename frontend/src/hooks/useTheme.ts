import { useCallback, useEffect, useState } from 'react';

export type ThemeColor = 'amber' | 'blue' | 'emerald' | 'violet' | 'rose';
export type ChatBgId = 'default' | 'cream' | 'sage' | 'sky' | 'rose' | 'slate';
export type ChatFontSizeId = 'sm' | 'md' | 'lg' | 'xl';
export type RoomThemePresetId =
  | 'coffee'
  | 'ocean'
  | 'forest'
  | 'lavender'
  | 'sakura'
  | 'minimal';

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

export interface RoomThemePreset {
  id: RoomThemePresetId;
  label: string;
  themeColor: ThemeColor;
  chatBg: ChatBgId;
  accentHex: string;
  lightBgHex: string;
  darkBgHex: string;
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

export const ROOM_THEME_PRESETS: RoomThemePreset[] = [
  {
    id: 'coffee',
    label: 'Cà phê ấm',
    themeColor: 'amber',
    chatBg: 'cream',
    accentHex: '#92400e',
    lightBgHex: '#f7f1e6',
    darkBgHex: '#17130e',
  },
  {
    id: 'ocean',
    label: 'Đại dương',
    themeColor: 'blue',
    chatBg: 'sky',
    accentHex: '#1e40af',
    lightBgHex: '#edf3f8',
    darkBgHex: '#0b141c',
  },
  {
    id: 'forest',
    label: 'Rừng trúc',
    themeColor: 'emerald',
    chatBg: 'sage',
    accentHex: '#065f46',
    lightBgHex: '#ecf3ee',
    darkBgHex: '#0c1711',
  },
  {
    id: 'lavender',
    label: 'Oải hương',
    themeColor: 'violet',
    chatBg: 'slate',
    accentHex: '#5b21b6',
    lightBgHex: '#eef2f6',
    darkBgHex: '#0f141a',
  },
  {
    id: 'sakura',
    label: 'Hoa anh đào',
    themeColor: 'rose',
    chatBg: 'rose',
    accentHex: '#9f1239',
    lightBgHex: '#faf0f2',
    darkBgHex: '#190d11',
  },
  {
    id: 'minimal',
    label: 'Tối giản',
    themeColor: 'amber',
    chatBg: 'default',
    accentHex: '#92400e',
    lightBgHex: '#f5f5f4',
    darkBgHex: '#0c0a09',
  },
];

interface RoomThemeOverride {
  themeColor: ThemeColor;
  chatBg: ChatBgId;
}

const NIGHT_SHIFT_STORAGE_KEY = 'chat_night_shift';
const THEME_COLOR_STORAGE_KEY = 'chat_theme_color';
const CHAT_BG_STORAGE_KEY = 'chat_bg_color';
const CHAT_FONT_SIZE_STORAGE_KEY = 'chat_font_size';
const ROOM_THEMES_STORAGE_KEY = 'chat_room_themes';

const VALID_THEME_IDS = new Set<ThemeColor>(THEME_OPTIONS.map((t) => t.id));
const VALID_BG_IDS = new Set<ChatBgId>(CHAT_BG_OPTIONS.map((b) => b.id));
const VALID_FONT_IDS = new Set<ChatFontSizeId>(CHAT_FONT_SIZE_OPTIONS.map((f) => f.id));

function readRoomThemes(): Record<string, RoomThemeOverride> {
  try {
    const raw = localStorage.getItem(ROOM_THEMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<RoomThemeOverride>>;
    const clean: Record<string, RoomThemeOverride> = {};
    for (const [roomId, val] of Object.entries(parsed)) {
      if (
        val &&
        val.themeColor &&
        VALID_THEME_IDS.has(val.themeColor) &&
        val.chatBg &&
        VALID_BG_IDS.has(val.chatBg)
      ) {
        clean[roomId] = { themeColor: val.themeColor, chatBg: val.chatBg };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function useTheme(activeRoomId: string | null = null) {
  const [isNightShift, setIsNightShift] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NIGHT_SHIFT_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [defaultThemeColor, setDefaultThemeColor] = useState<ThemeColor>(() => {
    try {
      const saved = localStorage.getItem(THEME_COLOR_STORAGE_KEY) as ThemeColor | null;
      return saved && VALID_THEME_IDS.has(saved) ? saved : 'amber';
    } catch {
      return 'amber';
    }
  });

  const [defaultChatBg, setDefaultChatBg] = useState<ChatBgId>(() => {
    try {
      const saved = localStorage.getItem(CHAT_BG_STORAGE_KEY) as ChatBgId | null;
      return saved && VALID_BG_IDS.has(saved) ? saved : 'cream';
    } catch {
      return 'cream';
    }
  });

  const [roomThemes, setRoomThemes] = useState<Record<string, RoomThemeOverride>>(
    () => readRoomThemes(),
  );

  const [fontSize, setFontSizeState] = useState<ChatFontSizeId>(() => {
    try {
      const saved = localStorage.getItem(CHAT_FONT_SIZE_STORAGE_KEY) as ChatFontSizeId | null;
      return saved && VALID_FONT_IDS.has(saved) ? saved : 'md';
    } catch {
      return 'md';
    }
  });

  const activeOverride = activeRoomId ? roomThemes[activeRoomId] : undefined;
  const themeColor = activeOverride?.themeColor ?? defaultThemeColor;
  const chatBg = activeOverride?.chatBg ?? defaultChatBg;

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
  }, [themeColor]);

  useEffect(() => {
    const opt = CHAT_BG_OPTIONS.find((b) => b.id === chatBg) ?? CHAT_BG_OPTIONS[0];
    const root = document.documentElement;
    root.setAttribute('data-chat-bg', chatBg);
    root.style.setProperty('--chat-bg-light', opt.lightHex);
    root.style.setProperty('--chat-bg-dark', opt.darkHex);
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

  const persistRoomThemes = useCallback(
    (next: Record<string, RoomThemeOverride>) => {
      try {
        localStorage.setItem(ROOM_THEMES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    [],
  );

  const toggleNightShift = useCallback(() => {
    setIsNightShift((prev) => !prev);
  }, []);

  const setThemeColor = useCallback(
    (color: ThemeColor) => {
      if (activeRoomId) {
        setRoomThemes((prev) => {
          const curBg = prev[activeRoomId]?.chatBg ?? defaultChatBg;
          const next = {
            ...prev,
            [activeRoomId]: { themeColor: color, chatBg: curBg },
          };
          persistRoomThemes(next);
          return next;
        });
      } else {
        setDefaultThemeColor(color);
        try {
          localStorage.setItem(THEME_COLOR_STORAGE_KEY, color);
        } catch {
          // ignore
        }
      }
    },
    [activeRoomId, defaultChatBg, persistRoomThemes],
  );

  const setChatBg = useCallback(
    (bg: ChatBgId) => {
      if (activeRoomId) {
        setRoomThemes((prev) => {
          const curTheme = prev[activeRoomId]?.themeColor ?? defaultThemeColor;
          const next = {
            ...prev,
            [activeRoomId]: { themeColor: curTheme, chatBg: bg },
          };
          persistRoomThemes(next);
          return next;
        });
      } else {
        setDefaultChatBg(bg);
        try {
          localStorage.setItem(CHAT_BG_STORAGE_KEY, bg);
        } catch {
          // ignore
        }
      }
    },
    [activeRoomId, defaultThemeColor, persistRoomThemes],
  );

  const applyRoomThemePreset = useCallback(
    (roomId: string, presetId: RoomThemePresetId) => {
      const preset = ROOM_THEME_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setRoomThemes((prev) => {
        const next = {
          ...prev,
          [roomId]: {
            themeColor: preset.themeColor,
            chatBg: preset.chatBg,
          },
        };
        persistRoomThemes(next);
        return next;
      });
    },
    [persistRoomThemes],
  );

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
    applyRoomThemePreset,
    fontSize,
    setFontSize,
  };
}
