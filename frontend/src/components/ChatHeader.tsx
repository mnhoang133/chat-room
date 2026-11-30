import {
  Hash,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
} from 'lucide-react';
import type { ChatFontSizeId } from '../hooks/useTheme';
import type { ConnectionStatus, Room } from '../types/chat';
import { ThemePicker } from './ThemePicker';

interface ChatHeaderProps {
  room: Room | undefined;
  connectionStatus: ConnectionStatus;
  isDesktopSidebarOpen: boolean;
  onToggleDesktopSidebar: () => void;
  isRightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  isNightShift: boolean;
  onToggleNightShift: () => void;
  fontSize?: ChatFontSizeId;
  onSelectFontSize?: (size: ChatFontSizeId) => void;
  onOpenMobileMenu: () => void;
  onReconnectNow: () => void;
}

const STATUS_UI: Record<
  ConnectionStatus,
  { label: string; dotClass: string; pillClass: string }
> = {
  connected: {
    label: 'Trực tuyến',
    dotClass: 'bg-emerald-500',
    pillClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  connecting: {
    label: 'Đang kết nối...',
    dotClass: 'bg-amber-500 animate-pulse',
    pillClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  },
  reconnecting: {
    label: 'Đang kết nối lại...',
    dotClass: 'bg-amber-500 animate-pulse',
    pillClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  },
  disconnected: {
    label: 'Mất kết nối',
    dotClass: 'bg-red-500',
    pillClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300',
  },
};

export function ChatHeader({
  room,
  connectionStatus,
  isDesktopSidebarOpen,
  onToggleDesktopSidebar,
  isRightPanelOpen,
  onToggleRightPanel,
  isNightShift,
  onToggleNightShift,
  fontSize,
  onSelectFontSize,
  onOpenMobileMenu,
  onReconnectNow,
}: ChatHeaderProps) {
  const statusInfo = STATUS_UI[connectionStatus];
  const showReconnectBtn =
    connectionStatus === 'reconnecting' || connectionStatus === 'disconnected';
  const cleanRoomName = (room?.name ?? 'Phòng chat').replace(/^#\s*/, '');

  return (
    <header className="relative z-30 flex items-center justify-between gap-3 border-b border-stone-200/80 bg-white/95 backdrop-blur-xs px-4 py-3 dark:border-stone-800 dark:bg-stone-900/95 transition-colors">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Mở danh sách phòng"
          className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 md:hidden cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          title={isDesktopSidebarOpen ? 'Ẩn danh sách phòng' : 'Hiện danh sách phòng'}
          aria-label={isDesktopSidebarOpen ? 'Ẩn danh sách phòng' : 'Hiện danh sách phòng'}
          className="hidden md:inline-flex rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 cursor-pointer"
        >
          {isDesktopSidebarOpen ? (
            <PanelLeftClose className="h-5 w-5" />
          ) : (
            <PanelLeftOpen className="h-5 w-5" />
          )}
        </button>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-100 text-accent-800 dark:bg-accent-950 dark:text-accent-300">
            <Hash className="h-4 w-4" />
          </span>
          <h2 className="truncate text-base font-semibold text-stone-900 dark:text-stone-100">
            {cleanRoomName}
          </h2>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusInfo.pillClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`} />
          <span className="hidden sm:inline">{statusInfo.label}</span>
        </span>

        {showReconnectBtn && (
          <button
            type="button"
            onClick={onReconnectNow}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Thử lại
          </button>
        )}

        <ThemePicker
          isNightShift={isNightShift}
          onToggleNightShift={onToggleNightShift}
          fontSize={fontSize}
          onSelectFontSize={onSelectFontSize}
        />

        <button
          type="button"
          onClick={onToggleRightPanel}
          title={isRightPanelOpen ? 'Ẩn chi tiết phòng' : 'Xem chi tiết phòng'}
          aria-label={isRightPanelOpen ? 'Ẩn chi tiết phòng' : 'Xem chi tiết phòng'}
          className={`rounded-lg p-1.5 transition cursor-pointer ${
            isRightPanelOpen
              ? 'bg-accent-100 text-accent-800 dark:bg-accent-950 dark:text-accent-300'
              : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'
          }`}
        >
          {isRightPanelOpen ? (
            <PanelRightClose className="h-5 w-5" />
          ) : (
            <PanelRightOpen className="h-5 w-5" />
          )}
        </button>
      </div>
    </header>
  );
}
