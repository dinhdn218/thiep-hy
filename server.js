// Máy chủ website tạo thiệp cưới online.
// Chạy: npm start  →  http://localhost:3000   (cấu hình trong tệp .env, xem .env.example)
import express from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { db, q } from './db.js';
import * as storage from './lib/storage.js';
import { sendMail, mailConfigured, resetPasswordEmail } from './lib/mailer.js';
import { guard, captchaSiteKey } from './lib/captcha.js';
import { scheduleBackups } from './lib/backup.js';
import { hashPassword, verifyPassword, deleteInvitationFully, deleteUserFully } from './lib/accounts.js';
import { adminRouter } from './lib/admin.js';
import { notifyOwner } from './lib/notify.js';
import * as google from './lib/google.js';
import { Plans } from './lib/renderer-node.js';
import { billingRoutes, referralCookie, attachReferrer, paymentMethod, premiumPrice, scheduleOrderCleanup } from './lib/billing.js';
import { albumRoutes } from './lib/album.js';
import { seatingRoutes, tableOfGuest } from './lib/seating.js';
import { siteRoutes, ogImageFor, originOf } from './lib/site.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SITE_NAME = process.env.SITE_NAME || 'Thiệp Hỷ';
const VIEWS_DIR = path.join(__dirname, 'views');
const PUBLIC_DIR = path.join(__dirname, 'public');

const SESSION_DAYS = 30;
const RESET_MINUTES = 60;
const MAX_DATA_BYTES = 300 * 1024;
const QUOTA_BYTES = (Number(process.env.UPLOAD_QUOTA_MB) || 300) * 1024 * 1024;

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(compression()); // nén gzip HTML / CSS / JS / JSON
app.use(express.static(PUBLIC_DIR, { index: false, maxAge: IS_PROD ? '1d' : 0 }));
// Thư viện vẽ mã QR (qrcode-generator, giấy phép MIT) dùng chung cho trình duyệt
const QR_LIB = createRequire(import.meta.url).resolve('qrcode-generator');
app.get('/vendor/qrcode.js', (req, res) => res.sendFile(QR_LIB, { maxAge: IS_PROD ? '7d' : 0 }));
// ảnh cưới của khách hàng: không cho lên Google Hình ảnh
app.get('/uploads/:name', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex');
  storage.serve(req.params.name, req, res).catch(next);
});

const json = express.json({ limit: '400kb' });

// ---------------------------------------------------------------- tiện ích
const now = () => Date.now();
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const str = (v, max) => String(v ?? '').trim().slice(0, max);

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* bỏ qua cookie lỗi */ }
  }
  return out;
}

export function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Địa chỉ website dùng trong email. Khi chạy thật bắt buộc đặt BASE_URL
// (không tin header Host do trình duyệt gửi để tránh bị giả mạo link đặt lại mật khẩu).
function siteOrigin(req) {
  if (process.env.BASE_URL) return process.env.BASE_URL.replace(/\/+$/, '');
  return IS_PROD ? null : `${req.protocol}://${req.get('host')}`;
}

// Bỏ dấu tiếng Việt để tạo đường dẫn đẹp: "Hoàng Nam" → "hoang-nam"
export function slugify(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
}
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;

function uniqueSlug(base, excludeId = 0) {
  if (!base || base.length < 3) base = 'thiep-cuoi';
  let slug = base;
  for (let n = 2; q.slugTaken.get(slug, excludeId); n++) slug = `${base}-${n}`;
  return slug;
}

function namesOf(data) {
  const g = str(data?.groom?.name, 60) || 'Chú rể';
  const b = str(data?.bride?.name, 60) || 'Cô dâu';
  return data?.order === 'bride' ? [b, g] : [g, b];
}

function parseData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const text = JSON.stringify(raw);
  if (Buffer.byteLength(text) > MAX_DATA_BYTES) return null;
  return text;
}

const isLive = (inv) => !!inv.published && !inv.blocked && !inv.owner_disabled;

// Giới hạn số yêu cầu theo IP (đơn giản, lưu trong bộ nhớ)
function rateLimit({ windowMs, max, message = 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' }) {
  const hits = new Map();
  setInterval(() => {
    const t = now();
    for (const [k, v] of hits) if (v.reset < t) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const t = now();
    let h = hits.get(req.ip);
    if (!h || h.reset < t) { h = { count: 0, reset: t + windowMs }; hits.set(req.ip, h); }
    if (++h.count > max) return res.status(429).json({ error: message });
    next();
  };
}
const authLimiter = rateLimit({ windowMs: 15 * 60e3, max: 30 });
const publicLimiter = rateLimit({ windowMs: 10 * 60e3, max: 20 });
const uploadLimiter = rateLimit({ windowMs: 10 * 60e3, max: 120 });
const openLimiter = rateLimit({ windowMs: 10 * 60e3, max: 60 });
const payLimiter = rateLimit({ windowMs: 10 * 60e3, max: 20 });
const albumLimiter = rateLimit({ windowMs: 10 * 60e3, max: 80, message: 'Bạn tải ảnh quá nhanh, vui lòng thử lại sau ít phút.' });

// ---------------------------------------------------------------- phiên đăng nhập
function setSessionCookie(res, token, maxAgeSec) {
  res.append('Set-Cookie',
    `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${IS_PROD ? '; Secure' : ''}`);
}
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  q.insertSession.run(sha256(token), userId, now() + SESSION_DAYS * 864e5);
  setSessionCookie(res, token, SESSION_DAYS * 86400);
}

app.use((req, res, next) => {
  const sid = parseCookies(req.headers.cookie).sid;
  if (sid) {
    const hash = sha256(sid);
    const user = q.sessionUser.get(hash, now());
    if (user) { req.user = user; req.sessionHash = hash; }
  }
  next();
});
setInterval(() => { q.purgeSessions.run(now()); q.purgeResets.run(now()); }, 6 * 3600e3).unref();
app.use(referralCookie({ secure: IS_PROD })); // link giới thiệu của đối tác: /?ref=MÃ

const requireApi = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Vui lòng đăng nhập.' });
const requirePage = (req, res, next) =>
  req.user ? next() : res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
const isAdmin = (req) => req.user?.role === 'admin';
const requireAdmin = (req, res, next) => (isAdmin(req) ? next() : res.status(404).json({ error: 'Không tìm thấy.' }));

function loadOwned(req, res, next) {
  const inv = q.invitationById.get(Number(req.params.id));
  if (!inv || inv.user_id !== req.user.id) return res.status(404).json({ error: 'Không tìm thấy thiệp.' });
  req.inv = inv;
  next();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const validPassword = (pw) => typeof pw === 'string' && pw.length >= 8 && pw.length <= 200;

// ---------------------------------------------------------------- cấu hình cho trình duyệt
app.get('/api/config', (req, res) => {
  res.json({
    captchaSiteKey: captchaSiteKey(),
    mailConfigured: mailConfigured(),
    devMail: !mailConfigured() && !IS_PROD,
    siteName: SITE_NAME,
    googleLogin: google.googleConfigured(),
    premiumPrice: premiumPrice(),
    payment: paymentMethod(),
  });
});

// ---------------------------------------------------------------- đăng ký, đăng nhập, mật khẩu
app.post('/api/auth/register', authLimiter, json, guard(), async (req, res) => {
  const name = str(req.body?.name, 80);
  const email = str(req.body?.email, 160).toLowerCase();
  const password = req.body?.password;
  if (!name) return res.status(400).json({ error: 'Vui lòng nhập họ tên.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email không hợp lệ.' });
  if (!validPassword(password)) return res.status(400).json({ error: 'Mật khẩu cần ít nhất 8 ký tự.' });
  if (req.body?.acceptTerms !== true) return res.status(400).json({ error: 'Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo mật.' });
  if (q.userByEmail.get(email)) return res.status(409).json({ error: 'Email này đã được đăng ký.' });
  const { lastInsertRowid } = q.insertUser.run(email, name, await hashPassword(password), now(), now());
  attachReferrer(Number(lastInsertRowid), parseCookies(req.headers.cookie).ref);
  startSession(res, Number(lastInsertRowid));
  res.json({ user: { id: Number(lastInsertRowid), name, email, role: 'user' } });
});

app.post('/api/auth/login', authLimiter, json, async (req, res) => {
  const email = str(req.body?.email, 160).toLowerCase();
  const user = q.userByEmail.get(email);
  if (user && !user.password_hash) {
    return res.status(401).json({ error: 'Tài khoản này được tạo bằng Google – hãy bấm "Tiếp tục với Google", hoặc dùng "Quên mật khẩu?" để đặt mật khẩu.' });
  }
  if (!user || !(await verifyPassword(req.body?.password ?? '', user.password_hash))) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
  }
  if (user.disabled) return res.status(403).json({ error: 'Tài khoản của bạn đã bị khoá. Vui lòng liên hệ bộ phận hỗ trợ.' });
  startSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.post('/api/auth/logout', (req, res) => {
  if (req.sessionHash) q.deleteSession.run(req.sessionHash);
  setSessionCookie(res, '', 0);
  res.json({ ok: true });
});

app.post('/api/auth/forgot', authLimiter, json, guard(), (req, res) => {
  const email = str(req.body?.email, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email không hợp lệ.' });
  // Luôn trả cùng một kết quả để không lộ email nào đã đăng ký
  res.json({ ok: true });

  const user = q.userByEmail.get(email);
  if (!user || user.disabled) return;
  if (q.recentResets.get(user.id, now() - 3600e3).n >= 3) return; // tối đa 3 email/giờ
  const origin = siteOrigin(req);
  if (!origin) { console.error('[email] Cần đặt BASE_URL để gửi link đặt lại mật khẩu.'); return; }
  const token = crypto.randomBytes(32).toString('hex');
  q.insertReset.run(sha256(token), user.id, now() + RESET_MINUTES * 60e3, now());
  const mail = resetPasswordEmail({ name: user.name, link: `${origin}/reset-password?token=${token}`, siteName: SITE_NAME, minutes: RESET_MINUTES });
  sendMail({ to: user.email, ...mail }).catch((err) => console.error('[email] Gửi thất bại:', err.message));
});

app.post('/api/auth/reset', authLimiter, json, async (req, res) => {
  const tokenHash = sha256(String(req.body?.token || ''));
  const password = req.body?.password;
  if (!validPassword(password)) return res.status(400).json({ error: 'Mật khẩu cần ít nhất 8 ký tự.' });
  const row = q.resetByHash.get(tokenHash);
  const user = row && q.userById.get(row.user_id);
  if (!row || row.used_at || row.expires_at < now() || !user || user.disabled) {
    return res.status(400).json({ error: 'Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu link mới.' });
  }
  if (q.useReset.run(now(), tokenHash).changes !== 1) {
    return res.status(400).json({ error: 'Link này đã được sử dụng.' });
  }
  q.setPassword.run(await hashPassword(password), user.id);
  q.invalidateResets.run(now(), user.id);
  q.deleteUserSessions.run(user.id); // đăng xuất mọi thiết bị khác
  startSession(res, user.id);
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => res.json({ user: req.user || null }));

// ---------------------------------------------------------------- đăng nhập bằng Google
const safeNext = (v) => {
  const s = String(v || '');
  return /^\/(?!\/)/.test(s) && !s.includes('\\') && s.length <= 500 ? s : '/dashboard';
};
const googleCookie = (res, value, maxAge) => res.append('Set-Cookie',
  `g_oauth=${value}; HttpOnly; Path=/auth/google; SameSite=Lax; Max-Age=${maxAge}${IS_PROD ? '; Secure' : ''}`);
const googleRedirectUri = (req) => `${siteOrigin(req)}/auth/google/callback`;

app.get('/auth/google', authLimiter, (req, res) => {
  if (!google.googleConfigured() || !siteOrigin(req)) return res.redirect('/login?error=google_off');
  const { url, pending } = google.startLogin({ redirectUri: googleRedirectUri(req), next: safeNext(req.query.next) });
  googleCookie(res, google.encodePending(pending), 600);
  res.redirect(url);
});

app.get('/auth/google/callback', authLimiter, async (req, res) => {
  const pending = google.decodePending(parseCookies(req.headers.cookie).g_oauth);
  googleCookie(res, '', 0);
  const fail = (code) => res.redirect(`/login?error=google_${code}`);
  if (!google.googleConfigured() || !siteOrigin(req)) return fail('off');
  let profile;
  try {
    profile = await google.finishLogin({ query: req.query, pending, redirectUri: googleRedirectUri(req) });
  } catch (err) {
    if (err.code === 'failed') console.error('[google] Đăng nhập thất bại:', err.message);
    return fail(err.code || 'failed');
  }
  if (!profile.emailVerified) return fail('unverified');

  let user = q.userByGoogle.get(profile.sub);
  if (!user) {
    user = q.userByEmail.get(profile.email);
    if (user) {
      // đã có tài khoản cùng email (đăng ký bằng mật khẩu): liên kết với Google
      if (user.google_sub) return fail('conflict');
      q.setGoogleSub.run(profile.sub, user.id);
    } else {
      // tài khoản mới, chưa có mật khẩu; nút Google có ghi chú đồng ý Điều khoản & Chính sách
      const name = profile.name.slice(0, 80) || profile.email.split('@')[0];
      const { lastInsertRowid } = q.insertUser.run(profile.email, name, '', now(), now());
      q.setGoogleSub.run(profile.sub, Number(lastInsertRowid));
      attachReferrer(Number(lastInsertRowid), parseCookies(req.headers.cookie).ref);
      user = q.userById.get(Number(lastInsertRowid));
    }
  }
  if (user.disabled) return res.redirect('/login?error=disabled');
  startSession(res, user.id);
  res.redirect(pending.next ? safeNext(pending.next) : '/dashboard');
});

// ---------------------------------------------------------------- tài khoản
const countAdmins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND disabled = 0");

app.post('/api/account/password', requireApi, authLimiter, json, async (req, res) => {
  const user = q.userById.get(req.user.id);
  // tài khoản tạo bằng Google được đặt mật khẩu lần đầu mà không cần mật khẩu cũ
  if (user.password_hash && !(await verifyPassword(req.body?.current ?? '', user.password_hash))) {
    return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.', field: 'current' });
  }
  if (!validPassword(req.body?.password)) return res.status(400).json({ error: 'Mật khẩu mới cần ít nhất 8 ký tự.', field: 'password' });
  q.setPassword.run(await hashPassword(req.body.password), user.id);
  q.deleteOtherSessions.run(user.id, req.sessionHash);
  q.invalidateResets.run(now(), user.id);
  res.json({ ok: true });
});

app.delete('/api/account', requireApi, authLimiter, json, async (req, res) => {
  const user = q.userById.get(req.user.id);
  if (!user.password_hash) {
    if (str(req.body?.confirm, 160).toLowerCase() !== user.email) return res.status(400).json({ error: 'Email xác nhận không đúng.' });
  } else if (!(await verifyPassword(req.body?.password ?? '', user.password_hash))) {
    return res.status(400).json({ error: 'Mật khẩu không đúng.' });
  }
  if (user.role === 'admin' && countAdmins.get().n <= 1) {
    return res.status(400).json({ error: 'Bạn là quản trị viên duy nhất. Hãy cấp quyền quản trị cho người khác trước khi xoá tài khoản.' });
  }
  await deleteUserFully(user.id);
  setSessionCookie(res, '', 0);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- thiệp cưới (chủ thiệp)
function summary(row) {
  let data = {};
  try { data = JSON.parse(row.data); } catch { /* dữ liệu hỏng */ }
  const [a, b] = namesOf(data);
  return {
    id: row.id,
    slug: row.slug,
    published: !!row.published,
    blocked: !!row.blocked,
    plan: row.plan || 'free',
    views: row.views,
    title: `${a} & ${b}`,
    date: data.weddingDate || '',
    cover: data.coverPhoto || '',
    template: data.template || 'blush',
    rsvpCount: row.rsvp_count ?? 0,
    guestCount: row.guest_count ?? 0,
    wishCount: row.wish_count ?? 0,
    updatedAt: row.updated_at,
  };
}

app.get('/api/invitations', requireApi, (req, res) => {
  res.json({ invitations: q.listInvitations.all(req.user.id).map(summary) });
});

app.post('/api/invitations', requireApi, json, (req, res) => {
  const text = parseData(req.body?.data);
  if (!text) return res.status(400).json({ error: 'Dữ liệu thiệp không hợp lệ.' });
  const data = JSON.parse(text);
  const slug = uniqueSlug(slugify(namesOf(data).join(' ')));
  const t = now();
  const { lastInsertRowid } = q.insertInvitation.run(req.user.id, slug, text, t, t);
  res.json({ id: Number(lastInsertRowid), slug });
});

app.get('/api/invitations/:id', requireApi, loadOwned, (req, res) => {
  const { id, slug, published, views, blocked, blocked_reason: blockedReason, plan } = req.inv;
  res.json({ id, slug, published: !!published, views, blocked: !!blocked, blockedReason, plan: plan || 'free', data: JSON.parse(req.inv.data) });
});

app.put('/api/invitations/:id', requireApi, loadOwned, json, (req, res) => {
  const inv = req.inv;
  let { slug, data } = inv;
  let published = inv.published;

  if (req.body?.data !== undefined) {
    data = parseData(req.body.data);
    if (!data) return res.status(400).json({ error: 'Dữ liệu thiệp không hợp lệ hoặc quá lớn.' });
  }
  if (req.body?.slug !== undefined) {
    const wanted = String(req.body.slug).trim().toLowerCase();
    if (!SLUG_RE.test(wanted) || wanted.includes('--')) {
      return res.status(400).json({ error: 'Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang (3–60 ký tự).', field: 'slug' });
    }
    if (q.slugTaken.get(wanted, inv.id)) return res.status(409).json({ error: 'Đường dẫn này đã có người dùng.', field: 'slug' });
    slug = wanted;
  }
  if (req.body?.published !== undefined) {
    if (req.body.published && inv.blocked) {
      return res.status(403).json({ error: 'Thiệp đang bị quản trị viên khoá nên không thể xuất bản.' });
    }
    published = req.body.published ? 1 : 0;
  }

  q.updateInvitation.run(slug, data, published, now(), inv.id);
  res.json({ id: inv.id, slug, published: !!published });
});

app.delete('/api/invitations/:id', requireApi, loadOwned, async (req, res) => {
  await deleteInvitationFully(req.inv);
  res.json({ ok: true });
});

app.get('/api/invitations/:id/rsvps', requireApi, loadOwned, (req, res) => {
  res.json({ rsvps: q.listRsvps.all(req.inv.id) });
});
app.delete('/api/invitations/:id/rsvps/:rid', requireApi, loadOwned, (req, res) => {
  q.deleteRsvp.run(Number(req.params.rid), req.inv.id);
  res.json({ ok: true });
});

app.get('/api/invitations/:id/wishes', requireApi, loadOwned, (req, res) => {
  res.json({ wishes: q.listWishes.all(req.inv.id) });
});
app.patch('/api/invitations/:id/wishes/:wid', requireApi, loadOwned, json, (req, res) => {
  q.setWishHidden.run(req.body?.hidden ? 1 : 0, Number(req.params.wid), req.inv.id);
  res.json({ ok: true });
});
app.delete('/api/invitations/:id/wishes/:wid', requireApi, loadOwned, (req, res) => {
  q.deleteWish.run(Number(req.params.wid), req.inv.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- danh sách khách mời
const MAX_GUESTS = 2000;
const CODE_CHARS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newGuestCode() {
  for (;;) {
    const bytes = crypto.randomBytes(8);
    const code = Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
    if (!q.codeTaken.get(code)) return code;
  }
}
function guestInput(g) {
  const name = str(g?.name, 80);
  if (!name) return null;
  return {
    name,
    group: str(g.group, 40),
    side: ['groom', 'bride'].includes(g.side) ? g.side : '',
    expected: Math.min(20, Math.max(1, parseInt(g.expected, 10) || 1)),
    phone: str(g.phone, 20),
    note: str(g.note, 200),
    lang: g.lang === 'en' ? 'en' : '',
  };
}
const guestOut = (g) => ({
  id: g.id,
  code: g.code,
  name: g.name,
  group: g.group_name,
  side: g.side,
  expected: g.expected,
  phone: g.phone,
  note: g.note,
  lang: g.lang || '',
  openCount: g.open_count,
  firstOpenedAt: g.first_opened_at,
  lastOpenedAt: g.last_opened_at,
  rsvp: g.attending == null ? null : { attending: !!g.attending, guests: g.rsvp_guests, at: g.rsvp_at, note: g.rsvp_note },
});
const listGuests = (invId) => q.listGuests.all(invId).map(guestOut);

app.get('/api/invitations/:id/guests', requireApi, loadOwned, (req, res) => {
  res.json({ guests: listGuests(req.inv.id) });
});

app.post('/api/invitations/:id/guests', requireApi, loadOwned, json, (req, res) => {
  const raw = Array.isArray(req.body?.guests) ? req.body.guests : [req.body];
  if (raw.length > 1000) return res.status(400).json({ error: 'Mỗi lần chỉ thêm tối đa 1000 khách.' });
  const items = raw.map(guestInput).filter(Boolean);
  if (!items.length) return res.status(400).json({ error: 'Vui lòng nhập tên khách.' });
  if (q.countGuests.get(req.inv.id).n + items.length > MAX_GUESTS) {
    return res.status(400).json({ error: `Mỗi thiệp có tối đa ${MAX_GUESTS} khách trong danh sách.` });
  }
  const t = now();
  db.exec('BEGIN');
  try {
    for (const g of items) q.insertGuest.run(req.inv.id, newGuestCode(), g.name, g.group, g.side, g.expected, g.phone, g.note, t, g.lang);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  res.json({ added: items.length, guests: listGuests(req.inv.id) });
});

app.patch('/api/invitations/:id/guests/:gid', requireApi, loadOwned, json, (req, res) => {
  const g = guestInput(req.body);
  if (!g) return res.status(400).json({ error: 'Vui lòng nhập tên khách.' });
  const r = q.updateGuest.run(g.name, g.group, g.side, g.expected, g.phone, g.note, g.lang, Number(req.params.gid), req.inv.id);
  if (!r.changes) return res.status(404).json({ error: 'Không tìm thấy khách.' });
  res.json({ ok: true });
});

app.delete('/api/invitations/:id/guests/:gid', requireApi, loadOwned, (req, res) => {
  q.deleteGuest.run(Number(req.params.gid), req.inv.id);
  res.json({ ok: true });
});

app.post('/api/invitations/:id/guests/delete', requireApi, loadOwned, json, (req, res) => {
  if (req.body?.all === true) {
    q.deleteAllGuests.run(req.inv.id);
  } else if (Array.isArray(req.body?.ids)) {
    for (const gid of req.body.ids.slice(0, MAX_GUESTS)) q.deleteGuest.run(Number(gid), req.inv.id);
  }
  res.json({ guests: listGuests(req.inv.id) });
});

// ---------------------------------------------------------------- tải ảnh / nhạc
const UPLOAD_TYPES = {
  'image/jpeg': { ext: '.jpg', max: 8, magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: '.png', max: 8, magic: (b) => b.subarray(0, 4).toString('hex') === '89504e47' },
  'image/webp': { ext: '.webp', max: 8, magic: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  'image/gif': { ext: '.gif', max: 8, magic: (b) => b.subarray(0, 4).toString() === 'GIF8' },
  'audio/mpeg': { ext: '.mp3', max: 15 },
  'audio/mp3': { ext: '.mp3', max: 15 },
  'audio/mp4': { ext: '.m4a', max: 15 },
  'audio/x-m4a': { ext: '.m4a', max: 15 },
  'audio/ogg': { ext: '.ogg', max: 15 },
};

app.post('/api/upload', requireApi, uploadLimiter,
  express.raw({ type: Object.keys(UPLOAD_TYPES), limit: '15mb' }),
  async (req, res) => {
    const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const rule = UPLOAD_TYPES[type];
    const buf = req.body;
    if (!rule || !Buffer.isBuffer(buf) || buf.length === 0) {
      return res.status(400).json({ error: 'Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF hoặc nhạc MP3, M4A, OGG.' });
    }
    if (buf.length > rule.max * 1024 * 1024) return res.status(413).json({ error: `Tệp quá lớn (tối đa ${rule.max}MB).` });
    if (rule.magic && !rule.magic(buf)) return res.status(400).json({ error: 'Tệp ảnh không hợp lệ.' });
    if (q.userStorage.get(req.user.id).bytes + buf.length > QUOTA_BYTES) {
      return res.status(413).json({ error: `Bạn đã dùng hết ${Math.round(QUOTA_BYTES / 1048576)}MB dung lượng lưu trữ. Hãy xoá bớt thiệp cũ.` });
    }
    const name = crypto.randomBytes(12).toString('hex') + rule.ext;
    try {
      await storage.put(name, buf, type === 'audio/mp3' ? 'audio/mpeg' : type);
    } catch (err) {
      console.error('[tải lên]', err.message);
      return res.status(502).json({ error: 'Không lưu được tệp, vui lòng thử lại.' });
    }
    q.insertUpload.run(name, req.user.id, buf.length, type, now());
    res.json({ url: `/uploads/${name}` });
  });

// ---------------------------------------------------------------- API công khai cho khách mời
function loadPublic(req, res, next) {
  const inv = q.invitationBySlug.get(String(req.params.slug));
  if (!inv || !isLive(inv)) return res.status(404).json({ error: 'Thiệp không tồn tại hoặc chưa được xuất bản.' });
  req.inv = inv;
  req.invData = JSON.parse(inv.data);
  next();
}

const guestOfRequest = (req) => (req.body?.k ? q.guestByCode.get(str(req.body.k, 20), req.inv.id) : null);

// Trình duyệt của khách báo đã mở thiệp (gửi bằng JavaScript nên các bot tạo ảnh xem trước link
// của Zalo/Facebook không bị tính là khách đã xem)
app.post('/api/public/:slug/open', openLimiter, json, loadPublic, (req, res) => {
  q.addView.run(req.inv.id);
  const guest = guestOfRequest(req);
  if (guest) q.markGuestOpened.run(now(), now(), guest.id);
  res.json({ ok: true });
});

app.post('/api/public/:slug/rsvp', publicLimiter, json, loadPublic, guard({ silent: true }), (req, res) => {
  if (req.invData.rsvpEnabled === false) return res.status(403).json({ error: 'Thiệp này không nhận xác nhận tham dự.' });
  const name = str(req.body?.name, 80);
  if (!name) return res.status(400).json({ error: 'Vui lòng nhập tên của bạn.' });
  const attending = req.body?.attending ? 1 : 0;
  const guests = attending ? Math.min(20, Math.max(1, parseInt(req.body?.guests, 10) || 1)) : 0;
  const side = ['groom', 'bride'].includes(req.body?.side) ? req.body.side : '';
  const phone = str(req.body?.phone, 20);
  const note = str(req.body?.note, 500);
  // khách mở bằng link riêng: cập nhật phản hồi cũ thay vì tạo thêm dòng mới
  const guest = guestOfRequest(req);
  const prev = guest && q.rsvpOfGuest.get(guest.id);
  if (prev) q.updateRsvp.run(name, phone, attending, guests, side, note, now(), prev.id);
  else q.insertRsvp.run(req.inv.id, name, phone, attending, guests, side, note, now(), guest ? guest.id : null);
  res.json({ ok: true, updated: !!prev });
  // báo cho cô dâu chú rể (bỏ qua nếu khách gửi lại y hệt phản hồi cũ)
  if (prev && prev.attending === attending && prev.guests === guests && prev.note === note) return;
  notifyOwnerOf(req, 'rsvp', { rsvp: { name, phone, attending: !!attending, guests, side, note }, guest, updated: !!prev });
});

function notifyOwnerOf(req, kind, details) {
  notifyOwner({
    owner: q.userById.get(req.inv.user_id),
    inv: req.inv,
    data: req.invData,
    kind,
    origin: siteOrigin(req),
    couple: namesOf(req.invData).join(' & '),
    siteName: SITE_NAME,
    ...details,
  });
}

app.get('/api/public/:slug/wishes', loadPublic, (req, res) => {
  res.json({ wishes: q.listPublicWishes.all(req.inv.id) });
});

app.post('/api/public/:slug/wishes', publicLimiter, json, loadPublic, guard({ silent: true }), (req, res) => {
  if (req.invData.wishesEnabled === false) return res.status(403).json({ error: 'Thiệp này không nhận lời chúc.' });
  const name = str(req.body?.name, 80);
  const message = str(req.body?.message, 1000);
  if (!name || !message) return res.status(400).json({ error: 'Vui lòng nhập tên và lời chúc.' });
  const pending = req.invData.wishesModeration === true;
  const { lastInsertRowid } = q.insertWish.run(req.inv.id, name, message, pending ? 1 : 0, now());
  res.json({ wish: { id: Number(lastInsertRowid), name, message, created_at: now() }, pending });
  notifyOwnerOf(req, 'wish', { wish: { name, message }, pending });
});

// ---------------------------------------------------------------- gói Cao cấp, album khách, xếp bàn
billingRoutes(app, { json, requireApi, loadOwned, siteOrigin, siteName: SITE_NAME, limiter: payLimiter });
albumRoutes(app, { json, requireApi, loadOwned, loadPublic, publicLimiter, uploadLimiter: albumLimiter });
seatingRoutes(app, { json, requireApi, loadOwned });

// ---------------------------------------------------------------- quản trị
app.use('/api/admin', requireApi, requireAdmin, adminRouter({ json }));

// ---------------------------------------------------------------- trang
const view = (name) => path.join(VIEWS_DIR, name);
const templateCache = new Map();
function readView(name) {
  if (!templateCache.has(name) || !IS_PROD) templateCache.set(name, fs.readFileSync(view(name), 'utf8'));
  return templateCache.get(name);
}

function sendInvitePage(req, res, { boot, title, description = '', image = '', template = '' }) {
  const origin = originOf(req);
  // ảnh chia sẻ Zalo / Facebook: ảnh bìa của thiệp; chưa có thì dùng ảnh của mẫu thiệp
  const shareImage = image || ogImageFor(`tpl-${template}`) || ogImageFor('home');
  const meta = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escHtml(SITE_NAME)}">`,
    `<meta property="og:title" content="${escHtml(title)}">`,
    `<meta property="og:description" content="${escHtml(description)}">`,
    `<meta name="description" content="${escHtml(description)}">`,
    shareImage ? `<meta property="og:image" content="${escHtml(origin + shareImage)}">` : '',
    shareImage && !image ? '<meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">' : '',
    shareImage ? '<meta name="twitter:card" content="summary_large_image">' : '',
    // thiệp cưới chứa thông tin cá nhân (tên, ngày cưới, địa chỉ): không cho công cụ tìm kiếm lập chỉ mục
    '<meta name="robots" content="noindex">',
  ].filter(Boolean).join('\n  ');
  res.setHeader('X-Robots-Tag', 'noindex');
  // JSON nhúng vào <script>: thoát "<" để không thể đóng thẻ script sớm
  const bootJson = JSON.stringify(boot).replace(/</g, '\\u003c');
  // dùng hàm thay thế để các chuỗi đặc biệt như "$&" trong dữ liệu người dùng không bị diễn giải
  const html = readView('invite.html')
    .replace('{{TITLE}}', () => escHtml(title))
    .replace('{{META}}', () => meta)
    .replace('{{BOOT}}', () => `<script>window.__BOOT__ = ${bootJson};</script>`);
  res.type('html').send(html);
}

function sendLegalPage(res, file) {
  const contact = process.env.CONTACT_EMAIL;
  const html = readView(file)
    .replaceAll('{{SITE_NAME}}', () => escHtml(SITE_NAME))
    .replaceAll('{{CONTACT_EMAIL}}', () => (contact
      ? `<a href="mailto:${escHtml(contact)}">${escHtml(contact)}</a>`
      : '<mark>[chưa cấu hình CONTACT_EMAIL]</mark>'))
    .replaceAll('{{UPDATED}}', () => escHtml(process.env.LEGAL_UPDATED || '02/12/2026'))
    .replaceAll('{{ANALYTICS_NOTE}}', () => (/^G-[A-Z0-9]{4,20}$/.test(String(process.env.GA_MEASUREMENT_ID || '').trim())
      ? 'Trên các trang giới thiệu (trang chủ, mẫu thiệp, cẩm nang, công cụ), chúng tôi dùng Google Analytics để thống kê lượt truy cập; Google có thể đặt cookie bắt đầu bằng <code>_ga</code>. Trang thiệp cưới, trang quản lý và trình chỉnh sửa không gắn công cụ này. Chúng tôi không dùng cookie quảng cáo.'
      : 'Chúng tôi không dùng cookie quảng cáo hay công cụ theo dõi của bên thứ ba.'));
  res.type('html').send(html);
}

// trang chủ, mẫu thiệp, cẩm nang, công cụ, robots.txt, sitemap.xml
siteRoutes(app, { price: premiumPrice, notFound: (req, res) => res.status(404).sendFile(view('404.html')) });
app.get('/login', (req, res) => (req.user ? res.redirect('/dashboard') : res.sendFile(view('auth.html'))));
app.get('/reset-password', (req, res) => res.sendFile(view('reset.html')));
app.get('/dashboard', requirePage, (req, res) => res.sendFile(view('dashboard.html')));
app.get('/editor/:id', requirePage, (req, res) => res.sendFile(view('editor.html')));
app.get('/manage/:id', requirePage, (req, res) => res.sendFile(view('manage.html')));
app.get('/admin', requirePage, (req, res) => (isAdmin(req) ? res.sendFile(view('admin.html')) : res.status(404).sendFile(view('404.html'))));
app.get('/dieu-khoan', (req, res) => sendLegalPage(res, 'terms.html'));
app.get('/chinh-sach-bao-mat', (req, res) => sendLegalPage(res, 'privacy.html'));
app.get('/thanh-toan/ket-qua', requirePage, (req, res) => res.sendFile(view('payment.html')));
app.get('/doi-tac/:token', (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex');
  res.sendFile(view('partner.html'));
});

// Xem trước (dùng trong trình chỉnh sửa và thư viện mẫu ở trang chủ)
app.get('/preview', (req, res) => {
  sendInvitePage(req, res, {
    title: `Xem trước thiệp cưới · ${SITE_NAME}`,
    template: String(req.query.template || ''),
    boot: { preview: true, sample: req.query.template ? String(req.query.template).slice(0, 20) : null, siteName: SITE_NAME },
  });
});

app.get('/thiep/:slug', (req, res) => {
  const inv = q.invitationBySlug.get(String(req.params.slug).toLowerCase());
  const live = inv && isLive(inv);
  const canPreview = inv && req.user && (req.user.id === inv.user_id || isAdmin(req));
  if (!inv || (!live && !canPreview)) {
    return res.status(404).sendFile(view('404.html'));
  }
  const raw = JSON.parse(inv.data);
  // khách mời thấy thiệp theo gói (miễn phí: mẫu cơ bản, không nhạc, album rút gọn)
  const premium = Plans.isPremium(inv.plan);
  const data = Plans.apply(raw, inv.plan);
  // link riêng của từng khách: /thiep/ten-thiep?k=MÃKHÁCH
  const guestRow = req.query.k ? q.guestByCode.get(str(req.query.k, 20), inv.id) : null;
  const guestRsvp = guestRow && q.rsvpOfGuest.get(guestRow.id);
  const stripped = canPreview && !premium ? Plans.premiumUsage(raw) : [];
  const planNote = stripped.length
    ? `Khách mời đang thấy bản gói Miễn phí (chưa có: ${stripped.map((x) => x.label).join(', ')}). Nâng cấp gói Cao cấp trong trình chỉnh sửa để hiển thị đầy đủ.`
    : '';
  const notice = inv.blocked
    ? `Thiệp đang bị quản trị viên khoá – khách mời không xem được.${inv.blocked_reason ? ` Lý do: ${inv.blocked_reason}` : ''}`
    : inv.owner_disabled ? 'Tài khoản chủ thiệp đang bị khoá – khách mời không xem được.'
    : !inv.published ? `Bản nháp – chỉ bạn xem được. Hãy xuất bản để gửi cho khách mời.${planNote ? ` ${planNote}` : ''}`
    : planNote;
  const [a, b] = namesOf(data);
  const guest = guestRow ? guestRow.name : str(req.query.to, 80);
  const dateText = /^\d{4}-\d{2}-\d{2}/.test(data.weddingDate || '')
    ? data.weddingDate.slice(0, 10).split('-').reverse().join('/') : '';
  sendInvitePage(req, res, {
    title: `Thiệp cưới ${a} & ${b}`,
    description: `${guest ? `Thân mời ${guest}. ` : ''}Trân trọng kính mời bạn đến chung vui trong ngày cưới của chúng tôi${dateText ? ` vào ngày ${dateText}` : ''}.`,
    image: storage.isUploadName(String(data.coverPhoto || '').replace(/^\/uploads\//, '')) ? data.coverPhoto : '',
    template: data.template,
    boot: {
      slug: inv.slug, data, guest, draft: !live, notice, siteName: SITE_NAME,
      captchaSiteKey: live ? captchaSiteKey() : null,
      owner: !!canPreview, // chủ thiệp / quản trị xem: không tính lượt xem
      guestCode: guestRow ? guestRow.code : null,
      guestSide: guestRow ? guestRow.side : '',
      guestExpected: guestRow ? guestRow.expected : 0,
      guestRsvp: guestRsvp ? { attending: !!guestRsvp.attending, guests: guestRsvp.guests } : null,
      guestTable: guestRow ? tableOfGuest(inv.id, guestRow.id) : '',
      lang: guestRow?.lang === 'en' || req.query.lang === 'en' ? 'en' : req.query.lang === 'vi' ? 'vi' : '',
      premium,
    },
  });
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Không tìm thấy.' });
  res.status(404).sendFile(view('404.html'));
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  const message = status === 413 ? 'Tệp hoặc dữ liệu quá lớn.'
    : status === 400 && err.type === 'entity.parse.failed' ? 'Dữ liệu gửi lên không hợp lệ.'
    : status < 500 ? (err.expose ? err.message : 'Yêu cầu không hợp lệ.') : 'Có lỗi xảy ra, vui lòng thử lại.';
  if (res.headersSent) return;
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: message });
  res.status(status).send(escHtml(message));
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = storage.storageInfo();
  app.listen(PORT, () => {
    console.log(`${SITE_NAME} đang chạy tại http://localhost:${PORT}`);
    console.log(`  · Lưu tệp: ${s.driver === 's3' ? `cloud (${s.bucket})` : 'ổ đĩa máy chủ (data/uploads)'}`);
    console.log(`  · Email: ${mailConfigured() ? 'SMTP đã cấu hình' : 'chưa cấu hình SMTP – email được in ra đây'}`);
    console.log(`  · Captcha: ${captchaSiteKey() ? 'Cloudflare Turnstile đang bật' : 'chưa bật (vẫn có bẫy chống bot và giới hạn tần suất)'}`);
    const pay = paymentMethod();
    console.log(`  · Thanh toán gói Cao cấp: ${pay === 'payos' ? 'PayOS (tự xác nhận)' : pay === 'bank' ? 'chuyển khoản – quản trị viên xác nhận' : 'chưa bật'}`);
    if (IS_PROD && !process.env.BASE_URL) console.warn('  ! Chưa đặt BASE_URL – email đặt lại mật khẩu sẽ không gửi được.');
  });
  scheduleBackups();
  scheduleOrderCleanup();
}

export default app;
