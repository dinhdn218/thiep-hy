// Báo ngay cho cô dâu chú rể qua email khi có khách xác nhận tham dự hoặc gửi lời chúc.
// Bật/tắt riêng từng loại trong trình chỉnh sửa (mục 8). Mỗi thiệp gửi tối đa NOTIFY_DAILY_LIMIT
// email/ngày để hộp thư không bị ngập khi thiệp được chia sẻ rộng (xem đầy đủ ở trang quản lý khách).
import { sendMail } from './mailer.js';

const DAILY_LIMIT = () => Math.max(1, Number(process.env.NOTIFY_DAILY_LIMIT) || 30);
const sent = new Map(); // "idThiệp:ngày" → số email đã gửi

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SIDE = { groom: 'Nhà trai', bride: 'Nhà gái' };

/** Còn được gửi email hôm nay không; trả về số thứ tự email trong ngày (0 = hết lượt) */
function takeQuota(invId) {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${invId}:${day}`;
  if (sent.size > 5000) for (const k of sent.keys()) if (!k.endsWith(day)) sent.delete(k);
  const n = (sent.get(key) || 0) + 1;
  if (n > DAILY_LIMIT()) return 0;
  sent.set(key, n);
  return n;
}

export function rsvpNotification({ couple, rsvp, guest, updated, manageUrl, editUrl, siteName, last }) {
  const status = rsvp.attending ? `sẽ đến dự (${rsvp.guests} người)` : 'không đến dự được';
  const subject = `${rsvp.name} ${updated ? 'cập nhật: ' : ''}${status} – thiệp ${couple}`;
  const rows = [
    ['Khách', rsvp.name],
    guest && guest.name !== rsvp.name ? ['Trong danh sách khách', guest.name] : null,
    ['Tham dự', rsvp.attending ? `Có – ${rsvp.guests} người` : 'Không'],
    rsvp.side ? ['Khách của', SIDE[rsvp.side]] : null,
    rsvp.phone ? ['Số điện thoại', rsvp.phone] : null,
    rsvp.note ? ['Lời nhắn', rsvp.note] : null,
  ].filter(Boolean);
  return build({ subject, heading: updated ? 'Khách vừa cập nhật phản hồi' : 'Có khách vừa xác nhận tham dự', rows, button: 'Xem danh sách khách', link: manageUrl, editUrl, siteName, last });
}

export function wishNotification({ couple, wish, pending, manageUrl, editUrl, siteName, last }) {
  const subject = `${wish.name} vừa gửi lời chúc – thiệp ${couple}`;
  const rows = [['Từ', wish.name], ['Lời chúc', wish.message]];
  const extra = pending ? 'Lời chúc đang chờ bạn duyệt – bấm "Duyệt & hiện" ở trang quản lý để hiện trên thiệp.' : '';
  return build({ subject, heading: 'Có lời chúc mới', rows, extra, button: pending ? 'Duyệt lời chúc' : 'Xem lời chúc', link: manageUrl, editUrl, siteName, last });
}

function build({ subject, heading, rows, extra = '', button, link, editUrl, siteName, last }) {
  const limitNote = last ? `Thiệp đã gửi ${DAILY_LIMIT()} email thông báo hôm nay – các phản hồi tiếp theo trong ngày chỉ hiện ở trang quản lý.` : '';
  const off = `Không muốn nhận email này? Tắt trong trình chỉnh sửa thiệp → mục "Xác nhận tham dự & lời chúc": ${editUrl}`;
  const text = [heading, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', extra, `${button}: ${link}`, '', limitNote, off, '', siteName]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#2b2024;line-height:1.6">
  <h2 style="color:#c2566e;font-weight:600;margin-bottom:4px">${escHtml(heading)}</h2>
  <table style="border-collapse:collapse;width:100%;margin:12px 0">${rows.map(([k, v]) => `
    <tr><td style="padding:6px 12px 6px 0;color:#75666b;vertical-align:top;white-space:nowrap">${escHtml(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${escHtml(v)}</td></tr>`).join('')}
  </table>
  ${extra ? `<p>${escHtml(extra)}</p>` : ''}
  <p style="text-align:center;margin:24px 0"><a href="${escHtml(link)}" style="background:#c2566e;color:#fff;padding:11px 24px;border-radius:999px;text-decoration:none;font-weight:600">${escHtml(button)}</a></p>
  ${limitNote ? `<p style="font-size:13px;color:#a8641c">${escHtml(limitNote)}</p>` : ''}
  <p style="font-size:12.5px;color:#75666b">Không muốn nhận email này? Tắt trong <a href="${escHtml(editUrl)}" style="color:#75666b">trình chỉnh sửa thiệp</a> → mục "Xác nhận tham dự &amp; lời chúc".<br>${escHtml(siteName)}</p>
</div>`;
  return { subject: subject.slice(0, 180), text, html };
}

/**
 * Gửi thông báo cho chủ thiệp (không chặn phản hồi cho khách; lỗi chỉ ghi log).
 * kind: 'rsvp' | 'wish'
 */
export function notifyOwner({ owner, inv, data, kind, origin, couple, siteName, ...rest }) {
  const enabled = kind === 'rsvp' ? data.notifyRsvp !== false : data.notifyWishes !== false;
  if (!enabled || !owner || owner.disabled || !owner.email || !origin) return false;
  const n = takeQuota(inv.id);
  if (!n) return false;
  const common = {
    couple,
    siteName,
    manageUrl: `${origin}/manage/${inv.id}#${kind === 'rsvp' ? (rest.guest ? 'guests' : 'rsvp') : 'wishes'}`,
    editUrl: `${origin}/editor/${inv.id}`,
    last: n === DAILY_LIMIT(),
  };
  const mail = kind === 'rsvp' ? rsvpNotification({ ...common, ...rest }) : wishNotification({ ...common, ...rest });
  sendMail({ to: owner.email, ...mail }).catch((err) => console.error('[email] Gửi thông báo thất bại:', err.message));
  return true;
}

export const _resetNotifyQuota = () => sent.clear();
