// Đăng nhập bằng Google (OAuth 2.0 / OpenID Connect, luồng "authorization code" + PKCE).
// Cần GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET (tạo ở Google Cloud Console → APIs & Services → Credentials,
// loại "Web application", Authorized redirect URI: <BASE_URL>/auth/google/callback).
import crypto from 'node:crypto';

const AUTH_URL = () => process.env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token';
const ISSUERS = () => (process.env.GOOGLE_ISSUER ? [process.env.GOOGLE_ISSUER] : ['https://accounts.google.com', 'accounts.google.com']);

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const random = () => b64url(crypto.randomBytes(32));

/** Tạo link chuyển sang Google + dữ liệu cần lưu tạm trong cookie để kiểm tra khi Google trả về */
export function startLogin({ redirectUri, next }) {
  const state = random();
  const nonce = random();
  const verifier = random();
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest()),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return { url: `${AUTH_URL()}?${params}`, pending: { state, nonce, verifier, next } };
}

export const encodePending = (p) => b64url(JSON.stringify(p));
export function decodePending(s) {
  try {
    const p = JSON.parse(Buffer.from(String(s || ''), 'base64url').toString('utf8'));
    return p && typeof p.state === 'string' && typeof p.verifier === 'string' && typeof p.nonce === 'string' ? p : null;
  } catch { return null; }
}

const sameString = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export class GoogleLoginError extends Error {
  constructor(code, detail) { super(detail || code); this.code = code; }
}

/**
 * Google trả về ?code=…&state=… → đổi code lấy id_token rồi kiểm tra.
 * id_token nhận trực tiếp từ máy chủ Google qua HTTPS (kèm client secret) nên theo chuẩn OpenID Connect
 * không cần kiểm tra chữ ký; vẫn kiểm tra người phát hành, ứng dụng nhận, hạn dùng, nonce.
 * Trả về { sub, email, emailVerified, name }
 */
export async function finishLogin({ query, pending, redirectUri }) {
  if (query.error) throw new GoogleLoginError(query.error === 'access_denied' ? 'cancelled' : 'failed', query.error);
  if (!pending || !query.state || !sameString(query.state, pending.state)) throw new GoogleLoginError('state');
  if (!query.code) throw new GoogleLoginError('failed', 'thiếu code');

  let res;
  try {
    res = await fetch(TOKEN_URL(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        code: String(query.code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: pending.verifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    throw new GoogleLoginError('failed', `không kết nối được Google: ${err.message}`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id_token) throw new GoogleLoginError('failed', `Google từ chối: ${body.error || res.status}`);

  let claims;
  try {
    claims = JSON.parse(Buffer.from(String(body.id_token).split('.')[1], 'base64url').toString('utf8'));
  } catch {
    throw new GoogleLoginError('failed', 'id_token không đọc được');
  }
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!ISSUERS().includes(claims.iss)) throw new GoogleLoginError('failed', 'sai người phát hành');
  if (!aud.includes(process.env.GOOGLE_CLIENT_ID)) throw new GoogleLoginError('failed', 'sai ứng dụng nhận');
  if (!(Number(claims.exp) * 1000 > Date.now())) throw new GoogleLoginError('failed', 'id_token hết hạn');
  if (!claims.nonce || !sameString(claims.nonce, pending.nonce)) throw new GoogleLoginError('failed', 'sai nonce');
  if (!claims.sub || !claims.email) throw new GoogleLoginError('failed', 'thiếu thông tin tài khoản');
  return {
    sub: String(claims.sub),
    email: String(claims.email).toLowerCase(),
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    name: String(claims.name || claims.given_name || '').trim(),
  };
}
