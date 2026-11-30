import { Menu, RefreshCw } from 'lucide-react';
import type { ConnectionStatus, Room } from '../types/chat';

interface ChatHeaderProps {
  room: Room | undefined;
  connectionStatus: ConnectionStatus;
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
    pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  connecting: {
    label: 'Đang kết nối...',
    dotClass: 'bg-amber-500 animate-pulse',
    pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  reconnecting: {
    label: 'Đang kết nối lại...',
    dotClass: 'bg-amber-500 animate-pulse',
    pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  disconnected: {
    label: 'Mất kết nối',
    dotClass: 'bg-red-500',
    pillClass: 'border-red-200 bg-red-50 text-red-700',
  },
};

export function ChatHeader({
  room,
  connectionStatus,
  onOpenMobileMenu,
  onReconnectNow,
}: ChatHeaderProps) {
  const statusInfo = STATUS_UI[connectionStatus];
  const showReconnectBtn =
    connectionStatus === 'reconnecting' || connectionStatus === 'disconnected';

  return (
    <header className="flex items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Mở danh sách phòng"
          className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 md:hidden cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h2 className="truncate text-base font-semibold text-stone-900">
          {room?.name ?? 'Phòng chat'}
        </h2>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusInfo.pillClass}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`} />
          {statusInfo.label}
        </span>

        {showReconnectBtn && (
          <button
            type="button"
            onClick={onReconnectNow}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Thử lại
          </button>
        )}
      </div>
    </header>
  );
}
