// Cơ sở dữ liệu SQLite dùng module có sẵn của Node (node:sqlite) — không cần cài thêm gì.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'app.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invitations (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slug       TEXT NOT NULL UNIQUE,
    data       TEXT NOT NULL,
    published  INTEGER NOT NULL DEFAULT 0,
    views      INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_inv_user ON invitations(user_id);

  CREATE TABLE IF NOT EXISTS rsvps (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    invitation_id INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    phone         TEXT NOT NULL DEFAULT '',
    attending     INTEGER NOT NULL,
    guests        INTEGER NOT NULL DEFAULT 1,
    side          TEXT NOT NULL DEFAULT '',
    note          TEXT NOT NULL DEFAULT '',
    created_at    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_rsvp_inv ON rsvps(invitation_id);

  CREATE TABLE IF NOT EXISTS wishes (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    invitation_id INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    message       TEXT NOT NULL,
    hidden        INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_wish_inv ON wishes(invitation_id);

  CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    used_at    INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reset_user ON password_resets(user_id);

  CREATE TABLE IF NOT EXISTS uploads (
    name       TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    size       INTEGER NOT NULL,
    type       TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_upload_user ON uploads(user_id);

  -- Danh sách khách mời: mỗi khách có một mã riêng gắn vào link thiệp để biết ai đã mở
  CREATE TABLE IF NOT EXISTS guests (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    invitation_id   INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    code            TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL,
    group_name      TEXT NOT NULL DEFAULT '',
    side            TEXT NOT NULL DEFAULT '',
    expected        INTEGER NOT NULL DEFAULT 1,
    phone           TEXT NOT NULL DEFAULT '',
    note            TEXT NOT NULL DEFAULT '',
    open_count      INTEGER NOT NULL DEFAULT 0,
    first_opened_at INTEGER,
    last_opened_at  INTEGER,
    created_at      INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_guest_inv ON guests(invitation_id);

  -- Đối tác giới thiệu khách (studio ảnh cưới, wedding planner…) – hưởng hoa hồng trên đơn đã thanh toán
  CREATE TABLE IF NOT EXISTS partners (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT NOT NULL,
    code           TEXT NOT NULL UNIQUE,
    contact        TEXT NOT NULL DEFAULT '',
    commission_pct INTEGER NOT NULL DEFAULT 20,
    discount_pct   INTEGER NOT NULL DEFAULT 0,
    token          TEXT NOT NULL UNIQUE,
    active         INTEGER NOT NULL DEFAULT 1,
    paid_out       INTEGER NOT NULL DEFAULT 0,
    created_at     INTEGER NOT NULL
  );

  -- Đơn nâng cấp gói Cao cấp cho một thiệp. Giữ lại cả khi người dùng xoá tài khoản (sổ sách).
  CREATE TABLE IF NOT EXISTS orders (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    code          INTEGER NOT NULL UNIQUE,
    user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    invitation_id INTEGER REFERENCES invitations(id) ON DELETE SET NULL,
    plan          TEXT NOT NULL DEFAULT 'premium',
    list_price    INTEGER NOT NULL,
    discount      INTEGER NOT NULL DEFAULT 0,
    amount        INTEGER NOT NULL,
    partner_id    INTEGER REFERENCES partners(id) ON DELETE SET NULL,
    commission    INTEGER NOT NULL DEFAULT 0,
    provider      TEXT NOT NULL,
    provider_ref  TEXT NOT NULL DEFAULT '',
    checkout_url  TEXT NOT NULL DEFAULT '',
    status        TEXT NOT NULL DEFAULT 'pending',
    note          TEXT NOT NULL DEFAULT '',
    created_at    INTEGER NOT NULL,
    paid_at       INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_order_user ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_order_inv ON orders(invitation_id);

  -- Album ảnh khách mời chụp trong ngày cưới và tải lên chung
  CREATE TABLE IF NOT EXISTS album_photos (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    invitation_id INTEGER NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    name          TEXT NOT NULL UNIQUE,
    uploader      TEXT NOT NULL DEFAULT '',
    size          INTEGER NOT NULL,
    hidden        INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_album_inv ON album_photos(invitation_id);

  -- Sơ đồ xếp bàn tiệc (JSON: danh sách bàn và khách ngồi mỗi bàn)
  CREATE TABLE IF NOT EXISTS seating (
    invitation_id INTEGER PRIMARY KEY REFERENCES invitations(id) ON DELETE CASCADE,
    data          TEXT NOT NULL,
    updated_at    INTEGER NOT NULL
  );
`);

// Nâng cấp CSDL cũ: thêm cột mới nếu chưa có
function addColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn('users', 'role', "TEXT NOT NULL DEFAULT 'user'");
addColumn('users', 'disabled', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'terms_accepted_at', 'INTEGER');
addColumn('invitations', 'blocked', 'INTEGER NOT NULL DEFAULT 0');
addColumn('invitations', 'blocked_reason', "TEXT NOT NULL DEFAULT ''");
addColumn('rsvps', 'guest_id', 'INTEGER REFERENCES guests(id) ON DELETE SET NULL');
addColumn('users', 'google_sub', 'TEXT');
addColumn('invitations', 'plan', "TEXT NOT NULL DEFAULT 'free'");
addColumn('invitations', 'premium_at', 'INTEGER');
addColumn('users', 'referred_by', 'INTEGER REFERENCES partners(id) ON DELETE SET NULL');
addColumn('guests', 'lang', "TEXT NOT NULL DEFAULT ''");
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_rsvp_guest ON rsvps(guest_id);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_user_google ON users(google_sub) WHERE google_sub IS NOT NULL;
`);

export const q = {
  // người dùng & phiên đăng nhập
  userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  insertUser: db.prepare('INSERT INTO users (email, name, password_hash, created_at, terms_accepted_at) VALUES (?, ?, ?, ?, ?)'),
  setPassword: db.prepare('UPDATE users SET password_hash = ? WHERE id = ?'),
  setRole: db.prepare('UPDATE users SET role = ? WHERE id = ?'),
  setDisabled: db.prepare('UPDATE users SET disabled = ? WHERE id = ?'),
  deleteUser: db.prepare('DELETE FROM users WHERE id = ?'),
  insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)'),
  userByGoogle: db.prepare('SELECT * FROM users WHERE google_sub = ?'),
  setGoogleSub: db.prepare('UPDATE users SET google_sub = ? WHERE id = ?'),
  setReferrer: db.prepare('UPDATE users SET referred_by = ? WHERE id = ? AND referred_by IS NULL'),
  sessionUser: db.prepare(`SELECT u.id, u.email, u.name, u.role, (u.password_hash != '') AS hasPassword, (u.google_sub IS NOT NULL) AS google
                           FROM sessions s JOIN users u ON u.id = s.user_id
                           WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0`),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  deleteUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  deleteOtherSessions: db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),

  // đặt lại mật khẩu
  insertReset: db.prepare('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'),
  resetByHash: db.prepare('SELECT * FROM password_resets WHERE token_hash = ?'),
  useReset: db.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL'),
  invalidateResets: db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL'),
  recentResets: db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ? AND created_at > ?'),
  purgeResets: db.prepare('DELETE FROM password_resets WHERE expires_at <= ?'),

  // thiệp cưới
  listInvitations: db.prepare(`
    SELECT i.*,
      (SELECT COUNT(*) FROM rsvps r WHERE r.invitation_id = i.id) AS rsvp_count,
      (SELECT COALESCE(SUM(r.guests), 0) FROM rsvps r WHERE r.invitation_id = i.id AND r.attending = 1) AS guest_count,
      (SELECT COUNT(*) FROM wishes w WHERE w.invitation_id = i.id) AS wish_count
    FROM invitations i WHERE i.user_id = ? ORDER BY i.updated_at DESC`),
  invitationById: db.prepare('SELECT * FROM invitations WHERE id = ?'),
  invitationBySlug: db.prepare(`SELECT i.*, u.disabled AS owner_disabled FROM invitations i
                                JOIN users u ON u.id = i.user_id WHERE i.slug = ?`),
  invitationsOfUser: db.prepare('SELECT id, data FROM invitations WHERE user_id = ?'),
  slugTaken: db.prepare('SELECT 1 FROM invitations WHERE slug = ? AND id != ?'),
  insertInvitation: db.prepare(`INSERT INTO invitations (user_id, slug, data, published, created_at, updated_at)
                                VALUES (?, ?, ?, 0, ?, ?)`),
  updateInvitation: db.prepare('UPDATE invitations SET slug = ?, data = ?, published = ?, updated_at = ? WHERE id = ?'),
  setBlocked: db.prepare('UPDATE invitations SET blocked = ?, blocked_reason = ? WHERE id = ?'),
  deleteInvitation: db.prepare('DELETE FROM invitations WHERE id = ?'),
  addView: db.prepare('UPDATE invitations SET views = views + 1 WHERE id = ?'),
  setPlan: db.prepare('UPDATE invitations SET plan = ?, premium_at = ? WHERE id = ?'),

  // phản hồi tham dự
  insertRsvp: db.prepare(`INSERT INTO rsvps (invitation_id, name, phone, attending, guests, side, note, created_at, guest_id)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  rsvpOfGuest: db.prepare('SELECT id, attending, guests, note FROM rsvps WHERE guest_id = ? ORDER BY created_at DESC LIMIT 1'),
  updateRsvp: db.prepare('UPDATE rsvps SET name = ?, phone = ?, attending = ?, guests = ?, side = ?, note = ?, created_at = ? WHERE id = ?'),
  listRsvps: db.prepare('SELECT * FROM rsvps WHERE invitation_id = ? ORDER BY created_at DESC'),
  deleteRsvp: db.prepare('DELETE FROM rsvps WHERE id = ? AND invitation_id = ?'),

  // lời chúc
  insertWish: db.prepare('INSERT INTO wishes (invitation_id, name, message, hidden, created_at) VALUES (?, ?, ?, ?, ?)'),
  listWishes: db.prepare('SELECT * FROM wishes WHERE invitation_id = ? ORDER BY created_at DESC'),
  listPublicWishes: db.prepare(`SELECT id, name, message, created_at FROM wishes
                                WHERE invitation_id = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 200`),
  setWishHidden: db.prepare('UPDATE wishes SET hidden = ? WHERE id = ? AND invitation_id = ?'),
  deleteWish: db.prepare('DELETE FROM wishes WHERE id = ? AND invitation_id = ?'),

  // danh sách khách mời
  listGuests: db.prepare(`
    SELECT g.*, r.attending, r.guests AS rsvp_guests, r.created_at AS rsvp_at, r.note AS rsvp_note
    FROM guests g
    LEFT JOIN rsvps r ON r.id = (SELECT id FROM rsvps WHERE guest_id = g.id ORDER BY created_at DESC LIMIT 1)
    WHERE g.invitation_id = ? ORDER BY g.id`),
  guestById: db.prepare('SELECT * FROM guests WHERE id = ? AND invitation_id = ?'),
  guestByCode: db.prepare('SELECT * FROM guests WHERE code = ? AND invitation_id = ?'),
  countGuests: db.prepare('SELECT COUNT(*) AS n FROM guests WHERE invitation_id = ?'),
  insertGuest: db.prepare(`INSERT INTO guests (invitation_id, code, name, group_name, side, expected, phone, note, created_at, lang)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  updateGuest: db.prepare('UPDATE guests SET name = ?, group_name = ?, side = ?, expected = ?, phone = ?, note = ?, lang = ? WHERE id = ? AND invitation_id = ?'),
  deleteGuest: db.prepare('DELETE FROM guests WHERE id = ? AND invitation_id = ?'),
  deleteAllGuests: db.prepare('DELETE FROM guests WHERE invitation_id = ?'),
  markGuestOpened: db.prepare(`UPDATE guests SET open_count = open_count + 1,
                               first_opened_at = COALESCE(first_opened_at, ?), last_opened_at = ? WHERE id = ?`),
  codeTaken: db.prepare('SELECT 1 FROM guests WHERE code = ?'),

  // tệp tải lên
  insertUpload: db.prepare('INSERT INTO uploads (name, user_id, size, type, created_at) VALUES (?, ?, ?, ?, ?)'),
  // ảnh khách mời tải lên album chung không tính vào dung lượng của chủ thiệp
  userStorage: db.prepare('SELECT COALESCE(SUM(size), 0) AS bytes FROM uploads WHERE user_id = ? AND name NOT IN (SELECT name FROM album_photos)'),
  uploadsOfUser: db.prepare('SELECT name FROM uploads WHERE user_id = ?'),
  deleteUpload: db.prepare('DELETE FROM uploads WHERE name = ?'),

  // đối tác & đơn hàng
  partnerByCode: db.prepare('SELECT * FROM partners WHERE code = ?'),
  partnerById: db.prepare('SELECT * FROM partners WHERE id = ?'),
  partnerByToken: db.prepare('SELECT * FROM partners WHERE token = ?'),
  insertOrder: db.prepare(`INSERT INTO orders (code, user_id, invitation_id, plan, list_price, discount, amount, partner_id, commission, provider, created_at)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  orderById: db.prepare('SELECT * FROM orders WHERE id = ?'),
  orderByCode: db.prepare('SELECT * FROM orders WHERE code = ?'),
  orderCodeTaken: db.prepare('SELECT 1 FROM orders WHERE code = ?'),
  pendingOrderOf: db.prepare(`SELECT * FROM orders WHERE invitation_id = ? AND user_id = ? AND status = 'pending' AND created_at > ?
                              ORDER BY id DESC LIMIT 1`),
  setOrderCheckout: db.prepare('UPDATE orders SET checkout_url = ?, provider_ref = ? WHERE id = ?'),
  setOrderPaid: db.prepare("UPDATE orders SET status = 'paid', paid_at = ?, provider_ref = CASE WHEN ? != '' THEN ? ELSE provider_ref END WHERE id = ? AND status != 'paid'"),
  setOrderStatus: db.prepare("UPDATE orders SET status = ?, note = ? WHERE id = ? AND status = 'pending'"),
  expireOrders: db.prepare("UPDATE orders SET status = 'expired' WHERE status = 'pending' AND created_at < ?"),

  // album ảnh khách mời
  insertAlbumPhoto: db.prepare('INSERT INTO album_photos (invitation_id, name, uploader, size, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
  listAlbum: db.prepare('SELECT * FROM album_photos WHERE invitation_id = ? ORDER BY id DESC'),
  listPublicAlbum: db.prepare('SELECT id, name, uploader, created_at FROM album_photos WHERE invitation_id = ? AND hidden = 0 ORDER BY id DESC LIMIT 1000'),
  countAlbum: db.prepare('SELECT COUNT(*) AS n FROM album_photos WHERE invitation_id = ?'),
  albumPhoto: db.prepare('SELECT * FROM album_photos WHERE id = ? AND invitation_id = ?'),
  setAlbumHidden: db.prepare('UPDATE album_photos SET hidden = ? WHERE id = ? AND invitation_id = ?'),
  deleteAlbumPhoto: db.prepare('DELETE FROM album_photos WHERE id = ?'),
  albumNamesOf: db.prepare('SELECT name FROM album_photos WHERE invitation_id = ?'),

  // xếp bàn
  seatingOf: db.prepare('SELECT data FROM seating WHERE invitation_id = ?'),
  saveSeating: db.prepare(`INSERT INTO seating (invitation_id, data, updated_at) VALUES (?, ?, ?)
                           ON CONFLICT(invitation_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`),
};
