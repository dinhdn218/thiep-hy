// Sơ đồ xếp bàn tiệc. Mỗi bàn giữ danh sách "khoá" khách:
//   g:<id>  khách trong Danh sách khách (dù đã hay chưa xác nhận)
//   r:<id>  khách tự xác nhận tham dự bằng link chung (không có trong danh sách)
import { q } from '../db.js';

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const KEY_RE = /^[gr]:\d{1,10}$/;
const MAX_TABLES = 300;

export function loadSeating(invId) {
  const row = q.seatingOf.get(invId);
  if (row) {
    try {
      const s = JSON.parse(row.data);
      if (Array.isArray(s.tables)) return { tables: s.tables, showToGuests: !!s.showToGuests };
    } catch { /* dữ liệu hỏng → bắt đầu lại */ }
  }
  return { tables: [], showToGuests: false };
}

/** Tên bàn của khách (khi chủ thiệp bật "cho khách xem số bàn") */
export function tableOfGuest(invId, guestId) {
  const s = loadSeating(invId);
  if (!s.showToGuests) return '';
  const t = s.tables.find((x) => Array.isArray(x.members) && x.members.includes(`g:${guestId}`));
  return t ? t.name : '';
}

export function sanitizeSeating(body) {
  const seenKeys = new Set();
  const seenIds = new Set();
  const tables = (Array.isArray(body?.tables) ? body.tables : []).slice(0, MAX_TABLES).map((t, i) => {
    let id = String(t?.id || '').replace(/[^\w-]/g, '').slice(0, 16);
    if (!id || seenIds.has(id)) id = `t${i + 1}x${seenIds.size}`;
    seenIds.add(id);
    const members = (Array.isArray(t?.members) ? t.members : [])
      .map(String)
      .filter((k) => KEY_RE.test(k) && !seenKeys.has(k) && seenKeys.add(k))
      .slice(0, 60);
    const seats = Math.min(50, Math.max(1, parseInt(t?.seats, 10) || 10));
    return { id, name: str(t?.name, 40) || `Bàn ${i + 1}`, seats, side: ['groom', 'bride'].includes(t?.side) ? t.side : '', members };
  });
  return { tables, showToGuests: body?.showToGuests === true };
}

export function seatingRoutes(app, { json, requireApi, loadOwned }) {
  app.get('/api/invitations/:id/seating', requireApi, loadOwned, (req, res) => {
    res.json({ seating: loadSeating(req.inv.id) });
  });

  app.put('/api/invitations/:id/seating', requireApi, loadOwned, json, (req, res) => {
    const seating = sanitizeSeating(req.body);
    q.saveSeating.run(req.inv.id, JSON.stringify(seating), Date.now());
    res.json({ seating });
  });
}
