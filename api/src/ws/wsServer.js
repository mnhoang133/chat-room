const { WebSocketServer, WebSocket } = require('ws');
const { pool } = require('../db/pool');
const { validateAndSanitizeMessage } = require('../utils/sanitize');
const { formatMessageRow } = require('../routes/rooms');

/**
 * Khởi tạo WebSocket Server gắn trên HTTP Server tại đường dẫn /ws
 */
function createWsServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Map quản lý danh sách kết nối theo từng phòng: roomId -> Set<WebSocket>
  const roomMembers = new Map();
  let connectionSeq = 0;

  function nextConnectionId() {
    connectionSeq += 1;
    return `c-${(0x7a0 + connectionSeq).toString(16)}`;
  }

  function sendFrame(ws, type, payload) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
    }
  }

  function sendError(ws, code, message, clientMessageId = null) {
    const payload = { code, message };
    if (clientMessageId) payload.clientMessageId = clientMessageId;
    sendFrame(ws, 'error', payload);
  }

  function removeWsFromRoom(ws, roomId) {
    const set = roomMembers.get(roomId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        roomMembers.delete(roomId);
      }
    }
    ws.meta.joinedRooms.delete(roomId);
  }

  function removeWsFromAllRooms(ws) {
    for (const roomId of [...ws.meta.joinedRooms]) {
      removeWsFromRoom(ws, roomId);
    }
  }

  async function findMessageByClientMessageId(dbClient, clientMessageId) {
    const res = await dbClient.query(
      `SELECT m.id, m.room_id, m.client_message_id, m.display_name, m.content,
              m.format, m.version, m.image_id, m.created_at,
              i.storage_key, i.mime_type, i.width, i.height
       FROM messages m
       LEFT JOIN images i ON m.image_id = i.id
       WHERE m.client_message_id = $1`,
      [clientMessageId]
    );
    return res.rowCount > 0 ? formatMessageRow(res.rows[0]) : null;
  }

  // Xử lý sự kiện room:join
  async function handleRoomJoin(ws, payload) {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
    const displayName =
      typeof payload?.displayName === 'string' && payload.displayName.trim()
        ? payload.displayName.trim().slice(0, 80)
        : ws.meta.displayName || 'Ẩn danh';

    if (!roomId) {
      return sendError(ws, 'ROOM_NOT_FOUND', 'Thiếu mã phòng roomId.');
    }

    const roomRes = await pool.query('SELECT id FROM rooms WHERE id = $1', [roomId]);
    if (roomRes.rowCount === 0) {
      return sendError(ws, 'ROOM_NOT_FOUND', `Phòng "${roomId}" không tồn tại.`);
    }

    // Tự động rời các phòng cũ để đảm bảo 1 tab chỉ nhận frame của đúng phòng đang mở
    for (const oldRoomId of [...ws.meta.joinedRooms]) {
      if (oldRoomId !== roomId) {
        removeWsFromRoom(ws, oldRoomId);
      }
    }

    if (!roomMembers.has(roomId)) {
      roomMembers.set(roomId, new Set());
    }
    roomMembers.get(roomId).add(ws);
    ws.meta.joinedRooms.add(roomId);
    ws.meta.displayName = displayName;

    console.log(`[WS] ${ws.meta.connectionId} (${displayName}) joined room "${roomId}"`);
    sendFrame(ws, 'room:joined', {
      connectionId: ws.meta.connectionId,
      roomId,
      displayName,
    });
  }

  // Xử lý sự kiện room:leave
  function handleRoomLeave(ws, payload) {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
    if (!roomId) return;

    removeWsFromRoom(ws, roomId);
    console.log(`[WS] ${ws.meta.connectionId} left room "${roomId}"`);
    sendFrame(ws, 'room:left', {
      connectionId: ws.meta.connectionId,
      roomId,
    });
  }

  // Xử lý sự kiện message:send (Kiểm tra membership -> Chống trùng -> Sanitize -> Lưu DB -> Phát)
  async function handleMessageSend(ws, payload) {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
    const clientMessageId =
      typeof payload?.clientMessageId === 'string' ? payload.clientMessageId.trim().slice(0, 128) : '';
    const displayName =
      typeof payload?.displayName === 'string' && payload.displayName.trim()
        ? payload.displayName.trim().slice(0, 80)
        : ws.meta.displayName || 'Ẩn danh';
    const rawContent = typeof payload?.content === 'string' ? payload.content : '';
    const format = payload?.format || 'html';
    const version = payload?.version !== undefined ? Number(payload.version) : 1;
    const imageId =
      typeof payload?.imageId === 'string' && payload.imageId.trim() ? payload.imageId.trim() : null;

    if (!clientMessageId) {
      return sendError(ws, 'INVALID_FRAME', 'Thiếu clientMessageId để chống trùng tin nhắn.');
    }

    if (!roomId) {
      return sendError(ws, 'ROOM_NOT_FOUND', 'Thiếu roomId.', clientMessageId);
    }

    // 1. Kiểm tra phòng tồn tại
    const roomCheck = await pool.query('SELECT id FROM rooms WHERE id = $1', [roomId]);
    if (roomCheck.rowCount === 0) {
      return sendError(ws, 'ROOM_NOT_FOUND', `Phòng "${roomId}" không tồn tại.`, clientMessageId);
    }

    // 2. Kiểm tra kết nối hiện tại đã join vào phòng đích hay chưa (chống sửa frame bắn sang phòng khác)
    const membersInRoom = roomMembers.get(roomId);
    if (!ws.meta.joinedRooms.has(roomId) || !membersInRoom || !membersInRoom.has(ws)) {
      console.warn(
        `[WS-SECURITY] ${ws.meta.connectionId} cố gửi tin vào "${roomId}" khi chưa join -> BỊ CHẶN`
      );
      return sendError(
        ws,
        'ROOM_NOT_JOINED',
        `Kết nối ${ws.meta.connectionId} chưa tham gia phòng "${roomId}".`,
        clientMessageId
      );
    }

    // 3. Kiểm tra chống trùng (Idempotency) theo clientMessageId trước khi xử lý
    const existingBeforeTx = await findMessageByClientMessageId(pool, clientMessageId);
    if (existingBeforeTx) {
      console.log(
        `[WS-DEDUP] Trùng clientMessageId="${clientMessageId}" -> Trả lại message #${existingBeforeTx.id}, không ghi thêm.`
      );
      return sendFrame(ws, 'message:ack', {
        clientMessageId,
        message: existingBeforeTx,
      });
    }

    // 4. Validate & Sanitize HTML theo allowlist của Server
    const validation = validateAndSanitizeMessage({
      content: rawContent,
      format,
      version,
      hasImage: Boolean(imageId),
    });

    if (!validation.ok) {
      return sendError(ws, validation.code, validation.message, clientMessageId);
    }

    // 5. Mở DB Transaction: Kiểm tra ảnh unattached -> Ghi bảng messages -> Đổi ảnh sang attached -> COMMIT
    const dbClient = await pool.connect();
    let savedMessage = null;
    try {
      await dbClient.query('BEGIN');

      // Kiểm tra lại trong transaction phòng trường hợp 2 frame đến cùng mili-giây
      const existingInTx = await findMessageByClientMessageId(dbClient, clientMessageId);
      if (existingInTx) {
        await dbClient.query('ROLLBACK');
        return sendFrame(ws, 'message:ack', {
          clientMessageId,
          message: existingInTx,
        });
      }

      let imageRow = null;
      if (imageId) {
        const imgRes = await dbClient.query(
          `SELECT id, storage_key, mime_type, width, height, status
           FROM images
           WHERE id = $1
           FOR UPDATE`,
          [imageId]
        );

        if (imgRes.rowCount === 0) {
          await dbClient.query('ROLLBACK');
          return sendError(ws, 'INVALID_IMAGE', 'Ảnh đính kèm không tồn tại.', clientMessageId);
        }

        if (imgRes.rows[0].status !== 'unattached') {
          await dbClient.query('ROLLBACK');
          return sendError(
            ws,
            'INVALID_IMAGE',
            'Ảnh đính kèm này đã được gắn với một tin nhắn khác.',
            clientMessageId
          );
        }

        imageRow = imgRes.rows[0];
      }

      const insertMsgRes = await dbClient.query(
        `INSERT INTO messages (room_id, client_message_id, display_name, content, format, version, image_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, room_id, client_message_id, display_name, content, format, version, image_id, created_at`,
        [
          roomId,
          clientMessageId,
          displayName,
          validation.sanitizedHtml,
          validation.format,
          validation.version,
          imageId,
        ]
      );

      if (imageId) {
        await dbClient.query(`UPDATE images SET status = 'attached' WHERE id = $1`, [imageId]);
      }

      await dbClient.query('COMMIT');

      const msgRow = insertMsgRes.rows[0];
      savedMessage = formatMessageRow({
        ...msgRow,
        storage_key: imageRow ? imageRow.storage_key : null,
        mime_type: imageRow ? imageRow.mime_type : null,
        width: imageRow ? imageRow.width : null,
        height: imageRow ? imageRow.height : null,
      });
    } catch (txErr) {
      await dbClient.query('ROLLBACK').catch(() => {});

      // Nếu đụng UNIQUE constraint trên client_message_id (mã lỗi 23505 của PostgreSQL)
      if (txErr.code === '23505' && txErr.constraint === 'messages_client_message_id_key') {
        const existingAfterRace = await findMessageByClientMessageId(pool, clientMessageId);
        if (existingAfterRace) {
          return sendFrame(ws, 'message:ack', {
            clientMessageId,
            message: existingAfterRace,
          });
        }
      }

      console.error('[WS message:send] DB Error:', txErr);
      return sendError(
        ws,
        'SAVE_FAILED',
        'Lỗi ghi cơ sở dữ liệu, tin nhắn chưa được lưu.',
        clientMessageId
      );
    } finally {
      dbClient.release();
    }

    // 6. CHỈ SAU KHI COMMIT DB THÀNH CÔNG MỚI GỬI ACK VÀ PHÁT MESSAGE:NEW TRONG PHÒNG
    sendFrame(ws, 'message:ack', {
      clientMessageId,
      message: savedMessage,
    });

    const currentRecipients = roomMembers.get(roomId);
    if (currentRecipients) {
      for (const memberWs of currentRecipients) {
        sendFrame(memberWs, 'message:new', {
          message: savedMessage,
        });
      }
    }

    console.log(
      `[WS] Saved message #${savedMessage.id} in "${roomId}" -> broadcasted to ${
        currentRecipients ? currentRecipients.size : 0
      } connection(s)`
    );
  }

  wss.on('connection', (ws) => {
    const connectionId = nextConnectionId();
    ws.meta = {
      connectionId,
      displayName: 'Ẩn danh',
      joinedRooms: new Set(),
      isAlive: true,
    };

    console.log(`[WS] New connection opened: ${connectionId}`);

    ws.on('pong', () => {
      ws.meta.isAlive = true;
    });

    ws.on('message', async (rawData) => {
      let frame;
      try {
        frame = JSON.parse(rawData.toString('utf8'));
      } catch (e) {
        return sendError(ws, 'INVALID_FRAME', 'Frame WebSocket phải là chuỗi JSON hợp lệ.');
      }

      if (!frame || typeof frame.type !== 'string') {
        return sendError(ws, 'INVALID_FRAME', 'Frame WebSocket thiếu trường "type".');
      }

      try {
        if (frame.type === 'room:join') {
          await handleRoomJoin(ws, frame.payload);
        } else if (frame.type === 'room:leave') {
          handleRoomLeave(ws, frame.payload);
        } else if (frame.type === 'message:send') {
          await handleMessageSend(ws, frame.payload);
        } else {
          sendError(ws, 'INVALID_FRAME', `Loại sự kiện "${frame.type}" không được hỗ trợ.`);
        }
      } catch (err) {
        console.error(`[WS] Unhandled error on ${frame.type}:`, err);
        sendError(ws, 'INTERNAL_ERROR', 'Lỗi xử lý sự kiện trên máy chủ.');
      }
    });

    ws.on('close', () => {
      removeWsFromAllRooms(ws);
      console.log(`[WS] Connection closed: ${connectionId} (cleared room memberships)`);
    });

    ws.on('error', (err) => {
      console.error(`[WS] Socket error on ${connectionId}:`, err.message);
      removeWsFromAllRooms(ws);
    });
  });

  // Ping định kỳ mỗi 30 giây để phát hiện kết nối đứt mạng đột ngột
  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.meta && ws.meta.isAlive === false) {
        removeWsFromAllRooms(ws);
        return ws.terminate();
      }
      if (ws.meta) ws.meta.isAlive = false;
      ws.ping();
    });
  }, 30000);
  heartbeatInterval.unref();

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  function getRoomStats() {
    const stats = {};
    for (const [roomId, set] of roomMembers.entries()) {
      stats[roomId] = [...set].map((client) => ({
        connectionId: client.meta?.connectionId,
        displayName: client.meta?.displayName,
      }));
    }
    return stats;
  }

  return { wss, roomMembers, getRoomStats };
}

module.exports = { createWsServer };
