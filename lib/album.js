// Album ảnh khách mời: khách tải ảnh chụp trong ngày cưới lên thiệp, cô dâu chú rể ẩn/xoá và tải về tất cả (.zip).
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import express from 'express';
import { q } from '../db.js';
import * as storage from './storage.js';
import { guard } from './captcha.js';
import { Plans } from './renderer-node.js';

const now = () => Date.now();
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const IMAGES = {
  'image/jpeg': { ext: '.jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: '.png', magic: (b) => b.subarray(0, 4).toString('hex') === '89504e47' },
  'image/webp': { ext: '.webp', magic: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};
const MAX_MB = 8;

// "Vé" tải ảnh: khách qua captcha một lần rồi tải nhiều ảnh trong 60 phút (khoá bí mật đổi mỗi lần khởi động server)
const SECRET = crypto.randomBytes(32);
const sign = (payload) => crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
function makeTicket(invId, name) {
  const payload = Buffer.from(JSON.stringify({ i: invId, n: name, e: now() + 60 * 60e3 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
function readTicket(ticket, invId) {
  const [payload, sig] = String(ticket || '').split('.');
  if (!payload || !sig) return null;
  const a = Buffer.from(sign(payload));
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const t = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return t.i === invId && t.e > now() && t.n ? String(t.n) : null;
  } catch {
    return null;
  }
}

const photoOut = (p) => ({ id: p.id, url: `/uploads/${p.name}`, uploader: p.uploader, hidden: !!p.hidden, size: p.size, createdAt: p.created_at });

// ------------------------------------------------------------ tệp .zip (không nén – ảnh JPG/PNG vốn đã nén)
function dosDateTime(ts) {
  const d = new Date(ts);
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

async function sendZip(res, entries, filename) {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  const write = (buf) => new Promise((resolve) => (res.write(buf) ? resolve() : res.once('drain', resolve)));
  const central = [];
  let offset = 0;
  for (const e of entries) {
    if (res.destroyed) return;
    let data;
    try { data = await storage.read(e.file); } catch (err) { console.warn('[album] Bỏ qua tệp lỗi', e.file, err.message); continue; }
    const name = Buffer.from(e.name, 'utf8');
    const crc = zlib.crc32(data);
    const { time, date } = dosDateTime(e.at);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // tên tệp UTF-8
    local.writeUInt16LE(0, 8); // không nén
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    await write(Buffer.concat([local, name]));
    await write(data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(0, 10);
    cd.writeUInt16LE(time, 12);
    cd.writeUInt16LE(date, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([cd, name]));
    offset += 30 + name.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  await write(dir);
  res.end(end);
}

const fileSafe = (s) => String(s || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'khach';

// ------------------------------------------------------------ API
export function albumRoutes(app, { json, requireApi, loadOwned, loadPublic, publicLimiter, uploadLimiter }) {
  const enabled = (req) => req.invData?.album?.enabled === true;

  // Khách nhập tên (+ captcha nếu bật) để nhận vé tải ảnh
  app.post('/api/public/:slug/album/ticket', publicLimiter, json, loadPublic, guard(), (req, res) => {
    if (!enabled(req)) return res.status(403).json({ error: 'Thiệp này không nhận ảnh từ khách.' });
    const name = str(req.body?.name, 60);
    if (!name) return res.status(400).json({ error: 'Vui lòng nhập tên của bạn.' });
    res.json({ ticket: makeTicket(req.inv.id, name) });
  });

  app.post('/api/public/:slug/album', uploadLimiter, loadPublic,
    express.raw({ type: Object.keys(IMAGES), limit: `${MAX_MB}mb` }),
    async (req, res) => {
      if (!enabled(req)) return res.status(403).json({ error: 'Thiệp này không nhận ảnh từ khách.' });
      const uploader = readTicket(req.get('x-album-ticket'), req.inv.id);
      if (!uploader) return res.status(401).json({ error: 'Phiên tải ảnh đã hết hạn, vui lòng thử lại.', ticket: true });
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const rule = IMAGES[type];
      const buf = req.body;
      if (!rule || !Buffer.isBuffer(buf) || !buf.length || !rule.magic(buf)) return res.status(400).json({ error: 'Chỉ nhận ảnh JPG, PNG hoặc WEBP.' });
      const max = Plans.limits(req.inv.plan).guestAlbum;
      if (q.countAlbum.get(req.inv.id).n >= max) return res.status(400).json({ error: `Album đã đủ ${max} ảnh – cảm ơn bạn đã chia sẻ!`, full: true });
      const name = crypto.randomBytes(12).toString('hex') + rule.ext;
      try {
        await storage.put(name, buf, type);
      } catch (err) {
        console.error('[album]', err.message);
        return res.status(502).json({ error: 'Không lưu được ảnh, vui lòng thử lại.' });
      }
      const pending = req.invData.album.moderation === true;
      q.insertUpload.run(name, req.inv.user_id, buf.length, type, now());
      const { lastInsertRowid } = q.insertAlbumPhoto.run(req.inv.id, name, uploader, buf.length, pending ? 1 : 0, now());
      res.json({ photo: photoOut(q.albumPhoto.get(Number(lastInsertRowid), req.inv.id)), pending });
    });

  app.get('/api/public/:slug/album', loadPublic, (req, res) => {
    if (!enabled(req)) return res.json({ photos: [] });
    res.json({ photos: q.listPublicAlbum.all(req.inv.id).map((p) => ({ id: p.id, url: `/uploads/${p.name}`, uploader: p.uploader, createdAt: p.created_at })) });
  });

  // ---- chủ thiệp
  app.get('/api/invitations/:id/album', requireApi, loadOwned, (req, res) => {
    res.json({ photos: q.listAlbum.all(req.inv.id).map(photoOut), limit: Plans.limits(req.inv.plan).guestAlbum });
  });

  app.patch('/api/invitations/:id/album/:pid', requireApi, loadOwned, json, (req, res) => {
    const r = q.setAlbumHidden.run(req.body?.hidden ? 1 : 0, Number(req.params.pid), req.inv.id);
    if (!r.changes) return res.status(404).json({ error: 'Không tìm thấy ảnh.' });
    res.json({ ok: true });
  });

  app.delete('/api/invitations/:id/album/:pid', requireApi, loadOwned, async (req, res) => {
    const p = q.albumPhoto.get(Number(req.params.pid), req.inv.id);
    if (!p) return res.status(404).json({ error: 'Không tìm thấy ảnh.' });
    q.deleteAlbumPhoto.run(p.id);
    q.deleteUpload.run(p.name);
    try { await storage.remove(p.name); } catch (err) { console.error('[album] Không xoá được tệp', p.name, err.message); }
    res.json({ ok: true });
  });

  app.get('/api/invitations/:id/album.zip', requireApi, loadOwned, async (req, res) => {
    const photos = q.listAlbum.all(req.inv.id).reverse();
    if (!photos.length) return res.status(404).json({ error: 'Album chưa có ảnh nào.' });
    const entries = photos.map((p, i) => ({
      file: p.name,
      name: `${String(i + 1).padStart(4, '0')} - ${fileSafe(p.uploader)}${p.name.slice(p.name.lastIndexOf('.'))}`,
      at: p.created_at,
    }));
    await sendZip(res, entries, `album-${req.inv.slug}.zip`);
  });
}
