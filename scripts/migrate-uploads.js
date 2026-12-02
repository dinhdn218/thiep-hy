// Chuyển ảnh/nhạc đang lưu trên ổ đĩa máy chủ (data/uploads) lên cloud S3/R2.
// Đồng thời ghi nhận chủ sở hữu cho các tệp được tải lên trước khi có tính năng hạn mức dung lượng.
//
// Chạy:  npm run migrate-uploads                    → tải lên cloud, vẫn giữ bản trên máy
//        npm run migrate-uploads -- --delete-local  → xoá bản trên máy sau khi tải lên thành công
// Có thể chạy lại nhiều lần một cách an toàn.
import fs from 'node:fs';
import path from 'node:path';
import { db, q } from '../db.js';
import * as storage from '../lib/storage.js';
import { referencedUploads } from '../lib/accounts.js';

const TYPES = {
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
};
const deleteLocal = process.argv.includes('--delete-local');
const files = fs.readdirSync(storage.UPLOAD_DIR).filter(storage.isUploadName);

// 1. Ghi nhận chủ sở hữu cho tệp cũ (dựa vào thiệp đang dùng tệp đó)
const known = new Set(db.prepare('SELECT name FROM uploads').all().map((r) => r.name));
const owners = new Map();
for (const inv of db.prepare('SELECT user_id, data FROM invitations ORDER BY id').all()) {
  for (const name of referencedUploads(inv.data)) if (!owners.has(name)) owners.set(name, inv.user_id);
}
let backfilled = 0;
let orphans = 0;
for (const name of files) {
  if (known.has(name)) continue;
  if (!owners.has(name)) { orphans++; continue; }
  const st = fs.statSync(path.join(storage.UPLOAD_DIR, name));
  q.insertUpload.run(name, owners.get(name), st.size, TYPES[path.extname(name)], Math.round(st.mtimeMs));
  backfilled++;
}
console.log(`Tệp trên máy: ${files.length} · ghi nhận chủ sở hữu thêm: ${backfilled} · không thiệp nào dùng: ${orphans}`);

// 2. Tải lên cloud
if (!storage.isCloud()) {
  console.log('Chưa cấu hình lưu trữ cloud (STORAGE_DRIVER=s3 và các biến S3_*) nên bỏ qua bước tải lên.');
  process.exit(0);
}
const { bucket } = storage.storageInfo();
console.log(`Đang tải ${files.length} tệp lên bucket "${bucket}"…`);
let ok = 0;
let failed = 0;
for (const name of files) {
  const file = path.join(storage.UPLOAD_DIR, name);
  try {
    await storage.put(name, await fs.promises.readFile(file), TYPES[path.extname(name)]);
    if (deleteLocal) fs.rmSync(file);
    ok++;
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}: ${err.message}`);
  }
}
console.log(`Xong: ${ok} tệp thành công, ${failed} lỗi.${deleteLocal ? '' : ' Bản trên máy vẫn được giữ (thêm --delete-local để xoá).'}`);
process.exit(failed ? 1 : 0);
