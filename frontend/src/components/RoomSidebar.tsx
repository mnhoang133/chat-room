import { Hash, LogOut, MessageSquare, X } from 'lucide-react';
import type { Room } from '../types/chat';

interface RoomSidebarProps {
  rooms: Room[];
  activeRoomId: string;
  displayName: string;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectRoom: (roomId: string) => void;
  onChangeName: () => void;
}

export function RoomSidebar({
  rooms,
  activeRoomId,
  displayName,
  isOpenMobile,
  onCloseMobile,
  onSelectRoom,
  onChangeName,
}: RoomSidebarProps) {
  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-stone-200 bg-stone-50">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-800 text-white">
            <MessageSquare className="h-4 w-4" />
          </div>
          <span className="font-semibold text-stone-900">Phòng chat</span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng danh sách phòng"
          className="rounded-lg p-1 text-stone-500 hover:bg-stone-200 md:hidden cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="px-2.5 py-1 text-xs font-medium text-stone-400">
          Danh sách phòng
        </div>
        {rooms.map((room) => {
          const isActive = room.id === activeRoomId;
          const cleanName = room.name.replace(/^#\s*/, '');
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                onSelectRoom(room.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                isActive
                  ? 'bg-amber-800 text-white shadow-sm'
                  : 'text-stone-700 hover:bg-stone-200/70'
              }`}
            >
              <Hash
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-amber-200' : 'text-stone-400'
                }`}
              />
              <span className="truncate">{cleanName}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-stone-200 p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-stone-200 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs text-stone-400">Đang tham gia với tên</div>
            <div className="truncate text-sm font-semibold text-stone-800">
              {displayName}
            </div>
          </div>
          <button
            type="button"
            onClick={onChangeName}
            title="Đổi tên hiển thị"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-800 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block shrink-0">{sidebarContent}</aside>

      {isOpenMobile && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-stone-900/40"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
