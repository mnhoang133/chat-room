const { pool } = require('./pool');

const SCHEMA_SQL = `
-- 1. Bảng rooms: Danh sách phòng chat tạo sẵn bằng seed
CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Bảng images: Metadata của ảnh đính kèm (tách biệt với bytes file trong uploads/)
CREATE TABLE IF NOT EXISTS images (
  id VARCHAR(64) PRIMARY KEY,
  storage_key VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(64) NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'unattached' CHECK (status IN ('unattached', 'attached')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Bảng messages: Tin nhắn của từng phòng
CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  room_id VARCHAR(64) NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  client_message_id VARCHAR(128) NOT NULL UNIQUE,
  display_name VARCHAR(80) NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  format VARCHAR(32) NOT NULL DEFAULT 'html',
  version INTEGER NOT NULL DEFAULT 1,
  image_id VARCHAR(64) UNIQUE REFERENCES images(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index tối ưu truy vấn lịch sử & đồng bộ bù sau reconnect (?after=lastId)
CREATE INDEX IF NOT EXISTS idx_messages_room_id_id ON messages(room_id, id ASC);
CREATE INDEX IF NOT EXISTS idx_images_status_created_at ON images(status, created_at);
`;

const SEED_ROOMS = [
  { id: 'chung', name: '# Chung' },
  { id: 'web', name: '# Web' },
];

async function initDb() {
  const client = await pool.connect();
  try {
    console.log('=== [Bước 1] Đang khởi tạo Schema trên Supabase PostgreSQL... ===');
    await client.query('BEGIN');
    await client.query(SCHEMA_SQL);

    for (const room of SEED_ROOMS) {
      await client.query(
        `INSERT INTO rooms (id, name)
         VALUES ($1, $2)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
        [room.id, room.name]
      );
    }

    await client.query('COMMIT');
    console.log('[OK] Tạo bảng (rooms, images, messages) & Seed thành công!');

    const roomsRes = await client.query('SELECT id, name, created_at FROM rooms ORDER BY id ASC');
    console.log('\n--- Danh sách phòng trong bảng [rooms] trên Supabase ---');
    console.table(roomsRes.rows);

    const constraintsRes = await client.query(`
      SELECT tc.table_name, tc.constraint_name, tc.constraint_type
      FROM information_schema.table_constraints tc
      WHERE tc.table_schema = 'public'
        AND tc.table_name IN ('rooms', 'images', 'messages')
      ORDER BY tc.table_name, tc.constraint_type;
    `);
    console.log('--- Các ràng buộc toàn vẹn (Constraints) trên Supabase ---');
    console.table(constraintsRes.rows);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[LỖI KHỞI TẠO DB]:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  initDb();
}

module.exports = { initDb };
