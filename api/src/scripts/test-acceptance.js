const assert = require('assert');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const WebSocket = require('ws');
const { server, wss } = require('../server');
const { pool } = require('../db/pool');
const { UPLOADS_DIR } = require('../routes/images');

function openWsClient(wsUrl, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const inbox = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const frame = JSON.parse(raw.toString('utf8'));
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].predicate(frame)) {
          const w = waiters.splice(i, 1)[0];
          clearTimeout(w.timer);
          w.resolve(frame);
          return;
        }
      }
      inbox.push(frame);
    });

    ws.waitForFrame = (predicate, timeoutMs = 4000) => {
      const existingIdx = inbox.findIndex(predicate);
      if (existingIdx !== -1) {
        return Promise.resolve(inbox.splice(existingIdx, 1)[0]);
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          rej(new Error(`[${name}] Timeout chờ frame WS sau ${timeoutMs}ms. Inbox hiện có: ${JSON.stringify(inbox)}`));
        }, timeoutMs);
        waiters.push({ predicate, resolve: res, timer });
      });
    };

    ws.clearInbox = () => {
      inbox.length = 0;
    };

    ws.getInbox = () => [...inbox];

    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runAcceptanceSuite() {
  console.log('======================================================================');
  console.log('=== [BƯỚC 4] BỘ KIỂM THỬ NGHIỆM THU TỰ ĐỘNG 10 KỊCH BẢN CHẤM ĐIỂM ===');
  console.log('======================================================================\n');

  // Dọn dữ liệu test cũ từ các lần chạy trước để bảng đối chiếu rõ ràng
  await pool.query(`DELETE FROM messages WHERE client_message_id LIKE 'c-acc-%' OR client_message_id LIKE 'c-step3-%'`);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  const clients = [];
  try {
    // -----------------------------------------------------------------------
    // KỊCH BẢN 1: Khởi tạo & Lấy danh sách phòng (GET /api/rooms)
    // -----------------------------------------------------------------------
    const roomsRes = await fetch(`${baseUrl}/api/rooms`);
    assert.strictEqual(roomsRes.status, 200);
    const roomsBody = await roomsRes.json();
    assert.ok(roomsBody.rooms.some((r) => r.id === 'chung' && r.name === '# Chung'));
    assert.ok(roomsBody.rooms.some((r) => r.id === 'web' && r.name === '# Web'));

    const notFoundRoomRes = await fetch(`${baseUrl}/api/rooms/phong-ao/messages`);
    assert.strictEqual(notFoundRoomRes.status, 404);
    console.log('[PASS] Kịch bản 1: GET /api/rooms trả đúng 2 phòng seed (# Chung, # Web) & chặn 404 phòng không tồn tại.');

    // -----------------------------------------------------------------------
    // KỊCH BẢN 2: Vào phòng & Cô lập phòng tuyệt đối (Room Isolation)
    // -----------------------------------------------------------------------
    const tab1 = await openWsClient(wsUrl, 'Tab1-An');
    const tab2 = await openWsClient(wsUrl, 'Tab2-Binh');
    const tab3 = await openWsClient(wsUrl, 'Tab3-Chi');
    clients.push(tab1, tab2, tab3);

    tab1.send(JSON.stringify({ type: 'room:join', payload: { roomId: 'chung', displayName: 'An' } }));
    tab2.send(JSON.stringify({ type: 'room:join', payload: { roomId: 'chung', displayName: 'Bình' } }));
    tab3.send(JSON.stringify({ type: 'room:join', payload: { roomId: 'web', displayName: 'Chi' } }));

    await tab1.waitForFrame((f) => f.type === 'room:joined' && f.payload.roomId === 'chung');
    await tab2.waitForFrame((f) => f.type === 'room:joined' && f.payload.roomId === 'chung');
    await tab3.waitForFrame((f) => f.type === 'room:joined' && f.payload.roomId === 'web');
    tab1.clearInbox();
    tab2.clearInbox();
    tab3.clearInbox();

    const cmId1 = `c-acc-1-${Date.now()}`;
    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: cmId1,
          displayName: 'An',
          content: '<p>Tin nhắn kiểm tra cô lập phòng <strong># Chung</strong></p>',
          format: 'html',
          version: 1,
          imageId: null,
        },
      })
    );

    const ack1 = await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmId1);
    const newOnTab2 = await tab2.waitForFrame((f) => f.type === 'message:new' && f.payload.message.clientMessageId === cmId1);
    await sleep(300);

    assert.strictEqual(ack1.payload.message.id, newOnTab2.payload.message.id);
    assert.strictEqual(tab3.getInbox().length, 0, 'Tab 3 ở phòng # Web tuyệt đối không được nhận frame của # Chung');
    console.log(
      `[PASS] Kịch bản 2: Tab 1 gửi vào # Chung -> Tab 2 nhận message #${ack1.payload.message.id}, Tab 3 (# Web) nhận 0 frame.`
    );

    // -----------------------------------------------------------------------
    // KỊCH BẢN 3: Giả mạo frame gửi vào phòng chưa tham gia (ROOM_NOT_JOINED)
    // -----------------------------------------------------------------------
    tab1.clearInbox();
    tab2.clearInbox();
    tab3.clearInbox();

    const cmIdForge = `c-acc-forge-${Date.now()}`;
    tab3.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: cmIdForge,
          displayName: 'Chi',
          content: '<p>Cố tình bắn chéo sang phòng Chung khi đang ở phòng Web</p>',
          format: 'html',
          version: 1,
          imageId: null,
        },
      })
    );

    const errForge = await tab3.waitForFrame((f) => f.type === 'error');
    assert.strictEqual(errForge.payload.code, 'ROOM_NOT_JOINED');
    await sleep(250);
    assert.strictEqual(tab1.getInbox().length, 0);
    console.log('[PASS] Kịch bản 3: Chặn thành công Tab 3 sửa frame gửi vào phòng chưa join (code: ROOM_NOT_JOINED).');

    // -----------------------------------------------------------------------
    // KỊCH BẢN 4: Đổi phòng (room:leave -> room:join) không còn nhận tin phòng cũ
    // -----------------------------------------------------------------------
    tab2.send(JSON.stringify({ type: 'room:leave', payload: { roomId: 'chung' } }));
    await tab2.waitForFrame((f) => f.type === 'room:left' && f.payload.roomId === 'chung');
    tab2.send(JSON.stringify({ type: 'room:join', payload: { roomId: 'web', displayName: 'Bình' } }));
    await tab2.waitForFrame((f) => f.type === 'room:joined' && f.payload.roomId === 'web');
    tab1.clearInbox();
    tab2.clearInbox();
    tab3.clearInbox();

    const cmIdAfterSwitch = `c-acc-switch-${Date.now()}`;
    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: cmIdAfterSwitch,
          displayName: 'An',
          content: '<p>Tin nhắn ở Chung sau khi Bình đã chuyển sang Web</p>',
          format: 'html',
          version: 1,
          imageId: null,
        },
      })
    );
    await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmIdAfterSwitch);
    await sleep(250);
    assert.strictEqual(tab2.getInbox().length, 0, 'Tab 2 đã rời Chung nên không được nhận frame của Chung nữa');
    console.log('[PASS] Kịch bản 4: Tab 2 rời # Chung sang # Web -> Không bị rò rỉ tin nhắn từ phòng cũ.');

    // Đưa Tab 2 quay lại phòng Chung để test tiếp
    tab2.send(JSON.stringify({ type: 'room:join', payload: { roomId: 'chung', displayName: 'Bình' } }));
    await tab2.waitForFrame((f) => f.type === 'room:joined' && f.payload.roomId === 'chung');

    // -----------------------------------------------------------------------
    // KỊCH BẢN 5: Mất Ack / Gửi lặp cùng clientMessageId (Idempotency)
    // -----------------------------------------------------------------------
    tab1.clearInbox();
    tab2.clearInbox();

    const cmIdDup = `c-acc-dup-${Date.now()}`;
    const dupPayload = {
      type: 'message:send',
      payload: {
        roomId: 'chung',
        clientMessageId: cmIdDup,
        displayName: 'An',
        content: '<p>Tin nhắn thử nghiệm retry cùng clientMessageId</p>',
        format: 'html',
        version: 1,
        imageId: null,
      },
    };

    // Gửi lần 1
    tab1.send(JSON.stringify(dupPayload));
    const ackDup1 = await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmIdDup);
    await tab2.waitForFrame((f) => f.type === 'message:new' && f.payload.message.clientMessageId === cmIdDup);
    tab1.clearInbox();
    tab2.clearInbox();

    // Gửi lặp lần 2 với đúng clientMessageId
    tab1.send(JSON.stringify(dupPayload));
    const ackDup2 = await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmIdDup);
    await sleep(300);

    assert.strictEqual(ackDup1.payload.message.id, ackDup2.payload.message.id, 'Phải trả về cùng ID đã lưu');
    assert.strictEqual(tab2.getInbox().length, 0, 'Không được phát lại message:new khi retry trùng');

    const dbDupCount = await pool.query('SELECT COUNT(*)::int AS cnt FROM messages WHERE client_message_id = $1', [
      cmIdDup,
    ]);
    assert.strictEqual(dbDupCount.rows[0].cnt, 1, 'Trong DB chỉ được có đúng 1 bản ghi');
    console.log(
      `[PASS] Kịch bản 5: Gửi lặp cùng clientMessageId -> Trả lại ack id #${ackDup2.payload.message.id}, DB chỉ có 1 dòng, không phát lặp.`
    );

    // -----------------------------------------------------------------------
    // KỊCH BẢN 6: Chặn tin nhắn rỗng (<p>   </p>) và quá 10KB
    // -----------------------------------------------------------------------
    tab1.clearInbox();
    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: `c-acc-empty-${Date.now()}`,
          displayName: 'An',
          content: '<p>   &nbsp;   </p>',
          format: 'html',
          version: 1,
          imageId: null,
        },
      })
    );
    const errEmpty = await tab1.waitForFrame((f) => f.type === 'error');
    assert.strictEqual(errEmpty.payload.code, 'EMPTY_MESSAGE');

    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: `c-acc-huge-${Date.now()}`,
          displayName: 'An',
          content: '<p>' + 'X'.repeat(15000) + '</p>',
          format: 'html',
          version: 1,
          imageId: null,
        },
      })
    );
    const errHuge = await tab1.waitForFrame((f) => f.type === 'error');
    assert.strictEqual(errHuge.payload.code, 'CONTENT_TOO_LARGE');
    console.log('[PASS] Kịch bản 6: Chặn thành công tin nhắn rỗng "<p>  </p>" (EMPTY_MESSAGE) & >10KB (CONTENT_TOO_LARGE).');

    // -----------------------------------------------------------------------
    // KỊCH BẢN 7: Làm sạch mã độc XSS theo Allowlist & Đối chiếu DB
    // -----------------------------------------------------------------------
    tab1.clearInbox();
    tab2.clearInbox();

    const cmIdXss = `c-acc-xss-${Date.now()}`;
    const xssRaw =
      '<p>Đọc <strong>chương 3</strong> tại <a href="https://developer.mozilla.org">MDN</a> hoặc <a href="javascript:alert(document.cookie)">nhận quà</a><img src="x" onerror="alert(1)"></p><script>fetch("https://evil.example")</script><iframe src="https://evil.example"></iframe>';

    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: cmIdXss,
          displayName: 'An',
          content: xssRaw,
          format: 'html',
          version: 1,
          imageId: null,
        },
      })
    );

    const ackXss = await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmIdXss);
    const dbXssRow = await pool.query('SELECT content FROM messages WHERE id = $1', [ackXss.payload.message.id]);
    const cleanInDb = dbXssRow.rows[0].content;

    assert.ok(!cleanInDb.includes('<script'));
    assert.ok(!cleanInDb.includes('onerror'));
    assert.ok(!cleanInDb.includes('javascript:'));
    assert.ok(!cleanInDb.includes('<iframe'));
    assert.ok(cleanInDb.includes('<strong>chương 3</strong>'));
    assert.ok(cleanInDb.includes('<a href="https://developer.mozilla.org">MDN</a>'));
    console.log('[PASS] Kịch bản 7: Cắt sạch XSS trước khi lưu DB. Bản ghi thực tế trong Supabase:', cleanInDb);

    // -----------------------------------------------------------------------
    // KỊCH BẢN 8: Chặn upload file giả mạo (.txt đội lốt .png) qua HTTP Multipart
    // -----------------------------------------------------------------------
    const fakeForm = new FormData();
    fakeForm.append(
      'image',
      new Blob([Buffer.from('Day la noi dung text gia danh file anh PNG')], { type: 'image/png' }),
      'virus-fake.png'
    );
    const fakeUploadRes = await fetch(`${baseUrl}/api/images`, {
      method: 'POST',
      body: fakeForm,
    });
    assert.strictEqual(fakeUploadRes.status, 400);
    const fakeUploadJson = await fakeUploadRes.json();
    assert.strictEqual(fakeUploadJson.error.code, 'INVALID_IMAGE_FILE');
    console.log('[PASS] Kịch bản 8: POST /api/images chặn file .txt giả danh .png với mã 400 INVALID_IMAGE_FILE.');

    // -----------------------------------------------------------------------
    // KỊCH BẢN 9: Upload ảnh thật có EXIF -> Gắn vào tin nhắn -> Chặn gắn lại lần 2
    // -----------------------------------------------------------------------
    const realJpegBuffer = await sharp({
      create: {
        width: 400,
        height: 300,
        channels: 3,
        background: { r: 61, g: 122, b: 76 },
      },
    })
      .withExif({
        IFD0: { Make: 'PrivatePhone', Model: 'GPS-Tracker' },
      })
      .jpeg()
      .toBuffer();

    const realForm = new FormData();
    realForm.append('image', new Blob([realJpegBuffer], { type: 'image/jpeg' }), 'erd-diagram.jpg');
    const uploadRes = await fetch(`${baseUrl}/api/images`, {
      method: 'POST',
      body: realForm,
    });
    assert.strictEqual(uploadRes.status, 201);
    const { image: uploadedImg } = await uploadRes.json();
    assert.strictEqual(uploadedImg.status, 'unattached');

    const diskPath = path.join(UPLOADS_DIR, path.basename(uploadedImg.url));
    assert.ok(fs.existsSync(diskPath), 'File ảnh phải tồn tại trong api/uploads/');
    const diskMeta = await sharp(diskPath).metadata();
    assert.strictEqual(diskMeta.exif, undefined, 'EXIF trong file lưu trên đĩa phải bị xóa sạch');

    // Gửi tin nhắn chỉ có ảnh (content "<p></p>")
    const cmIdImg = `c-acc-img-${Date.now()}`;
    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: cmIdImg,
          displayName: 'An',
          content: '<p></p>',
          format: 'html',
          version: 1,
          imageId: uploadedImg.id,
        },
      })
    );

    const ackImg = await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmIdImg);
    assert.strictEqual(ackImg.payload.message.image.id, uploadedImg.id);

    const dbImgCheck = await pool.query('SELECT status FROM images WHERE id = $1', [uploadedImg.id]);
    assert.strictEqual(dbImgCheck.rows[0].status, 'attached');

    // Thử gắn lại cùng imageId đó vào tin nhắn thứ 2 -> Phải bị chặn INVALID_IMAGE
    tab1.send(
      JSON.stringify({
        type: 'message:send',
        payload: {
          roomId: 'chung',
          clientMessageId: `c-acc-img-reuse-${Date.now()}`,
          displayName: 'An',
          content: '<p>Dùng lại ảnh cũ</p>',
          format: 'html',
          version: 1,
          imageId: uploadedImg.id,
        },
      })
    );
    const errReuseImg = await tab1.waitForFrame((f) => f.type === 'error');
    assert.strictEqual(errReuseImg.payload.code, 'INVALID_IMAGE');
    console.log(
      `[PASS] Kịch bản 9: Upload ảnh ${uploadedImg.id} (đã xóa EXIF) -> gắn vào message #${ackImg.payload.message.id} (status: attached) & chặn dùng lại ảnh lần 2.`
    );

    // -----------------------------------------------------------------------
    // KỊCH BẢN 10: Mất mạng & Đồng bộ bù sau Reconnect (?after=<lastId>)
    // -----------------------------------------------------------------------
    const lastIdBeforeDisconnect = ackImg.payload.message.id;

    // Ngắt kết nối Tab 2
    tab2.close();
    await sleep(200);

    // Trong lúc Tab 2 mất mạng, Tab 1 gửi 3 tin nhắn liên tiếp (105, 106, 107)
    const missedIds = [];
    for (let k = 1; k <= 3; k++) {
      const cmIdMiss = `c-acc-miss-${k}-${Date.now()}`;
      tab1.send(
        JSON.stringify({
          type: 'message:send',
          payload: {
            roomId: 'chung',
            clientMessageId: cmIdMiss,
            displayName: 'An',
            content: `<p>Tin nhắn gửi lúc Bình mất mạng #${k}</p>`,
            format: 'html',
            version: 1,
            imageId: null,
          },
        })
      );
      const ackMiss = await tab1.waitForFrame((f) => f.type === 'message:ack' && f.payload.clientMessageId === cmIdMiss);
      missedIds.push(ackMiss.payload.message.id);
    }

    // Tab 2 kết nối lại, join lại phòng Chung và gọi GET ?after=lastIdBeforeDisconnect
    const tab2Reconnected = await openWsClient(wsUrl, 'Tab2-Reconnected');
    clients.push(tab2Reconnected);
    tab2Reconnected.send(JSON.stringify({ type: 'room:join', payload: { roomId: 'chung', displayName: 'Bình' } }));
    await tab2Reconnected.waitForFrame((f) => f.type === 'room:joined');

    const syncRes = await fetch(`${baseUrl}/api/rooms/chung/messages?after=${lastIdBeforeDisconnect}`);
    assert.strictEqual(syncRes.status, 200);
    const syncBody = await syncRes.json();
    const fetchedIds = syncBody.messages.map((m) => m.id);

    assert.deepStrictEqual(fetchedIds, missedIds, 'Phải lấy bù đúng 3 tin bị lỡ theo đúng thứ tự id tăng dần');
    console.log(
      `[PASS] Kịch bản 10: Reconnect Sync (?after=${lastIdBeforeDisconnect}) lấy bù chính xác 3 tin nhắn bị lỡ: [${fetchedIds.join(', ')}].`
    );

    // -----------------------------------------------------------------------
    // IN BẢNG BẰNG CHỨNG ĐỐI CHIẾU SUPABASE & FILE STORAGE (DÙNG CHO NỘP BÀI)
    // -----------------------------------------------------------------------
    console.log('\n======================================================================');
    console.log('=== BẰNG CHỨNG ĐỐI CHIẾU TRỰC TIẾP TRÊN SUPABASE & THƯ MỤC UPLOADS ===');
    console.log('======================================================================');

    const dbMessages = await pool.query(
      `SELECT id, room_id, client_message_id, display_name, content, format, version, image_id
       FROM messages
       ORDER BY id ASC`
    );
    console.log('\n1. Bản ghi trong bảng [messages] trên Supabase:');
    console.table(dbMessages.rows);

    const dbImages = await pool.query(
      `SELECT id, storage_key, mime_type, width, height, size_bytes, status
       FROM images
       ORDER BY created_at ASC`
    );
    console.log('2. Bản ghi trong bảng [images] trên Supabase:');
    console.table(dbImages.rows);

    const filesOnDisk = fs.readdirSync(UPLOADS_DIR);
    console.log('3. Tệp vật lý trong thư mục [api/uploads/]:', filesOnDisk);

    console.log('\n======================================================================');
    console.log('>>> KẾT LUẬN TRẠM KIỂM SOÁT BƯỚC 4: 10/10 KỊCH BẢN ĐẠT 100% <<<');
    console.log('======================================================================');
  } finally {
    for (const c of clients) {
      try {
        c.close();
      } catch (_) {}
    }
    wss.close();
    server.close();
    await pool.end();
    process.exit(0);
  }
}

runAcceptanceSuite().catch((err) => {
  console.error('[LỖI KIỂM THỬ NGHIỆM THU BƯỚC 4]:', err);
  process.exit(1);
});
