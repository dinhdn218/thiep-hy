// Kiểm thử captcha Cloudflare Turnstile bằng một máy chủ xác minh giả chạy trên máy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startApp } from './support.js';

const GOOD = 'token-hop-le';
const received = [];
let verifyDown = false;
const verifier = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const p = new URLSearchParams(body);
    received.push({ secret: p.get('secret'), response: p.get('response') });
    if (verifyDown) { res.writeHead(503); res.end('down'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: p.get('secret') === 'bi-mat' && p.get('response') === GOOD }));
  });
});
await new Promise((r) => verifier.listen(0, '127.0.0.1', r));

let ctx;
let InviteRenderer;
before(async () => {
  ctx = await startApp({
    TURNSTILE_SITE_KEY: 'khoa-cong-khai',
    TURNSTILE_SECRET_KEY: 'bi-mat',
    TURNSTILE_VERIFY_URL: `http://127.0.0.1:${verifier.address().port}/siteverify`,
  });
  ({ InviteRenderer } = await import('../lib/renderer-node.js'));
});
after(async () => {
  await ctx.close();
  await new Promise((r) => verifier.close(r));
});

const reg = (email, extra) => ({ name: 'Người Thật', email, password: 'matkhau123', acceptTerms: true, ...extra });

test('trình duyệt nhận khoá công khai, không bao giờ nhận khoá bí mật', async () => {
  const r = await ctx.client()('GET', '/api/config');
  assert.equal(r.json.captchaSiteKey, 'khoa-cong-khai');
  assert.ok(!r.text.includes('bi-mat'));
});

test('đăng ký và quên mật khẩu cần captcha hợp lệ', async () => {
  const c = ctx.client();
  let r = await c('POST', '/api/auth/register', reg('a@example.com'));
  assert.equal(r.status, 400);
  assert.equal(r.json.field, 'captcha');
  r = await c('POST', '/api/auth/register', reg('a@example.com', { captchaToken: 'gia-mao' }));
  assert.equal(r.status, 400);
  r = await c('POST', '/api/auth/register', reg('a@example.com', { captchaToken: GOOD }));
  assert.equal(r.status, 200);
  assert.deepEqual(received.at(-1), { secret: 'bi-mat', response: GOOD }, 'máy chủ gửi đúng khoá bí mật và mã');

  assert.equal((await c('POST', '/api/auth/forgot', { email: 'a@example.com' })).status, 400);
  assert.equal((await c('POST', '/api/auth/forgot', { email: 'a@example.com', captchaToken: GOOD })).status, 200);
  assert.equal((await ctx.client()('POST', '/api/auth/login', { email: 'a@example.com', password: 'matkhau123' })).status, 200, 'đăng nhập không cần captcha');
});

test('RSVP và lời chúc trên thiệp cần captcha', async () => {
  const owner = ctx.client();
  await owner('POST', '/api/auth/register', reg('chu@example.com', { captchaToken: GOOD }));
  const { id, slug } = (await owner('POST', '/api/invitations', { data: InviteRenderer.sampleData('blush') })).json;
  await owner('PUT', `/api/invitations/${id}`, { published: true });

  const guest = ctx.client();
  const page = await guest('GET', `/thiep/${slug}`);
  assert.ok(page.text.includes('"captchaSiteKey":"khoa-cong-khai"'), 'trang thiệp nhận khoá để hiện ô xác minh');

  assert.equal((await guest('POST', `/api/public/${slug}/rsvp`, { name: 'Khách', attending: true })).status, 400);
  assert.equal((await guest('POST', `/api/public/${slug}/rsvp`, { name: 'Khách', attending: true, captchaToken: GOOD })).status, 200);
  assert.equal((await guest('POST', `/api/public/${slug}/wishes`, { name: 'Khách', message: 'Chúc mừng' })).status, 400);
  assert.equal((await guest('POST', `/api/public/${slug}/wishes`, { name: 'Khách', message: 'Chúc mừng', captchaToken: GOOD })).status, 200);
  assert.equal((await owner('GET', `/api/invitations/${id}/rsvps`)).json.rsvps.length, 1);
});

test('không liên lạc được Cloudflare thì từ chối (không cho lọt)', async () => {
  verifyDown = true;
  try {
    const r = await ctx.client()('POST', '/api/auth/register', reg('b@example.com', { captchaToken: GOOD }));
    assert.equal(r.status, 400);
  } finally {
    verifyDown = false;
  }
});
