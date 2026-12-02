// Kiểm thử lưu ảnh trên cloud (giao thức S3, như Cloudflare R2) bằng một máy chủ S3 giả chạy trên máy,
// và sao lưu CSDL kèm bản trên cloud.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startApp, PNG } from './support.js';

const objects = new Map(); // "/bucket/key" → { body, type }
const log = [];
const s3 = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const key = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    log.push({ method: req.method, key, auth: req.headers.authorization || '' });
    if (!String(req.headers.authorization).startsWith('AWS4-HMAC-SHA256 Credential=TESTKEY/')) {
      res.writeHead(403); res.end('<Error>AccessDenied</Error>'); return;
    }
    if (req.method === 'PUT') {
      objects.set(key, { body: Buffer.concat(chunks), type: req.headers['content-type'] });
      res.writeHead(200); res.end(); return;
    }
    if (req.method === 'DELETE') { objects.delete(key); res.writeHead(204); res.end(); return; }
    const obj = objects.get(key);
    if (!obj) { res.writeHead(404); res.end('<Error>NoSuchKey</Error>'); return; }
    res.writeHead(200, { 'Content-Type': obj.type, 'Content-Length': obj.body.length });
    res.end(obj.body);
  });
});
await new Promise((r) => s3.listen(0, '127.0.0.1', r));

let ctx;
let InviteRenderer;
before(async () => {
  ctx = await startApp({
    STORAGE_DRIVER: 's3',
    S3_ENDPOINT: `http://127.0.0.1:${s3.address().port}`,
    S3_BUCKET: 'thiep-test',
    S3_ACCESS_KEY_ID: 'TESTKEY',
    S3_SECRET_ACCESS_KEY: 'testsecret',
  });
  ({ InviteRenderer } = await import('../lib/renderer-node.js'));
});
after(async () => {
  await ctx.close();
  await new Promise((r) => s3.close(r));
});

test('ảnh tải lên được lưu trên cloud, phục vụ qua /uploads và xoá cùng thiệp', async () => {
  const { client, register, tmp } = ctx;
  const c = client();
  await register(c, 'Cloud', 'cloud@example.com');
  const r = await c('POST', '/api/upload', PNG, { 'Content-Type': 'image/png' });
  assert.equal(r.status, 200);
  const name = r.json.url.split('/').pop();
  assert.ok(objects.has(`/thiep-test/${name}`), 'tệp nằm trong bucket');
  assert.equal(objects.get(`/thiep-test/${name}`).type, 'image/png');
  assert.ok(!fs.existsSync(path.join(tmp, 'uploads', name)), 'không lưu trên ổ đĩa máy chủ');
  assert.ok(log.at(-1).auth.includes('/s3/aws4_request'), 'yêu cầu được ký theo chuẩn S3');

  const img = await fetch(`${ctx.base}${r.json.url}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await img.arrayBuffer()), PNG);
  assert.equal((await fetch(`${ctx.base}/uploads/${'0'.repeat(24)}.png`)).status, 404);

  const data = { ...InviteRenderer.sampleData('blush'), gallery: [r.json.url] };
  const { id } = (await c('POST', '/api/invitations', { data })).json;
  assert.equal((await c('DELETE', `/api/invitations/${id}`)).status, 200);
  assert.ok(!objects.has(`/thiep-test/${name}`), 'xoá thiệp thì xoá ảnh trên cloud');
});

test('sao lưu: bản sao CSDL đọc được và có bản trên cloud', async () => {
  const { client, register, q, tmp } = ctx;
  const admin = client();
  const user = await register(admin, 'Quản Trị', 'admin-cloud@example.com');
  q.setRole.run('admin', user.id);

  const r = await admin('POST', '/api/admin/backups');
  assert.equal(r.status, 200);
  assert.equal(r.json.backup.cloud, true);
  const { name } = r.json.backup;
  assert.ok(objects.has(`/thiep-test/backups/${name}`), 'bản sao lưu được tải lên cloud');

  const copy = new DatabaseSync(path.join(tmp, 'backups', name), { readOnly: true });
  try {
    assert.ok(copy.prepare('SELECT COUNT(*) AS n FROM users').get().n >= 2);
  } finally {
    copy.close();
  }
  const stats = await admin('GET', '/api/admin/stats');
  assert.equal(stats.json.system.storage.driver, 's3');
  assert.equal(stats.json.system.lastBackup.name, name);
});
