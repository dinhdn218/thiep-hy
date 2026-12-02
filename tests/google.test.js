// Kiểm thử đăng nhập bằng Google với một máy chủ Google giả (không cần mạng, không cần tài khoản thật).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { startApp } from './support.js';

const CLIENT_ID = 'test-client.apps.googleusercontent.com';
let ctx;
let fake;
let nextIdentity; // tài khoản Google mà "người dùng" sẽ chọn ở lần đăng nhập tiếp theo
const issued = new Map(); // code → { nonce, challenge, identity }
const tokenRequests = [];

before(async () => {
  fake = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const p = new URLSearchParams(body);
      tokenRequests.push(Object.fromEntries(p));
      const grant = issued.get(p.get('code'));
      const challenge = crypto.createHash('sha256').update(p.get('code_verifier') || '').digest('base64url');
      res.setHeader('Content-Type', 'application/json');
      if (!grant || p.get('client_secret') !== 'test-secret' || p.get('client_id') !== CLIENT_ID || challenge !== grant.challenge) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: 'invalid_grant' }));
      }
      issued.delete(p.get('code'));
      const claims = {
        iss: 'https://accounts.google.com',
        aud: CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        nonce: grant.nonce,
        email_verified: true,
        ...grant.identity,
      };
      const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      res.end(JSON.stringify({ access_token: 'x', id_token: `${part({ alg: 'RS256' })}.${part(claims)}.sig` }));
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const fakeBase = `http://127.0.0.1:${fake.address().port}`;
  ctx = await startApp({
    GOOGLE_CLIENT_ID: CLIENT_ID,
    GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_AUTH_URL: `${fakeBase}/auth`,
    GOOGLE_TOKEN_URL: `${fakeBase}/token`,
  });
});
after(async () => {
  await ctx.close();
  await new Promise((r) => fake.close(r));
});

/** Bấm "Tiếp tục với Google" → (Google) chọn tài khoản → quay về website */
async function googleLogin(c, identity, { next, tamper } = {}) {
  let r = await c('GET', `/auth/google${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  assert.equal(r.status, 302);
  const to = new URL(r.headers.get('location'));
  assert.equal(to.pathname, '/auth');
  const p = to.searchParams;
  assert.equal(p.get('client_id'), CLIENT_ID);
  assert.equal(p.get('code_challenge_method'), 'S256');
  assert.equal(p.get('scope'), 'openid email profile');
  assert.ok(p.get('redirect_uri').endsWith('/auth/google/callback'));
  const code = crypto.randomBytes(8).toString('hex');
  issued.set(code, { nonce: p.get('nonce'), challenge: p.get('code_challenge'), identity });
  const back = new URLSearchParams({ code, state: p.get('state'), ...(tamper || {}) });
  r = await c('GET', `/auth/google/callback?${back}`);
  return { status: r.status, location: r.headers.get('location') };
}

test('tài khoản mới tạo bằng Google, đăng nhập lại, chuyển về đúng trang', async () => {
  const { client } = ctx;
  assert.equal((await client()('GET', '/api/config')).json.googleLogin, true);

  const c = client();
  let r = await googleLogin(c, { sub: 'g-1001', email: 'Lan.Nguyen@gmail.com', name: 'Nguyễn Lan' }, { next: '/editor/5' });
  assert.equal(r.location, '/editor/5');
  assert.ok(!c.jar.has('g_oauth'), 'cookie tạm bị xoá');
  const me = (await c('GET', '/api/me')).json.user;
  assert.equal(me.email, 'lan.nguyen@gmail.com');
  assert.equal(me.name, 'Nguyễn Lan');
  assert.ok(me.google);
  assert.ok(!me.hasPassword);
  const row = ctx.db.prepare('SELECT google_sub, password_hash, terms_accepted_at FROM users WHERE email = ?').get('lan.nguyen@gmail.com');
  assert.deepEqual([row.google_sub, row.password_hash], ['g-1001', '']);
  assert.ok(row.terms_accepted_at);
  assert.ok(tokenRequests.at(-1).code_verifier, 'dùng PKCE');

  // đăng nhập lại từ máy khác → cùng tài khoản
  const other = client();
  r = await googleLogin(other, { sub: 'g-1001', email: 'lan.nguyen@gmail.com', name: 'Lan' }, { next: '//evil.example/x' });
  assert.equal(r.location, '/dashboard', 'không chuyển hướng ra trang ngoài');
  assert.equal((await other('GET', '/api/me')).json.user.id, me.id);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('liên kết với tài khoản email có sẵn; tài khoản Google đặt mật khẩu và xoá tài khoản', async () => {
  const { client, register } = ctx;
  const old = client();
  const user = await register(old, 'Minh', 'minh@example.com');
  const c = client();
  let r = await googleLogin(c, { sub: 'g-2002', email: 'minh@example.com', name: 'Minh G' });
  assert.equal(r.location, '/dashboard');
  const me = (await c('GET', '/api/me')).json.user;
  assert.equal(me.id, user.id);
  assert.ok(me.google && me.hasPassword);
  assert.equal((await client()('POST', '/api/auth/login', { email: 'minh@example.com', password: 'matkhau123' })).status, 200, 'mật khẩu cũ vẫn dùng được');

  // cùng email nhưng tài khoản Google khác → không cho chiếm
  r = await googleLogin(client(), { sub: 'g-9999', email: 'minh@example.com' });
  assert.equal(r.location, '/login?error=google_conflict');

  // tài khoản tạo bằng Google: đăng nhập bằng mật khẩu được hướng dẫn rõ
  const g = client();
  await googleLogin(g, { sub: 'g-3003', email: 'hoa@gmail.com', name: 'Hoa' });
  r = await client()('POST', '/api/auth/login', { email: 'hoa@gmail.com', password: '' });
  assert.equal(r.status, 401);
  assert.match(r.json.error, /Google/);
  // đặt mật khẩu lần đầu không cần mật khẩu cũ
  assert.equal((await g('POST', '/api/account/password', { password: 'matkhau-moi1' })).status, 200);
  assert.equal((await client()('POST', '/api/auth/login', { email: 'hoa@gmail.com', password: 'matkhau-moi1' })).status, 200);
  // đã có mật khẩu thì đổi phải nhập mật khẩu cũ
  assert.equal((await g('POST', '/api/account/password', { password: 'matkhau-moi2' })).status, 400);

  // xoá tài khoản chưa có mật khẩu: xác nhận bằng email
  const k = client();
  await googleLogin(k, { sub: 'g-4004', email: 'khanh@gmail.com', name: 'Khánh' });
  assert.equal((await k('DELETE', '/api/account', { confirm: 'sai@gmail.com' })).status, 400);
  assert.equal((await k('DELETE', '/api/account', { password: '' })).status, 400);
  assert.equal((await k('DELETE', '/api/account', { confirm: 'Khanh@gmail.com' })).status, 200);
  assert.equal(ctx.q.userByEmail.get('khanh@gmail.com'), undefined);
});

test('từ chối: huỷ, sai state, email chưa xác minh, token sai ứng dụng, tài khoản bị khoá', async () => {
  const { client } = ctx;
  let r = await googleLogin(client(), { sub: 'g-5005', email: 'a@gmail.com' }, { tamper: { error: 'access_denied' } });
  assert.equal(r.location, '/login?error=google_cancelled');

  r = await googleLogin(client(), { sub: 'g-5005', email: 'a@gmail.com' }, { tamper: { state: 'gia-mao' } });
  assert.equal(r.location, '/login?error=google_state');

  // quay về mà không có cookie tạm (link bị gửi cho người khác / CSRF)
  r = await client()('GET', '/auth/google/callback?code=abc&state=xyz');
  assert.equal(r.headers.get('location'), '/login?error=google_state');

  r = await googleLogin(client(), { sub: 'g-5005', email: 'a@gmail.com', email_verified: false });
  assert.equal(r.location, '/login?error=google_unverified');

  r = await googleLogin(client(), { sub: 'g-5005', email: 'a@gmail.com', aud: 'ung-dung-khac' });
  assert.equal(r.location, '/login?error=google_failed');
  r = await googleLogin(client(), { sub: 'g-5005', email: 'a@gmail.com', nonce: 'khac' });
  assert.equal(r.location, '/login?error=google_failed');
  r = await googleLogin(client(), { sub: 'g-5005', email: 'a@gmail.com', exp: 1000 });
  assert.equal(r.location, '/login?error=google_failed');
  assert.equal(ctx.q.userByEmail.get('a@gmail.com'), undefined, 'không tạo tài khoản khi bị từ chối');

  const c = client();
  await googleLogin(c, { sub: 'g-6006', email: 'khoa@gmail.com' });
  ctx.db.prepare('UPDATE users SET disabled = 1 WHERE email = ?').run('khoa@gmail.com');
  r = await googleLogin(client(), { sub: 'g-6006', email: 'khoa@gmail.com' });
  assert.equal(r.location, '/login?error=disabled');
});

test('chưa cấu hình Google: nút ẩn, link báo lỗi', async () => {
  const saved = process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_ID;
  try {
    assert.equal((await ctx.client()('GET', '/api/config')).json.googleLogin, false);
    assert.equal((await ctx.client()('GET', '/auth/google')).headers.get('location'), '/login?error=google_off');
  } finally {
    process.env.GOOGLE_CLIENT_ID = saved;
  }
});
