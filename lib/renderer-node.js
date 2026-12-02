// Nạp bộ dựng thiệp (viết cho trình duyệt) vào Node để dùng dữ liệu mẫu ở seed & test.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'js');
const require = createRequire(import.meta.url);
const ctx = { self: {} };
vm.createContext(ctx);
const files = [
  ['qrcode.js', require.resolve('qrcode-generator')],
  ...['lunar.js', 'qr.js', 'invite-render.js', 'plans.js'].map((f) => [f, path.join(dir, f)]),
];
for (const [name, file] of files) {
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: name });
}

export const InviteRenderer = ctx.self.InviteRenderer;
export const Lunar = ctx.self.Lunar;
export const QR = ctx.self.QR;
export const Plans = ctx.self.Plans;
