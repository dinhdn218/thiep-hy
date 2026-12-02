// Kiểm thử Đợt 3: gói Miễn phí / Cao cấp, thanh toán PayOS (máy chủ PayOS giả lập) và chuyển khoản,
// đối tác giới thiệu, album ảnh của khách, xếp bàn, song ngữ Việt – Anh.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { startApp, PNG } from './support.js';

const CHECKSUM = 'khoa-checksum-thu';
const PAYOS_ENV = { PAYOS_CLIENT_ID: 'cid-thu', PAYOS_API_KEY: 'api-key-thu', PAYOS_CHECKSUM_KEY: CHECKSUM };
let ctx;
let payos;
let outbox;
let InviteRenderer;
let Plans;
const fake = { created: [], status: new Map() };

before(async () => {
  // máy chủ PayOS giả: tạo link thanh toán và trả trạng thái đơn
  payos = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const send = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.headers['x-client-id'] !== PAYOS_ENV.PAYOS_CLIENT_ID || req.headers['x-api-key'] !== PAYOS_ENV.PAYOS_API_KEY) return send({ code: '401', desc: 'Sai khoá' });
      if (req.method === 'POST' && req.url === '/v2/payment-requests') {
        const b = JSON.parse(body);
        fake.created.push(b);
        fake.status.set(b.orderCode, { status: 'PENDING', amountPaid: 0 });
        return send({ code: '00', desc: 'success', data: { checkoutUrl: `https://pay.example/web/${b.orderCode}`, paymentLinkId: `pl${b.orderCode}`, orderCode: b.orderCode, amount: b.amount, status: 'PENDING' } });
      }
      const m = req.url.match(/^\/v2\/payment-requests\/(\d+)$/);
      if (req.method === 'GET' && m && fake.status.has(Number(m[1]))) {
        return send({ code: '00', desc: 'success', data: { id: `pl${m[1]}`, orderCode: Number(m[1]), ...fake.status.get(Number(m[1])) } });
      }
      send({ code: '101', desc: 'Không tìm thấy' });
    });
  });
  await new Promise((r) => payos.listen(0, '127.0.0.1', r));
  ctx = await startApp({ ...PAYOS_ENV, PAYOS_API_URL: `http://127.0.0.1:${payos.address().port}`, PREMIUM_PRICE: '200000' });
  ({ outbox } = await import('../lib/mailer.js'));
  ({ InviteRenderer, Plans } = await import('../lib/renderer-node.js'));
});
after(async () => {
  await ctx.close();
  await new Promise((r) => payos.close(r));
});

const bootOf = (html) => JSON.parse(html.match(/window\.__BOOT__ = (.*?);<\/script>/s)[1]);

function premiumData() {
  const d = InviteRenderer.sampleData('garden');
  d.style = { accent: '#2f6f8f', script: 'dancing', head: 'lora' };
  d.music = { url: 'https://example.com/nhac.mp3' };
  d.gallery = Array.from({ length: 10 }, (_, i) => `https://example.com/anh-${i}.jpg`);
  return d;
}

async function newOwner(name, email) {
  const c = ctx.client();
  const user = await ctx.register(c, name, email);
  return { c, user };
}
async function publishedInvitation(owner, data = InviteRenderer.sampleData('blush')) {
  const { id, slug } = (await owner('POST', '/api/invitations', { data })).json;
  await owner('PUT', `/api/invitations/${id}`, { published: true });
  return { id, slug };
}
/** Webhook PayOS hợp lệ: ký các trường của data đã xếp theo tên */
function webhook(data, key = CHECKSUM) {
  const text = Object.keys(data).sort().map((k) => `${k}=${data[k] ?? ''}`).join('&');
  return { code: '00', desc: 'success', success: true, data, signature: crypto.createHmac('sha256', key).update(text).digest('hex') };
}
const paidData = (order, amount = order.amount) => ({
  orderCode: order.code, amount, description: order.memo, accountNumber: '0123456789', reference: `FT${order.code}`,
  transactionDateTime: '2026-12-03 10:00:00', currency: 'VND', paymentLinkId: `pl${order.code}`, code: '00', desc: 'success',
  counterAccountBankId: '', counterAccountBankName: '', counterAccountName: null, counterAccountNumber: null,
  virtualAccountName: null, virtualAccountNumber: '',
});

test('gói Miễn phí: khách mời thấy bản rút gọn, chủ thiệp được nhắc nâng cấp', async () => {
  const { c: owner } = await newOwner('Chủ Miễn Phí', 'mienphi@example.com');
  const { id, slug } = await publishedInvitation(owner, premiumData());
  assert.equal((await owner('GET', `/api/invitations/${id}`)).json.plan, 'free');
  assert.equal((await owner('GET', '/api/invitations')).json.invitations[0].plan, 'free');

  const guestBoot = bootOf((await ctx.client()('GET', `/thiep/${slug}`)).text);
  assert.equal(guestBoot.premium, false);
  assert.equal(guestBoot.data.template, 'blush', 'mẫu cao cấp → mẫu cơ bản');
  assert.deepEqual(guestBoot.data.style, {});
  assert.equal(guestBoot.data.music.url, '');
  assert.equal(guestBoot.data.gallery.length, Plans.LIMITS.free.gallery);

  const ownerBoot = bootOf((await owner('GET', `/thiep/${slug}`)).text);
  assert.match(ownerBoot.notice, /gói Miễn phí/);
  assert.match(ownerBoot.notice, /Vườn Xanh/);

  // trình chỉnh sửa vẫn lưu đầy đủ để chủ thiệp thử trước
  const saved = (await owner('GET', `/api/invitations/${id}`)).json.data;
  assert.equal(saved.template, 'garden');
  assert.equal(saved.gallery.length, 10);

  // (mảng tạo trong vm nên chuyển về mảng thường trước khi so sánh)
  assert.deepEqual(Array.from(Plans.premiumUsage(premiumData()), (x) => x.key), ['template', 'style', 'music', 'gallery']);
  assert.equal(Plans.premiumUsage(InviteRenderer.sampleData('blush')).length, 0);
  const full = premiumData();
  assert.equal(Plans.apply(full, 'premium'), full, 'gói Cao cấp giữ nguyên');
});

test('nâng cấp qua PayOS: link thanh toán có chữ ký, webhook phải ký đúng, kích hoạt gói một lần', async () => {
  const { c: owner, user } = await newOwner('Chủ PayOS', 'payos@example.com');
  const { id, slug } = await publishedInvitation(owner, premiumData());

  const billing = (await owner('GET', '/api/billing')).json;
  assert.deepEqual([billing.price, billing.discount, billing.amount, billing.method, billing.partner], [200000, 0, 200000, 'payos', null]);
  assert.equal((await owner('GET', '/api/config')).json.premiumPrice, 200000);

  let r = await owner('POST', `/api/invitations/${id}/upgrade`, {});
  assert.equal(r.status, 200, r.text);
  const order = r.json.order;
  assert.equal(r.json.checkoutUrl, `https://pay.example/web/${order.code}`);
  assert.equal(order.status, 'pending');
  assert.ok(order.memo.length <= 9, 'nội dung chuyển khoản PayOS tối đa 9 ký tự');

  const sent = fake.created.at(-1);
  assert.equal(sent.orderCode, order.code);
  assert.equal(sent.amount, 200000);
  assert.equal(sent.description, order.memo);
  assert.match(sent.returnUrl, new RegExp(`/thanh-toan/ket-qua\\?order=${order.code}$`));
  assert.equal(sent.cancelUrl, `${sent.returnUrl}&cancel=1`);
  const expectSig = crypto.createHmac('sha256', CHECKSUM)
    .update(`amount=${sent.amount}&cancelUrl=${sent.cancelUrl}&description=${sent.description}&orderCode=${sent.orderCode}&returnUrl=${sent.returnUrl}`).digest('hex');
  assert.equal(sent.signature, expectSig);

  // bấm lại trong 30 phút: dùng lại đơn cũ, không tạo link mới
  const before = fake.created.length;
  r = await owner('POST', `/api/invitations/${id}/upgrade`, {});
  assert.equal(r.json.order.code, order.code);
  assert.equal(fake.created.length, before);

  // người khác không xem được đơn
  const { c: other } = await newOwner('Người Khác', 'nguoikhac-payos@example.com');
  assert.equal((await other('GET', `/api/orders/${order.code}`)).status, 404);
  assert.equal((await other('POST', `/api/invitations/${id}/upgrade`, {})).status, 404);

  // webhook giả mạo / sai số tiền → không nâng cấp
  const hook = ctx.client();
  assert.equal((await hook('POST', '/api/payos/webhook', webhook(paidData(order), 'khoa-gia'))).status, 400);
  const tampered = webhook(paidData(order));
  tampered.data.amount = 999999999;
  assert.equal((await hook('POST', '/api/payos/webhook', tampered)).status, 400);
  r = await hook('POST', '/api/payos/webhook', webhook(paidData(order, 1000)));
  assert.equal(r.status, 200);
  assert.equal((await owner('GET', `/api/invitations/${id}`)).json.plan, 'free');

  // dữ liệu thử của PayOS khi xác nhận URL webhook (orderCode 123) → trả success
  r = await hook('POST', '/api/payos/webhook', webhook({ ...paidData({ code: 123, amount: 3000, memo: 'VQRIO123' }) }));
  assert.deepEqual(r.json, { success: true });

  // webhook hợp lệ → nâng cấp + email biên nhận; gửi lặp lại không gửi email lần 2
  const mails = outbox.length;
  r = await hook('POST', '/api/payos/webhook', webhook(paidData(order)));
  assert.deepEqual([r.status, r.json.success], [200, true]);
  await hook('POST', '/api/payos/webhook', webhook(paidData(order)));
  assert.equal((await owner('GET', `/api/invitations/${id}`)).json.plan, 'premium');
  const paid = (await owner('GET', `/api/orders/${order.code}`)).json.order;
  assert.equal(paid.status, 'paid');
  assert.ok(paid.paidAt);
  const receipts = outbox.slice(mails).filter((m) => m.to === user.email);
  assert.equal(receipts.length, 1);
  assert.match(receipts[0].subject, /Cao cấp/);
  assert.match(receipts[0].text, new RegExp(order.memo));

  // khách mời giờ thấy đầy đủ
  const boot = bootOf((await ctx.client()('GET', `/thiep/${slug}`)).text);
  assert.equal(boot.premium, true);
  assert.equal(boot.data.template, 'garden');
  assert.equal(boot.data.gallery.length, 10);
  assert.equal(boot.data.style.accent, '#2f6f8f');
  assert.equal(boot.notice, '');

  assert.equal((await owner('POST', `/api/invitations/${id}/upgrade`, {})).status, 400, 'đã ở gói Cao cấp');
  assert.equal((await owner('GET', `/thanh-toan/ket-qua?order=${order.code}`)).status, 200);
  assert.equal((await ctx.client()('GET', `/thanh-toan/ket-qua?order=${order.code}`)).status, 302, 'cần đăng nhập');
});

test('trang kết quả hỏi thẳng PayOS khi webhook chưa tới; huỷ thanh toán', async () => {
  const { c: owner } = await newOwner('Chủ Kết Quả', 'ketqua@example.com');
  const a = await publishedInvitation(owner);
  const b = await publishedInvitation(owner);

  const orderA = (await owner('POST', `/api/invitations/${a.id}/upgrade`, {})).json.order;
  assert.equal((await owner('GET', `/api/orders/${orderA.code}`)).json.order.status, 'pending');
  fake.status.set(orderA.code, { status: 'PAID', amountPaid: 200000 });
  assert.equal((await owner('GET', `/api/orders/${orderA.code}`)).json.order.status, 'paid');
  assert.equal((await owner('GET', `/api/invitations/${a.id}`)).json.plan, 'premium');

  const orderB = (await owner('POST', `/api/invitations/${b.id}/upgrade`, {})).json.order;
  fake.status.set(orderB.code, { status: 'CANCELLED', amountPaid: 0 });
  assert.equal((await owner('GET', `/api/orders/${orderB.code}`)).json.order.status, 'cancelled');
  assert.equal((await owner('GET', `/api/invitations/${b.id}`)).json.plan, 'free');

  // đơn đã huỷ → bấm nâng cấp lại tạo đơn mới
  const again = (await owner('POST', `/api/invitations/${b.id}/upgrade`, {})).json.order;
  assert.notEqual(again.code, orderB.code);
});

test('chuyển khoản VietQR, đối tác giới thiệu, quản trị viên xác nhận và trả hoa hồng', async (t) => {
  const saved = { ...process.env };
  t.after(() => { for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]; Object.assign(process.env, saved); });
  for (const k of Object.keys(PAYOS_ENV)) delete process.env[k];
  Object.assign(process.env, { PAY_BANK_BIN: '970436', PAY_BANK_ACCOUNT: '0123 456 789', PAY_BANK_HOLDER: 'CONG TY THIEP HY' });

  const { c: admin, user: adminUser } = await newOwner('Quản Trị', 'quantri-dot3@example.com');
  ctx.q.setRole.run('admin', adminUser.id);
  const base = (await admin('GET', '/api/admin/stats')).json;
  assert.equal(base.system.payment, 'bank');

  // tạo đối tác
  let r = await admin('POST', '/api/admin/partners', { name: 'Studio Mai', code: ' Studio-Mai ', contact: '0909', commissionPct: 20, discountPct: 10 });
  assert.equal(r.status, 200, r.text);
  const partner = r.json.partner;
  assert.equal(partner.code, 'studio-mai');
  assert.equal((await admin('POST', '/api/admin/partners', { name: 'Trùng', code: 'studio-mai' })).status, 409);
  assert.equal((await admin('POST', '/api/admin/partners', { name: 'Ngắn', code: 'ab' })).status, 400);
  r = await admin('POST', '/api/admin/partners', { name: 'Quá tay', code: 'qua-tay', discountPct: 90, commissionPct: 200 });
  assert.deepEqual([r.json.partner.discountPct, r.json.partner.commissionPct], [50, 90], 'giới hạn phần trăm');
  const { c: plain } = await newOwner('Thường', 'thuong-dot3@example.com');
  assert.equal((await plain('GET', '/api/admin/partners')).status, 404);

  // khách mở link giới thiệu rồi đăng ký → được giảm giá
  const bride = ctx.client();
  r = await bride('GET', '/?ref=studio-mai');
  assert.equal(r.status, 200);
  assert.equal(bride.jar.get('ref'), 'studio-mai');
  const brideUser = await ctx.register(bride, 'Cô Dâu Giới Thiệu', 'codau-ref@example.com');
  assert.equal(ctx.q.userById.get(brideUser.id).referred_by, partner.id);
  const billing = (await bride('GET', '/api/billing')).json;
  assert.deepEqual([billing.price, billing.discount, billing.amount, billing.method], [200000, 20000, 180000, 'bank']);
  assert.equal(billing.partner.name, 'Studio Mai');
  // mã giới thiệu lạ trên link → không ghi cookie
  const stranger = ctx.client();
  await stranger('GET', '/?ref=khong-ton-tai');
  assert.equal(stranger.jar.has('ref'), false);

  const { id } = await publishedInvitation(bride);
  r = await bride('POST', `/api/invitations/${id}/upgrade`, {});
  assert.equal(r.status, 200, r.text);
  const { order, bank } = r.json;
  assert.equal(order.amount, 180000);
  assert.deepEqual([bank.bin, bank.account, bank.holder, bank.bankName], ['970436', '0123456789', 'CONG TY THIEP HY', 'Vietcombank']);
  assert.equal(bank.memo, order.memo);
  assert.ok(bank.qr.includes('0123456789') && bank.qr.includes('180000') && bank.qr.includes(order.memo), 'mã VietQR có số TK, số tiền, nội dung');
  assert.equal((await bride('GET', `/api/invitations/${id}`)).json.plan, 'free', 'chờ quản trị viên xác nhận');

  // nhập mã giới thiệu thủ công khi nâng cấp
  const { c: groom } = await newOwner('Chú Rể Tự Nhập', 'chure-ma@example.com');
  const g = await publishedInvitation(groom);
  r = await groom('POST', `/api/invitations/${g.id}/upgrade`, { partnerCode: 'khong-co' });
  assert.deepEqual([r.status, r.json.field], [400, 'partnerCode']);
  r = await groom('POST', `/api/invitations/${g.id}/upgrade`, { partnerCode: 'STUDIO-MAI' });
  assert.equal(r.json.order.amount, 180000);

  // quản trị: danh sách đơn, xác nhận, huỷ
  let stats = (await admin('GET', '/api/admin/stats')).json;
  assert.equal(stats.pendingOrders - base.pendingOrders, 2);
  r = await admin('GET', '/api/admin/orders?status=pending');
  const row = r.json.orders.find((o) => o.code === order.code);
  assert.deepEqual([row.partner, row.commission, row.userEmail, row.memo, row.provider], ['Studio Mai', 36000, 'codau-ref@example.com', order.memo, 'bank']);
  assert.equal((await admin('GET', `/api/admin/orders?q=${order.code}`)).json.orders.length, 1);

  const mails = outbox.length;
  r = await admin('POST', `/api/admin/orders/${row.id}/paid`, { ref: 'FT999' });
  assert.equal(r.status, 200, r.text);
  assert.equal((await bride('GET', `/api/invitations/${id}`)).json.plan, 'premium');
  assert.equal((await admin('POST', `/api/admin/orders/${row.id}/paid`, {})).status, 400, 'không xác nhận 2 lần');
  assert.equal(outbox.slice(mails).filter((m) => m.to === 'codau-ref@example.com').length, 1);

  const groomOrder = (await admin('GET', '/api/admin/orders?status=pending')).json.orders.find((o) => o.userEmail === 'chure-ma@example.com');
  assert.equal((await admin('POST', `/api/admin/orders/${groomOrder.id}/cancel`, {})).status, 200);
  assert.equal((await admin('POST', `/api/admin/orders/${groomOrder.id}/cancel`, {})).status, 400);

  stats = (await admin('GET', '/api/admin/stats')).json;
  assert.deepEqual([stats.revenue - base.revenue, stats.paidOrders - base.paidOrders, stats.pendingOrders - base.pendingOrders, stats.commissionOwed - base.commissionOwed], [180000, 1, 0, 36000]);

  // hoa hồng: tổng hợp, trả, báo cáo cho đối tác
  let p = (await admin('GET', '/api/admin/partners')).json.partners.find((x) => x.id === partner.id);
  assert.deepEqual([p.users, p.orders, p.revenue, p.commission, p.owed], [2, 1, 180000, 36000, 36000]);
  assert.equal((await admin('POST', `/api/admin/partners/${partner.id}/payout`, { amount: 0 })).status, 400);
  p = (await admin('POST', `/api/admin/partners/${partner.id}/payout`, { amount: 36000 })).json.partner;
  assert.deepEqual([p.paidOut, p.owed], [36000, 0]);

  const report = await ctx.client()('GET', `/api/partner/${partner.token}`);
  assert.equal(report.status, 200);
  assert.ok(report.json.partner.link.endsWith('/?ref=studio-mai'));
  assert.equal(report.json.partner.token, undefined);
  assert.equal(report.json.partner.contact, undefined, 'không lộ thông tin liên hệ');
  assert.equal(report.json.orders.length, 1);
  assert.equal((await ctx.client()('GET', '/api/partner/sai-token')).status, 404);
  const page = await ctx.client()('GET', `/doi-tac/${partner.token}`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-robots-tag'), 'noindex');

  // tạm dừng đối tác → link giới thiệu không còn tác dụng
  await admin('PATCH', `/api/admin/partners/${partner.id}`, { active: false });
  const late = ctx.client();
  await late('GET', '/?ref=studio-mai');
  assert.equal(late.jar.has('ref'), false);

  // quản trị viên tặng / thu hồi gói
  const { c: gift } = await newOwner('Được Tặng', 'duoctang@example.com');
  const gi = await publishedInvitation(gift);
  await admin('PATCH', `/api/admin/invitations/${gi.id}`, { plan: 'premium' });
  let inv = (await gift('GET', `/api/invitations/${gi.id}`)).json;
  assert.deepEqual([inv.plan, inv.blocked], ['premium', false]);
  assert.equal((await admin('GET', '/api/admin/invitations?status=premium')).json.invitations.some((x) => x.id === gi.id), true);
  await admin('PATCH', `/api/admin/invitations/${gi.id}`, { plan: 'free' });
  inv = (await gift('GET', `/api/invitations/${gi.id}`)).json;
  assert.equal(inv.plan, 'free');

  // giá 0đ → nâng cấp ngay, không cần thanh toán
  process.env.PREMIUM_PRICE = '0';
  r = await gift('POST', `/api/invitations/${gi.id}/upgrade`, {});
  assert.equal(r.json.paid, true);
  assert.equal((await gift('GET', `/api/invitations/${gi.id}`)).json.plan, 'premium');
  process.env.PREMIUM_PRICE = '200000';

  // chưa cấu hình phương thức thanh toán nào
  delete process.env.PAY_BANK_BIN;
  const { c: none } = await newOwner('Không Thanh Toán', 'khongtt@example.com');
  const ni = await publishedInvitation(none);
  assert.equal((await none('POST', `/api/invitations/${ni.id}/upgrade`, {})).status, 503);
  assert.equal((await none('GET', '/api/billing')).json.method, null);
});

test('album ảnh của khách: vé tải ảnh, duyệt ảnh, giới hạn theo gói, tải .zip, xoá', async () => {
  const { c: owner } = await newOwner('Chủ Album', 'album@example.com');
  const data = InviteRenderer.sampleData('blush');
  const { id, slug } = await publishedInvitation(owner, data);
  const guest = ctx.client();

  assert.equal((await guest('POST', `/api/public/${slug}/album/ticket`, { name: 'Lan' })).status, 403, 'album đang tắt');
  data.album = { enabled: true, moderation: true };
  await owner('PUT', `/api/invitations/${id}`, { data });

  assert.equal((await guest('POST', `/api/public/${slug}/album/ticket`, { name: '  ' })).status, 400);
  const { ticket } = (await guest('POST', `/api/public/${slug}/album/ticket`, { name: 'Chị Lan' })).json;
  assert.ok(ticket);

  const up = (body, headers) => guest('POST', `/api/public/${slug}/album`, body, { 'Content-Type': 'image/png', ...headers });
  assert.equal((await up(PNG)).status, 401, 'thiếu vé');
  assert.equal((await up(PNG, { 'X-Album-Ticket': `${ticket}x` })).status, 401, 'vé bị sửa');
  assert.equal((await up(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), { 'X-Album-Ticket': ticket })).status, 400, 'không phải ảnh');

  let r = await up(PNG, { 'X-Album-Ticket': ticket });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.pending, true);
  const first = r.json.photo;
  assert.equal(first.uploader, 'Chị Lan');

  // vé của thiệp này không dùng được cho thiệp khác
  const other = await publishedInvitation(owner, { ...data });
  assert.equal((await guest('POST', `/api/public/${other.slug}/album`, PNG, { 'Content-Type': 'image/png', 'X-Album-Ticket': ticket })).status, 401);

  assert.equal((await guest('GET', `/api/public/${slug}/album`)).json.photos.length, 0, 'đang chờ duyệt');
  let mine = (await owner('GET', `/api/invitations/${id}/album`)).json;
  assert.deepEqual([mine.photos.length, mine.photos[0].hidden, mine.limit], [1, true, Plans.LIMITS.free.guestAlbum]);
  await owner('PATCH', `/api/invitations/${id}/album/${first.id}`, { hidden: false });
  const pub = (await guest('GET', `/api/public/${slug}/album`)).json.photos;
  assert.deepEqual([pub.length, pub[0].uploader], [1, 'Chị Lan']);
  assert.equal((await ctx.client()('GET', `/api/invitations/${id}/album`)).status, 401);

  // ảnh thứ 2 rồi tải .zip
  const png2 = new Uint8Array([...PNG, 1, 2, 3]);
  await up(png2, { 'X-Album-Ticket': ticket });
  const res = await fetch(`${ctx.base}/api/invitations/${id}/album.zip`, { headers: { cookie: owner.cookie(), 'X-Forwarded-For': '10.9.9.9' } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /zip/);
  const zip = Buffer.from(await res.arrayBuffer());
  assert.equal(zip.readUInt32LE(0), 0x04034b50, 'chữ ký tệp zip');
  const eocd = zip.subarray(zip.length - 22);
  assert.equal(eocd.readUInt32LE(0), 0x06054b50);
  assert.equal(eocd.readUInt16LE(10), 2, 'có 2 ảnh');
  // tệp đầu tiên: CRC khớp nội dung
  const nameLen = zip.readUInt16LE(26);
  const size = zip.readUInt32LE(18);
  const content = zip.subarray(30 + nameLen, 30 + nameLen + size);
  assert.equal(zip.readUInt32LE(14), zlib.crc32(content));
  assert.ok([PNG.length, png2.length].includes(size));

  // xoá ảnh → tệp không còn phục vụ
  assert.equal((await guest('GET', first.url)).status, 200);
  await owner('DELETE', `/api/invitations/${id}/album/${first.id}`);
  assert.equal((await owner('GET', `/api/invitations/${id}/album`)).json.photos.length, 1);
  assert.equal((await guest('GET', first.url)).status, 404);

  // đủ giới hạn gói Miễn phí → từ chối; nâng cấp → nhận tiếp
  for (let i = 0; i < Plans.LIMITS.free.guestAlbum - 1; i++) ctx.q.insertAlbumPhoto.run(id, `gia-${id}-${i}.png`, 'Khách', 10, 0, Date.now());
  r = await up(PNG, { 'X-Album-Ticket': ticket });
  assert.deepEqual([r.status, r.json.full], [400, true]);
  ctx.q.setPlan.run('premium', Date.now(), id);
  assert.equal((await up(PNG, { 'X-Album-Ticket': ticket })).status, 200);
});

test('xếp bàn: làm sạch dữ liệu, khách xem số bàn trên link riêng khi được bật', async () => {
  const { c: owner } = await newOwner('Chủ Xếp Bàn', 'xepban@example.com');
  const { id, slug } = await publishedInvitation(owner);
  const { guests } = (await owner('POST', `/api/invitations/${id}/guests`, { guests: [
    { name: 'Anh Minh', side: 'groom', expected: 2 },
    { name: 'Chị Hoa', side: 'bride' },
  ] })).json;
  const [minh, hoa] = guests;

  assert.deepEqual((await owner('GET', `/api/invitations/${id}/seating`)).json.seating, { tables: [], showToGuests: false });

  let r = await owner('PUT', `/api/invitations/${id}/seating`, {
    showToGuests: 'yes',
    tables: [
      { id: 'a', name: 'Bàn 5', seats: 999, side: 'groom', members: [`g:${minh.id}`, 'x:1', `g:${minh.id}`, 'g:abc'] },
      { id: 'a', name: '', seats: 0, side: 'khac', members: [`g:${minh.id}`, `g:${hoa.id}`, 'r:7'] },
    ],
  });
  assert.equal(r.status, 200);
  const [t1, t2] = r.json.seating.tables;
  assert.deepEqual([t1.name, t1.seats, t1.side, t1.members], ['Bàn 5', 50, 'groom', [`g:${minh.id}`]]);
  assert.notEqual(t2.id, t1.id, 'mã bàn không trùng');
  assert.deepEqual([t2.name, t2.seats, t2.side, t2.members], ['Bàn 2', 10, '', [`g:${hoa.id}`, 'r:7']], 'mỗi khách chỉ ở một bàn');
  assert.equal(r.json.seating.showToGuests, false, 'chỉ nhận true');

  r = await owner('PUT', `/api/invitations/${id}/seating`, { tables: Array.from({ length: 400 }, () => ({})) });
  assert.equal(r.json.seating.tables.length, 300);

  await owner('PUT', `/api/invitations/${id}/seating`, { showToGuests: false, tables: [{ id: 't1', name: 'Bàn Hoa Hồng', members: [`g:${minh.id}`] }] });
  assert.equal(bootOf((await ctx.client()('GET', `/thiep/${slug}?k=${minh.code}`)).text).guestTable, '');
  await owner('PUT', `/api/invitations/${id}/seating`, { showToGuests: true, tables: [{ id: 't1', name: 'Bàn Hoa Hồng', members: [`g:${minh.id}`] }] });
  assert.equal(bootOf((await ctx.client()('GET', `/thiep/${slug}?k=${minh.code}`)).text).guestTable, 'Bàn Hoa Hồng');
  assert.equal(bootOf((await ctx.client()('GET', `/thiep/${slug}?k=${hoa.code}`)).text).guestTable, '', 'chưa được xếp');

  const { c: other } = await newOwner('Người Lạ', 'nguoila-xepban@example.com');
  assert.equal((await other('GET', `/api/invitations/${id}/seating`)).status, 404);
  assert.equal((await other('PUT', `/api/invitations/${id}/seating`, { tables: [] })).status, 404);
});

test('song ngữ Việt – Anh: ngôn ngữ theo khách, bản dịch mặc định, dòng giới thiệu theo gói', async () => {
  const { c: owner } = await newOwner('Chủ Song Ngữ', 'songngu@example.com');
  const data = InviteRenderer.sampleData('blush');
  data.bilingual = true;
  data.greetingEn = 'We are getting married!';
  data.events = [{ title: 'Lễ Thành Hôn', datetime: '2027-01-10T10:00', place: 'Nhà hàng', address: 'Hà Nội' }, { title: 'Tiệc Cưới', titleEn: 'Dinner Party', datetime: '2027-01-10T18:00', place: 'X', address: 'Y' }];
  const { id, slug } = await publishedInvitation(owner, data);

  const { guests } = (await owner('POST', `/api/invitations/${id}/guests`, { guests: [{ name: 'John', lang: 'en' }, { name: 'Bác Tư', lang: 'fr' }] })).json;
  const john = guests.find((g) => g.name === 'John');
  const tu = guests.find((g) => g.name === 'Bác Tư');
  assert.deepEqual([john.lang, tu.lang], ['en', ''], 'chỉ nhận en');
  await owner('PATCH', `/api/invitations/${id}/guests/${tu.id}`, { name: 'Bác Tư', lang: 'en' });
  assert.equal((await owner('GET', `/api/invitations/${id}/guests`)).json.guests.find((g) => g.id === tu.id).lang, 'en');

  const guest = ctx.client();
  assert.equal(bootOf((await guest('GET', `/thiep/${slug}?k=${john.code}`)).text).lang, 'en');
  assert.equal(bootOf((await guest('GET', `/thiep/${slug}`)).text).lang, '');
  assert.equal(bootOf((await guest('GET', `/thiep/${slug}?lang=en`)).text).lang, 'en');

  const en = InviteRenderer.render(data, { lang: 'en', siteName: 'Thiệp Hỷ' });
  assert.match(en, /We are getting married!/);
  assert.match(en, /Wedding Ceremony/, 'tự dịch tên sự kiện quen thuộc');
  assert.match(en, /Dinner Party/);
  assert.match(en, new RegExp(InviteRenderer.EN_DEFAULTS.thankYou.replace(/[!.]/g, '\\$&')));
  assert.match(en, /data-lang="vi"/, 'có nút chuyển ngôn ngữ');
  const vi = InviteRenderer.render(data, { lang: 'vi', siteName: 'Thiệp Hỷ' });
  assert.match(vi, /Lễ Thành Hôn/);
  assert.doesNotMatch(vi, /Wedding Ceremony/);
  // tắt song ngữ → luôn tiếng Việt
  const off = InviteRenderer.render({ ...data, bilingual: false }, { lang: 'en' });
  assert.doesNotMatch(off, /We are getting married!/);
  assert.doesNotMatch(off, /data-lang=/);

  // dòng giới thiệu cuối thiệp chỉ ở gói Miễn phí
  assert.match(vi, /class="credit"/);
  assert.doesNotMatch(InviteRenderer.render(data, { lang: 'vi', branding: false }), /class="credit"/);
  assert.equal(InviteRenderer.translateEvent('  LỄ VU QUY '), "Bride's Family Ceremony");
});
