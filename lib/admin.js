// API trang quản trị dành cho chủ website (chỉ tài khoản có role = 'admin').
import express from 'express';
import { db, q } from '../db.js';
import * as storage from './storage.js';
import { mailConfigured } from './mailer.js';
import { captchaSiteKey } from './captcha.js';
import { runBackup, listBackups, backupStatus } from './backup.js';
import { deleteInvitationFully, deleteUserFully } from './accounts.js';
import crypto from 'node:crypto';
import { markPaid, partnerSummary, paymentMethod, premiumPrice, normCode, memoOf } from './billing.js';

const PAGE = 50;
const one = (sql, ...args) => db.prepare(sql).get(...args);

const stmt = {
  users: db.prepare(`
    SELECT u.id, u.email, u.name, u.role, u.disabled, u.created_at,
      (SELECT COUNT(*) FROM invitations i WHERE i.user_id = u.id) AS invitations,
      (SELECT COALESCE(SUM(x.size), 0) FROM uploads x WHERE x.user_id = u.id) AS storage
    FROM users u
    WHERE (? = '' OR u.email LIKE ? OR u.name LIKE ?)
    ORDER BY u.id DESC LIMIT ? OFFSET ?`),
  usersCount: db.prepare("SELECT COUNT(*) AS n FROM users u WHERE (? = '' OR u.email LIKE ? OR u.name LIKE ?)"),
  invitations: db.prepare(`
    SELECT i.id, i.slug, i.published, i.blocked, i.blocked_reason, i.views, i.created_at, i.updated_at, i.data, i.plan,
      u.id AS owner_id, u.email AS owner_email, u.disabled AS owner_disabled,
      (SELECT COUNT(*) FROM rsvps r WHERE r.invitation_id = i.id) AS rsvp_count,
      (SELECT COUNT(*) FROM wishes w WHERE w.invitation_id = i.id) AS wish_count
    FROM invitations i JOIN users u ON u.id = i.user_id
    WHERE (? = '' OR i.slug LIKE ? OR i.data LIKE ? OR u.email LIKE ?)
      AND (? = 'all'
        OR (? = 'published' AND i.published = 1 AND i.blocked = 0)
        OR (? = 'draft' AND i.published = 0 AND i.blocked = 0)
        OR (? = 'blocked' AND i.blocked = 1)
        OR (? = 'premium' AND i.plan = 'premium'))
    ORDER BY i.updated_at DESC LIMIT ? OFFSET ?`),
  orders: db.prepare(`
    SELECT o.*, u.email AS user_email, i.slug, i.data AS inv_data, p.name AS partner_name
    FROM orders o
    LEFT JOIN users u ON u.id = o.user_id
    LEFT JOIN invitations i ON i.id = o.invitation_id
    LEFT JOIN partners p ON p.id = o.partner_id
    WHERE (? = 'all' OR o.status = ?)
      AND (? = '' OR CAST(o.code AS TEXT) LIKE ? OR u.email LIKE ? OR i.slug LIKE ?)
    ORDER BY o.id DESC LIMIT ? OFFSET ?`),
  partners: db.prepare('SELECT * FROM partners ORDER BY active DESC, id DESC'),
  insertPartner: db.prepare(`INSERT INTO partners (name, code, contact, commission_pct, discount_pct, token, created_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?)`),
  updatePartner: db.prepare('UPDATE partners SET name = ?, code = ?, contact = ?, commission_pct = ?, discount_pct = ?, active = ? WHERE id = ?'),
  payout: db.prepare('UPDATE partners SET paid_out = paid_out + ? WHERE id = ?'),
  codeUsed: db.prepare('SELECT 1 FROM partners WHERE code = ? AND id != ?'),
};

const pct = (v, max) => Math.min(max, Math.max(0, parseInt(v, 10) || 0));
function partnerInput(body, current = {}) {
  const name = String(body?.name ?? current.name ?? '').trim().slice(0, 80);
  const code = normCode(body?.code ?? current.code);
  if (!name) return { error: 'Vui lòng nhập tên đối tác.' };
  if (!/^[a-z0-9][a-z0-9-]{2,29}$/.test(code)) return { error: 'Mã giới thiệu gồm 3–30 chữ thường không dấu, số hoặc dấu gạch ngang.', field: 'code' };
  return {
    name,
    code,
    contact: String(body?.contact ?? current.contact ?? '').trim().slice(0, 200),
    commission: pct(body?.commissionPct ?? current.commission_pct ?? 20, 90),
    discount: pct(body?.discountPct ?? current.discount_pct ?? 0, 50),
    active: typeof body?.active === 'boolean' ? (body.active ? 1 : 0) : (current.active ?? 1),
  };
}

function title(dataText) {
  try {
    const d = JSON.parse(dataText);
    const g = d.groom?.name || 'Chú rể';
    const b = d.bride?.name || 'Cô dâu';
    return { title: d.order === 'bride' ? `${b} & ${g}` : `${g} & ${b}`, date: d.weddingDate || '' };
  } catch {
    return { title: '(dữ liệu lỗi)', date: '' };
  }
}

export function adminRouter({ json }) {
  const r = express.Router();

  r.get('/stats', (req, res) => {
    const week = Date.now() - 7 * 864e5;
    res.json({
      users: one('SELECT COUNT(*) AS n FROM users').n,
      newUsers7d: one('SELECT COUNT(*) AS n FROM users WHERE created_at > ?', week).n,
      disabledUsers: one('SELECT COUNT(*) AS n FROM users WHERE disabled = 1').n,
      invitations: one('SELECT COUNT(*) AS n FROM invitations').n,
      published: one('SELECT COUNT(*) AS n FROM invitations WHERE published = 1 AND blocked = 0').n,
      blocked: one('SELECT COUNT(*) AS n FROM invitations WHERE blocked = 1').n,
      newInvitations7d: one('SELECT COUNT(*) AS n FROM invitations WHERE created_at > ?', week).n,
      views: one('SELECT COALESCE(SUM(views), 0) AS n FROM invitations').n,
      rsvps: one('SELECT COUNT(*) AS n FROM rsvps').n,
      wishes: one('SELECT COUNT(*) AS n FROM wishes').n,
      storageBytes: one('SELECT COALESCE(SUM(size), 0) AS n FROM uploads').n,
      premium: one("SELECT COUNT(*) AS n FROM invitations WHERE plan = 'premium'").n,
      revenue: one("SELECT COALESCE(SUM(amount), 0) AS n FROM orders WHERE status = 'paid'").n,
      revenue30d: one("SELECT COALESCE(SUM(amount), 0) AS n FROM orders WHERE status = 'paid' AND paid_at > ?", Date.now() - 30 * 864e5).n,
      paidOrders: one("SELECT COUNT(*) AS n FROM orders WHERE status = 'paid'").n,
      pendingOrders: one("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending' AND provider = 'bank'").n,
      commissionOwed: one(`SELECT COALESCE(SUM(c), 0) AS n FROM (SELECT MAX(0, (SELECT COALESCE(SUM(commission), 0) FROM orders o
                             WHERE o.partner_id = p.id AND o.status = 'paid') - p.paid_out) AS c FROM partners p)`).n,
      files: one('SELECT COUNT(*) AS n FROM uploads').n,
      system: {
        storage: storage.storageInfo(),
        mail: mailConfigured(),
        captcha: !!captchaSiteKey(),
        baseUrl: process.env.BASE_URL || null,
        production: process.env.NODE_ENV === 'production',
        backup: backupStatus(),
        lastBackup: listBackups()[0] || null,
        payment: paymentMethod(),
        premiumPrice: premiumPrice(),
      },
    });
  });

  // ------------------------------------------------------------ người dùng
  r.get('/users', (req, res) => {
    const s = String(req.query.q || '').trim().slice(0, 100);
    const like = `%${s}%`;
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    res.json({
      total: stmt.usersCount.get(s, like, like).n,
      users: stmt.users.all(s, like, like, PAGE, offset).map((u) => ({ ...u, disabled: !!u.disabled, me: u.id === req.user.id })),
      pageSize: PAGE,
    });
  });

  r.patch('/users/:id', json, (req, res) => {
    const user = q.userById.get(Number(req.params.id));
    if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
    if (user.id === req.user.id) return res.status(400).json({ error: 'Bạn không thể tự khoá hoặc đổi quyền của chính mình.' });
    if (typeof req.body?.disabled === 'boolean') {
      q.setDisabled.run(req.body.disabled ? 1 : 0, user.id);
      if (req.body.disabled) q.deleteUserSessions.run(user.id);
    }
    if (req.body?.role === 'admin' || req.body?.role === 'user') q.setRole.run(req.body.role, user.id);
    res.json({ ok: true });
  });

  r.delete('/users/:id', async (req, res) => {
    const user = q.userById.get(Number(req.params.id));
    if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
    if (user.id === req.user.id) return res.status(400).json({ error: 'Không thể xoá tài khoản đang đăng nhập từ trang quản trị.' });
    await deleteUserFully(user.id);
    res.json({ ok: true });
  });

  // ------------------------------------------------------------ thiệp cưới
  r.get('/invitations', (req, res) => {
    const s = String(req.query.q || '').trim().slice(0, 100);
    const like = `%${s}%`;
    const status = ['published', 'draft', 'blocked', 'premium'].includes(req.query.status) ? req.query.status : 'all';
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const rows = stmt.invitations.all(s, like, like, like, status, status, status, status, status, PAGE + 1, offset);
    res.json({
      hasMore: rows.length > PAGE,
      pageSize: PAGE,
      invitations: rows.slice(0, PAGE).map(({ data, ...row }) => ({
        ...row,
        ...title(data),
        published: !!row.published,
        blocked: !!row.blocked,
        owner_disabled: !!row.owner_disabled,
      })),
    });
  });

  r.patch('/invitations/:id', json, (req, res) => {
    const inv = q.invitationById.get(Number(req.params.id));
    if (!inv) return res.status(404).json({ error: 'Không tìm thấy thiệp.' });
    if (typeof req.body?.blocked === 'boolean') {
      const blocked = req.body.blocked;
      q.setBlocked.run(blocked ? 1 : 0, blocked ? String(req.body?.reason || '').trim().slice(0, 300) : '', inv.id);
    }
    // tặng / thu hồi gói Cao cấp (hỗ trợ khách, khuyến mãi)
    if (req.body?.plan === 'premium' || req.body?.plan === 'free') {
      q.setPlan.run(req.body.plan, req.body.plan === 'premium' ? Date.now() : null, inv.id);
    }
    res.json({ ok: true });
  });

  r.delete('/invitations/:id', async (req, res) => {
    const inv = q.invitationById.get(Number(req.params.id));
    if (!inv) return res.status(404).json({ error: 'Không tìm thấy thiệp.' });
    await deleteInvitationFully(inv);
    res.json({ ok: true });
  });

  // ------------------------------------------------------------ đơn hàng
  r.get('/orders', (req, res) => {
    const status = ['pending', 'paid', 'cancelled', 'expired'].includes(req.query.status) ? req.query.status : 'all';
    const s = String(req.query.q || '').trim().slice(0, 100);
    const like = `%${s}%`;
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const rows = stmt.orders.all(status, status, s, like, like, like, PAGE + 1, offset);
    res.json({
      hasMore: rows.length > PAGE,
      orders: rows.slice(0, PAGE).map(({ inv_data: invData, ...o }) => ({
        id: o.id, code: o.code, memo: memoOf(o), status: o.status, provider: o.provider,
        listPrice: o.list_price, discount: o.discount, amount: o.amount, commission: o.commission,
        partner: o.partner_name || '', userEmail: o.user_email || '', slug: o.slug || '',
        invitationId: o.invitation_id, title: invData ? title(invData).title : '(thiệp đã xoá)',
        ref: o.provider_ref, note: o.note, createdAt: o.created_at, paidAt: o.paid_at,
      })),
    });
  });

  // Xác nhận đã nhận tiền (chuyển khoản thủ công, hoặc khách đã trả nhưng webhook lỗi)
  r.post('/orders/:id/paid', json, (req, res) => {
    const order = q.orderById.get(Number(req.params.id));
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (order.status === 'paid') return res.status(400).json({ error: 'Đơn này đã được xác nhận.' });
    const ref = String(req.body?.ref || '').trim().slice(0, 80) || `xac-nhan-boi-${req.user.email}`;
    const origin = process.env.BASE_URL ? process.env.BASE_URL.replace(/\/+$/, '') : null;
    markPaid(order, { ref, origin, siteName: process.env.SITE_NAME || 'Thiệp Hỷ' });
    res.json({ ok: true });
  });

  r.post('/orders/:id/cancel', json, (req, res) => {
    const r2 = q.setOrderStatus.run('cancelled', String(req.body?.note || 'Huỷ bởi quản trị viên').slice(0, 200), Number(req.params.id));
    if (!r2.changes) return res.status(400).json({ error: 'Chỉ huỷ được đơn đang chờ thanh toán.' });
    res.json({ ok: true });
  });

  // ------------------------------------------------------------ đối tác giới thiệu
  r.get('/partners', (req, res) => {
    res.json({ partners: stmt.partners.all().map(partnerSummary) });
  });

  r.post('/partners', json, (req, res) => {
    const p = partnerInput(req.body);
    if (p.error) return res.status(400).json(p);
    if (stmt.codeUsed.get(p.code, 0)) return res.status(409).json({ error: 'Mã giới thiệu này đã được dùng.', field: 'code' });
    const token = crypto.randomBytes(18).toString('base64url');
    const { lastInsertRowid } = stmt.insertPartner.run(p.name, p.code, p.contact, p.commission, p.discount, token, Date.now());
    res.json({ partner: partnerSummary(q.partnerById.get(Number(lastInsertRowid))) });
  });

  r.patch('/partners/:id', json, (req, res) => {
    const cur = q.partnerById.get(Number(req.params.id));
    if (!cur) return res.status(404).json({ error: 'Không tìm thấy đối tác.' });
    const p = partnerInput(req.body, cur);
    if (p.error) return res.status(400).json(p);
    if (stmt.codeUsed.get(p.code, cur.id)) return res.status(409).json({ error: 'Mã giới thiệu này đã được dùng.', field: 'code' });
    stmt.updatePartner.run(p.name, p.code, p.contact, p.commission, p.discount, p.active, cur.id);
    res.json({ partner: partnerSummary(q.partnerById.get(cur.id)) });
  });

  // Ghi nhận đã trả hoa hồng cho đối tác
  r.post('/partners/:id/payout', json, (req, res) => {
    const cur = q.partnerById.get(Number(req.params.id));
    if (!cur) return res.status(404).json({ error: 'Không tìm thấy đối tác.' });
    const amount = parseInt(req.body?.amount, 10);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e10) return res.status(400).json({ error: 'Số tiền không hợp lệ.' });
    stmt.payout.run(amount, cur.id);
    res.json({ partner: partnerSummary(q.partnerById.get(cur.id)) });
  });

  // ------------------------------------------------------------ sao lưu
  r.get('/backups', (req, res) => {
    res.json({ backups: listBackups(), status: backupStatus() });
  });

  r.post('/backups', async (req, res) => {
    try {
      res.json({ backup: await runBackup() });
    } catch (err) {
      res.status(500).json({ error: `Sao lưu thất bại: ${err.message}` });
    }
  });

  return r;
}
