/**
 * Kiểu dữ liệu chuẩn theo Bản đặc tả Hợp đồng Giao tiếp (API & WebSocket Contract).
 */

export interface Room {
  id: string;
  name: string;
}

export interface MessageImage {
  id: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface ImageAttachment extends MessageImage {
  sizeBytes: number;
  status: 'unattached' | 'attached';
}

export interface ServerMessage {
  id: number;
  roomId: string;
  clientMessageId: string;
  displayName: string;
  content: string;
  format: 'html';
  version: 1;
  image: MessageImage | null;
  createdAt: string;
}

export type DeliveryStatus = 'pending' | 'sent' | 'failed';

export interface ChatMessage {
  /** null khi tin nhắn đang pending hoặc failed chưa được server cấp id */
  id: number | null;
  roomId: string;
  clientMessageId: string;
  displayName: string;
  content: string;
  format: 'html';
  version: 1;
  image: MessageImage | null;
  /** Lưu lại imageId để bấm "Gửi lại" gửi đúng imageId cũ */
  pendingImageId?: string | null;
  createdAt: string;
  status: DeliveryStatus;
  errorCode?: string;
  errorMessage?: string;
}

export type UploadErrorCode =
  | 'NO_FILE_UPLOADED'
  | 'FILE_TOO_LARGE'
  | 'INVALID_IMAGE_FILE';

export type WsErrorCode =
  | 'INVALID_FRAME'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_NOT_JOINED'
  | 'EMPTY_MESSAGE'
  | 'CONTENT_TOO_LARGE'
  | 'INVALID_IMAGE'
  | 'SAVE_FAILED';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export type ClientWsFrame =
  | {
      type: 'room:join';
      payload: {
        roomId: string;
        displayName: string;
      };
    }
  | {
      type: 'room:leave';
      payload: {
        roomId: string;
      };
    }
  | {
      type: 'message:send';
      payload: {
        roomId: string;
        clientMessageId: string;
        displayName: string;
        content: string;
        format: 'html';
        version: 1;
        imageId: string | null;
      };
    };

export type ServerWsFrame =
  | {
      type: 'room:joined';
      payload: {
        connectionId: string;
        roomId: string;
        displayName: string;
      };
    }
  | {
      type: 'room:left';
      payload: {
        connectionId: string;
        roomId: string;
      };
    }
  | {
      type: 'message:ack';
      payload: {
        clientMessageId: string;
        message: ServerMessage;
      };
    }
  | {
      type: 'message:new';
      payload: {
        message: ServerMessage;
      };
    }
  | {
      type: 'error';
      payload: {
        code: WsErrorCode;
        clientMessageId?: string;
        message: string;
      };
    };

export type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';
