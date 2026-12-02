// Tiện ích dùng chung cho kiểm thử: khởi động server với thư mục dữ liệu tạm và một "trình duyệt" giữ cookie.
// Mỗi tệp *.test.js chạy trong tiến trình riêng nên có CSDL và cấu hình riêng.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function startApp(env = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-test-'));
  // TRUST_PROXY + địa chỉ IP giả riêng cho từng client để giới hạn tần suất không ảnh hưởng giữa các bài kiểm thử
  Object.assign(process.env, { DATA_DIR: tmp, BACKUP_INTERVAL_HOURS: '0', TRUST_PROXY: '1' }, env);
  const { default: app } = await import('../server.js');
  const { db, q } = await import('../db.js');
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  let ipCounter = 0;
  function client() {
    const jar = new Map();
    const ip = `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250 + 1}`;
    const call = async (method, url, body, headers = {}) => {
      const raw = body instanceof Uint8Array;
      const res = await fetch(base + url, {
        method,
        headers: { 'X-Forwarded-For': ip, ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...(jar.size ? { cookie: cookieHeader() } : {}), ...headers },
        body: raw ? body : body ? JSON.stringify(body) : undefined,
        redirect: 'manual',
      });
      for (const set of res.headers.getSetCookie()) {
        const [pair] = set.split(';');
        const i = pair.indexOf('=');
        const name = pair.slice(0, i).trim();
        if (/max-age=0\b/i.test(set) || !pair.slice(i + 1)) jar.delete(name);
        else jar.set(name, pair.slice(i + 1));
      }
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* trang HTML */ }
      return { status: res.status, json, text, headers: res.headers };
    };
    const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    call.cookie = () => cookieHeader();
    call.jar = jar;
    return call;
  }

  async function register(c, name, email, password = 'matkhau123', extra = {}) {
    const r = await c('POST', '/api/auth/register', { name, email, password, acceptTerms: true, ...extra });
    if (r.status !== 200) throw new Error(`Đăng ký ${email} thất bại: ${r.status} ${r.text}`);
    return r.json.user;
  }

  async function close() {
    await new Promise((r) => server.close(r));
    db.close();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows có thể còn khoá tệp */ }
  }

  return { base, tmp, db, q, client, register, close };
}

export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
