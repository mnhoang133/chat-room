# Realtime Chat Frontend (Block 11 — Tuần 10)

Giao diện web cho ứng dụng **Multi-room Realtime Chat**, xây dựng bằng React + TypeScript + Vite + Tailwind CSS + Tiptap, giao tiếp với Backend qua REST API (`http://localhost:4000`) và WebSocket (`ws://localhost:4000/ws`).

---

## 1. Hướng dẫn Cài đặt & Khởi chạy

### Yêu cầu môi trường
- Node.js `>= 20` (đã kiểm tra trên `v24.18.0`)
- Backend đang chạy tại `http://localhost:4000` (hoặc cấu hình biến môi trường `VITE_API_BASE_URL`, `VITE_WS_URL`, `VITE_STATIC_IMAGE_BASE_URL`).

### Cài đặt & Chạy
```bash
cd frontend
npm install
npm run dev
```
Ứng dụng mặc định chạy tại `http://localhost:5173`.

### Các lệnh kiểm tra
```bash
# Chạy toàn bộ unit/component tests (Vitest)
npm run test -- --run

# Kiểm tra TypeScript và build production
npm run build
```

---

## 2. Danh sách Thư viện & Giấy phép (khớp `package.json`)

| Thư viện | Phiên bản (`package.json`) | Giấy phép | Mục đích |
| :--- | :--- | :--- | :--- |
| `react`, `react-dom` | `^19.3.1` | MIT | Xây dựng giao diện component |
| `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-placeholder` | `^3.35.1` | MIT | Trình soạn thảo rich text giới hạn theo allowlist |
| `dompurify` | `^3.5.0` | Apache-2.0 / MPL-2.0 | Làm sạch HTML theo allowlist trước khi render |
| `lucide-react` | `^1.84.0` | ISC | Bộ biểu tượng giao diện |
| `tailwindcss`, `@tailwindcss/vite` | `^4.3.5` | MIT | Styling giao diện |
| `vite`, `typescript`, `vitest` | `^8.4.0` / `^7.0.2` / `^5.1.2` | MIT | Build tool, kiểm tra kiểu, unit test |

---

## 3. Tóm tắt Quyết định Thiết kế Frontend

1. **Lưu phiên làm việc theo tab (`sessionStorage`):** Mỗi tab trình duyệt lưu riêng `displayName` và `activeRoomId` trong `sessionStorage` để mở nhiều tab test song song mà không ghi đè lẫn nhau, nhưng nhấn `F5` vẫn giữ nguyên phiên.
2. **Định dạng lưu trữ chuẩn (`HTML`, `version: 1`):** Tiptap chỉ bật đúng các định dạng trong allowlist (`p`, `br`, `strong`, `em`, `ul`, `ol`, `li`, `a` với `http/https/mailto`). Trước khi render vào DOM, nội dung đi qua `DOMPurify` (`sanitizeRichHtml`) làm lớp phòng thủ thứ hai.
3. **Optimistic UI & Retry an toàn:** Khi bấm Gửi, tin nhắn xuất hiện ngay ở trạng thái *"Đang gửi..."* với `clientMessageId = "c-" + crypto.randomUUID()`. Khi nhận `message:ack` hoặc `message:new`, client khử trùng theo `id` và `clientMessageId`. Nếu mất mạng hoặc nhận frame `error`, tin nhắn chuyển sang trạng thái lỗi kèm nút **"Gửi lại"** (giữ nguyên `clientMessageId` và `imageId` cũ).
4. **Sắp xếp & Đồng bộ bù khi Reconnect:** Mọi tin nhắn đã có `id` server được sắp xếp theo `a.id - b.id` (không phụ thuộc đồng hồ máy client). Khi WebSocket kết nối lại sau mất mạng, client gửi lại `room:join` và gọi `GET /api/rooms/:roomId/messages?after=<lastId>` để bù phần bỏ lỡ.
5. **Bảo vệ bản nháp (Draft) khi Upload ảnh:** Chọn ảnh gọi thẳng `POST /api/images`, khóa nút Gửi trong lúc tải; nếu server trả lỗi (`400` / `413`), thông báo lỗi hiển thị rõ và giữ nguyên 100% nội dung văn bản đang soạn trong Tiptap.

---

## 4. Kịch bản Tự kiểm thử (Khi ghép với Backend)

1. **Đa tab & Cô lập phòng:** Mở Tab 1 (*An* - `# Chung`), Tab 2 (*Bình* - `# Chung`), Tab 3 (*An* - `# Web`) cùng DevTools Network (`WS`). Gửi tin ở `# Chung` → Tab 2 nhận ngay, Tab 3 không nhận frame `message:new`.
2. **Đổi phòng không lặp tin:** Chuyển qua lại giữa `# Chung` và `# Web` 5 lần trên Tab 1, gửi tin từ Tab 2 → mỗi tin chỉ hiện 1 lần.
3. **Upload file giả mạo giữ nguyên draft:** Gõ nội dung rich text, chọn file `.txt` đổi đuôi `.png` → Network trả `400 INVALID_IMAGE_FILE`, chữ trong Tiptap vẫn còn nguyên.
4. **Mất mạng & Đồng bộ bù:** Bật *Offline* trong DevTools Tab 2 trong 10s, gửi 3 tin từ Tab 1, tắt *Offline* ở Tab 2 → Tab 2 tự gọi `GET /api/rooms/chung/messages?after=...` và bù đủ 3 tin.
