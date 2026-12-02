// Cấp quyền quản trị cho một tài khoản đã đăng ký (và mở khoá nếu tài khoản đang bị khoá).
// Chạy: npm run make-admin -- email@cua-ban.com
import { q } from '../db.js';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Cách dùng: npm run make-admin -- email@cua-ban.com');
  process.exit(1);
}
const user = q.userByEmail.get(email);
if (!user) {
  console.error(`Không tìm thấy tài khoản ${email}. Hãy đăng ký trên website trước rồi chạy lại lệnh này.`);
  process.exit(1);
}
q.setRole.run('admin', user.id);
if (user.disabled) q.setDisabled.run(0, user.id);
console.log(`Đã cấp quyền quản trị cho ${user.name} <${email}>${user.disabled ? ' (đồng thời mở khoá tài khoản)' : ''}.`);
console.log('Đăng nhập rồi mở trang /admin.');
