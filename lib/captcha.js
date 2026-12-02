// Chống spam cho các biểu mẫu công khai:
//  1. Bẫy "honeypot": ô nhập ẩn tên "website" – người thật không thấy nên để trống, bot thường điền vào.
//  2. Cloudflare Turnstile (miễn phí, không bắt người dùng chọn hình) – bật khi có TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY.
const VERIFY_URL = () => process.env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const captchaSiteKey = () => (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : null);

export const isBot = (body) => typeof body?.website === 'string' && body.website.trim() !== '';

export async function verifyCaptcha(token) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!captchaSiteKey()) return true; // chưa bật captcha
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  try {
    const res = await fetch(VERIFY_URL(), {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    return data.success === true;
  } catch (err) {
    console.warn('[captcha] Không kết nối được Cloudflare Turnstile:', err.message);
    return false;
  }
}

/**
 * Middleware cho biểu mẫu công khai.
 * silent=true: bot rơi vào bẫy được trả "thành công" giả để không biết mình bị chặn.
 */
export function guard({ silent = false } = {}) {
  return async (req, res, next) => {
    if (isBot(req.body)) {
      return silent ? res.json({ ok: true }) : res.status(400).json({ error: 'Yêu cầu không hợp lệ.' });
    }
    if (!(await verifyCaptcha(req.body?.captchaToken))) {
      return res.status(400).json({ error: 'Không xác minh được bạn không phải robot. Vui lòng thử lại.', field: 'captcha' });
    }
    next();
  };
}
