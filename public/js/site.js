// Dùng chung cho các trang giới thiệu (trang chủ, mẫu thiệp, cẩm nang, công cụ)
(function () {
  'use strict';
  const nav = document.querySelector('.nav');
  if (nav) addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });

  // đã đăng nhập: thay nút "Đăng nhập / Tạo thiệp" bằng lối vào "Thiệp của tôi"
  fetch('/api/me').then((r) => r.json()).then(({ user }) => {
    const cta = document.getElementById('navCta');
    if (user && cta) cta.innerHTML = '<a class="btn btn-primary" href="/dashboard">Thiệp của tôi</a>';
  }).catch(() => {});
})();
