import {
  getApiBaseUrl,
  getCandidateApiUrls,
  setActiveApiBaseUrl,
} from '../config/env';
import type {
  ApiErrorBody,
  ImageAttachment,
  Room,
  ServerMessage,
} from '../types/chat';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>;
    if (body?.error?.message) {
      return new ApiError(
        res.status,
        body.error.code ?? 'UNKNOWN_ERROR',
        body.error.message,
      );
    }
  } catch {
    // Fallback nếu response không phải JSON
  }
  return new ApiError(
    res.status,
    'HTTP_ERROR',
    `Yêu cầu thất bại (${res.status}).`,
  );
}

/**
 * GET /api/rooms — Lấy danh sách phòng chat tạo sẵn.
 * Nếu máy Frontend chạy ở máy thứ 2 (localhost:4000 không có Backend),
 * tự động dò sang các IP LAN / Radmin VPN của máy Backend và khóa kết nối vào IP phản hồi đầu tiên.
 */
export async function getRooms(signal?: AbortSignal): Promise<Room[]> {
  const primaryBase = getApiBaseUrl();
  try {
    const res = await fetch(`${primaryBase}/api/rooms`, { signal });
    if (!res.ok) {
      throw await parseError(res);
    }
    const data = (await res.json()) as { rooms: Room[] };
    return data.rooms;
  } catch (primaryErr) {
    if (signal?.aborted || primaryErr instanceof ApiError) {
      throw primaryErr;
    }

    // Tự động thử các candidate IP khác (LAN Wi-Fi / Radmin VPN) khi primaryBase không kết nối được
    const fallbacks = getCandidateApiUrls().filter((u) => u !== primaryBase);
    for (const candidateBase of fallbacks) {
      try {
        const res = await fetch(`${candidateBase}/api/rooms`, { signal });
        if (res.ok) {
          const data = (await res.json()) as { rooms: Room[] };
          setActiveApiBaseUrl(candidateBase);
          return data.rooms;
        }
      } catch {
        // Thử tiếp candidate tiếp theo
      }
    }

    throw primaryErr;
  }
}

/**
 * POST /api/rooms — Tạo phòng chat mới.
 */
export async function createRoom(name: string): Promise<Room> {
  const res = await fetch(`${getApiBaseUrl()}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    throw await parseError(res);
  }
  const data = (await res.json()) as { room: Room };
  return data.room;
}

/**
 * GET /api/rooms/:roomId/messages — Lấy lịch sử tin nhắn hoặc đồng bộ bù (?after=lastId).
 */
export async function getRoomMessages(
  roomId: string,
  options?: { after?: number; limit?: number; signal?: AbortSignal },
): Promise<ServerMessage[]> {
  const params = new URLSearchParams();
  if (options?.after !== undefined) {
    params.set('after', String(options.after));
  }
  if (options?.limit !== undefined) {
    params.set('limit', String(options.limit));
  }

  const query = params.toString();
  const url = `${getApiBaseUrl()}/api/rooms/${encodeURIComponent(roomId)}/messages${query ? `?${query}` : ''}`;

  const res = await fetch(url, { signal: options?.signal });
  if (!res.ok) {
    throw await parseError(res);
  }
  const data = (await res.json()) as { roomId: string; messages: ServerMessage[] };
  return data.messages;
}

/**
 * POST /api/images — Upload ảnh đính kèm (multipart/form-data, field 'image').
 */
export async function uploadImage(file: File): Promise<ImageAttachment> {
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch(`${getApiBaseUrl()}/api/images`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw await parseError(res);
  }

  const data = (await res.json()) as { image: ImageAttachment };
  return data.image;
}
