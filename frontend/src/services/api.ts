import { API_BASE_URL } from '../config/env';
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
 */
export async function getRooms(signal?: AbortSignal): Promise<Room[]> {
  const res = await fetch(`${API_BASE_URL}/api/rooms`, { signal });
  if (!res.ok) {
    throw await parseError(res);
  }
  const data = (await res.json()) as { rooms: Room[] };
  return data.rooms;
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
  const url = `${API_BASE_URL}/api/rooms/${encodeURIComponent(roomId)}/messages${query ? `?${query}` : ''}`;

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

  const res = await fetch(`${API_BASE_URL}/api/images`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw await parseError(res);
  }

  const data = (await res.json()) as { image: ImageAttachment };
  return data.image;
}
