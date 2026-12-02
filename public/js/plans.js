// Gói Miễn phí / Cao cấp: giới hạn của từng gói và cách áp dụng lên thiệp mà khách mời thấy.
// Dùng chung cho máy chủ (trang thiệp công khai) và trình duyệt (trình chỉnh sửa, bảng giá).
// Cần nạp sau invite-render.js.
(function (root, factory) {
  root.Plans = factory(root.InviteRenderer);
})(typeof self !== 'undefined' ? self : this, function (R) {
  'use strict';

  const LIMITS = {
    free: { gallery: 6, guestAlbum: 30 },
    premium: { gallery: 20, guestAlbum: 1000 },
  };
  const isPremium = (plan) => plan === 'premium';
  const limits = (plan) => LIMITS[isPremium(plan) ? 'premium' : 'free'];
  const isPremiumTemplate = (t) => !!(R.TEMPLATES[t] && R.TEMPLATES[t].premium);
  const templateNames = (premium) => Object.values(R.TEMPLATES).filter((t) => !!t.premium === premium).map((t) => t.name);

  function hasCustomStyle(d) {
    const s = (d && d.style) || {};
    return /^#[0-9a-f]{6}$/i.test(s.accent || '') || !!R.FONTS.script[s.script] || !!R.FONTS.head[s.head];
  }

  /** Những tính năng Cao cấp thiệp đang dùng (để nhắc nâng cấp) */
  function premiumUsage(d) {
    d = d || {};
    const out = [];
    if (isPremiumTemplate(d.template)) out.push({ key: 'template', label: `Mẫu thiệp "${R.TEMPLATES[d.template].name}"` });
    if (hasCustomStyle(d)) out.push({ key: 'style', label: 'Màu sắc / phông chữ tự chọn' });
    if (R.safeUrl(d.music && d.music.url)) out.push({ key: 'music', label: 'Nhạc nền' });
    const n = (d.gallery || []).filter(Boolean).length;
    if (n > LIMITS.free.gallery) out.push({ key: 'gallery', label: `Album ${n} ảnh (gói miễn phí hiện ${LIMITS.free.gallery} ảnh đầu)` });
    return out;
  }

  /** Dữ liệu thiệp khách mời thấy: gói miễn phí dùng mẫu cơ bản, không nhạc, album rút gọn */
  function apply(d, plan) {
    if (isPremium(plan) || !d) return d;
    const out = JSON.parse(JSON.stringify(d));
    if (isPremiumTemplate(out.template)) out.template = 'blush';
    out.style = {};
    if (out.music) out.music = { url: '' };
    if (Array.isArray(out.gallery)) out.gallery = out.gallery.slice(0, LIMITS.free.gallery);
    return out;
  }

  // Bảng so sánh hiển thị ở trang chủ và hộp thoại nâng cấp: [tính năng, miễn phí, cao cấp]
  const FEATURES = [
    ['Mẫu thiệp', `${templateNames(false).length} mẫu cơ bản`, `Thêm ${templateNames(true).length} mẫu cao cấp: ${templateNames(true).join(', ')}`],
    ['Tự chọn màu chủ đạo & phông chữ', '–', '✓'],
    ['Nhạc nền', '–', '✓'],
    ['Album ảnh cưới', `${LIMITS.free.gallery} ảnh`, `${LIMITS.premium.gallery} ảnh`],
    ['Album ảnh khách chụp', `${LIMITS.free.guestAlbum} ảnh`, `${LIMITS.premium.guestAlbum.toLocaleString('vi-VN')} ảnh`],
    ['Dòng "Tạo thiệp tại …" cuối thiệp', 'Có', 'Không'],
    ['Xác nhận tham dự, lời chúc, VietQR, link riêng từng khách, xếp bàn, song ngữ Việt – Anh', '✓', '✓'],
  ];

  return { LIMITS, limits, isPremium, isPremiumTemplate, premiumUsage, apply, FEATURES };
});
