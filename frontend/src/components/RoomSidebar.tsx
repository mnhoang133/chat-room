import { useMemo, useState, type FormEvent } from 'react';
import {
  Hash,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { Room } from '../types/chat';

interface RoomSidebarProps {
  rooms: Room[];
  activeRoomId: string;
  displayName: string;
  isOpenDesktop: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (name: string) => Promise<void>;
  onRefreshRooms: () => void;
  onChangeName: () => void;
}

export function RoomSidebar({
  rooms,
  activeRoomId,
  displayName,
  isOpenDesktop,
  isOpenMobile,
  onCloseMobile,
  onSelectRoom,
  onCreateRoom,
  onRefreshRooms,
  onChangeName,
}: RoomSidebarProps) {
  const [isAddingRoom, setIsAddingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredRooms = useMemo(() => {
    const q = roomFilter.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) => r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q),
    );
  }, [rooms, roomFilter]);

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newRoomName.trim();
    if (!trimmed) {
      setCreateError('Vui lòng nhập tên phòng.');
      return;
    }

    setIsCreating(true);
    setCreateError(null);
    try {
      await onCreateRoom(trimmed);
      setNewRoomName('');
      setIsAddingRoom(false);
      onCloseMobile();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Không thể tạo phòng mới.',
      );
    } finally {
      setIsCreating(false);
    }
  };

  const avatarInitial = (displayName.trim()[0] || 'U').toUpperCase();

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-stone-200/80 bg-stone-50/95 dark:border-stone-800 dark:bg-stone-900 transition-colors">
      <div className="flex items-center justify-between border-b border-stone-200/80 px-4 py-3.5 dark:border-stone-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-800 text-white shadow-2xs dark:bg-accent-700">
            <MessageSquare className="h-4 w-4" />
          </div>
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            Chat Room
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng danh sách phòng"
          className="rounded-lg p-1 text-stone-500 hover:bg-stone-200 dark:text-stone-400 dark:hover:bg-stone-800 md:hidden cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2">
        <div className="flex items-center justify-between px-2 py-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
            Danh sách phòng ({rooms.length})
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onRefreshRooms}
              title="Làm mới danh sách phòng"
              aria-label="Làm mới danh sách phòng"
              className="rounded-md p-1 text-stone-400 hover:bg-stone-200 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAddingRoom((v) => !v);
                setCreateError(null);
              }}
              title="Thêm phòng chat mới"
              aria-label="Thêm phòng chat mới"
              className="rounded-md p-1 text-stone-500 hover:bg-stone-200 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {rooms.length > 5 && (
          <div className="relative px-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              placeholder="Lọc phòng..."
              className="w-full rounded-xl border border-stone-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-accent-700 focus:outline-none dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
            />
          </div>
        )}

        {isAddingRoom && (
          <form
            onSubmit={handleCreateSubmit}
            className="mb-2 rounded-xl border border-stone-200 bg-white p-2.5 space-y-2 shadow-2xs dark:border-stone-700 dark:bg-stone-800"
          >
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => {
                setNewRoomName(e.target.value);
                if (createError) setCreateError(null);
              }}
              placeholder="Tên phòng mới..."
              maxLength={60}
              autoFocus
              disabled={isCreating}
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-accent-700 focus:outline-none dark:border-stone-600 dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-500"
            />
            {createError && (
              <p className="text-[11px] text-red-600 dark:text-red-400">
                {createError}
              </p>
            )}
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => {
                  setIsAddingRoom(false);
                  setCreateError(null);
                  setNewRoomName('');
                }}
                className="rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="rounded-lg bg-accent-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-900 dark:bg-accent-700 dark:hover:bg-accent-600 disabled:opacity-50 cursor-pointer"
              >
                {isCreating ? 'Đang tạo...' : 'Tạo phòng'}
              </button>
            </div>
          </form>
        )}

        <nav className="space-y-1">
          {filteredRooms.map((room) => {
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
                    ? 'bg-accent-800 text-white shadow-xs dark:bg-accent-700'
                    : 'text-stone-700 hover:bg-stone-200/70 dark:text-stone-300 dark:hover:bg-stone-800'
                }`}
              >
                <Hash
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-accent-200'
                      : 'text-stone-400 dark:text-stone-500'
                  }`}
                />
                <span className="truncate">{cleanName}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-stone-200/80 p-3 dark:border-stone-800">
        <div className="flex items-center justify-between gap-2.5 rounded-xl bg-white border border-stone-200/90 px-3 py-2 shadow-2xs dark:border-stone-700 dark:bg-stone-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-100 text-xs font-bold text-accent-900 dark:bg-accent-900/70 dark:text-accent-200">
              {avatarInitial}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-stone-400 dark:text-stone-500">
                Tên hiển thị
              </div>
              <div className="truncate text-sm font-semibold text-stone-800 dark:text-stone-100">
                {displayName}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onChangeName}
            title="Đổi tên hiển thị"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-stone-700 dark:hover:text-stone-100 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isOpenDesktop && (
        <aside className="hidden md:block shrink-0">{sidebarContent}</aside>
      )}

      {isOpenMobile && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-stone-900/50 backdrop-blur-2xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
