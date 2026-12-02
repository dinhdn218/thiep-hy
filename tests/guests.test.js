// Kiểm thử: danh sách khách với link riêng, theo dõi ai đã mở thiệp, phản hồi theo khách, email báo cho cô dâu chú rể.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './support.js';

let ctx;
let outbox;
let InviteRenderer;
let resetQuota;
before(async () => {
  ctx = await startApp();
  ({ outbox } = await import('../lib/mailer.js'));
  ({ InviteRenderer } = await import('../lib/renderer-node.js'));
  ({ _resetNotifyQuota: resetQuota } = await import('../lib/notify.js'));
});
after(() => ctx.close());

const bootOf = (html) => JSON.parse(html.match(/window\.__BOOT__ = (.*?);<\/script>/s)[1]);

async function publishedInvitation(owner, data = InviteRenderer.sampleData('blush')) {
  const { id, slug } = (await owner('POST', '/api/invitations', { data })).json;
  await owner('PUT', `/api/invitations/${id}`, { published: true });
  return { id, slug };
}

test('danh sách khách: thêm, nhập hàng loạt, sửa, xoá, phân quyền', async () => {
  const { client, register } = ctx;
  const owner = client();
  await register(owner, 'Chủ Thiệp', 'chuthiep@example.com');
  const { id } = await publishedInvitation(owner);

  let r = await owner('POST', `/api/invitations/${id}/guests`, { name: '  Anh Minh & Chị Lan ', group: 'Bạn đại học', side: 'groom', expected: 2, phone: '0901234567' });
  assert.equal(r.status, 200);
  assert.equal(r.json.added, 1);
  const [minh] = r.json.guests;
  assert.equal(minh.name, 'Anh Minh & Chị Lan');
  assert.match(minh.code, /^[A-Za-z0-9]{8}$/);
  assert.deepEqual([minh.group, minh.side, minh.expected, minh.openCount, minh.rsvp], ['Bạn đại học', 'groom', 2, 0, null]);

  // nhập từ Excel: nhiều khách một lần, dữ liệu lạ được chuẩn hoá, dòng trống bị bỏ
  r = await owner('POST', `/api/invitations/${id}/guests`, { guests: [
    { name: 'Gia đình chú Tư', group: 'Họ hàng', side: 'bride', expected: 99 },
    { name: 'Cô Hoa', side: 'hack', expected: 'abc' },
    { name: '   ' },
  ] });
  assert.equal(r.json.added, 2);
  assert.equal(r.json.guests.length, 3);
  const tu = r.json.guests.find((g) => g.name === 'Gia đình chú Tư');
  const hoa = r.json.guests.find((g) => g.name === 'Cô Hoa');
  assert.equal(tu.expected, 20, 'tối đa 20 người');
  assert.deepEqual([hoa.side, hoa.expected], ['', 1]);
  assert.equal(new Set(r.json.guests.map((g) => g.code)).size, 3, 'mỗi khách một mã riêng');

  assert.equal((await owner('POST', `/api/invitations/${id}/guests`, { guests: Array.from({ length: 1001 }, (_, i) => ({ name: `K${i}` })) })).status, 400);
  assert.equal((await owner('POST', `/api/invitations/${id}/guests`, { name: '' })).status, 400);

  r = await owner('PATCH', `/api/invitations/${id}/guests/${hoa.id}`, { name: 'Cô Hoa (hàng xóm)', side: 'bride', expected: 3 });
  assert.equal(r.status, 200);
  const after = (await owner('GET', `/api/invitations/${id}/guests`)).json.guests.find((g) => g.id === hoa.id);
  assert.deepEqual([after.name, after.side, after.expected, after.code], ['Cô Hoa (hàng xóm)', 'bride', 3, hoa.code]);

  // người khác không xem / sửa được danh sách
  const other = client();
  await register(other, 'Người Lạ', 'nguoila@example.com');
  assert.equal((await other('GET', `/api/invitations/${id}/guests`)).status, 404);
  assert.equal((await other('PATCH', `/api/invitations/${id}/guests/${hoa.id}`, { name: 'x' })).status, 404);
  assert.equal((await other('DELETE', `/api/invitations/${id}/guests/${hoa.id}`)).status, 404);
  assert.equal((await client()('GET', `/api/invitations/${id}/guests`)).status, 401);

  await owner('DELETE', `/api/invitations/${id}/guests/${hoa.id}`);
  assert.equal((await owner('GET', `/api/invitations/${id}/guests`)).json.guests.length, 2);
  r = await owner('POST', `/api/invitations/${id}/guests/delete`, { all: true });
  assert.equal(r.json.guests.length, 0);
});

test('link riêng: bìa hiện tên khách, biết ai đã mở, phản hồi gắn với khách và được cập nhật', async () => {
  const { client, register } = ctx;
  const owner = client();
  await register(owner, 'Chủ Thiệp Hai', 'chuthiep2@example.com');
  const { id, slug } = await publishedInvitation(owner);
  const { guests } = (await owner('POST', `/api/invitations/${id}/guests`, { guests: [
    { name: 'Anh Minh', side: 'groom', expected: 2 },
    { name: 'Chị Lan', side: 'bride' },
  ] })).json;
  const minh = guests.find((g) => g.name === 'Anh Minh');

  const guest = client();
  let r = await guest('GET', `/thiep/${slug}?k=${minh.code}`);
  assert.equal(r.status, 200);
  let boot = bootOf(r.text);
  assert.deepEqual([boot.guest, boot.guestCode, boot.guestSide, boot.guestExpected, boot.guestRsvp, boot.owner], ['Anh Minh', minh.code, 'groom', 2, null, false]);
  assert.ok(r.text.includes('Thân mời Anh Minh'));

  // mở trang (máy chủ) chưa tính – chỉ tính khi trình duyệt khách báo đã mở
  let list = (await owner('GET', `/api/invitations/${id}/guests`)).json.guests;
  assert.equal(list.find((g) => g.id === minh.id).openCount, 0);
  await guest('POST', `/api/public/${slug}/open`, { k: minh.code });
  await guest('POST', `/api/public/${slug}/open`, { k: minh.code });
  await guest('POST', `/api/public/${slug}/open`, { k: 'khong-ton-tai' });
  list = (await owner('GET', `/api/invitations/${id}/guests`)).json.guests;
  const opened = list.find((g) => g.id === minh.id);
  assert.equal(opened.openCount, 2);
  assert.ok(opened.firstOpenedAt && opened.lastOpenedAt >= opened.firstOpenedAt);
  assert.equal(list.find((g) => g.name === 'Chị Lan').openCount, 0);
  assert.equal((await owner('GET', `/api/invitations/${id}`)).json.views, 3);

  // phản hồi qua link riêng → gắn với khách; gửi lại thì cập nhật chứ không tạo dòng mới
  r = await guest('POST', `/api/public/${slug}/rsvp`, { k: minh.code, name: 'Anh Minh', attending: true, guests: 2 });
  assert.deepEqual(r.json, { ok: true, updated: false });
  r = await guest('POST', `/api/public/${slug}/rsvp`, { k: minh.code, name: 'Anh Minh', attending: false });
  assert.deepEqual(r.json, { ok: true, updated: true });
  assert.equal((await owner('GET', `/api/invitations/${id}/rsvps`)).json.rsvps.length, 1);
  list = (await owner('GET', `/api/invitations/${id}/guests`)).json.guests;
  assert.deepEqual(list.find((g) => g.id === minh.id).rsvp.attending, false);
  assert.equal(list.find((g) => g.name === 'Chị Lan').rsvp, null);

  // mở lại link: hiện phản hồi trước đó
  boot = bootOf((await guest('GET', `/thiep/${slug}?k=${minh.code}`)).text);
  assert.deepEqual(boot.guestRsvp, { attending: false, guests: 0 });

  // khách không có link riêng vẫn phản hồi bình thường (tạo dòng mới)
  await client()('POST', `/api/public/${slug}/rsvp`, { name: 'Khách lạ', attending: true, guests: 1 });
  assert.equal((await owner('GET', `/api/invitations/${id}/rsvps`)).json.rsvps.length, 2);

  // chủ thiệp tự mở link để xem thử: trang biết là chủ thiệp (trình duyệt sẽ không báo "đã mở")
  assert.equal(bootOf((await owner('GET', `/thiep/${slug}?k=${minh.code}`)).text).owner, true);

  // mã khách của thiệp khác không dùng được
  const other = client();
  await register(other, 'Thiệp Khác', 'thiepkhac@example.com');
  const second = await publishedInvitation(other, { ...InviteRenderer.sampleData('red'), groom: { name: 'Bình' }, bride: { name: 'Chi' } });
  assert.equal(bootOf((await guest('GET', `/thiep/${second.slug}?k=${minh.code}`)).text).guestCode, null);
});

test('email báo cho cô dâu chú rể khi có khách xác nhận hoặc gửi lời chúc', async () => {
  const { client, register } = ctx;
  resetQuota();
  const owner = client();
  await register(owner, 'Cô Dâu', 'codau@example.com');
  const data = InviteRenderer.sampleData('blush');
  const { id, slug } = await publishedInvitation(owner, data);
  const { guests } = (await owner('POST', `/api/invitations/${id}/guests`, { name: 'Anh Minh' })).json;
  const mine = () => outbox.filter((m) => m.to === 'codau@example.com');

  const guest = client();
  await guest('POST', `/api/public/${slug}/rsvp`, { k: guests[0].code, name: 'Anh Minh', attending: true, guests: 3, side: 'groom', note: 'Hẹn gặp <b>nhé</b>' });
  assert.equal(mine().length, 1);
  let mail = mine().at(-1);
  assert.match(mail.subject, /^Anh Minh sẽ đến dự \(3 người\)/);
  assert.match(mail.text, /Lời nhắn: Hẹn gặp <b>nhé<\/b>/);
  assert.ok(mail.text.includes(`/manage/${id}#guests`), 'link tới trang quản lý khách');
  assert.ok(mail.text.includes(`/editor/${id}`), 'chỉ cách tắt thông báo');
  assert.ok(mail.html.includes('Hẹn gặp &lt;b&gt;nhé&lt;/b&gt;'), 'nội dung khách nhập được thoát HTML');

  // gửi lại y hệt → không báo lại; đổi ý → báo "cập nhật"
  await guest('POST', `/api/public/${slug}/rsvp`, { k: guests[0].code, name: 'Anh Minh', attending: true, guests: 3, side: 'groom', note: 'Hẹn gặp <b>nhé</b>' });
  assert.equal(mine().length, 1);
  await guest('POST', `/api/public/${slug}/rsvp`, { k: guests[0].code, name: 'Anh Minh', attending: false });
  assert.equal(mine().length, 2);
  assert.match(mine().at(-1).subject, /cập nhật: không đến dự được/);

  // lời chúc (đang bật duyệt) → email có nút duyệt
  await owner('PUT', `/api/invitations/${id}`, { data: { ...data, wishesModeration: true } });
  await client()('POST', `/api/public/${slug}/wishes`, { name: 'Lan', message: 'Trăm năm hạnh phúc!' });
  mail = mine().at(-1);
  assert.match(mail.subject, /^Lan vừa gửi lời chúc/);
  assert.match(mail.text, /chờ bạn duyệt/);
  assert.ok(mail.text.includes(`/manage/${id}#wishes`));

  // tắt thông báo → không gửi nữa
  await owner('PUT', `/api/invitations/${id}`, { data: { ...data, notifyRsvp: false, notifyWishes: false } });
  const count = mine().length;
  await client()('POST', `/api/public/${slug}/rsvp`, { name: 'Khách B', attending: true });
  await client()('POST', `/api/public/${slug}/wishes`, { name: 'Khách B', message: 'Chúc mừng!' });
  assert.equal(mine().length, count);

  // giới hạn số email mỗi ngày, email cuối cùng có báo trước
  await owner('PUT', `/api/invitations/${id}`, { data });
  resetQuota();
  process.env.NOTIFY_DAILY_LIMIT = '2';
  try {
    for (let i = 0; i < 4; i++) await client()('POST', `/api/public/${slug}/rsvp`, { name: `Khách ${i}`, attending: true });
    assert.equal(mine().length, count + 2);
    assert.match(mine().at(-1).text, /đã gửi 2 email thông báo hôm nay/);
  } finally {
    delete process.env.NOTIFY_DAILY_LIMIT;
  }
});
