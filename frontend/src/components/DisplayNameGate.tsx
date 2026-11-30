import { useMemo, useState, type FormEvent } from 'react';
import { Hash, MessageSquare, RefreshCw, Search } from 'lucide-react';
import type { ChatBgId, ChatFontSizeId, ThemeColor } from '../hooks/useTheme';
import type { Room } from '../types/chat';
import { ThemePicker } from './ThemePicker';

interface DisplayNameGateProps {
  rooms: Room[];
  isLoadingRooms: boolean;
  roomsError: string | null;
  initialName?: string;
  initialRoomId?: string | null;
  isNightShift: boolean;
  onToggleNightShift: () => void;
  themeColor: ThemeColor;
  onSelectThemeColor: (color: ThemeColor) => void;
  chatBg?: ChatBgId;
  onSelectChatBg?: (bg: ChatBgId) => void;
  fontSize?: ChatFontSizeId;
  onSelectFontSize?: (size: ChatFontSizeId) => void;
  onRetryLoadRooms: () => void;
  onJoin: (displayName: string, roomId: string) => void;
}

export function DisplayNameGate({
  rooms,
  isLoadingRooms,
  roomsError,
  initialName = '',
  initialRoomId = null,
  isNightShift,
  onToggleNightShift,
  themeColor,
  onSelectThemeColor,
  chatBg,
  onSelectChatBg,
  fontSize,
  onSelectFontSize,
  onRetryLoadRooms,
  onJoin,
}: DisplayNameGateProps) {
  const [name, setName] = useState(initialName);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    initialRoomId ?? rooms[0]?.id ?? '',
  );
  const [roomSearch, setRoomSearch] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q),
    );
  }, [rooms, roomSearch]);

  const effectiveRoomId = rooms.some((r) => r.id === selectedRoomId)
    ? selectedRoomId
    : (rooms[0]?.id ?? '');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Vui lòng nhập tên hiển thị của bạn.');
      return;
    }
    if (trimmed.length > 40) {
      setNameError('Tên hiển thị tối đa 40 ký tự.');
      return;
    }
    if (!effectiveRoomId) return;
    setNameError(null);
    onJoin(trimmed, effectiveRoomId);
  };

  return (
    <div className="relative min-h-screen chat-canvas-bg flex items-center justify-center p-4 transition-colors">
      <div className="absolute right-4 top-4 z-30 flex items-center gap-2">
        <ThemePicker
          isNightShift={isNightShift}
          onToggleNightShift={onToggleNightShift}
          themeColor={themeColor}
          onSelectTheme={onSelectThemeColor}
          chatBg={chatBg}
          onSelectChatBg={onSelectChatBg}
          fontSize={fontSize}
          onSelectFontSize={onSelectFontSize}
        />
      </div>

      <div className="w-full max-w-md rounded-2xl border border-stone-200/90 bg-white p-7 shadow-xl shadow-stone-300/40 dark:border-stone-800 dark:bg-stone-900 dark:shadow-black/50 transition-colors">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-800 text-white shadow-sm dark:bg-accent-700">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-stone-900 dark:text-stone-100">
              Tham gia trò chuyện
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Nhập tên hiển thị và chọn phòng để bắt đầu
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="display-name-input"
              className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5"
            >
              Tên hiển thị
            </label>
            <input
              id="display-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              placeholder="Ví dụ: Minh Anh"
              maxLength={40}
              autoFocus
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-accent-700 focus:outline-none focus:ring-2 focus:ring-accent-700/20 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-500"
            />
            {nameError && (
              <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-stone-700 dark:text-stone-300">
                Chọn phòng
              </span>
              {rooms.length > 0 && (
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                  {rooms.length} phòng
                </span>
              )}
            </div>

            {isLoadingRooms ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-400">
                Đang tải danh sách phòng...
              </div>
            ) : roomsError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 flex items-center justify-between gap-3">
                <span>Không thể tải danh sách phòng.</span>
                <button
                  type="button"
                  onClick={onRetryLoadRooms}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-100 dark:bg-stone-900 dark:border-red-800 dark:text-red-300 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Thử lại
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {rooms.length > 4 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder="Tìm nhanh phòng chat..."
                      className="w-full rounded-xl border border-stone-200 bg-stone-50 pl-8 pr-3 py-1.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-accent-700 focus:bg-white focus:outline-none dark:border-stone-700 dark:bg-stone-800/70 dark:text-stone-200"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto no-scrollbar p-0.5">
                  {filteredRooms.map((room) => {
                    const active = room.id === effectiveRoomId;
                    const cleanName = room.name.replace(/^#\s*/, '');
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setSelectedRoomId(room.id)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-medium truncate transition cursor-pointer ${
                          active
                            ? 'border-accent-700 bg-accent-50 text-accent-900 ring-2 ring-accent-700/20 dark:border-accent-500 dark:bg-accent-950/60 dark:text-accent-200'
                            : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700/70'
                        }`}
                      >
                        <Hash
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? 'text-accent-700 dark:text-accent-400' : 'text-stone-400'
                          }`}
                        />
                        <span className="truncate">{cleanName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoadingRooms || Boolean(roomsError) || !effectiveRoomId}
            className="w-full rounded-xl bg-accent-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-accent-900 dark:bg-accent-700 dark:hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
          >
            Vào phòng chat
          </button>
        </form>
      </div>
    </div>
  );
}
