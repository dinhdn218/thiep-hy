// Gửi email qua SMTP (Gmail, Zoho, SendGrid, Amazon SES, Mailgun…).
// Chưa cấu hình SMTP: khi chạy thử email được in ra cửa sổ server để bạn bấm link.
import nodemailer from 'nodemailer';

export const outbox = []; // email gần nhất ở chế độ chạy thử (dùng cho kiểm thử)
let transport;

export const mailConfigured = () => !!process.env.SMTP_HOST;

function getTransport() {
  if (!mailConfigured()) return null;
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === '1' || port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

export async function sendMail({ to, subject, text, html }) {
  const t = getTransport();
  if (!t) {
    outbox.push({ to, subject, text, html, at: Date.now() });
    if (outbox.length > 50) outbox.shift();
    if (process.env.NODE_ENV === 'production') {
      console.warn(`[email] Chưa cấu hình SMTP – không gửi được email "${subject}".`);
    } else if (!process.env.NODE_TEST_CONTEXT) {
      console.log(`\n──── EMAIL (chạy thử – chưa cấu hình SMTP nên chỉ in ra đây) ────\nTới: ${to}\nTiêu đề: ${subject}\n\n${text}\n────────────────────────────────────────────\n`);
    }
    return { delivered: false };
  }
  await t.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text, html });
  return { delivered: true };
}

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function resetPasswordEmail({ name, link, siteName, minutes }) {
  const text = `Chào ${name},

Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản ${siteName} của bạn.
Bấm vào link dưới đây để đặt mật khẩu mới (link có hiệu lực trong ${minutes} phút và chỉ dùng được một lần):

${link}

Nếu bạn không yêu cầu, hãy bỏ qua email này – mật khẩu của bạn vẫn giữ nguyên.

${siteName}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#2b2024;line-height:1.6">
  <h2 style="color:#c2566e;font-weight:600">${escHtml(siteName)}</h2>
  <p>Chào ${escHtml(name)},</p>
  <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Bấm nút dưới đây để đặt mật khẩu mới:</p>
  <p style="text-align:center;margin:28px 0"><a href="${escHtml(link)}" style="background:#c2566e;color:#fff;padding:12px 26px;border-radius:999px;text-decoration:none;font-weight:600">Đặt lại mật khẩu</a></p>
  <p style="font-size:13px;color:#75666b">Link có hiệu lực trong ${minutes} phút và chỉ dùng được một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này – mật khẩu của bạn vẫn giữ nguyên.</p>
</div>`;
  return { subject: `Đặt lại mật khẩu ${siteName}`, text, html };
}
