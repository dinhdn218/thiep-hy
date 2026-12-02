// Tạo dữ liệu chạy thử: tài khoản demo + thiệp mẫu đã xuất bản tại /thiep/demo,
// và một tài khoản quản trị để thử trang /admin.
// Chạy: npm run seed     (chỉ dùng khi chạy thử trên máy – bị chặn khi NODE_ENV=production)
import { q } from './db.js';
import { hashPassword } from './lib/accounts.js';
import { InviteRenderer } from './lib/renderer-node.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Không chạy seed trên môi trường production (mật khẩu mẫu ai cũng biết).');
  console.error('Để tạo quản trị viên thật: đăng ký trên website rồi chạy  npm run make-admin -- email@cua-ban.com');
  process.exit(1);
}

const ACCOUNTS = [
  { email: 'demo@example.com', password: 'demo12345', name: 'Tài khoản demo', role: 'user' },
  { email: 'admin@example.com', password: 'admin12345', name: 'Quản trị viên', role: 'admin' },
];

const t = Date.now();
const users = {};
for (const a of ACCOUNTS) {
  let user = q.userByEmail.get(a.email);
  if (!user) {
    q.insertUser.run(a.email, a.name, await hashPassword(a.password), t, t);
    user = q.userByEmail.get(a.email);
    console.log(`Đã tạo tài khoản ${a.role === 'admin' ? 'quản trị' : 'demo'}: ${a.email} / ${a.password}`);
  } else {
    console.log(`Tài khoản đã có sẵn: ${a.email}`);
  }
  if (user.role !== a.role) q.setRole.run(a.role, user.id);
  users[a.role] = user;
}

if (q.invitationBySlug.get('demo')) {
  console.log('Thiệp demo đã có sẵn: /thiep/demo');
} else {
  const data = InviteRenderer.sampleData('blush');
  data.album = { enabled: true, moderation: false };
  data.bilingual = true;
  const { lastInsertRowid } = q.insertInvitation.run(users.user.id, 'demo', JSON.stringify(data), t, t);
  const id = Number(lastInsertRowid);
  q.updateInvitation.run('demo', JSON.stringify(data), 1, t, id);
  q.setPlan.run('premium', t, id); // thiệp demo ở gói Cao cấp để xem đủ tính năng

  const guests = [
    ['Trần Thu Trang', '0901000001', 1, 2, 'bride', ''],
    ['Phạm Quốc Bảo', '', 1, 1, 'groom', 'Ăn chay'],
    ['Gia đình chú Tư', '0901000003', 1, 4, 'groom', 'Có 2 bé'],
    ['Lê Hồng Nhung', '', 0, 0, 'bride', 'Đang công tác nước ngoài, chúc hai bạn hạnh phúc!'],
  ];
  guests.forEach(([name, phone, att, n, side, note], i) => q.insertRsvp.run(id, name, phone, att, n, side, note, t - i * 3600e3, null));
  [
    ['Thu Trang', 'Chúc hai bạn trăm năm hạnh phúc, sớm có tin vui nhé!'],
    ['Quốc Bảo', 'Mừng cho hai đứa! Hẹn gặp ở tiệc cưới, nhớ để dành chỗ cho tao.'],
    ['Hồng Nhung', 'Tiếc quá không về kịp, chúc hai bạn mãi yêu thương nhau như ngày đầu ♥'],
  ].forEach(([name, msg], i) => q.insertWish.run(id, name, msg, 0, t - i * 5400e3));
  console.log('Đã tạo thiệp demo: /thiep/demo');
}
