// Tạo ảnh tĩnh phục vụ SEO bằng Chrome / Edge chạy ẩn (headless), qua giao thức DevTools:
//   · public/img/og/*.jpg   ảnh chia sẻ 1200×630 cho Zalo / Facebook (trang chủ, từng mẫu, từng bài viết, công cụ)
//   · public/img/tpl/*.webp ảnh mẫu thiệp cho thư viện mẫu (thay cho iframe nặng)
//   · public/img/icon-*.png, apple-touch-icon.png
// Cách chạy: mở server (npm start) rồi chạy `npm run snapshots`.
// Biến tuỳ chọn: SNAP_BASE (mặc định http://localhost:3000), CHROME_PATH (đường dẫn trình duyệt), SNAP_ONLY (lọc theo tên tệp).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { InviteRenderer } from '../lib/renderer-node.js';
import { ARTICLES, TOOLS } from '../lib/site.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.SNAP_BASE || 'http://localhost:3000').replace(/\/+$/, '');
const ONLY = process.env.SNAP_ONLY || '';
const SITE = process.env.SITE_NAME || 'Thiệp Hỷ';
const T = InviteRenderer.TEMPLATES;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const list = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  const found = list.find((p) => fs.existsSync(p));
  if (!found) throw new Error('Không tìm thấy Chrome / Edge. Đặt biến CHROME_PATH trỏ tới trình duyệt.');
  return found;
}

/** Mở trình duyệt ẩn và kết nối DevTools (WebSocket) */
async function launch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-snap-'));
  const proc = spawn(findBrowser(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--allow-file-access-from-files', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) throw new Error('Trình duyệt không mở được cổng DevTools.');
  await sleep(100);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('Không kết nối được DevTools.')); });

  let seq = 0;
  const pending = new Map();
  const waiters = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
    } else if (msg.method) {
      for (const w of [...waiters]) if (w.method === msg.method && w.sessionId === msg.sessionId) { waiters.splice(waiters.indexOf(w), 1); w.resolve(msg.params); }
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const once = (method, sessionId, ms = 20000) => new Promise((resolve) => {
    const w = { method, sessionId, resolve };
    waiters.push(w);
    setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); resolve(null); } }, ms);
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);

  async function shot(url, file, { width, height, mobile = false, format = 'jpeg', quality = 84, delay = 2200 }) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }, sessionId);
    const loaded = once('Page.loadEventFired', sessionId);
    await send('Page.navigate', { url }, sessionId);
    await loaded;
    await sleep(delay); // chờ phông chữ, iframe xem trước và hiệu ứng mở thiệp
    const { data } = await send('Page.captureScreenshot', { format, ...(format === 'png' ? {} : { quality }), captureBeyondViewport: false }, sessionId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`  ✓ ${path.relative(ROOT, file)} (${Math.round(fs.statSync(file).size / 1024)} KB)`);
  }

  async function close() {
    try { await send('Browser.close'); } catch { /* đã đóng */ }
    ws.close();
    proc.kill();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Windows có thể còn khoá tệp */ }
  }
  return { shot, close };
}

const cardUrl = (q) => `${pathToFileURL(path.join(ROOT, 'scripts', 'og', 'card.html')).href}?${new URLSearchParams({ base: BASE, site: SITE, ...q })}`;
const out = (...p) => path.join(ROOT, 'public', 'img', ...p);
const shortTitle = (t) => t.split(/[:?]/)[0].trim();

async function main() {
  try {
    const r = await fetch(`${BASE}/preview?template=blush`);
    if (!r.ok) throw new Error(String(r.status));
  } catch {
    throw new Error(`Không mở được ${BASE} – hãy chạy server (npm start) trước.`);
  }
  const jobs = [];
  const add = (file, url, opts) => { if (!ONLY || file.includes(ONLY)) jobs.push([file, url, opts]); };
  const OG = { width: 1200, height: 630, delay: 2600 };

  for (const k of Object.keys(T)) {
    add(out('tpl', `${k}.webp`), `${BASE}/preview?template=${k}`, { width: 390, height: 832, mobile: true, format: 'webp', quality: 80 });
  }
  add(out('og', 'home.jpg'), cardUrl({ kicker: 'Thiệp cưới online', title: 'Tạo thiệp cưới online đẹp, miễn phí', sub: 'Chọn mẫu, điền thông tin, gửi link cho khách mời qua Zalo, Messenger.', tpl: 'red' }), OG);
  add(out('og', 'mau-thiep-cuoi.jpg'), cardUrl({ kicker: 'Thư viện mẫu', title: 'Mẫu thiệp cưới online đẹp', sub: '7 phong cách – xem thử trực tiếp, đổi mẫu bất cứ lúc nào.', tpl: 'garden' }), OG);
  add(out('og', 'cam-nang.jpg'), cardUrl({ kicker: 'Cẩm nang', title: 'Cẩm nang cưới hỏi', sub: 'Cách ghi thiệp, lời mời hay, ngày âm lịch, tiền mừng cưới và checklist.', tpl: 'lotus' }), OG);
  for (const [k, t] of Object.entries(T)) {
    add(out('og', `tpl-${k}.jpg`), cardUrl({ kicker: 'Mẫu thiệp cưới', title: t.name, sub: `${t.desc}. Xác nhận tham dự, sổ lưu bút, hộp mừng cưới, ngày âm lịch.`, tpl: k, pill: t.premium ? '★ Cao cấp' : 'Miễn phí', ...(t.premium ? { gold: '1' } : {}) }), OG);
  }
  const tpls = Object.keys(T);
  ARTICLES.forEach((a, i) => {
    add(out('og', `cam-nang-${a.slug}.jpg`), cardUrl({ kicker: 'Cẩm nang cưới', title: shortTitle(a.title), sub: a.description.split('. ')[0].replace(/\.$/, '') + '.', tpl: tpls[i % tpls.length] }), OG);
  });
  for (const t of TOOLS) add(out('og', `cong-cu-${t.slug}.jpg`), cardUrl({ kicker: 'Công cụ miễn phí', title: t.name, sub: t.short, tpl: t.slug.includes('qr') ? 'garden' : 'red' }), OG);
  const icon = pathToFileURL(path.join(ROOT, 'scripts', 'og', 'icon.html')).href;
  for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
    add(out(name), icon, { width: size, height: size, format: 'png', delay: 300 });
  }

  console.log(`Chụp ${jobs.length} ảnh từ ${BASE} …`);
  const b = await launch();
  try {
    for (const [file, url, opts] of jobs) await b.shot(url, file, opts);
  } finally {
    await b.close();
  }
  console.log('Xong.');
}

main().catch((e) => { console.error(e.message); process.exit(1); });
