// Các trang giới thiệu dành cho công cụ tìm kiếm: trang chủ (render sẵn phía máy chủ), thư viện mẫu thiệp,
// cẩm nang cưới hỏi, công cụ miễn phí, cùng robots.txt, sitemap.xml, thẻ meta / Open Graph / JSON-LD.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { InviteRenderer, Plans, QR } from './renderer-node.js';
import { ARTICLES } from './content/articles.js';
import { TEMPLATE_PAGES } from './content/templates.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const VIEWS_DIR = path.join(ROOT, 'views');
const IS_PROD = process.env.NODE_ENV === 'production';
const T = InviteRenderer.TEMPLATES;
const TEMPLATE_KEYS = Object.keys(T);
const FREE_KEYS = TEMPLATE_KEYS.filter((k) => !T[k].premium);
const PREMIUM_KEYS = TEMPLATE_KEYS.filter((k) => T[k].premium);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
/** Bỏ dấu tiếng Việt để làm id / đường dẫn */
export const slugify = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const viDate = (iso) => iso.split('-').reverse().join('/');
const vnd = (n) => Number(n).toLocaleString('vi-VN');

/** Địa chỉ gốc của website: BASE_URL khi chạy thật, nếu chưa đặt thì lấy theo yêu cầu */
export function originOf(req) {
  const base = String(process.env.BASE_URL || '').replace(/\/+$/, '');
  return base || `${req.protocol}://${req.get('host')}`;
}

// Ảnh tĩnh do `npm run snapshots` tạo; thiếu ảnh thì trang vẫn chạy (dùng iframe xem trước / bỏ og:image)
const fileCache = new Map();
function hasFile(rel) {
  if (IS_PROD && fileCache.has(rel)) return fileCache.get(rel);
  const ok = fs.existsSync(path.join(PUBLIC_DIR, rel));
  fileCache.set(rel, ok);
  return ok;
}
export const ogImageFor = (name) => (hasFile(`/img/og/${name}.jpg`) ? `/img/og/${name}.jpg` : '');
const thumbOf = (k) => (hasFile(`/img/tpl/${k}.webp`) ? `/img/tpl/${k}.webp` : '');

// ------------------------------------------------------------------ dữ liệu dùng chung
export const FAQ = [
  ['Sau khi gửi link, tôi còn sửa thiệp được không?', 'Được. Mọi thay đổi được lưu tự động và khách mời sẽ thấy nội dung mới ngay khi mở lại link.'],
  ['Khách mời có cần cài ứng dụng hay đăng nhập không?', 'Không. Khách chỉ cần bấm vào link là xem được thiệp trên điện thoại hoặc máy tính.'],
  ['Tôi có thể làm hai thiệp riêng cho nhà trai và nhà gái không?', 'Có. Trong phần cài đặt bạn chọn thứ tự tên (chú rể trước hoặc cô dâu trước). Bạn có thể tạo hai thiệp với hai thứ tự khác nhau.'],
  ['Gói Cao cấp khác gì gói Miễn phí?', 'Gói Miễn phí đã đủ để gửi thiệp, nhận xác nhận tham dự, lời chúc, hộp mừng cưới, link riêng từng khách, xếp bàn và song ngữ. Gói Cao cấp mở thêm 4 mẫu thiệp cao cấp, tự chọn màu và phông chữ, nhạc nền, album 20 ảnh cưới, album khách tới 1.000 ảnh và bỏ dòng giới thiệu cuối thiệp. Bạn cứ thử mọi tính năng Cao cấp trong trình chỉnh sửa trước khi quyết định.'],
  ['Thanh toán gói Cao cấp như thế nào?', 'Bấm "Nâng cấp" trong trình chỉnh sửa, quét mã VietQR bằng app ngân hàng bất kỳ. Thiệp được nâng cấp ngay khi tiền về (hoặc ngay sau khi chúng tôi xác nhận, nếu bạn chuyển khoản thủ công) và bạn nhận biên nhận qua email. Nếu được studio hoặc wedding planner giới thiệu, hãy nhập mã giới thiệu để được giảm giá.'],
  ['Làm sao biết bao nhiêu người sẽ đến?', 'Trang Quản lý khách thống kê số người tham dự, chia theo nhà trai / nhà gái và cho phép tải về file Excel.'],
];

const TOOLS = [
  { slug: 'doi-ngay-am-duong', name: 'Đổi ngày âm dương', title: 'Đổi ngày dương sang âm, âm sang dương – xem Can Chi ngày cưới',
    description: 'Công cụ đổi ngày dương lịch sang âm lịch và ngược lại theo lịch Việt Nam, xem Can Chi ngày tháng năm, lịch âm cả tháng và câu ghi ngày âm trên thiệp cưới.',
    short: 'Đổi ngày dương ↔ âm, xem Can Chi và câu ghi ngày âm lịch trên thiệp cưới.' },
  { slug: 'tao-ma-qr-mung-cuoi', name: 'Tạo mã QR mừng cưới', title: 'Tạo mã QR mừng cưới miễn phí (VietQR) – in lên thiệp, đặt bàn đón khách',
    description: 'Tạo mã QR mừng cưới VietQR miễn phí cho mọi ngân hàng Việt Nam, tải ảnh PNG để in lên thiệp cưới hoặc đặt ở bàn đón khách. Thông tin không gửi lên máy chủ.',
    short: 'Tạo mã VietQR nhận tiền mừng cưới, tải ảnh PNG để in lên thiệp.' },
];

const articleBySlug = new Map(ARTICLES.map((a) => [a.slug, a]));
const wordsOf = (html) => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
const readMinutes = (a) => Math.max(2, Math.round(wordsOf(a.body) / 220));

// ------------------------------------------------------------------ phần đầu trang (meta)
function gaId() {
  const id = String(process.env.GA_MEASUREMENT_ID || '').trim();
  return /^G-[A-Z0-9]{4,20}$/.test(id) ? id : '';
}
const token = (v) => String(process.env[v] || '').trim().replace(/[^A-Za-z0-9_\-=.]/g, '');

/**
 * Thẻ <title>, mô tả, canonical, Open Graph, Twitter, JSON-LD và (tuỳ chọn) Google Analytics.
 * @param {object} o path: đường dẫn chuẩn; image: đường dẫn ảnh chia sẻ; jsonLd: mảng đối tượng schema.org
 */
export function seoHead(req, o) {
  const origin = originOf(req);
  const url = origin + (o.path || '/');
  const siteName = process.env.SITE_NAME || 'Thiệp Hỷ';
  const image = o.image ? origin + o.image : '';
  const lines = [
    `<title>${esc(o.title)}</title>`,
    `<meta name="description" content="${esc(o.description)}">`,
    o.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="${o.type || 'website'}">`,
    `<meta property="og:site_name" content="${esc(siteName)}">`,
    '<meta property="og:locale" content="vi_VN">',
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:title" content="${esc(o.ogTitle || o.title)}">`,
    `<meta property="og:description" content="${esc(o.description)}">`,
  ];
  if (image) {
    lines.push(
      `<meta property="og:image" content="${esc(image)}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      `<meta property="og:image:alt" content="${esc(o.imageAlt || o.ogTitle || o.title)}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:image" content="${esc(image)}">`,
    );
  }
  if (o.article) {
    lines.push(`<meta property="article:published_time" content="${o.article.published}">`, `<meta property="article:modified_time" content="${o.article.updated}">`);
  }
  lines.push(
    '<meta name="theme-color" content="#c2566e">',
    '<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">',
    hasFile('/img/apple-touch-icon.png') ? '<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">' : '',
    '<link rel="manifest" href="/site.webmanifest">',
  );
  if (o.home) {
    if (token('GOOGLE_SITE_VERIFICATION')) lines.push(`<meta name="google-site-verification" content="${token('GOOGLE_SITE_VERIFICATION')}">`);
    if (token('BING_SITE_VERIFICATION')) lines.push(`<meta name="msvalidate.01" content="${token('BING_SITE_VERIFICATION')}">`);
  }
  for (const ld of o.jsonLd || []) lines.push(`<script type="application/ld+json">${json({ '@context': 'https://schema.org', ...ld })}</script>`);
  const ga = gaId();
  if (ga && !o.noindex) {
    lines.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga}');</script>`);
  }
  return lines.filter(Boolean).join('\n  ');
}

const orgLd = (origin) => ({
  '@type': 'Organization',
  '@id': `${origin}/#org`,
  name: process.env.SITE_NAME || 'Thiệp Hỷ',
  url: `${origin}/`,
  ...(hasFile('/img/icon-512.png') ? { logo: `${origin}/img/icon-512.png` } : {}),
});
function crumbsLd(origin, items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + p })),
  };
}
function crumbs(items) {
  return `<nav class="crumbs" aria-label="Đường dẫn">${items.map(([name, p], i) => (i < items.length - 1
    ? `<a href="${p}">${esc(name)}</a><span aria-hidden="true">›</span>` : `<span aria-current="page">${esc(name)}</span>`)).join('')}</nav>`;
}

// ------------------------------------------------------------------ khung trang
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com">\n  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,500;0,600;1,500&display=swap">';

function nav() {
  return `<nav class="nav">
    <div class="container nav-in">
      <a class="logo" href="/"><span class="logo-mark">囍</span>Thiệp Hỷ</a>
      <div class="nav-links">
        <a href="/mau-thiep-cuoi">Mẫu thiệp</a>
        <a href="/#tinh-nang">Tính năng</a>
        <a href="/#bang-gia">Bảng giá</a>
        <a href="/cam-nang">Cẩm nang</a>
        <a href="/cong-cu">Công cụ</a>
      </div>
      <div class="nav-cta" id="navCta">
        <a class="btn btn-text" href="/login">Đăng nhập</a>
        <a class="btn btn-primary" href="/dashboard?new=blush">Tạo thiệp<span class="hide-xs"> miễn phí</span></a>
      </div>
    </div>
  </nav>`;
}

export function footer() {
  const siteName = process.env.SITE_NAME || 'Thiệp Hỷ';
  return `<footer class="site-footer">
    <div class="container foot-grid">
      <div class="foot-brand">
        <a class="logo" href="/"><span class="logo-mark">囍</span>Thiệp Hỷ</a>
        <p>Tạo thiệp cưới online đẹp, miễn phí: chọn mẫu, điền thông tin, gửi link cho khách mời qua Zalo, Messenger. Nhận xác nhận tham dự và lời chúc ngay trên điện thoại.</p>
      </div>
      <div class="foot-col"><h4>Sản phẩm</h4>
        <a href="/mau-thiep-cuoi">Mẫu thiệp cưới online</a>
        <a href="/#bang-gia">Bảng giá</a>
        <a href="/dashboard?new=blush">Tạo thiệp miễn phí</a>
        <a href="/login">Đăng nhập</a>
      </div>
      <div class="foot-col"><h4>Cẩm nang cưới</h4>
        ${ARTICLES.slice(0, 5).map((a) => `<a href="/cam-nang/${a.slug}">${esc(shortTitle(a.title))}</a>`).join('\n        ')}
      </div>
      <div class="foot-col"><h4>Công cụ miễn phí</h4>
        ${TOOLS.map((t) => `<a href="/cong-cu/${t.slug}">${esc(t.name)}</a>`).join('\n        ')}
      </div>
    </div>
    <div class="container foot-bottom">
      <span>© ${new Date().getFullYear()} ${esc(siteName)}</span>
      <span><a href="/dieu-khoan">Điều khoản sử dụng</a> · <a href="/chinh-sach-bao-mat">Chính sách bảo mật</a></span>
    </div>
  </footer>`;
}
const shortTitle = (t) => t.split(/[:?(]/)[0].trim();

function layout(req, o) {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${seoHead(req, o)}
  ${FONTS}
  <link rel="stylesheet" href="/css/app.css">
</head>
<body class="site${o.bodyClass ? ` ${o.bodyClass}` : ''}">
  ${nav()}
  <main>
${o.body}
  </main>
  ${footer()}
  <script src="/js/site.js" defer></script>
  ${o.scripts || ''}
</body>
</html>`;
}

const ctaBand = (title = 'Sẵn sàng gửi lời mời đến người thân yêu?', text = 'Tạo thiệp đầu tiên của bạn ngay bây giờ – chỉ mất vài phút, hoàn toàn miễn phí.') => `
    <section class="section"><div class="container"><div class="cta-band">
      <h2>${esc(title)}</h2><p>${esc(text)}</p>
      <a class="btn btn-lg" href="/dashboard?new=blush">Tạo thiệp cưới miễn phí</a>
    </div></div></section>`;

// ------------------------------------------------------------------ thẻ mẫu thiệp, bảng giá, bài viết
const planPill = (k) => (T[k].premium ? '<span class="pill gold">★ Cao cấp</span>' : '<span class="pill muted">Miễn phí</span>');

function phone(k, { live = false } = {}) {
  const thumb = thumbOf(k);
  const alt = `Mẫu thiệp cưới online ${T[k].name}`;
  const inner = !live && thumb
    ? `<img src="${thumb}" alt="${esc(alt)}" width="390" height="832" loading="lazy" decoding="async">`
    : `<iframe src="/preview?template=${k}" loading="lazy" title="${esc(alt)}" tabindex="-1"></iframe>`;
  return `<div class="phone"><div class="phone-screen">${inner}</div></div>`;
}

export function templateCard(k) {
  return `<div class="tpl-card card">
          <a class="tpl-thumb" href="/mau-thiep-cuoi/${k}" aria-label="Xem mẫu ${esc(T[k].name)}">${phone(k)}</a>
          <div class="swatches">${T[k].swatch.map((c) => `<span style="background:${c}"></span>`).join('')}</div>
          <h3><a href="/mau-thiep-cuoi/${k}">${esc(T[k].name)}</a> ${planPill(k)}</h3>
          <p>${esc(T[k].desc)}</p>
          <a class="btn btn-primary btn-sm" href="/dashboard?new=${k}">Dùng mẫu này</a>
        </div>`;
}

export function priceGrid(price) {
  const card = (premium) => `
        <div class="price-card card${premium ? ' featured' : ''}">
          ${premium ? '<span class="price-flag">Được chọn nhiều nhất</span>' : ''}
          <h3>${premium ? 'Cao cấp' : 'Miễn phí'}</h3>
          <div class="price">${premium ? `${vnd(price)}<small>đ / thiệp</small>` : '0<small>đ</small>'}</div>
          <p class="price-note">${premium ? 'Thanh toán một lần bằng VietQR' : 'Không cần thẻ, không giới hạn thời gian dùng thử'}</p>
          <ul>${Array.from(Plans.FEATURES, ([f, free, pro]) => {
            const v = premium ? pro : free;
            return `<li class="${v === '–' ? 'off' : ''}">${esc(f)}${v !== '✓' && v !== '–' ? `: <b>${esc(v)}</b>` : ''}</li>`;
          }).join('')}</ul>
          <a class="btn ${premium ? 'btn-gold' : 'btn-ghost'}" href="/dashboard?new=${premium ? 'garden' : 'blush'}">${premium ? 'Tạo thiệp & nâng cấp' : 'Tạo thiệp miễn phí'}</a>
        </div>`;
  return card(false) + card(true);
}

function articleCard(a) {
  return `<a class="art-card card" href="/cam-nang/${a.slug}">
          <span class="art-kicker">Cẩm nang</span>
          <h3>${esc(a.title)}</h3>
          <p>${esc(a.description)}</p>
          <span class="art-meta">${viDate(a.updated)} · ${readMinutes(a)} phút đọc</span>
        </a>`;
}

// ------------------------------------------------------------------ trang chủ
const faqHtml = () => FAQ.map(([q, a]) => `<details class="card"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n        ');
const faqLd = (items) => ({
  '@type': 'FAQPage',
  mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

let homeTpl = null;
export function renderHome(req, { price }) {
  if (!homeTpl || !IS_PROD) homeTpl = fs.readFileSync(path.join(VIEWS_DIR, 'index.html'), 'utf8');
  const origin = originOf(req);
  const siteName = process.env.SITE_NAME || 'Thiệp Hỷ';
  const description = 'Tự tạo thiệp cưới online đẹp, miễn phí trong 5 phút: chọn mẫu, điền thông tin, gửi link cho khách mời qua Zalo, Messenger. Có xác nhận tham dự, sổ lưu bút, hộp mừng cưới và ngày âm lịch.';
  const head = seoHead(req, {
    home: true,
    title: `Thiệp cưới online đẹp, miễn phí – Tạo thiệp mời cưới trong 5 phút | ${siteName}`,
    ogTitle: `${siteName} – Tạo thiệp cưới online đẹp, miễn phí`,
    description,
    path: '/',
    image: ogImageFor('home'),
    jsonLd: [
      orgLd(origin),
      { '@type': 'WebSite', '@id': `${origin}/#website`, name: siteName, url: `${origin}/`, inLanguage: 'vi', publisher: { '@id': `${origin}/#org` } },
      {
        '@type': 'WebApplication',
        name: siteName,
        url: `${origin}/`,
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Web',
        inLanguage: 'vi',
        description,
        offers: [
          { '@type': 'Offer', name: 'Miễn phí', price: '0', priceCurrency: 'VND' },
          { '@type': 'Offer', name: 'Cao cấp', price: String(price), priceCurrency: 'VND' },
        ],
      },
      faqLd(FAQ),
    ],
  });
  return homeTpl
    .replace('{{SEO_HEAD}}', () => head)
    .replace('{{TPL_GRID}}', () => TEMPLATE_KEYS.map(templateCard).join('\n        '))
    .replace('{{PRICE_GRID}}', () => priceGrid(price))
    .replace('{{FAQ}}', () => faqHtml())
    .replace('{{ARTICLES}}', () => ARTICLES.slice(0, 3).map(articleCard).join('\n        '))
    .replace('{{FOOTER}}', () => footer());
}

// ------------------------------------------------------------------ thư viện mẫu thiệp
const FEATURES_ALL = [
  'Tên riêng của từng khách trên bìa thiệp',
  'Ngày âm lịch tự động, lịch tháng và đếm ngược',
  'Xác nhận tham dự, thống kê nhà trai / nhà gái',
  'Sổ lưu bút nhận lời chúc',
  'Hộp mừng cưới với mã VietQR',
  'Chỉ đường Google Maps, thêm vào lịch',
  'Xếp bàn tiệc và song ngữ Việt – Anh',
  'Mã QR để in lên thiệp giấy',
];

function templatesPage(req) {
  const origin = originOf(req);
  const items = [['Trang chủ', '/'], ['Mẫu thiệp cưới', '/mau-thiep-cuoi']];
  const grid = (keys) => `<div class="tpl-grid">\n        ${keys.map(templateCard).join('\n        ')}\n      </div>`;
  return layout(req, {
    title: 'Mẫu thiệp cưới online đẹp, miễn phí – 7 phong cách | Thiệp Hỷ',
    description: 'Thư viện mẫu thiệp cưới online đẹp: lãng mạn, truyền thống đỏ vàng, tối giản, sang trọng, sân vườn, vintage, hoa sen. Xem thử trực tiếp và tạo thiệp miễn phí trong 5 phút.',
    path: '/mau-thiep-cuoi',
    image: ogImageFor('mau-thiep-cuoi') || ogImageFor('home'),
    jsonLd: [
      crumbsLd(origin, items),
      {
        '@type': 'CollectionPage',
        name: 'Mẫu thiệp cưới online',
        url: `${origin}/mau-thiep-cuoi`,
        mainEntity: { '@type': 'ItemList', itemListElement: TEMPLATE_KEYS.map((k, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}/mau-thiep-cuoi/${k}`, name: `Mẫu thiệp cưới ${T[k].name}` })) },
      },
    ],
    body: `
    <section class="page-head"><div class="container">
      ${crumbs(items)}
      <h1>Mẫu thiệp cưới online đẹp</h1>
      <p class="lead">Bảy phong cách cho ngày trọng đại – từ truyền thống đỏ vàng đến tối giản hiện đại. Mẫu nào cũng có đủ xác nhận tham dự, sổ lưu bút, hộp mừng cưới và ngày âm lịch. Bấm vào từng mẫu để xem thử trực tiếp như khách mời sẽ thấy.</p>
    </div></section>
    <section class="section section-tight"><div class="container">
      <div class="section-head"><span class="kicker">Miễn phí</span><h2>Mẫu thiệp cưới miễn phí</h2><p>Dùng ngay, không cần thanh toán, không giới hạn thời gian.</p></div>
      ${grid(FREE_KEYS)}
    </div></section>
    <section class="section section-alt"><div class="container">
      <div class="section-head"><span class="kicker">Cao cấp</span><h2>Mẫu thiệp cưới cao cấp</h2><p>Thanh toán một lần cho mỗi thiệp, kèm nhạc nền, album 20 ảnh và tự chọn màu, phông chữ. Bạn được dùng thử toàn bộ trong trình chỉnh sửa trước khi quyết định.</p></div>
      ${grid(PREMIUM_KEYS)}
    </div></section>
    <section class="section"><div class="container narrow">
      <div class="section-head"><span class="kicker">Có trong mọi mẫu</span><h2>Một tấm thiệp, đủ mọi tiện ích</h2></div>
      <ul class="check-list">${FEATURES_ALL.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
      <p class="center muted">Đổi mẫu bất cứ lúc nào – nội dung bạn đã nhập được giữ nguyên. Xem thêm <a href="/cam-nang/cach-ghi-thiep-cuoi">cách ghi thiệp cưới đúng chuẩn</a>.</p>
    </div></section>
    ${ctaBand()}`,
  });
}

function templatePage(req, k) {
  const origin = originOf(req);
  const info = TEMPLATE_PAGES[k] || { title: `Mẫu thiệp cưới online ${T[k].name}`, description: T[k].desc, intro: [T[k].desc], suits: [] };
  const items = [['Trang chủ', '/'], ['Mẫu thiệp cưới', '/mau-thiep-cuoi'], [T[k].name, `/mau-thiep-cuoi/${k}`]];
  const others = TEMPLATE_KEYS.filter((x) => x !== k);
  return layout(req, {
    title: `${info.title} | Thiệp Hỷ`,
    ogTitle: info.title,
    description: info.description,
    path: `/mau-thiep-cuoi/${k}`,
    image: ogImageFor(`tpl-${k}`) || ogImageFor('home'),
    jsonLd: [crumbsLd(origin, items)],
    body: `
    <section class="page-head tpl-hero"><div class="container">
      ${crumbs(items)}
      <div class="tpl-hero-in">
        <div>
          <p class="tpl-kicker">${planPill(k)}</p>
          <h1>Mẫu thiệp cưới ${esc(T[k].name)}</h1>
          ${info.intro.map((p) => `<p class="lead-sm">${esc(p)}</p>`).join('\n          ')}
          <div class="swatches left">${T[k].swatch.map((c) => `<span style="background:${c}"></span>`).join('')}</div>
          ${info.suits.length ? `<h2 class="h-sm">Phù hợp với</h2><ul class="check-list">${info.suits.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
          <div class="hero-cta">
            <a class="btn btn-primary btn-lg" href="/dashboard?new=${k}">Dùng mẫu này</a>
            <a class="btn btn-ghost btn-lg" href="/preview?template=${k}" target="_blank" rel="noopener nofollow">Xem toàn màn hình</a>
          </div>
          ${T[k].premium ? '<p class="hint">Mẫu thuộc gói Cao cấp – bạn được dùng thử đầy đủ trong trình chỉnh sửa, chỉ thanh toán khi muốn gửi bản Cao cấp cho khách.</p>' : '<p class="hint">Mẫu miễn phí – không cần thẻ, không giới hạn thời gian.</p>'}
        </div>
        <div class="tpl-hero-visual">${phone(k, { live: true })}</div>
      </div>
    </div></section>
    <section class="section section-alt"><div class="container narrow">
      <div class="section-head"><span class="kicker">Tiện ích</span><h2>Trong mẫu thiệp ${esc(T[k].name)} có gì?</h2></div>
      <ul class="check-list">${FEATURES_ALL.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    </div></section>
    <section class="section"><div class="container">
      <div class="section-head"><span class="kicker">Mẫu khác</span><h2>Xem thêm mẫu thiệp cưới</h2></div>
      <div class="tpl-grid">
        ${others.map(templateCard).join('\n        ')}
      </div>
    </div></section>
    ${ctaBand(`Tạo thiệp cưới ${T[k].name} của riêng bạn`)}`,
  });
}

// ------------------------------------------------------------------ cẩm nang
function articlesPage(req) {
  const origin = originOf(req);
  const items = [['Trang chủ', '/'], ['Cẩm nang cưới', '/cam-nang']];
  return layout(req, {
    title: 'Cẩm nang cưới hỏi: cách ghi thiệp, lời mời, tiền mừng, checklist | Thiệp Hỷ',
    description: 'Cẩm nang cưới hỏi cho cô dâu chú rể: cách ghi thiệp cưới, lời mời đám cưới hay, ghi ngày âm lịch, tiền mừng cưới, checklist chuẩn bị đám cưới và gửi thiệp online.',
    path: '/cam-nang',
    image: ogImageFor('cam-nang') || ogImageFor('home'),
    jsonLd: [
      crumbsLd(origin, items),
      { '@type': 'CollectionPage', name: 'Cẩm nang cưới hỏi', url: `${origin}/cam-nang`,
        mainEntity: { '@type': 'ItemList', itemListElement: ARTICLES.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}/cam-nang/${a.slug}`, name: a.title })) } },
    ],
    body: `
    <section class="page-head"><div class="container">
      ${crumbs(items)}
      <h1>Cẩm nang cưới hỏi</h1>
      <p class="lead">Những điều cô dâu chú rể hay thắc mắc khi chuẩn bị đám cưới: ghi thiệp thế nào cho đúng, mời ai, mời ra sao, mừng cưới bao nhiêu – kèm mẫu để bạn dùng ngay.</p>
    </div></section>
    <section class="section section-tight"><div class="container">
      <div class="art-grid">
        ${ARTICLES.map(articleCard).join('\n        ')}
      </div>
    </div></section>
    <section class="section section-alt"><div class="container">
      <div class="section-head"><span class="kicker">Công cụ miễn phí</span><h2>Công cụ cho ngày cưới</h2></div>
      <div class="art-grid two">${TOOLS.map(toolCard).join('')}</div>
    </div></section>
    ${ctaBand()}`,
  });
}

/** Thêm id cho các mục <h2> và trả về mục lục */
function withToc(html) {
  const toc = [];
  const used = new Set();
  const out = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (m, inner) => {
    let id = slugify(inner) || 'muc';
    while (used.has(id)) id += '-2';
    used.add(id);
    toc.push([id, inner.replace(/<[^>]+>/g, '')]);
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, toc };
}

const ARTICLE_CTA = `<aside class="art-cta">
  <div><b>Tạo thiệp cưới online miễn phí</b><p>Chọn mẫu, điền thông tin, gửi link có tên riêng từng khách. Ngày âm lịch được ghi tự động.</p></div>
  <a class="btn btn-primary" href="/dashboard?new=blush">Tạo thiệp ngay</a>
</aside>`;

function articlePage(req, a) {
  const origin = originOf(req);
  const items = [['Trang chủ', '/'], ['Cẩm nang cưới', '/cam-nang'], [shortTitle(a.title), `/cam-nang/${a.slug}`]];
  const { html, toc } = withToc(a.body.replace('{{CTA}}', () => ARTICLE_CTA));
  const image = ogImageFor(`cam-nang-${a.slug}`) || ogImageFor('home');
  const related = ARTICLES.filter((x) => x.slug !== a.slug).slice(0, 3);
  return layout(req, {
    title: `${a.title} | Thiệp Hỷ`,
    ogTitle: a.title,
    description: a.description,
    path: `/cam-nang/${a.slug}`,
    type: 'article',
    article: a,
    image,
    jsonLd: [
      crumbsLd(origin, items),
      {
        '@type': 'Article',
        headline: a.title,
        description: a.description,
        inLanguage: 'vi',
        datePublished: a.published,
        dateModified: a.updated,
        mainEntityOfPage: `${origin}/cam-nang/${a.slug}`,
        ...(image ? { image: [origin + image] } : {}),
        author: { '@type': 'Organization', name: `Đội ngũ ${process.env.SITE_NAME || 'Thiệp Hỷ'}`, url: `${origin}/` },
        publisher: orgLd(origin),
      },
    ],
    body: `
    <article class="article">
      <header class="page-head"><div class="container narrow">
        ${crumbs(items)}
        <h1>${esc(a.title)}</h1>
        <p class="art-meta">Cập nhật ${viDate(a.updated)} · ${readMinutes(a)} phút đọc · Đội ngũ Thiệp Hỷ</p>
      </div></header>
      <div class="container narrow">
        ${toc.length > 2 ? `<nav class="toc card" aria-label="Nội dung bài viết"><b>Nội dung bài viết</b><ol>${toc.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ol></nav>` : ''}
        <div class="prose">${html}</div>
      </div>
    </article>
    <section class="section section-alt"><div class="container">
      <div class="section-head"><span class="kicker">Đọc thêm</span><h2>Bài viết liên quan</h2></div>
      <div class="art-grid">
        ${related.map(articleCard).join('\n        ')}
      </div>
    </div></section>
    ${ctaBand()}`,
  });
}

// ------------------------------------------------------------------ công cụ
function toolCard(t) {
  return `<a class="art-card card" href="/cong-cu/${t.slug}"><span class="art-kicker">Công cụ</span><h3>${esc(t.name)}</h3><p>${esc(t.short)}</p><span class="art-meta">Dùng miễn phí, không cần đăng ký</span></a>`;
}

function toolsPage(req) {
  const origin = originOf(req);
  const items = [['Trang chủ', '/'], ['Công cụ', '/cong-cu']];
  return layout(req, {
    title: 'Công cụ miễn phí cho ngày cưới: đổi ngày âm dương, mã QR mừng cưới | Thiệp Hỷ',
    description: 'Công cụ miễn phí cho cô dâu chú rể: đổi ngày dương sang âm lịch và xem Can Chi, tạo mã QR mừng cưới VietQR để in lên thiệp. Không cần đăng ký.',
    path: '/cong-cu',
    image: ogImageFor('home'),
    jsonLd: [crumbsLd(origin, items)],
    body: `
    <section class="page-head"><div class="container">
      ${crumbs(items)}
      <h1>Công cụ miễn phí cho ngày cưới</h1>
      <p class="lead">Dùng ngay trên trình duyệt, không cần đăng ký tài khoản.</p>
    </div></section>
    <section class="section section-tight"><div class="container"><div class="art-grid two">${TOOLS.map(toolCard).join('')}</div></div></section>
    ${ctaBand()}`,
  });
}

const sel = (id, label, opts, attrs = '') => `<label class="field"><span>${label}</span><select id="${id}" ${attrs}>${opts}</select></label>`;

function lunarToolPage(req) {
  const t = TOOLS[0];
  const origin = originOf(req);
  const items = [['Trang chủ', '/'], ['Công cụ', '/cong-cu'], [t.name, `/cong-cu/${t.slug}`]];
  const range = (a, b, f = (i) => i) => Array.from({ length: b - a + 1 }, (_, i) => `<option value="${a + i}">${f(a + i)}</option>`).join('');
  return layout(req, {
    title: `${t.title} | Thiệp Hỷ`,
    ogTitle: t.title,
    description: t.description,
    path: `/cong-cu/${t.slug}`,
    image: ogImageFor(`cong-cu-${t.slug}`) || ogImageFor('home'),
    jsonLd: [crumbsLd(origin, items), { '@type': 'WebApplication', name: t.name, url: `${origin}/cong-cu/${t.slug}`, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', inLanguage: 'vi', offers: { '@type': 'Offer', price: '0', priceCurrency: 'VND' } }],
    scripts: '<script src="/js/lunar.js"></script>\n  <script src="/js/tools.js"></script>',
    body: `
    <section class="page-head"><div class="container narrow">
      ${crumbs(items)}
      <h1>Đổi ngày dương sang âm, âm sang dương</h1>
      <p class="lead">Tra ngày âm lịch theo lịch Việt Nam (múi giờ GMT+7), xem Can Chi của ngày, tháng, năm và câu ghi ngày âm trên thiệp cưới.</p>
    </div></section>
    <section class="section section-tight"><div class="container narrow">
      <div class="tool card" id="lunarTool">
        <div class="tabs" role="tablist">
          <button type="button" class="on" data-mode="s2l" role="tab" aria-selected="true">Dương → Âm</button>
          <button type="button" data-mode="l2s" role="tab" aria-selected="false">Âm → Dương</button>
        </div>
        <div class="tool-form" data-pane="s2l">
          <label class="field"><span>Ngày dương lịch</span><input type="date" id="solarDate" min="1900-01-01" max="2099-12-31"></label>
        </div>
        <div class="tool-form grid4" data-pane="l2s" hidden>
          ${sel('lDay', 'Ngày âm', range(1, 30, (i) => String(i).padStart(2, '0')))}
          ${sel('lMonth', 'Tháng âm', range(1, 12, (i) => (i === 1 ? '01 (Giêng)' : i === 12 ? '12 (Chạp)' : String(i).padStart(2, '0'))))}
          <label class="field"><span>Năm</span><input type="number" id="lYear" min="1900" max="2099" inputmode="numeric"></label>
          <label class="check tool-leap"><input type="checkbox" id="lLeap"> Tháng nhuận</label>
        </div>
        <div class="tool-result" id="lunarResult" aria-live="polite"></div>
      </div>
      <div class="card lcal" id="lunarCal" aria-label="Lịch âm dương trong tháng"></div>
      <div class="prose">
        <h2>Cách dùng kết quả để ghi thiệp cưới</h2>
        <p>Dòng "Ghi trên thiệp" là câu ghi ngày âm lịch theo cách phổ biến nhất, ví dụ <i>"Tức ngày 09 tháng 01 năm Đinh Mùi"</i>. Bạn có thể sao chép và dán thẳng vào bản in thiệp. Nhớ kiểm tra cả thứ trong tuần và năm Can Chi, vì những đám cưới tháng 1, tháng 2 dương lịch thường vẫn thuộc năm âm lịch cũ.</p>
        <h2>Lịch âm Việt Nam được tính thế nào?</h2>
        <p>Lịch âm Việt Nam là âm dương lịch: mỗi tháng bắt đầu vào ngày có trăng non, dài 29 hoặc 30 ngày, và khoảng hai đến ba năm có một tháng nhuận để khớp với mùa trong năm. Lịch Việt Nam tính theo múi giờ GMT+7 nên đôi khi lệch một ngày so với lịch âm Trung Quốc (GMT+8). Công cụ này dùng thuật toán thiên văn của Hồ Ngọc Đức, đúng với lịch Việt Nam.</p>
        <h2>Can Chi là gì?</h2>
        <p>Can Chi là cách gọi tên ngày, tháng, năm bằng cách ghép 10 Thiên Can (Giáp, Ất, Bính, Đinh, Mậu, Kỷ, Canh, Tân, Nhâm, Quý) với 12 Địa Chi (Tý, Sửu, Dần, Mão, Thìn, Tỵ, Ngọ, Mùi, Thân, Dậu, Tuất, Hợi), lặp lại sau 60 lần. Năm 2027 là năm Đinh Mùi, năm 2028 là Mậu Thân.</p>
        <p>Xem thêm: <a href="/cam-nang/cach-ghi-ngay-am-lich-tren-thiep-cuoi">cách ghi ngày âm lịch trên thiệp cưới</a> và <a href="/cam-nang/cach-ghi-thiep-cuoi">cách ghi thiệp cưới đúng chuẩn</a>.</p>
      </div>
    </div></section>
    ${ctaBand('Thiệp cưới online tự ghi ngày âm lịch', 'Chọn ngày dương lịch, thiệp tự ghi thứ, ngày âm và đếm ngược đến ngày cưới.')}`,
  });
}

function qrToolPage(req) {
  const t = TOOLS[1];
  const origin = originOf(req);
  const items = [['Trang chủ', '/'], ['Công cụ', '/cong-cu'], [t.name, `/cong-cu/${t.slug}`]];
  const banks = Array.from(QR.BANKS, (b) => `<option value="${b.bin}">${esc(b.name)}</option>`).join('');
  return layout(req, {
    title: `${t.title} | Thiệp Hỷ`,
    ogTitle: t.title,
    description: t.description,
    path: `/cong-cu/${t.slug}`,
    image: ogImageFor(`cong-cu-${t.slug}`) || ogImageFor('home'),
    jsonLd: [crumbsLd(origin, items), { '@type': 'WebApplication', name: t.name, url: `${origin}/cong-cu/${t.slug}`, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', inLanguage: 'vi', offers: { '@type': 'Offer', price: '0', priceCurrency: 'VND' } }],
    scripts: '<script src="/vendor/qrcode.js"></script>\n  <script src="/js/qr.js"></script>\n  <script src="/js/tools.js"></script>',
    body: `
    <section class="page-head"><div class="container narrow">
      ${crumbs(items)}
      <h1>Tạo mã QR mừng cưới miễn phí</h1>
      <p class="lead">Mã VietQR quét được bằng app của mọi ngân hàng Việt Nam. Tải ảnh PNG để in lên thiệp cưới, đặt ở bàn đón khách hoặc gửi cho người thân ở xa.</p>
    </div></section>
    <section class="section section-tight"><div class="container">
      <div class="qr-tool">
        <form class="tool card" id="qrTool" autocomplete="off">
          ${sel('qrBank', 'Ngân hàng', `<option value="">Chọn ngân hàng…</option>${banks}`)}
          <label class="field"><span>Số tài khoản</span><input id="qrAcc" inputmode="numeric" maxlength="19" placeholder="VD: 0123456789"></label>
          <label class="field"><span>Tên in dưới mã QR <small>(không bắt buộc)</small></span><input id="qrName" maxlength="40" placeholder="VD: Hoàng Nam & Minh Anh"></label>
          <label class="field"><span>Lời nhắn mặc định <small>(không bắt buộc)</small></span><input id="qrMsg" maxlength="50" placeholder="VD: Mung cuoi Nam Anh"></label>
          <p class="hint">Mã QR được tạo ngay trên trình duyệt của bạn – số tài khoản không được gửi lên máy chủ.</p>
        </form>
        <div class="card qr-out">
          <div class="qr-box" id="qrPreview"><p class="muted">Chọn ngân hàng và nhập số tài khoản để tạo mã QR.</p></div>
          <p class="qr-cap" id="qrCaption"></p>
          <button type="button" class="btn btn-primary" id="qrDownload" disabled>Tải ảnh PNG</button>
        </div>
      </div>
      <div class="container narrow prose">
        <h2>Nên đặt mã QR mừng cưới ở đâu?</h2>
        <ul>
          <li><b>In lên thiệp giấy</b> hoặc tấm thiệp nhỏ đi kèm, cho khách ở xa không đến dự được.</li>
          <li><b>Đặt ở bàn đón khách</b> trong khung ảnh nhỏ, cạnh thùng mừng cưới.</li>
          <li><b>Hiện ngay trong thiệp cưới online</b>: với Thiệp Hỷ, bật "Hộp mừng cưới" để thiệp hiển thị mã VietQR của cả cô dâu và chú rể, kèm nút sao chép số tài khoản.</li>
        </ul>
        <h2>Lưu ý khi dùng mã QR mừng cưới</h2>
        <ul>
          <li>Quét thử bằng app ngân hàng trước khi in để chắc chắn tên chủ tài khoản hiện đúng.</li>
          <li>Để trống số tiền để khách tự nhập; lời nhắn mặc định giúp bạn dễ nhận ra các khoản mừng cưới.</li>
          <li>In mã đủ lớn (từ 3 cm trở lên) và trên nền trắng để dễ quét.</li>
        </ul>
        <p>Xem thêm: <a href="/cam-nang/di-dam-cuoi-mung-bao-nhieu">đi đám cưới mừng bao nhiêu là hợp lý</a>.</p>
      </div>
    </div></section>
    ${ctaBand('Thiệp cưới online có sẵn hộp mừng cưới', 'Khách xem thiệp, xác nhận tham dự và gửi quà mừng chỉ trong một đường link.')}`,
  });
}

// ------------------------------------------------------------------ robots, sitemap, manifest
export function sitemapUrls() {
  return [
    { loc: '/', priority: '1.0' },
    { loc: '/mau-thiep-cuoi', priority: '0.9' },
    ...TEMPLATE_KEYS.map((k) => ({ loc: `/mau-thiep-cuoi/${k}`, priority: '0.8' })),
    { loc: '/cam-nang', priority: '0.8' },
    ...ARTICLES.map((a) => ({ loc: `/cam-nang/${a.slug}`, lastmod: a.updated, priority: '0.7' })),
    { loc: '/cong-cu', priority: '0.6' },
    ...TOOLS.map((t) => ({ loc: `/cong-cu/${t.slug}`, priority: '0.7' })),
    { loc: '/dieu-khoan', priority: '0.2' },
    { loc: '/chinh-sach-bao-mat', priority: '0.2' },
  ];
}

const html = (res, body) => res.type('html').send(body);

export function siteRoutes(app, { notFound, price }) {
  app.get('/', (req, res) => html(res, renderHome(req, { price: price() })));
  app.get('/mau-thiep-cuoi', (req, res) => html(res, templatesPage(req)));
  app.get('/mau-thiep-cuoi/:key', (req, res) => (T[req.params.key] ? html(res, templatePage(req, req.params.key)) : notFound(req, res)));
  app.get('/cam-nang', (req, res) => html(res, articlesPage(req)));
  app.get('/cam-nang/:slug', (req, res) => {
    const a = articleBySlug.get(req.params.slug);
    return a ? html(res, articlePage(req, a)) : notFound(req, res);
  });
  app.get('/cong-cu', (req, res) => html(res, toolsPage(req)));
  app.get('/cong-cu/doi-ngay-am-duong', (req, res) => html(res, lunarToolPage(req)));
  app.get('/cong-cu/tao-ma-qr-mung-cuoi', (req, res) => html(res, qrToolPage(req)));

  app.get('/robots.txt', (req, res) => {
    const lines = [
      'User-agent: *',
      ...['/api/', '/admin', '/dashboard', '/editor/', '/manage/', '/thanh-toan/', '/doi-tac/', '/auth/', '/reset-password'].map((p) => `Disallow: ${p}`),
      'Allow: /',
      '',
      `Sitemap: ${originOf(req)}/sitemap.xml`,
    ];
    res.type('text/plain').send(`${lines.join('\n')}\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = originOf(req);
    const body = sitemapUrls().map((u) => `  <url><loc>${esc(origin + u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority></url>`).join('\n');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
  });

  app.get('/site.webmanifest', (req, res) => {
    const name = process.env.SITE_NAME || 'Thiệp Hỷ';
    const icons = [192, 512].filter((s) => hasFile(`/img/icon-${s}.png`)).map((s) => ({ src: `/img/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' }));
    res.type('application/manifest+json').send(JSON.stringify({
      name, short_name: name, lang: 'vi', start_url: '/', display: 'standalone',
      background_color: '#fbf7f5', theme_color: '#c2566e',
      icons: [...icons, { src: '/img/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
    }));
  });
}

export { TEMPLATE_KEYS, ARTICLES, TOOLS };
