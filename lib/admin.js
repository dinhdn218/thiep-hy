// API trang quản trị dành cho chủ website (chỉ tài khoản có role = 'admin').
import express from 'express';
import { db, q } from '../db.js';
import * as storage from './storage.js';
import { mailConfigured } from './mailer.js';
import { captchaSiteKey } from './captcha.js';
import { runBackup, listBackups, backupStatus } from './backup.js';
import { deleteInvitationFully, deleteUserFully } from './accounts.js';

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
    SELECT i.id, i.slug, i.published, i.blocked, i.blocked_reason, i.views, i.created_at, i.updated_at, i.data,
      u.id AS owner_id, u.email AS owner_email, u.disabled AS owner_disabled,
      (SELECT COUNT(*) FROM rsvps r WHERE r.invitation_id = i.id) AS rsvp_count,
      (SELECT COUNT(*) FROM wishes w WHERE w.invitation_id = i.id) AS wish_count
    FROM invitations i JOIN users u ON u.id = i.user_id
    WHERE (? = '' OR i.slug LIKE ? OR i.data LIKE ? OR u.email LIKE ?)
      AND (? = 'all'
        OR (? = 'published' AND i.published = 1 AND i.blocked = 0)
        OR (? = 'draft' AND i.published = 0 AND i.blocked = 0)
        OR (? = 'blocked' AND i.blocked = 1))
    ORDER BY i.updated_at DESC LIMIT ? OFFSET ?`),
};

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
      files: one('SELECT COUNT(*) AS n FROM uploads').n,
      system: {
        storage: storage.storageInfo(),
        mail: mailConfigured(),
        captcha: !!captchaSiteKey(),
        baseUrl: process.env.BASE_URL || null,
        production: process.env.NODE_ENV === 'production',
        backup: backupStatus(),
        lastBackup: listBackups()[0] || null,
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
    const status = ['published', 'draft', 'blocked'].includes(req.query.status) ? req.query.status : 'all';
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const rows = stmt.invitations.all(s, like, like, like, status, status, status, status, PAGE + 1, offset);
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
    const blocked = !!req.body?.blocked;
    q.setBlocked.run(blocked ? 1 : 0, blocked ? String(req.body?.reason || '').trim().slice(0, 300) : '', inv.id);
    res.json({ ok: true });
  });

  r.delete('/invitations/:id', async (req, res) => {
    const inv = q.invitationById.get(Number(req.params.id));
    if (!inv) return res.status(404).json({ error: 'Không tìm thấy thiệp.' });
    await deleteInvitationFully(inv);
    res.json({ ok: true });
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
