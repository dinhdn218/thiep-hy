// Lưu ảnh/nhạc tải lên: trên ổ đĩa máy chủ (mặc định) hoặc trên cloud tương thích S3
// (Cloudflare R2, AWS S3, DigitalOcean Spaces, Backblaze B2…).
// Đường dẫn trong thiệp luôn là /uploads/<tên-tệp>, nên đổi nơi lưu không làm hỏng thiệp cũ.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { AwsClient } from 'aws4fetch';
import { DATA_DIR } from '../db.js';

export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const NAME_RE = /^[a-f0-9]{24}\.(jpg|png|webp|gif|mp3|m4a|ogg)$/;
export const isUploadName = (name) => NAME_RE.test(String(name));
const CACHE = 'public, max-age=2592000, immutable';

function s3Config() {
  const env = process.env;
  if (env.STORAGE_DRIVER !== 's3') return null;
  const missing = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`STORAGE_DRIVER=s3 nhưng thiếu biến môi trường: ${missing.join(', ')}`);
  return {
    endpoint: env.S3_ENDPOINT.replace(/\/+$/, ''),
    bucket: env.S3_BUCKET,
    region: env.S3_REGION || 'auto',
    publicUrl: (env.S3_PUBLIC_URL || '').replace(/\/+$/, ''),
    client: new AwsClient({
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      service: 's3',
      region: env.S3_REGION || 'auto',
    }),
  };
}

let cached;
function cfg() {
  if (cached === undefined) cached = s3Config();
  return cached;
}

export const storageInfo = () => {
  const c = cfg();
  return c ? { driver: 's3', bucket: c.bucket, endpoint: c.endpoint, publicUrl: c.publicUrl || null } : { driver: 'local' };
};
export const isCloud = () => !!cfg();

const objectUrl = (c, key) => `${c.endpoint}/${encodeURIComponent(c.bucket)}/${key.split('/').map(encodeURIComponent).join('/')}`;

async function s3(method, key, init = {}) {
  const c = cfg();
  const res = await c.client.fetch(objectUrl(c, key), { method, ...init });
  return res;
}

/** Lưu một tệp. `key` có thể có thư mục con (vd. "backups/app.db") khi dùng cloud. */
export async function put(key, buffer, contentType) {
  if (isCloud()) {
    const res = await s3('PUT', key, { body: buffer, headers: { 'Content-Type': contentType, 'Cache-Control': CACHE } });
    if (!res.ok) throw new Error(`Không lưu được tệp lên cloud (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    return;
  }
  const file = path.join(UPLOAD_DIR, path.basename(key));
  await fs.promises.writeFile(file, buffer);
}

export async function remove(key) {
  const local = path.join(UPLOAD_DIR, path.basename(key));
  await fs.promises.rm(local, { force: true });
  if (isCloud()) {
    const res = await s3('DELETE', key);
    if (!res.ok && res.status !== 404) throw new Error(`Không xoá được tệp trên cloud (HTTP ${res.status})`);
  }
}

/** Đọc toàn bộ nội dung một tệp đã tải lên (dùng khi tải album về dạng .zip) */
export async function read(name) {
  const local = path.join(UPLOAD_DIR, path.basename(name));
  if (!isCloud() || fs.existsSync(local)) return fs.promises.readFile(local);
  const res = await s3('GET', name);
  if (!res.ok) throw new Error(`Không đọc được tệp trên cloud (HTTP ${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/** Trả tệp cho trình duyệt: từ ổ đĩa, chuyển hướng tới CDN công khai, hoặc chuyển tiếp từ bucket riêng tư. */
export async function serve(name, req, res) {
  if (!isUploadName(name)) return res.status(404).end();
  const local = path.join(UPLOAD_DIR, name);
  // tệp cũ còn trên ổ đĩa (trước khi chuyển sang cloud) vẫn được phục vụ bình thường
  if (!isCloud() || fs.existsSync(local)) {
    return res.sendFile(local, { maxAge: '30d', immutable: true }, (err) => {
      if (err && !res.headersSent) res.status(err.statusCode === 404 || err.code === 'ENOENT' ? 404 : 500).end();
    });
  }
  const c = cfg();
  if (c.publicUrl) {
    res.set('Cache-Control', 'public, max-age=86400');
    return res.redirect(302, `${c.publicUrl}/${name}`);
  }
  const headers = {};
  if (req.headers.range) headers.Range = req.headers.range;
  const upstream = await s3('GET', name, { headers });
  if (!upstream.ok) return res.status(upstream.status === 404 ? 404 : 502).end();
  res.status(upstream.status);
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
    const v = upstream.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  res.setHeader('Cache-Control', CACHE);
  Readable.fromWeb(upstream.body).pipe(res);
}
