# BẢN ĐẶC TẢ HỢP ĐỒNG GIAO TIẾP (API & WEBSOCKET CONTRACT)
**Dự án:** Realtime Web Application — Multi-room Chat (Block 11 - Tuần 10)  
**Kiến trúc:** Node.js (Express + `ws` + `sharp` + Supabase PostgreSQL + Local Filesystem) & React (Vite + Tailwind + Tiptap)

---

## 1. THÔNG SỐ KẾT NỐI (ENDPOINTS)
- **HTTP Base URL:** `http://localhost:4000`
- **WebSocket URL:** `ws://localhost:4000/ws`
- **Static Image Base URL:** `http://localhost:4000` (ghép với `message.image.url`, ví dụ: `http://localhost:4000/uploads/9f3c2a1b.webp`)

---

## 2. CẤU TRÚC DỮ LIỆU CHUẨN (DATA SHAPES)

### 2.1. Đối tượng `Room`
```json
{
  "id": "chung",
  "name": "# Chung"
}
```

### 2.2. Đối tượng `ImageAttachment`
```json
{
  "id": "img_9f3c2a1b4e5d",
  "url": "/uploads/9f3c2a1b4e5d.webp",
  "mimeType": "image/webp",
  "width": 1200,
  "height": 800,
  "sizeBytes": 145200,
  "status": "unattached"
}
```

### 2.3. Đối tượng `Message`
*(Dùng đồng nhất cho cả HTTP `GET /messages`, WebSocket `message:ack` và WebSocket `message:new`)*
```json
{
  "id": 1042,
  "roomId": "chung",
  "clientMessageId": "c-550e8400-e29b-41d4-a716-446655440000",
  "displayName": "An",
  "content": "<p>Nhóm đọc <strong>chương 3</strong> tại <a href=\"https://developer.mozilla.org\">tài liệu MDN</a>.</p>",
  "format": "html",
  "version": 1,
  "image": {
    "id": "img_9f3c2a1b4e5d",
    "url": "/uploads/9f3c2a1b4e5d.webp",
    "mimeType": "image/webp",
    "width": 1200,
    "height": 800
  },
  "createdAt": "2026-11-30T10:15:00.000Z"
}
```
> **Lưu ý:** Nếu tin nhắn không đính kèm ảnh thì `"image": null`. Nếu tin nhắn chỉ có ảnh mà không có chữ thì `"content": ""`.

---

## 3. ĐẶC TẢ HTTP REST API

### 3.1. Lấy danh sách phòng chat
- **Endpoint:** `GET /api/rooms`
- **Response `200 OK`:**
```json
{
  "rooms": [
    { "id": "chung", "name": "# Chung" },
    { "id": "web", "name": "# Web" }
  ]
}
```

### 3.2. Lấy lịch sử tin nhắn của phòng & Đồng bộ bù sau khi mất mạng
- **Endpoint:** `GET /api/rooms/:roomId/messages`
- **Query Params:**
  - `after` *(tùy chọn, số nguyên)*: Chỉ lấy các tin nhắn có `id > after` (dùng khi Reconnect để bù phần tin nhắn bị lỡ). Nếu không truyền thì lấy các tin nhắn gần nhất của phòng.
  - `limit` *(tùy chọn, mặc định `50`, tối đa `200`)*: Số lượng tin nhắn trả về.
- **Response `200 OK`:** *(Luôn sắp xếp theo `id` tăng dần)*
```json
{
  "roomId": "chung",
  "messages": [
    {
      "id": 1041,
      "roomId": "chung",
      "clientMessageId": "c-1111",
      "displayName": "Bình",
      "content": "<p>Chào cả nhóm!</p>",
      "format": "html",
      "version": 1,
      "image": null,
      "createdAt": "2026-11-30T10:14:00.000Z"
    }
  ]
}
```
- **Response lỗi `404 Not Found`:**
```json
{
  "error": {
    "code": "ROOM_NOT_FOUND",
    "message": "Phòng chat không tồn tại."
  }
}
```

### 3.3. Upload ảnh đính kèm (Trước khi bấm Gửi tin nhắn)
- **Endpoint:** `POST /api/images`
- **Headers:** `Content-Type: multipart/form-data`
- **Form Data:** Field tên là `image` (File ảnh; chỉ chấp nhận binary thực là `JPEG`, `PNG`, `WebP`; dung lượng tối đa `5 MB`).
- **Response `201 Created`:**
```json
{
  "image": {
    "id": "img_9f3c2a1b4e5d",
    "url": "/uploads/9f3c2a1b4e5d.webp",
    "mimeType": "image/webp",
    "width": 1200,
    "height": 800,
    "sizeBytes": 145200,
    "status": "unattached"
  }
}
```
- **Response lỗi `400 Bad Request` / `413 Payload Too Large`:**
```json
{
  "error": {
    "code": "INVALID_IMAGE_FILE",
    "message": "Tệp tải lên không phải ảnh hợp lệ (chỉ chấp nhận JPEG, PNG, WebP tối đa 5MB)."
  }
}
```
*(Các mã lỗi upload: `NO_FILE_UPLOADED`, `FILE_TOO_LARGE` (413), `INVALID_IMAGE_FILE` (400))*.

---

## 4. ĐẶC TẢ WEBSOCKET FRAMES (`ws://localhost:4000/ws`)

Mọi frame trao đổi qua WebSocket đều là chuỗi JSON theo cấu trúc:
```json
{
  "type": "<tên_sự_kiện>",
  "payload": { ... }
}
```

### 4.1. Chiều Client gửi lên Server (Frontend $\rightarrow$ Backend)

#### ① Tham gia phòng (`room:join`)
Gửi khi vừa mở kết nối WebSocket, khi chuyển phòng, hoặc ngay khi kết nối lại sau rớt mạng.
```json
{
  "type": "room:join",
  "payload": {
    "roomId": "chung",
    "displayName": "An"
  }
}
```

#### ② Rời phòng cũ (`room:leave`)
Gửi khi người dùng chuyển từ phòng hiện tại sang phòng khác.
```json
{
  "type": "room:leave",
  "payload": {
    "roomId": "chung"
  }
}
```

#### ③ Gửi tin nhắn (`message:send`)
```json
{
  "type": "message:send",
  "payload": {
    "roomId": "chung",
    "clientMessageId": "c-550e8400-e29b-41d4-a716-446655440000",
    "displayName": "An",
    "content": "<p>Họp nhóm lúc <strong>9 giờ</strong></p>",
    "format": "html",
    "version": 1,
    "imageId": "img_9f3c2a1b4e5d"
  }
}
```
*(Nếu không có ảnh đính kèm, truyền `"imageId": null`)*.

---

### 4.2. Chiều Server gửi về Client (Backend $\rightarrow$ Frontend)

#### ① Xác nhận đã vào phòng (`room:joined`)
```json
{
  "type": "room:joined",
  "payload": {
    "connectionId": "c-7a1",
    "roomId": "chung",
    "displayName": "An"
  }
}
```

#### ② Xác nhận đã离开 phòng (`room:left`)
```json
{
  "type": "room:left",
  "payload": {
    "connectionId": "c-7a1",
    "roomId": "chung"
  }
}
```

#### ③ Xác nhận đã lưu DB cho tab vừa gửi (`message:ack`)
*(Nếu client retry gửi trùng `clientMessageId`, server vẫn trả về `message:ack` chứa bản ghi đã lưu trước đó, không tạo bản ghi mới)*.
```json
{
  "type": "message:ack",
  "payload": {
    "clientMessageId": "c-550e8400-e29b-41d4-a716-446655440000",
    "message": {
      "id": 1042,
      "roomId": "chung",
      "clientMessageId": "c-550e8400-e29b-41d4-a716-446655440000",
      "displayName": "An",
      "content": "<p>Họp nhóm lúc <strong>9 giờ</strong></p>",
      "format": "html",
      "version": 1,
      "image": {
        "id": "img_9f3c2a1b4e5d",
        "url": "/uploads/9f3c2a1b4e5d.webp",
        "mimeType": "image/webp",
        "width": 1200,
        "height": 800
      },
      "createdAt": "2026-11-30T10:15:00.000Z"
    }
  }
}
```

#### ④ Phát tin nhắn mới cho toàn bộ kết nối đang ở trong phòng (`message:new`)
```json
{
  "type": "message:new",
  "payload": {
    "message": {
      "id": 1042,
      "roomId": "chung",
      "clientMessageId": "c-550e8400-e29b-41d4-a716-446655440000",
      "displayName": "An",
      "content": "<p>Họp nhóm lúc <strong>9 giờ</strong></p>",
      "format": "html",
      "version": 1,
      "image": {
        "id": "img_9f3c2a1b4e5d",
        "url": "/uploads/9f3c2a1b4e5d.webp",
        "mimeType": "image/webp",
        "width": 1200,
        "height": 800
      },
      "createdAt": "2026-11-30T10:15:00.000Z"
    }
  }
}
```

#### ⑤ Báo lỗi (`error`)
```json
{
  "type": "error",
  "payload": {
    "code": "ROOM_NOT_JOINED",
    "clientMessageId": "c-550e8400-e29b-41d4-a716-446655440000",
    "message": "Kết nối hiện tại chưa tham gia phòng này."
  }
}
```
**Danh mục mã lỗi WebSocket (`payload.code`):**
- `INVALID_FRAME`: Gói tin JSON sai cú pháp hoặc thiếu `type`.
- `ROOM_NOT_FOUND`: `roomId` không tồn tại trong DB.
- `ROOM_NOT_JOINED`: Gửi tin nhắn vào phòng mà kết nối hiện tại chưa `room:join`.
- `EMPTY_MESSAGE`: Tin nhắn không có ảnh và phần văn bản sau khi loại bỏ thẻ HTML hoàn toàn rỗng.
- `CONTENT_TOO_LARGE`: Nội dung vượt quá `10 KB`.
- `INVALID_IMAGE`: `imageId` không tồn tại hoặc đã gắn với một tin nhắn khác (`status = 'attached'`).
- `SAVE_FAILED`: Lỗi ghi cơ sở dữ liệu.

---

## 5. QUY TẮC BẮT BUỘC Ở FRONTEND (FE CHECKLIST)

1. **Allowlist Định dạng Tiptap:**
   - Thanh công cụ chỉ cung cấp: **Đoạn văn (`p`), Đậm (`strong`), Nghiêng (`em`), Danh sách (`ul/ol/li`), Link (`a` với `http/https/mailto`), và Đính kèm 1 ảnh**.
2. **Bảo vệ bản nháp (Draft) khi Upload ảnh:**
   - Khi người dùng chọn file ảnh $\rightarrow$ gọi `POST /api/images`.
   - Trong lúc đang upload (`isUploading = true`): **Disable nút Gửi tin nhắn**.
   - Nếu upload thất bại: Hiện lỗi ảnh, mở lại nút Gửi, **giữ nguyên 100% nội dung chữ đang soạn trong Tiptap** (không được clear editor).
3. **Optimistic UI & Retry cùng `clientMessageId`:**
   - Khi bấm Gửi: Tạo `clientMessageId = "c-" + crypto.randomUUID()`, thêm ngay vào danh sách hiển thị với `status: "pending"` (nhãn *"Đang gửi..."*).
   - Khi nhận `message:ack` hoặc `message:new`: Khớp theo `clientMessageId` hoặc `id` để cập nhật bản ghi tạm thành bản ghi chính thức (`status: "sent"`, có `id` của server). Không để xuất hiện 2 bong bóng chat cho cùng 1 tin nhắn.
   - Khi mất mạng hoặc nhận frame `error` có `clientMessageId` đó: Đổi trạng thái bong bóng chat thành `status: "failed"` kèm nút **"Gửi lại"**. Khi bấm **"Gửi lại"**, phải gửi lại đúng `clientMessageId` cũ.
4. **Sắp xếp thứ tự tin nhắn:**
   - Mọi tin nhắn đã có `id` server luôn sắp xếp theo `a.id - b.id` (không sắp xếp theo giờ máy client). Các tin đang `pending` / `failed` (chưa có `id`) hiển thị ở cuối danh sách.
5. **Đổi phòng & Dọn Listener:**
   - Khi đổi phòng: Gửi `room:leave` phòng cũ $\rightarrow$ Gửi `room:join` phòng mới $\rightarrow$ Gọi `GET /api/rooms/:newRoomId/messages`.
   - Trong `useEffect` gắn listener cho WebSocket, bắt buộc có hàm cleanup `removeEventListener` để không bị nhân bản sự kiện.
6. **Đồng bộ bù sau khi mất mạng (Reconnect Sync):**
   - Khi WebSocket kết nối lại (`onopen` sau khi bị đứt):
     1. Gửi lại `room:join` cho phòng đang mở.
     2. Lấy `lastId` là `id` lớn nhất đã có trong phòng đó.
     3. Gọi `GET /api/rooms/:roomId/messages?after=${lastId}`, gộp các tin nhắn mới vào state (khử trùng theo `id` và sắp xếp lại theo `id` tăng dần).
