import { useState, type FormEvent } from 'react';
import { MessageSquare, RefreshCw } from 'lucide-react';
import type { Room } from '../types/chat';

interface DisplayNameGateProps {
  rooms: Room[];
  isLoadingRooms: boolean;
  roomsError: string | null;
  initialName?: string;
  initialRoomId?: string | null;
  onRetryLoadRooms: () => void;
  onJoin: (displayName: string, roomId: string) => void;
}

export function DisplayNameGate({
  rooms,
  isLoadingRooms,
  roomsError,
  initialName = '',
  initialRoomId = null,
  onRetryLoadRooms,
  onJoin,
}: DisplayNameGateProps) {
  const [name, setName] = useState(initialName);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    initialRoomId ?? rooms[0]?.id ?? '',
  );
  const [nameError, setNameError] = useState<string | null>(null);

  const effectiveRoomId =
    rooms.some((r) => r.id === selectedRoomId)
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
    <div className="min-h-screen bg-gradient-to-br from-stone-100 via-amber-50/40 to-stone-200 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-lg shadow-stone-200/60">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-700 text-white shadow-sm">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-stone-900">
              Tham gia trò chuyện
            </h1>
            <p className="text-sm text-stone-500">
              Nhập tên hiển thị và chọn phòng để bắt đầu
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="display-name-input"
              className="block text-sm font-medium text-stone-700 mb-1.5"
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
              className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-700/20"
            />
            {nameError && (
              <p className="mt-1.5 text-xs text-red-600">{nameError}</p>
            )}
          </div>

          <div>
            <span className="block text-sm font-medium text-stone-700 mb-2">
              Chọn phòng
            </span>

            {isLoadingRooms ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-500">
                Đang tải danh sách phòng...
              </div>
            ) : roomsError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex items-center justify-between gap-3">
                <span>Không thể tải danh sách phòng.</span>
                <button
                  type="button"
                  onClick={onRetryLoadRooms}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Thử lại
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {rooms.map((room) => {
                  const active = room.id === effectiveRoomId;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition cursor-pointer ${
                        active
                          ? 'border-amber-700 bg-amber-50 text-amber-900 ring-2 ring-amber-700/20'
                          : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                      }`}
                    >
                      {room.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoadingRooms || Boolean(roomsError) || !effectiveRoomId}
            className="w-full rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-900 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
          >
            Vào phòng chat
          </button>
        </form>
      </div>
    </div>
  );
}
