// Kiểm thử: quên mật khẩu, đổi mật khẩu, xoá tài khoản, trang quản trị.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startApp, PNG } from './support.js';

let ctx;
let outbox;
let InviteRenderer;
before(async () => {
  ctx = await startApp();
  ({ outbox } = await import('../lib/mailer.js'));
  ({ InviteRenderer } = await import('../lib/renderer-node.js'));
});
after(() => ctx.close());

const tokenFrom = (mail) => mail.text.match(/reset-password\?token=([a-f0-9]{64})/)?.[1];

test('quên mật khẩu: không lộ email, link dùng một lần, đăng xuất thiết bị khác', async () => {
  const { client, register } = ctx;
  const phone = client();
  const laptop = client();
  await register(phone, 'Minh Anh', 'minhanh@example.com', 'matkhau-cu1');
  await laptop('POST', '/api/auth/login', { email: 'minhanh@example.com', password: 'matkhau-cu1' });

  const anon = client();
  let r = await anon('POST', '/api/auth/forgot', { email: 'khong-ton-tai@example.com' });
  assert.equal(r.status, 200, 'email lạ vẫn trả về thành công');
  assert.equal(outbox.length, 0, 'nhưng không gửi gì');
  assert.equal((await anon('POST', '/api/auth/forgot', { email: 'sai-dinh-dang' })).status, 400);

  r = await anon('POST', '/api/auth/forgot', { email: 'MinhAnh@Example.com' });
  assert.equal(r.status, 200);
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(outbox.length, 1);
  const mail = outbox.at(-1);
  assert.equal(mail.to, 'minhanh@example.com');
  assert.ok(mail.html.includes('reset-password?token='));
  const token = tokenFrom(mail);
  assert.ok(token, 'email có link kèm mã');
  assert.ok(!ctx.db.prepare('SELECT token_hash FROM password_resets').all().some((x) => x.token_hash === token), 'chỉ lưu mã đã băm');

  assert.equal((await anon('GET', '/reset-password')).status, 200);
  assert.equal((await anon('POST', '/api/auth/reset', { token: 'a'.repeat(64), password: 'matkhau-moi1' })).status, 400);
  assert.equal((await anon('POST', '/api/auth/reset', { token, password: 'ngan' })).status, 400);
  r = await anon('POST', '/api/auth/reset', { token, password: 'matkhau-moi1' });
  assert.equal(r.status, 200);
  assert.equal((await anon('GET', '/api/me')).json.user.email, 'minhanh@example.com', 'đặt lại xong được đăng nhập luôn');
  assert.equal((await anon('POST', '/api/auth/reset', { token, password: 'matkhau-moi2' })).status, 400, 'link chỉ dùng được một lần');

  assert.equal((await phone('GET', '/api/me')).json.user, null, 'thiết bị cũ bị đăng xuất');
  assert.equal((await laptop('GET', '/api/me')).json.user, null);
  assert.equal((await client()('POST', '/api/auth/login', { email: 'minhanh@example.com', password: 'matkhau-cu1' })).status, 401);
  assert.equal((await client()('POST', '/api/auth/login', { email: 'minhanh@example.com', password: 'matkhau-moi1' })).status, 200);
});

test('quên mật khẩu: tối đa 3 email mỗi giờ, link hết hạn không dùng được', async () => {
  const { client, register, db } = ctx;
  await register(client(), 'Hạn Chế', 'hanche@example.com');
  const before = outbox.length;
  for (let i = 0; i < 4; i++) await client()('POST', '/api/auth/forgot', { email: 'hanche@example.com' });
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(outbox.length - before, 3);

  db.prepare('UPDATE password_resets SET expires_at = ?').run(Date.now() - 1000);
  const r = await client()('POST', '/api/auth/reset', { token: tokenFrom(outbox.at(-1)), password: 'matkhau-moi1' });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /hết hạn/);
});

test('đổi mật khẩu khi đang đăng nhập', async () => {
  const { client, register } = ctx;
  const a = client();
  const b = client();
  await register(a, 'Đổi Mật Khẩu', 'doimk@example.com');
  await b('POST', '/api/auth/login', { email: 'doimk@example.com', password: 'matkhau123' });
  let r = await a('POST', '/api/account/password', { current: 'sai-roi-123', password: 'matkhau456' });
  assert.equal(r.status, 400);
  assert.equal(r.json.field, 'current');
  r = await a('POST', '/api/account/password', { current: 'matkhau123', password: 'matkhau456' });
  assert.equal(r.status, 200);
  assert.ok((await a('GET', '/api/me')).json.user, 'thiết bị đang dùng vẫn đăng nhập');
  assert.equal((await b('GET', '/api/me')).json.user, null, 'thiết bị khác bị đăng xuất');
});

test('xoá tài khoản: xoá thiệp, dữ liệu và ảnh đã tải lên', async () => {
  const { client, register, tmp, db } = ctx;
  const c = client();
  const user = await register(c, 'Sẽ Xoá', 'sexoa@example.com');
  const { url } = (await c('POST', '/api/upload', PNG, { 'Content-Type': 'image/png' })).json;
  const file = path.join(tmp, 'uploads', url.split('/').pop());
  assert.ok(fs.existsSync(file));
  const data = { ...InviteRenderer.sampleData('blush'), coverPhoto: url };
  const { id, slug } = (await c('POST', '/api/invitations', { data })).json;
  await c('PUT', `/api/invitations/${id}`, { published: true });

  assert.equal((await c('DELETE', '/api/account', { password: 'sai-roi-123' })).status, 400);
  const r = await c('DELETE', '/api/account', { password: 'matkhau123' });
  assert.equal(r.status, 200);
  assert.ok(!fs.existsSync(file), 'ảnh bị xoá khỏi ổ đĩa');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').get(user.id).n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM uploads WHERE user_id = ?').get(user.id).n, 0);
  assert.equal((await client()('GET', `/thiep/${slug}`)).status, 404);
  assert.equal((await c('GET', '/api/me')).json.user, null);
});

test('hạn mức dung lượng tải lên', async () => {
  const { client, register, q } = ctx;
  const c = client();
  const user = await register(c, 'Dung Lượng', 'dungluong@example.com');
  q.insertUpload.run('f'.repeat(24) + '.jpg', user.id, 300 * 1024 * 1024, 'image/jpeg', Date.now());
  const r = await c('POST', '/api/upload', PNG, { 'Content-Type': 'image/png' });
  assert.equal(r.status, 413);
  assert.match(r.json.error, /dung lượng/);
});

test('quản trị: phân quyền, khoá thiệp, khoá người dùng, sao lưu', async () => {
  const { client, register, q, tmp } = ctx;
  const admin = client();
  const owner = client();
  const guest = client();
  const adminUser = await register(admin, 'Chủ Website', 'quantri@example.com');
  const ownerUser = await register(owner, 'Chủ Thiệp', 'chuthiep@example.com');

  assert.equal((await admin('GET', '/api/admin/stats')).status, 404, 'chưa là quản trị viên');
  assert.equal((await admin('GET', '/admin')).status, 404);
  assert.equal((await guest('GET', '/api/admin/stats')).status, 401);
  q.setRole.run('admin', adminUser.id);
  assert.equal((await admin('GET', '/admin')).status, 200);
  assert.equal((await owner('GET', '/api/admin/users')).status, 404, 'người dùng thường không vào được');

  let r = await admin('GET', '/api/admin/stats');
  assert.equal(r.status, 200);
  assert.ok(r.json.users >= 2);
  assert.equal(r.json.system.storage.driver, 'local');
  r = await admin('GET', '/api/admin/users?q=chuthiep');
  assert.equal(r.json.total, 1);
  assert.equal(r.json.users[0].email, 'chuthiep@example.com');

  // khoá thiệp kèm lý do
  const { id, slug } = (await owner('POST', '/api/invitations', { data: InviteRenderer.sampleData('red') })).json;
  await owner('PUT', `/api/invitations/${id}`, { published: true });
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 200);
  r = await admin('GET', '/api/admin/invitations?status=published');
  assert.ok(r.json.invitations.some((i) => i.id === id && i.title === 'Hoàng Nam & Minh Anh'));
  r = await admin('PATCH', `/api/admin/invitations/${id}`, { blocked: true, reason: 'Ảnh vi phạm bản quyền' });
  assert.equal(r.status, 200);
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 404, 'khách không xem được');
  assert.equal((await guest('POST', `/api/public/${slug}/wishes`, { name: 'A', message: 'B' })).status, 404);
  r = await owner('GET', `/thiep/${slug}`);
  assert.equal(r.status, 200, 'chủ thiệp vẫn xem được');
  assert.ok(r.text.includes('Ảnh vi phạm bản quyền'), 'và thấy lý do');
  r = await owner('GET', `/api/invitations/${id}`);
  assert.equal(r.json.blocked, true);
  assert.equal(r.json.blockedReason, 'Ảnh vi phạm bản quyền');
  assert.equal((await owner('PUT', `/api/invitations/${id}`, { published: false })).status, 200);
  assert.equal((await owner('PUT', `/api/invitations/${id}`, { published: true })).status, 403, 'không tự xuất bản lại được');
  assert.equal((await admin('GET', '/api/admin/invitations?status=blocked')).json.invitations.length, 1);
  await admin('PATCH', `/api/admin/invitations/${id}`, { blocked: false });
  await owner('PUT', `/api/invitations/${id}`, { published: true });
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 200, 'mở khoá xong khách xem lại được');

  // khoá tài khoản
  assert.equal((await admin('PATCH', `/api/admin/users/${adminUser.id}`, { disabled: true })).status, 400, 'không tự khoá mình');
  assert.equal((await admin('PATCH', `/api/admin/users/${ownerUser.id}`, { disabled: true })).status, 200);
  assert.equal((await owner('GET', '/api/me')).json.user, null, 'bị đăng xuất ngay');
  assert.equal((await client()('POST', '/api/auth/login', { email: 'chuthiep@example.com', password: 'matkhau123' })).status, 403);
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 404, 'thiệp của tài khoản bị khoá ngừng hiển thị');
  const mails = outbox.length;
  await client()('POST', '/api/auth/forgot', { email: 'chuthiep@example.com' });
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(outbox.length, mails, 'tài khoản bị khoá không nhận email đặt lại mật khẩu');
  await admin('PATCH', `/api/admin/users/${ownerUser.id}`, { disabled: false });
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 200);

  // quản trị viên duy nhất không tự xoá tài khoản được
  r = await admin('DELETE', '/api/account', { password: 'matkhau123' });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /quản trị viên duy nhất/);

  // sao lưu
  r = await admin('POST', '/api/admin/backups');
  assert.equal(r.status, 200);
  assert.match(r.json.backup.name, /^app-\d{8}-\d{6}\.db$/);
  assert.ok(fs.existsSync(path.join(tmp, 'backups', r.json.backup.name)));
  assert.equal((await admin('GET', '/api/admin/backups')).json.backups.length, 1);

  // xoá người dùng
  assert.equal((await admin('DELETE', `/api/admin/users/${ownerUser.id}`)).status, 200);
  assert.equal((await guest('GET', `/thiep/${slug}`)).status, 404);
  assert.equal((await admin('GET', '/api/admin/users?q=chuthiep')).json.total, 0);
});
