// Kiểm thử Đợt 4 (SEO): robots.txt, sitemap.xml, thẻ meta / Open Graph / JSON-LD trên mọi trang trong sitemap,
// trang chủ render sẵn, thiệp cưới không cho lập chỉ mục, nén gzip, liên kết nội bộ, âm lịch và các công cụ.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startApp } from './support.js';

const BASE_URL = 'https://thiep.example';
const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
let ctx;
let c;
let Lunar;
let InviteRenderer;

before(async () => {
  ctx = await startApp({ BASE_URL, PREMIUM_PRICE: '249000', GOOGLE_SITE_VERIFICATION: 'abc_XYZ-123', GA_MEASUREMENT_ID: 'G-TEST1234' });
  c = ctx.client();
  ({ Lunar, InviteRenderer } = await import('../lib/renderer-node.js'));
});
after(() => ctx.close());

const attr = (html, re) => (html.match(re) || [])[1] || '';
const canonicalOf = (html) => attr(html, /<link rel="canonical" href="([^"]+)">/);
const ogImageOf = (html) => attr(html, /<meta property="og:image" content="([^"]+)">/);
const jsonLdOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const sitemapPaths = async () => {
  const r = await c('GET', '/sitemap.xml');
  return [...r.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
};

test('robots.txt và sitemap.xml', async () => {
  const robots = await c('GET', '/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get('content-type'), /text\/plain/);
  assert.ok(robots.text.includes(`Sitemap: ${BASE_URL}/sitemap.xml`));
  for (const p of ['/api/', '/admin', '/dashboard', '/editor/', '/manage/']) assert.ok(robots.text.includes(`Disallow: ${p}`), p);
  assert.ok(!robots.text.includes('Disallow: /thiep'), 'thiệp dùng noindex chứ không chặn thu thập');

  const sm = await c('GET', '/sitemap.xml');
  assert.match(sm.headers.get('content-type'), /xml/);
  const locs = await sitemapPaths();
  assert.ok(locs.every((l) => l.startsWith(`${BASE_URL}/`)), 'mọi URL dùng BASE_URL');
  for (const k of Object.keys(InviteRenderer.TEMPLATES)) assert.ok(locs.includes(`${BASE_URL}/mau-thiep-cuoi/${k}`), k);
  for (const p of ['/', '/cam-nang/cach-ghi-thiep-cuoi', '/cong-cu/doi-ngay-am-duong', '/cong-cu/tao-ma-qr-mung-cuoi']) assert.ok(locs.includes(BASE_URL + p), p);
  assert.ok(!locs.some((l) => l.includes('/thiep/')), 'không đưa thiệp của khách vào sitemap');
  assert.match(sm.text, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
});

test('mọi trang trong sitemap: 200, một thẻ h1, title, mô tả, canonical, ảnh chia sẻ, JSON-LD hợp lệ', async () => {
  for (const loc of await sitemapPaths()) {
    const p = loc.slice(BASE_URL.length);
    const r = await c('GET', p);
    assert.equal(r.status, 200, p);
    const html = r.text;
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${p}: đúng một <h1>`);
    assert.ok(attr(html, /<title>([^<]+)<\/title>/).length > 10, `${p}: title`);
    if (['/dieu-khoan', '/chinh-sach-bao-mat'].includes(p)) continue; // trang pháp lý: bản mẫu riêng
    const desc = attr(html, /<meta name="description" content="([^"]+)">/);
    assert.ok(desc.length >= 70 && desc.length <= 200, `${p}: mô tả dài ${desc.length}`);
    assert.equal(canonicalOf(html), loc, `${p}: canonical`);
    assert.ok(!/name="robots" content="noindex"/.test(html), `${p}: không noindex`);
    const img = ogImageOf(html);
    assert.ok(img.startsWith(`${BASE_URL}/img/og/`), `${p}: og:image ${img}`);
    assert.ok(fs.existsSync(path.join(PUBLIC_DIR, img.slice(BASE_URL.length))), `${p}: tệp ảnh chia sẻ tồn tại`);
    const ld = jsonLdOf(html);
    assert.ok(ld.length >= 1 && ld.every((x) => x['@context'] === 'https://schema.org'), `${p}: JSON-LD`);
    if (p !== '/') assert.ok(ld.some((x) => x['@type'] === 'BreadcrumbList'), `${p}: breadcrumb`);
    assert.ok(html.includes('googletagmanager.com/gtag/js?id=G-TEST1234'), `${p}: Google Analytics`);
    assert.ok(!html.includes('{{'), `${p}: không còn chỗ giữ chưa thay`);
  }
});

test('trang chủ render sẵn mẫu thiệp, bảng giá, hỏi đáp, bài viết', async () => {
  const r = await c('GET', '/', null, { 'Accept-Encoding': 'gzip' });
  assert.equal(r.headers.get('content-encoding'), 'gzip', 'nén gzip');
  const html = r.text;
  const grid = html.slice(html.indexOf('id="tplGrid"'), html.indexOf('id="tinh-nang"'));
  for (const [k, t] of Object.entries(InviteRenderer.TEMPLATES)) {
    assert.ok(grid.includes(`href="/mau-thiep-cuoi/${k}"`) && grid.includes(t.name), `mẫu ${k}`);
    assert.ok(grid.includes(`src="/img/tpl/${k}.webp"`), `ảnh mẫu ${k} thay cho iframe`);
  }
  assert.ok(html.includes('249.000<small>đ / thiệp</small>'), 'giá theo PREMIUM_PRICE');
  assert.ok(html.includes('<meta name="google-site-verification" content="abc_XYZ-123">'));
  assert.equal(ogImageOf(html), `${BASE_URL}/img/og/home.jpg`);
  const ld = jsonLdOf(html);
  const faq = ld.find((x) => x['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, (html.match(/<details class="card">/g) || []).length, 'FAQ khớp nội dung trang');
  const app = ld.find((x) => x['@type'] === 'WebApplication');
  assert.deepEqual(app.offers.map((o) => o.price), ['0', '249000']);
  assert.ok(ld.some((x) => x['@type'] === 'Organization' && x.logo === `${BASE_URL}/img/icon-512.png`));
  assert.equal((html.match(/class="art-card card"/g) || []).length, 3, 'ba bài cẩm nang mới nhất');
});

test('thiệp cưới của khách: noindex, ảnh chia sẻ theo mẫu, không gắn Analytics', async () => {
  const owner = ctx.client();
  await ctx.register(owner, 'Chủ Thiệp', 'seo.owner@example.com');
  const data = InviteRenderer.sampleData('red');
  const { id } = (await owner('POST', '/api/invitations', { data })).json;
  await owner('PUT', `/api/invitations/${id}`, { slug: 'seo-thu', published: true });
  const r = await c('GET', '/thiep/seo-thu');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-robots-tag'), 'noindex');
  assert.ok(r.text.includes('<meta name="robots" content="noindex">'));
  assert.equal(ogImageOf(r.text), `${BASE_URL}/img/og/tpl-red.jpg`);
  assert.ok(!r.text.includes('googletagmanager'), 'không theo dõi khách mời');
  assert.equal((await c('GET', '/preview?template=night')).headers.get('x-robots-tag'), 'noindex');
  const login = await c('GET', '/login');
  assert.ok(login.text.includes('<meta name="robots" content="noindex">'));
});

test('trang không tồn tại trả 404', async () => {
  for (const p of ['/mau-thiep-cuoi/khong-co', '/cam-nang/khong-co', '/cong-cu/khong-co']) {
    assert.equal((await c('GET', p)).status, 404, p);
  }
});

test('bài cẩm nang: mục lục, khối mời tạo thiệp, Article JSON-LD', async () => {
  const r = await c('GET', '/cam-nang/cach-ghi-ngay-am-lich-tren-thiep-cuoi');
  const html = r.text;
  const ids = [...html.matchAll(/<h2 id="([a-z0-9-]+)">/g)].map((m) => m[1]);
  assert.ok(ids.length >= 4);
  for (const id of ids) assert.ok(html.includes(`href="#${id}"`), `mục lục có ${id}`);
  assert.ok(html.includes('class="art-cta"') && !html.includes('{{CTA}}'));
  assert.ok(html.includes('<meta property="og:type" content="article">'));
  const art = jsonLdOf(html).find((x) => x['@type'] === 'Article');
  assert.equal(art.datePublished, '2026-12-03');
  assert.equal(art.mainEntityOfPage, `${BASE_URL}/cam-nang/cach-ghi-ngay-am-lich-tren-thiep-cuoi`);
});

test('liên kết nội bộ trên các trang giới thiệu đều mở được', async () => {
  const seen = new Set();
  for (const loc of await sitemapPaths()) {
    const html = (await c('GET', loc.slice(BASE_URL.length))).text;
    for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
      if (!href.startsWith('/css/') && !href.startsWith('/img/') && href !== '/site.webmanifest') seen.add(href);
    }
  }
  assert.ok(seen.size > 20);
  for (const href of seen) {
    const r = await c('GET', href);
    assert.ok(r.status < 400, `${href} → ${r.status}`);
  }
});

test('âm lịch: đổi âm → dương, Can Chi ngày / tháng / năm', () => {
  assert.equal(Lunar.canChiDay(10, 2, 2024), 'Giáp Thìn');
  assert.equal(Lunar.canChiMonth(1, 2024), 'Bính Dần');
  assert.equal(Lunar.canChiYear(2027), 'Đinh Mùi');
  assert.equal(Lunar.weekday(14, 2, 2027), 0, '14/02/2027 là Chủ Nhật');
  const tet = Lunar.lunarToSolar(1, 1, 2027);
  assert.deepEqual([tet.day, tet.month, tet.year], [6, 2, 2027]);
  const leap = Lunar.lunarToSolar(1, 6, 2025, true);
  assert.deepEqual([leap.day, leap.month, leap.year], [25, 7, 2025], 'tháng 6 nhuận năm 2025');
  assert.equal(Lunar.lunarToSolar(1, 6, 2026, true), null, 'năm 2026 không có tháng 6 nhuận');
  for (let jd = Lunar.jdFromDate(1, 1, 2024); jd <= Lunar.jdFromDate(31, 12, 2028); jd += 37) {
    const s = Lunar.jdToDate(jd);
    const l = Lunar.solarToLunar(s.day, s.month, s.year);
    const back = Lunar.lunarToSolar(l.day, l.month, l.year, l.leap);
    assert.deepEqual([back.day, back.month, back.year], [s.day, s.month, s.year]);
  }
});

test('trang công cụ, chính sách bảo mật và manifest', async () => {
  const qr = (await c('GET', '/cong-cu/tao-ma-qr-mung-cuoi')).text;
  assert.ok(qr.includes('<option value="546034">Cake by VPBank</option>'));
  assert.ok(qr.includes('/js/qr.js') && qr.includes('/js/tools.js'));
  const lunar = (await c('GET', '/cong-cu/doi-ngay-am-duong')).text;
  assert.ok(lunar.includes('id="solarDate"') && lunar.includes('/js/lunar.js'));
  const privacy = (await c('GET', '/chinh-sach-bao-mat')).text;
  assert.ok(privacy.includes('Google Analytics') && !privacy.includes('{{ANALYTICS_NOTE}}'));
  const mf = (await c('GET', '/site.webmanifest')).json;
  assert.ok(mf.icons.some((i) => i.src === '/img/icon-512.png'));
});
