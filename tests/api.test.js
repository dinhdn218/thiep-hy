// Kiểm thử luồng chính qua HTTP: đăng ký → tạo thiệp → xuất bản → khách RSVP/lời chúc → phân quyền.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-test-'));
process.env.DATA_DIR = tmp;

let server;
let base;
const { default: app } = await import('../server.js');
const { InviteRenderer, Lunar } = await import('../lib/renderer-node.js');
const { db } = await import('../db.js');

before(async () => {
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  db.close();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* Windows có thể còn khoá tệp */ }
});

function client() {
  let cookie = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text };
  };
}

test('âm lịch: Tết Bính Ngọ 2026 và tháng 6 nhuận 2025', () => {
  assert.deepEqual({ ...Lunar.solarToLunar(17, 2, 2026) }, { day: 1, month: 1, year: 2026, leap: false });
  assert.equal(Lunar.canChiYear(2026), 'Bính Ngọ');
  assert.deepEqual({ ...Lunar.solarToLunar(25, 7, 2025) }, { day: 1, month: 6, year: 2025, leap: true });
});

test('bộ dựng thiệp thoát ký tự HTML và chặn URL nguy hiểm', () => {
  const d = InviteRenderer.sampleData('red');
  d.groom.name = '<img src=x onerror=alert(1)>';
  d.coverPhoto = 'javascript:alert(1)';
  d.events[0].mapUrl = 'javascript:alert(1)';
  const html = InviteRenderer.render(d, { guest: '"><script>x</script>' });
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>x'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('&lt;img src=x'));
});

test('luồng đầy đủ: tạo thiệp, xuất bản, khách phản hồi', async () => {
  const owner = client();
  const guest = client();

  let r = await owner('POST', '/api/auth/register', { name: 'Cô Dâu', email: 'co.dau@example.com', password: 'matkhau123', acceptTerms: true });
  assert.equal(r.status, 200);
  r = await owner('POST', '/api/auth/register', { name: 'X', email: 'co.dau@example.com', password: 'matkhau123', acceptTerms: true });
  assert.equal(r.status, 409, 'email trùng bị từ chối');

  const data = InviteRenderer.sampleData('blush');
  r = await owner('POST', '/api/invitations', { data });
  assert.equal(r.status, 200);
  const { id, slug } = r.json;
  assert.equal(slug, 'hoang-nam-minh-anh');

  // bản nháp: khách không xem được, chủ thiệp xem được
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 404);
  assert.equal((await owner('GET', `/thiep/${slug}`)).status, 200);
  assert.equal((await guest('POST', `/api/public/${slug}/rsvp`, { name: 'A', attending: true })).status, 404);

  // đổi đường link: sai định dạng, rồi hợp lệ
  assert.equal((await owner('PUT', `/api/invitations/${id}`, { slug: 'Có Dấu!' })).status, 400);
  r = await owner('PUT', `/api/invitations/${id}`, { slug: 'nam-anh-2027', published: true });
  assert.equal(r.status, 200);
  assert.equal(r.json.published, true);

  // trang thiệp công khai + tên khách + dữ liệu nhúng an toàn
  data.groom.name = '</script><script>alert(1)</script>';
  await owner('PUT', `/api/invitations/${id}`, { data });
  r = await guest('GET', '/thiep/nam-anh-2027?to=Anh%20Minh');
  assert.equal(r.status, 200);
  assert.ok(r.text.includes('Thân mời Anh Minh'));
  assert.ok(!r.text.includes('</script><script>alert(1)'), 'không thể thoát khỏi thẻ script');
  // lượt xem được tính khi trình duyệt khách báo đã mở (bot xem trước link không bị tính)
  assert.equal((await guest('POST', '/api/public/nam-anh-2027/open', {})).status, 200);

  // khách gửi xác nhận và lời chúc
  r = await guest('POST', '/api/public/nam-anh-2027/rsvp', { name: 'Anh Minh', attending: true, guests: 3, side: 'groom' });
  assert.equal(r.status, 200);
  r = await guest('POST', '/api/public/nam-anh-2027/wishes', { name: 'Anh Minh', message: 'Chúc mừng hạnh phúc!' });
  assert.equal(r.status, 200);
  r = await guest('GET', '/api/public/nam-anh-2027/wishes');
  assert.equal(r.json.wishes.length, 1);

  // chủ thiệp xem thống kê, ẩn lời chúc
  r = await owner('GET', '/api/invitations');
  assert.equal(r.json.invitations[0].guestCount, 3);
  assert.equal(r.json.invitations[0].views, 1);
  const wishId = (await owner('GET', `/api/invitations/${id}/wishes`)).json.wishes[0].id;
  await owner('PATCH', `/api/invitations/${id}/wishes/${wishId}`, { hidden: true });
  assert.equal((await guest('GET', '/api/public/nam-anh-2027/wishes')).json.wishes.length, 0);

  // người khác không truy cập được thiệp
  const other = client();
  await other('POST', '/api/auth/register', { name: 'Khác', email: 'khac@example.com', password: 'matkhau123', acceptTerms: true });
  assert.equal((await other('GET', `/api/invitations/${id}`)).status, 404);
  assert.equal((await other('DELETE', `/api/invitations/${id}`)).status, 404);
  assert.equal((await guest('GET', `/api/invitations/${id}`)).status, 401);
});

test('đăng ký bắt buộc đồng ý điều khoản; bẫy bot chặn đăng ký và bỏ qua phản hồi giả', async () => {
  const c = client();
  let r = await c('POST', '/api/auth/register', { name: 'A', email: 'a@example.com', password: 'matkhau123' });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /Điều khoản/);
  r = await c('POST', '/api/auth/register', { name: 'Bot', email: 'bot@example.com', password: 'matkhau123', acceptTerms: true, website: 'http://spam.example' });
  assert.equal(r.status, 400, 'điền ô bẫy thì bị từ chối');

  r = await c('POST', '/api/auth/register', { name: 'Chủ', email: 'chu@example.com', password: 'matkhau123', acceptTerms: true });
  assert.equal(r.status, 200);
  const data = InviteRenderer.sampleData('night');
  data.wishesModeration = true;
  const { id, slug } = (await c('POST', '/api/invitations', { data })).json;
  await c('PUT', `/api/invitations/${id}`, { published: true });

  const guest = client();
  r = await guest('POST', `/api/public/${slug}/rsvp`, { name: 'Bot', attending: true, website: 'spam' });
  assert.equal(r.status, 200, 'bot nhận "thành công" giả');
  assert.equal((await c('GET', `/api/invitations/${id}/rsvps`)).json.rsvps.length, 0, 'nhưng không lưu gì');

  // bật duyệt lời chúc: lời chúc mới bị ẩn cho tới khi chủ thiệp duyệt
  r = await guest('POST', `/api/public/${slug}/wishes`, { name: 'Lan', message: 'Chúc mừng!' });
  assert.equal(r.status, 200);
  assert.equal(r.json.pending, true);
  assert.equal((await guest('GET', `/api/public/${slug}/wishes`)).json.wishes.length, 0);
  const [w] = (await c('GET', `/api/invitations/${id}/wishes`)).json.wishes;
  assert.equal(w.hidden, 1);
  await c('PATCH', `/api/invitations/${id}/wishes/${w.id}`, { hidden: false });
  assert.equal((await guest('GET', `/api/public/${slug}/wishes`)).json.wishes.length, 1);
});

test('trang điều khoản và chính sách bảo mật', async () => {
  const c = client();
  let r = await c('GET', '/dieu-khoan');
  assert.equal(r.status, 200);
  assert.ok(r.text.includes('Điều khoản sử dụng'));
  assert.ok(!r.text.includes('{{'), 'đã điền hết chỗ trống');
  r = await c('GET', '/chinh-sach-bao-mat');
  assert.equal(r.status, 200);
  assert.ok(r.text.includes('Chính sách bảo mật'));
  assert.ok(!r.text.includes('{{'));
});

test('tải tệp: chỉ nhận ảnh/nhạc thật và cần đăng nhập', async () => {
  const c = client();
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal((await c('POST', '/api/upload', png, { 'Content-Type': 'image/png' })).status, 401);
  await c('POST', '/api/auth/register', { name: 'Up', email: 'up@example.com', password: 'matkhau123', acceptTerms: true });
  let r = await c('POST', '/api/upload', png, { 'Content-Type': 'image/png' });
  assert.equal(r.status, 200);
  assert.match(r.json.url, /^\/uploads\/[a-f0-9]{24}\.png$/);
  r = await c('POST', '/api/upload', new TextEncoder().encode('<svg onload=alert(1)>'), { 'Content-Type': 'image/png' });
  assert.equal(r.status, 400, 'nội dung không phải PNG bị từ chối');
  r = await c('POST', '/api/upload', new TextEncoder().encode('<svg/>'), { 'Content-Type': 'image/svg+xml' });
  assert.equal(r.status, 400, 'SVG không được phép');
});
