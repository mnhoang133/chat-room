# Realtime Web Application — Multi-Room Chat (Block 11, Tuần 10)

Ứng dụng chat nhiều phòng thời gian thực hỗ trợ văn bản có định dạng (Rich Text) và đính kèm hình ảnh an toàn.

- **Đặc tả Hợp đồng Giao tiếp (API & WebSocket Contract):** Xem chi tiết tại [CONTRACT.md](./CONTRACT.md)

---

## 1. Kiến trúc & Các Quyết định Thiết kế

| Thành phần | Lựa chọn của nhóm | Lý do thiết kế |
| :--- | :--- | :--- |
| **Kênh Realtime** | Native WebSocket (`ws` thuần, RFC 6455) | Trao đổi 2 chiều độ trễ thấp, quản lý membership theo từng connection (`c-7a1`, `c-7a2`...), dễ quan sát frame JSON nguyên bản trong DevTools (`Network -> WS`). |
| **Kênh HTTP REST** | Express REST API (`GET /api/rooms`, `GET /messages`, `POST /api/images`) | Tách bạch việc tải danh sách phòng, lịch sử, đồng bộ bù (`?after=lastId`) và tải tệp nhị phân khỏi kênh WebSocket. |
| **Database** | PostgreSQL (Supabase) | Lưu trữ bền vững 3 bảng `rooms`, `messages`, `images`. Giữ nguyên lịch sử sau khi reload trang hoặc restart server. |
| **File Storage** | Local Filesystem (`api/uploads/`) | Tách bytes ảnh khỏi DB; đặt tên file ngẫu nhiên (`UUID`), phục vụ tĩnh qua `/uploads` kèm header `X-Content-Type-Options: nosniff`. |
| **Rich Text & Lưu trữ chuẩn** | Tiptap Editor (MIT) + Lưu chuẩn **HTML đã sanitize** (`format: "html", version: 1`) | Dễ kiểm chứng trực quan kết quả lọc XSS ngay trong bảng `messages` trên Supabase. |
| **Xử lý & Xác thực ảnh** | Multer (Memory) + `sharp` | Kiểm tra cấu trúc ảnh thật từ magic bytes, xóa sạch EXIF/GPS nhạy cảm, đo `width/height` tại server. |
| **Trạng thái gửi & Thứ tự** | Optimistic UI + Sắp xếp theo `id` Server + Đồng bộ bù `?after=lastId` | Chống lệch giờ đồng hồ máy client; khôi phục đầy đủ tin bị lỡ sau khi rớt mạng mà không mất, không trùng. |

---

## 2. Cơ chế, Luật, Điều cấm & Giới hạn của Hệ thống

### A. Cơ chế hoạt động cốt lõi
1. **Lưu trước – Phát sau (Persist-Before-Broadcast):** Server mở Transaction ghi tin nhắn vào PostgreSQL và gắn trạng thái ảnh `'attached'` thành công (`COMMIT`) rồi mới trả `message:ack` và phát `message:new` cho các tab trong phòng.
2. **Chống trùng khi gửi lại (Idempotency qua `clientMessageId`):** Cột `client_message_id` có ràng buộc `UNIQUE`. Nếu client mất mạng/mất ack và gửi lại cùng `clientMessageId`, server trả về bản ghi cũ qua `message:ack`, không lưu thêm và không phát lặp.
3. **Cô lập phòng tại Server (Server-side Room Isolation):** Server giữ `Map<roomId, Set<WebSocket>>`. Khi đổi phòng hoặc ngắt kết nối, server xóa kết nối khỏi phòng cũ.
4. **Đồng bộ sau mất mạng (Cursor Reconnect Sync):** Khi nối lại, client tự `room:join` lại và gọi `GET /api/rooms/:roomId/messages?after=<lastId>` để lấy đúng phần tin nhắn có `id > lastId`.

### B. Các giới hạn định lượng (System Limits)
- **Số phòng tạo sẵn:** Tối thiểu **2 phòng** (`# Chung`, `# Web`) từ seed DB.
- **Tên hiển thị (`displayName`):** Tối đa **80 ký tự** (mặc định `'Ẩn danh'` nếu bỏ trống).
- **Độ dài văn bản (`content`):** Tối đa **10 KB** (`10,240 bytes`). Vượt quá bị chặn với mã `CONTENT_TOO_LARGE`.
- **Số lượng ảnh đính kèm:** Tối đa **1 ảnh / tin nhắn** (cột `image_id` có ràng buộc `UNIQUE`).
- **Dung lượng file ảnh:** Tối đa **5 MB** (`5,242,880 bytes`). Vượt quá bị chặn với mã HTTP `413 FILE_TOO_LARGE`.
- **Định dạng ảnh cho phép:** Chỉ nhận **JPEG, PNG, WebP** (kiểm tra bằng binary thực qua `sharp`).
- **Số tin nhắn tải mỗi lần (`limit`):** Mặc định **50 tin**, tối đa **200 tin / request**.
- **Chu kỳ Heartbeat WebSocket:** Ping mỗi **30 giây** để dọn kết nối đứt mạng đột ngột.
- **Hạn dọn ảnh mồ côi (`unattached`):** Mặc định **24 giờ** (có thể kích hoạt qua `POST /api/images/cleanup`).

### C. Danh mục bị cấm / bị chặn tại Server
- **Cấm gửi tin vào phòng chưa tham gia:** Trả lỗi `ROOM_NOT_JOINED`.
- **Cấm tin nhắn rỗng:** Nếu không có ảnh và văn bản sau khi bóc hết thẻ HTML chỉ toàn khoảng trắng (VD: `<p>  </p>`) $\rightarrow$ Chặn với mã `EMPTY_MESSAGE`.
- **Cấm thẻ HTML ngoài Allowlist:** Chỉ giữ `['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a']`. Mọi thẻ khác (`<script>`, `<style>`, `<iframe>`, `<object>`, `<img>`, `<h1>`...) và mọi thuộc tính sự kiện (`onerror`, `onclick`, `style`...) đều bị cắt bỏ hoàn toàn trước khi lưu DB.
- **Cấm URL độc hại trong thẻ `<a>`:** Thuộc tính `href` chỉ chấp nhận scheme `http:`, `https:`, `mailto:`. Các scheme như `javascript:`, `data:` bị xóa sạch thuộc tính `href`.
- **Cấm file giả mạo ảnh & tái sử dụng `imageId`:** File `.txt`/`.exe` đổi đuôi thành `.png` bị chặn `400 INVALID_IMAGE_FILE`. Một `imageId` đã gắn vào tin nhắn (`status = 'attached'`) không thể gắn cho tin nhắn thứ 2 (`INVALID_IMAGE`).

---

## 3. Giới hạn còn tồn tại của hệ thống (Known Limitations)
1. **Chưa có xác thực danh tính (Authentication):** `displayName` là nhãn người dùng tự nhập nên 2 người dùng có thể nhập trùng tên nhau, và người khác nếu biết `imageId` đang ở trạng thái `unattached` có thể gắn trước (đã giảm thiểu bằng cách sinh `imageId` ngẫu nhiên 64-bit khó đoán).
2. **Lưu Room Membership trong RAM của 1 tiến trình:** `roomMembers` lưu trong bộ nhớ của 1 Node.js instance; nếu mở rộng lên nhiều server (horizontal scaling) sẽ cần thêm Redis Pub/Sub adapter.

---

## 4. Báo cáo lỗi phát hiện trong quá trình phát triển (Bug Reports)
1. **Bug #1 — Timer Heartbeat giữ tiến trình Node.js khi đóng Server:**
   - *Hiện tượng:* Khi chạy bộ kiểm thử tự động rồi gọi `server.close()`, tiến trình không thoát ngay vì `setInterval` 30 giây của WebSocket ping vẫn giữ Event Loop.
   - *Khắc phục:* Gọi `heartbeatInterval.unref()` và `wss.close()` khi đóng server.
2. **Bug #2 — Đọc nhầm Frame lỗi khi gửi nhiều gói tin bất đồng bộ liên tiếp:**
   - *Hiện tượng:* Nếu client chỉ lắng nghe `frame.type === 'error'` mà không đối chiếu `clientMessageId`, lỗi của lần gửi trước có thể bị gán nhầm cho lần gửi sau.
   - *Khắc phục:* Server luôn trả kèm `clientMessageId` trong `payload` của cả `message:ack` và `error`.

---

## 5. Cấu trúc Thư mục

```text
.
├── api/                 # Backend (Node.js + Express + ws + sharp + PostgreSQL)
├── frontend/            # Frontend (React + TypeScript + Vite + Tailwind CSS + Tiptap)
├── CONTRACT.md          # Đặc tả hợp đồng giao tiếp HTTP & WebSocket
└── package.json         # Script điều phối cho cả api/ và frontend/
```

---

## 6. Hướng dẫn Cài đặt & Khởi chạy

### Yêu cầu môi trường
- **Node.js** `>= 20` và **npm** `>= 10`
- **PostgreSQL** (ví dụ Supabase PostgreSQL)

---

### Bước 1: Cài đặt thư viện
Chạy tại thư mục gốc của dự án:
```bash
npm run install:api
npm run install:frontend
```

---

### Bước 2: Cấu hình biến môi trường

#### 1. Backend (`api/.env`)
Tạo file `api/.env` từ `api/.env.example` và điền chuỗi kết nối PostgreSQL:
```env
DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>
PORT=4000
```

#### 2. Frontend (`frontend/.env.local`) *(Tùy chọn)*
- **Nếu chạy cả Backend và Frontend trên cùng 1 máy** (hoặc truy cập từ máy khác qua IP LAN khi Backend chạy cùng máy): **Không cần tạo file này**, Frontend mặc định kết nối tới `http://<hostname>:4000` (và tự dò IP LAN nếu cần).
- **Nếu Backend chạy ở một máy khác trong mạng LAN / Radmin VPN**, tạo file `frontend/.env.local` (tham khảo `frontend/.env.example`) và trỏ tới IP máy Backend:
  ```env
  VITE_API_URL=http://<IP_MAY_BACKEND>:4000
  ```

---

### Bước 3: Khởi tạo Database (chỉ cần chạy lần đầu)
```bash
npm run db:init
```
Lệnh này sẽ tạo 3 bảng (`rooms`, `images`, `messages`) và seed sẵn 2 phòng mặc định (`# Chung`, `# Web`).

---

### Bước 4: Khởi chạy ứng dụng
Mở **2 terminal** tại thư mục gốc của dự án:

**Terminal 1 — Chạy Backend (cổng `4000`):**
```bash
npm run dev:api
```
*(Terminal sẽ hiển thị URL Local `http://localhost:4000` và URL LAN để máy khác kết nối vào.)*

**Terminal 2 — Chạy Frontend (cổng `5173`):**
```bash
npm run dev:frontend
```
Mở trình duyệt tại **`http://localhost:5173/`** trên nhiều tab để sử dụng và kiểm thử.

---

### Bước 5: Chạy Kiểm thử & Build

```bash
# Kiểm thử đơn vị & component của Frontend (Vitest)
npm run test:frontend

# Kiểm tra TypeScript và build production cho Frontend
npm run build:frontend

# Kiểm thử pipeline sanitize & upload ảnh của Backend
npm run test:step2

# Kiểm thử nghiệm thu toàn trình 10 kịch bản (Backend + PostgreSQL)
npm run test:acceptance
```

