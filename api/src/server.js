const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const http = require('http');
const os = require('os');
const express = require('express');
const cors = require('cors');
const { router: roomsRouter } = require('./routes/rooms');
const { router: imagesRouter, UPLOADS_DIR } = require('./routes/images');
const { createWsServer } = require('./ws/wsServer');

const PORT = parseInt(process.env.PORT || '4000', 10);
const HOST = process.env.HOST || '0.0.0.0';

// Danh sách Origin cố định + Cho phép động các máy trong cùng mạng LAN nội bộ (RFC 1918)
const allowedOrigins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);
const allowPrivateLan = (process.env.CORS_ALLOW_PRIVATE_LAN || 'true').toLowerCase() === 'true';
const PRIVATE_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|26\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

function isOriginAllowed(origin) {
  if (!origin) return true; // Cho phép Postman, curl, server-to-server
  if (allowedOrigins.has(origin)) return true;
  if (allowPrivateLan && PRIVATE_LAN_ORIGIN_REGEX.test(origin)) return true;
  return false;
}

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin "${origin}" bị chặn bởi chính sách CORS.`));
    },
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
);

app.use(express.json({ limit: '64kb' }));

// Phục vụ file ảnh tĩnh tại /uploads với header chống MIME-sniffing
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  },
  express.static(UPLOADS_DIR)
);

app.use('/api/rooms', roomsRouter);
app.use('/api/images', imagesRouter);

const server = http.createServer(app);
const { wss, getRoomStats } = createWsServer(server);

// Endpoint kiểm tra trạng thái server & danh sách connection theo từng room
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    activeRooms: getRoomStats(),
  });
});

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    const lanIps = getLanAddresses();
    console.log('==============================================================');
    console.log(`🚀 Realtime Chat Server đang chạy tại cổng ${PORT}`);
    console.log(`   - Máy hiện tại (Local): http://localhost:${PORT}`);
    console.log(`   - WebSocket (Local)   : ws://localhost:${PORT}/ws`);
    if (lanIps.length > 0) {
      lanIps.forEach((ip) => {
        console.log(`   👉 Máy Frontend (LAN)  : http://${ip}:${PORT}`);
        console.log(`   👉 WebSocket (LAN)    : ws://${ip}:${PORT}/ws`);
      });
    }
    console.log('==============================================================');
  });
}

module.exports = { app, server, wss, getRoomStats };
