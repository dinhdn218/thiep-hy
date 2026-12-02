// Gói Cao cấp: tạo đơn nâng cấp cho một thiệp và nhận thanh toán.
//  · PayOS (payos.vn): khách chuyển khoản qua mã VietQR, PayOS báo về webhook → tự kích hoạt.
//  · Chuyển khoản thủ công: hiện mã VietQR tài khoản của bạn kèm nội dung "TH<mã đơn>", quản trị viên bấm xác nhận.
// Đối tác giới thiệu (studio, wedding planner): link ?ref=MÃ → khách được giảm giá, đối tác hưởng hoa hồng trên đơn đã trả.
import crypto from 'node:crypto';
import { db, q } from '../db.js';
import { sendMail } from './mailer.js';
import { QR } from './renderer-node.js';

const now = () => Date.now();
const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function premiumPrice() {
  const v = parseInt(process.env.PREMIUM_PRICE, 10);
  return Number.isFinite(v) && v >= 0 ? v : 199000;
}
export const payosConfigured = () => !!(process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY);

/** Tài khoản nhận tiền khi không dùng PayOS (PAY_BANK_BIN = mã ngân hàng 6 số theo danh sách VietQR) */
export function bankAccount() {
  const bin = String(process.env.PAY_BANK_BIN || '').trim();
  const account = String(process.env.PAY_BANK_ACCOUNT || '').replace(/[\s.-]/g, '');
  const bank = QR.bankByBin(bin);
  if (!bank || !/^[0-9A-Za-z]{4,19}$/.test(account)) return null;
  return { bin, account, holder: String(process.env.PAY_BANK_HOLDER || '').trim().slice(0, 60), bankName: bank.name };
}
export const paymentMethod = () => (payosConfigured() ? 'payos' : bankAccount() ? 'bank' : null);

export const memoOf = (order) => `TH${order.code}`; // nội dung chuyển khoản (PayOS giới hạn 9 ký tự)

function newOrderCode() {
  for (;;) {
    const code = 1000000 + crypto.randomInt(9000000);
    if (!q.orderCodeTaken.get(code)) return code;
  }
}

export const normCode = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);

/** Giá cho người dùng này (giảm giá nếu được đối tác giới thiệu) */
export function quote(userId) {
  const price = premiumPrice();
  const user = q.userById.get(userId);
  const p = user?.referred_by ? q.partnerById.get(user.referred_by) : null;
  const partner = p && p.active ? p : null;
  const discount = partner ? Math.min(price, Math.round((price * partner.discount_pct) / 100 / 1000) * 1000) : 0;
  return { price, discount, amount: price - discount, partner };
}

export const orderOut = (o) => o && ({
  code: o.code,
  invitationId: o.invitation_id,
  listPrice: o.list_price,
  discount: o.discount,
  amount: o.amount,
  status: o.status,
  provider: o.provider,
  memo: memoOf(o),
  createdAt: o.created_at,
  paidAt: o.paid_at,
});

// ------------------------------------------------------------ PayOS
const payosBase = () => (process.env.PAYOS_API_URL || 'https://api-merchant.payos.vn').replace(/\/+$/, '');
const hmac = (text) => crypto.createHmac('sha256', process.env.PAYOS_CHECKSUM_KEY).update(text).digest('hex');

async function payos(method, path, body) {
  const res = await fetch(payosBase() + path, {
    method,
    headers: { 'x-client-id': process.env.PAYOS_CLIENT_ID, 'x-api-key': process.env.PAYOS_API_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.code !== '00' || !json.data) {
    throw new Error(`PayOS ${method} ${path}: ${json?.desc || `HTTP ${res.status}`} (${json?.code ?? '-'})`);
  }
  return json.data;
}

export function createPaymentLink(order, { returnUrl, cancelUrl }) {
  const description = memoOf(order);
  const signature = hmac(`amount=${order.amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${order.code}&returnUrl=${returnUrl}`);
  return payos('POST', '/v2/payment-requests', {
    orderCode: order.code,
    amount: order.amount,
    description,
    returnUrl,
    cancelUrl,
    items: [{ name: 'Goi Cao cap thiep cuoi', quantity: 1, price: order.amount }],
    expiredAt: Math.floor(now() / 1000) + 24 * 3600,
    signature,
  });
}

export const paymentInfo = (order) => payos('GET', `/v2/payment-requests/${order.code}`);

// Chữ ký webhook: các trường của "data" xếp theo tên, nối "khoá=giá trị" bằng "&", HMAC-SHA256 với checksum key
function sortKeys(o) {
  return Object.keys(o).sort().reduce((acc, k) => { acc[k] = o[k]; return acc; }, {});
}
export function signData(data) {
  const text = Object.keys(data).sort()
    .filter((k) => data[k] !== undefined)
    .map((k) => {
      let v = data[k];
      if (Array.isArray(v)) v = JSON.stringify(v.map((x) => (x && typeof x === 'object' ? sortKeys(x) : x)));
      if (v === null || v === undefined || v === 'null' || v === 'undefined') v = '';
      return `${k}=${v}`;
    })
    .join('&');
  return hmac(text);
}
export function verifyWebhook(body) {
  if (!payosConfigured() || !body || !body.data || typeof body.data !== 'object' || typeof body.signature !== 'string') return false;
  const expected = Buffer.from(signData(body.data));
  const got = Buffer.from(body.signature.toLowerCase());
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

// ------------------------------------------------------------ kích hoạt gói
/** Đánh dấu đơn đã thanh toán và nâng cấp thiệp. Trả về true nếu lần này mới kích hoạt. */
export function markPaid(order, { ref = '', origin = null, siteName = 'Thiệp Hỷ' } = {}) {
  let changed = false;
  db.exec('BEGIN IMMEDIATE');
  try {
    changed = q.setOrderPaid.run(now(), ref, ref, order.id).changes === 1;
    if (changed && order.invitation_id) q.setPlan.run('premium', now(), order.invitation_id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  if (changed) sendReceipt(order, origin, siteName);
  return changed;
}

function sendReceipt(order, origin, siteName) {
  const user = order.user_id && q.userById.get(order.user_id);
  if (!user) return;
  const link = origin && order.invitation_id ? `${origin}/editor/${order.invitation_id}` : '';
  const subject = `Thiệp của bạn đã được nâng cấp gói Cao cấp – ${siteName}`;
  const text = `Chào ${user.name},

Cảm ơn bạn! Chúng tôi đã nhận ${vnd(order.amount)} cho đơn ${memoOf(order)}.
Thiệp của bạn đã được nâng cấp gói Cao cấp: mở khoá mẫu cao cấp, màu & phông chữ tự chọn, nhạc nền, album lớn hơn và bỏ dòng quảng cáo.
${link ? `\nChỉnh sửa thiệp: ${link}\n` : ''}
${siteName}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#2b2024;line-height:1.6">
  <h2 style="color:#c2566e;font-weight:600">${escHtml(siteName)}</h2>
  <p>Chào ${escHtml(user.name)},</p>
  <p>Cảm ơn bạn! Chúng tôi đã nhận <b>${vnd(order.amount)}</b> cho đơn <b>${memoOf(order)}</b>. Thiệp của bạn đã được nâng cấp <b>gói Cao cấp</b>.</p>
  ${link ? `<p style="text-align:center;margin:26px 0"><a href="${escHtml(link)}" style="background:#c2566e;color:#fff;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:600">Mở trình chỉnh sửa</a></p>` : ''}
</div>`;
  sendMail({ to: user.email, subject, text, html }).catch((err) => console.error('[email] Gửi biên nhận thất bại:', err.message));
}

// ------------------------------------------------------------ đối tác giới thiệu
const REF_DAYS = 60;

/** Ghi nhớ mã giới thiệu khi khách mở website bằng link ?ref=MÃ */
export function referralCookie({ secure }) {
  return (req, res, next) => {
    const ref = req.method === 'GET' && typeof req.query.ref === 'string' ? normCode(req.query.ref) : '';
    if (ref && !req.path.startsWith('/api/')) {
      const p = q.partnerByCode.get(ref);
      if (p && p.active) res.append('Set-Cookie', `ref=${p.code}; Path=/; SameSite=Lax; Max-Age=${REF_DAYS * 86400}${secure ? '; Secure' : ''}`);
    }
    next();
  };
}

/** Gắn người dùng mới với đối tác đã giới thiệu (chỉ lần đầu) */
export function attachReferrer(userId, code) {
  const p = code ? q.partnerByCode.get(normCode(code)) : null;
  if (p && p.active) q.setReferrer.run(p.id, userId);
}

const partnerStats = db.prepare(`
  SELECT
    (SELECT COUNT(*) FROM users WHERE referred_by = p.id) AS users,
    (SELECT COUNT(*) FROM orders WHERE partner_id = p.id AND status = 'paid') AS orders,
    (SELECT COALESCE(SUM(amount), 0) FROM orders WHERE partner_id = p.id AND status = 'paid') AS revenue,
    (SELECT COALESCE(SUM(commission), 0) FROM orders WHERE partner_id = p.id AND status = 'paid') AS commission
  FROM partners p WHERE p.id = ?`);
const partnerOrders = db.prepare(`SELECT code, amount, commission, paid_at FROM orders
                                  WHERE partner_id = ? AND status = 'paid' ORDER BY paid_at DESC LIMIT 200`);

export function partnerSummary(p) {
  const s = partnerStats.get(p.id);
  return {
    id: p.id, name: p.name, code: p.code, contact: p.contact, token: p.token,
    commissionPct: p.commission_pct, discountPct: p.discount_pct, active: !!p.active, createdAt: p.created_at,
    users: s.users, orders: s.orders, revenue: s.revenue, commission: s.commission,
    paidOut: p.paid_out, owed: Math.max(0, s.commission - p.paid_out),
  };
}

// ------------------------------------------------------------ API
export function billingRoutes(app, { json, requireApi, loadOwned, siteOrigin, siteName, limiter }) {
  app.get('/api/billing', requireApi, (req, res) => {
    const qt = quote(req.user.id);
    res.json({
      price: qt.price, discount: qt.discount, amount: qt.amount,
      partner: qt.partner ? { name: qt.partner.name, discountPct: qt.partner.discount_pct } : null,
      method: paymentMethod(),
    });
  });

  app.post('/api/invitations/:id/upgrade', requireApi, limiter, json, loadOwned, async (req, res) => {
    const inv = req.inv;
    if (inv.plan === 'premium') return res.status(400).json({ error: 'Thiệp này đã ở gói Cao cấp.' });
    const method = paymentMethod();
    if (!method) return res.status(503).json({ error: 'Website chưa bật thanh toán trực tuyến. Vui lòng liên hệ bộ phận hỗ trợ để nâng cấp.' });
    const origin = siteOrigin(req);
    if (!origin) return res.status(500).json({ error: 'Máy chủ chưa cấu hình BASE_URL nên chưa tạo được link thanh toán.' });

    const code = normCode(req.body?.partnerCode);
    if (code) {
      const p = q.partnerByCode.get(code);
      if (!p || !p.active) return res.status(400).json({ error: 'Mã giới thiệu không đúng hoặc đã hết hiệu lực.', field: 'partnerCode' });
      q.setReferrer.run(p.id, req.user.id);
    }

    const qt = quote(req.user.id);
    // dùng lại đơn đang chờ gần đây để không tạo nhiều link thanh toán
    let order = q.pendingOrderOf.get(inv.id, req.user.id, now() - 30 * 60e3);
    if (order && (order.amount !== qt.amount || order.provider !== method)) {
      q.setOrderStatus.run('cancelled', 'Đổi giá / phương thức thanh toán', order.id);
      order = null;
    }
    if (!order) {
      const commission = qt.partner ? Math.round((qt.amount * qt.partner.commission_pct) / 100) : 0;
      const { lastInsertRowid } = q.insertOrder.run(newOrderCode(), req.user.id, inv.id, 'premium', qt.price, qt.discount, qt.amount,
        qt.partner ? qt.partner.id : null, commission, qt.amount === 0 ? 'free' : method, now());
      order = q.orderById.get(Number(lastInsertRowid));
    }

    if (order.amount === 0) {
      markPaid(order, { ref: 'giam-100', origin, siteName });
      return res.json({ paid: true, order: orderOut(q.orderById.get(order.id)) });
    }

    if (method === 'payos') {
      if (!order.checkout_url) {
        try {
          const back = `${origin}/thanh-toan/ket-qua?order=${order.code}`;
          const link = await createPaymentLink(order, { returnUrl: back, cancelUrl: `${back}&cancel=1` });
          q.setOrderCheckout.run(String(link.checkoutUrl || ''), String(link.paymentLinkId || ''), order.id);
          order = q.orderById.get(order.id);
        } catch (err) {
          console.error('[thanh toán]', err.message);
          q.setOrderStatus.run('cancelled', 'Không tạo được link thanh toán', order.id);
          return res.status(502).json({ error: 'Không kết nối được cổng thanh toán, vui lòng thử lại sau ít phút.' });
        }
      }
      return res.json({ order: orderOut(order), checkoutUrl: order.checkout_url });
    }

    const bank = bankAccount();
    const memo = memoOf(order);
    res.json({
      order: orderOut(order),
      bank: { ...bank, memo, qr: QR.vietqr({ bin: bank.bin, account: bank.account, amount: order.amount, message: memo }) },
    });
  });

  // Trang kết quả gọi để biết đơn đã thanh toán chưa (hỏi thẳng PayOS phòng khi webhook chưa tới)
  app.get('/api/orders/:code', requireApi, async (req, res) => {
    const order = q.orderByCode.get(Number(req.params.code) || 0);
    if (!order || order.user_id !== req.user.id) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (order.status === 'pending' && order.provider === 'payos' && payosConfigured()) {
      try {
        const info = await paymentInfo(order);
        if (info.status === 'PAID' || Number(info.amountPaid) >= order.amount) {
          markPaid(order, { ref: String(info.id || ''), origin: siteOrigin(req), siteName });
        } else if (info.status === 'CANCELLED' || info.status === 'EXPIRED') {
          q.setOrderStatus.run(info.status === 'CANCELLED' ? 'cancelled' : 'expired', '', order.id);
        }
      } catch (err) {
        console.warn('[thanh toán] Không kiểm tra được đơn', order.code, err.message);
      }
    }
    res.json({ order: orderOut(q.orderById.get(order.id)) });
  });

  // PayOS gọi về khi có tiền vào (cấu hình URL này trong my.payos.vn → Kênh thanh toán → Webhook)
  app.post('/api/payos/webhook', json, (req, res) => {
    if (!verifyWebhook(req.body)) return res.status(400).json({ success: false, error: 'Chữ ký không hợp lệ' });
    const d = req.body.data;
    const order = q.orderByCode.get(Number(d.orderCode) || 0);
    if (!order) return res.json({ success: true }); // dữ liệu thử của PayOS khi xác nhận webhook
    if ((d.code ?? req.body.code) === '00' && Number(d.amount) >= order.amount) {
      markPaid(order, { ref: String(d.reference || d.paymentLinkId || ''), origin: siteOrigin(req), siteName });
    } else {
      console.warn(`[thanh toán] Đơn ${memoOf(order)}: nhận ${d.amount} (cần ${order.amount}), mã ${d.code}`);
    }
    res.json({ success: true });
  });

  // Đối tác xem số liệu giới thiệu của mình bằng link bí mật
  app.get('/api/partner/:token', (req, res) => {
    const p = q.partnerByToken.get(String(req.params.token).slice(0, 64));
    if (!p) return res.status(404).json({ error: 'Link không hợp lệ.' });
    const origin = siteOrigin(req) || '';
    res.json({
      partner: { ...partnerSummary(p), token: undefined, contact: undefined, link: `${origin}/?ref=${p.code}` },
      orders: partnerOrders.all(p.id).map((o) => ({ code: o.code, amount: o.amount, commission: o.commission, paidAt: o.paid_at })),
    });
  });
}

/** Đơn chuyển khoản chưa trả quá 7 ngày → hết hạn */
export function scheduleOrderCleanup() {
  const run = () => q.expireOrders.run(now() - 7 * 864e5);
  run();
  setInterval(run, 6 * 3600e3).unref();
}
