// Chép phông chữ, thư viện giao diện và bộ icon từ node_modules vào public/ để website tự phục vụ
// (không phụ thuộc CDN, không cần bước build khi chạy). Chạy lại sau khi cập nhật thư viện: `npm run vendor`.
//   · public/fonts/*.woff2 + public/css/fonts.css  Prata, Be Vietnam Pro, Great Vibes (chỉ bộ Latin + tiếng Việt)
//   · public/vendor/motion.min.js                   Motion (animate, scroll, inView, stagger) – biến toàn cục window.Motion
//   · public/vendor/lenis.min.js, lenis.css         Cuộn trang mượt
//   · public/img/icons.svg                          Bộ icon Lucide dùng bằng <svg class="i"><use href="/img/icons.svg#tên"/></svg>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(ROOT, 'node_modules');
const PUB = path.join(ROOT, 'public');
const out = (...p) => {
  const f = path.join(PUB, ...p);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  return f;
};
const kb = (f) => `${Math.round(fs.statSync(f).size / 102.4) / 10} KB`;

// ------------------------------------------------------------------ phông chữ
const FONTS = [
  { pkg: 'prata', css: ['400.css'] },
  { pkg: 'be-vietnam-pro', css: ['400.css', '500.css', '600.css', '700.css', '400-italic.css'] },
  { pkg: 'great-vibes', css: ['400.css'] },
];
const SUBSETS = ['latin', 'latin-ext', 'vietnamese'];
let fontCss = '/* Tạo bởi scripts/vendor.js – không sửa tay. Phông chữ tự phục vụ, chỉ gồm bộ ký tự Latin và tiếng Việt. */\n';
let fontFiles = 0;
for (const { pkg, css } of FONTS) {
  const dir = path.join(NM, '@fontsource', pkg);
  for (const name of css) {
    const src = fs.readFileSync(path.join(dir, name), 'utf8');
    for (const m of src.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*{([^}]*)}/g)) {
      const [, label, body] = m;
      if (!SUBSETS.some((s) => label.includes(`-${s}-`))) continue;
      const file = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(body)?.[1];
      if (!file) continue;
      fs.copyFileSync(path.join(dir, 'files', file), out('fonts', file));
      fontFiles++;
      const decl = body.replace(/src:[^;]+;/, `src: url(/fonts/${file}) format('woff2');`).replace(/\s+/g, ' ').trim();
      fontCss += `@font-face { ${decl} }\n`;
    }
  }
}
fs.writeFileSync(out('css', 'fonts.css'), fontCss);
console.log(`  ✓ ${fontFiles} tệp phông chữ → public/fonts, public/css/fonts.css`);

// ------------------------------------------------------------------ Motion (chỉ lấy phần dùng tới)
const motionFile = out('vendor', 'motion.min.js');
await build({
  stdin: { contents: "export { animate, scroll, inView, stagger } from 'motion';", resolveDir: ROOT, loader: 'js' },
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: 'Motion',
  target: ['es2020'],
  legalComments: 'none',
  banner: { js: `/*! Motion ${JSON.parse(fs.readFileSync(path.join(NM, 'motion', 'package.json'))).version} – MIT License – motion.dev */` },
  outfile: motionFile,
});
console.log(`  ✓ public/vendor/motion.min.js (${kb(motionFile)})`);

// ------------------------------------------------------------------ Lenis
for (const f of ['lenis.min.js', 'lenis.css']) fs.copyFileSync(path.join(NM, 'lenis', 'dist', f), out('vendor', f));
console.log(`  ✓ public/vendor/lenis.min.js (${kb(out('vendor', 'lenis.min.js'))}), lenis.css`);

// ------------------------------------------------------------------ icon Lucide
export const ICONS = [
  'arrow-right', 'arrow-up-right', 'arrow-left', 'banknote', 'book-open', 'calendar', 'calendar-heart', 'chart-column', 'check',
  'chevron-down', 'chevron-left', 'chevron-right', 'circle-check', 'circle-help', 'clock', 'copy', 'crown', 'download', 'ellipsis',
  'external-link', 'eye', 'file-text', 'flower-2', 'gem', 'gift', 'hand-heart', 'heart', 'heart-handshake', 'house', 'image', 'images',
  'languages', 'layout-dashboard', 'layout-template', 'link', 'list-checks', 'log-out', 'mail', 'map-pin', 'menu', 'message-circle-heart',
  'moon-star', 'music', 'palette', 'party-popper', 'pen-line', 'pencil', 'plus', 'qr-code', 'scan-line', 'scroll-text', 'send', 'settings',
  'share-2', 'shield-check', 'smartphone', 'sparkles', 'star', 'timer', 'trash-2', 'user', 'user-check', 'user-round', 'users', 'users-round',
  'wand-sparkles', 'wrench', 'x', 'armchair', 'stamp', 'zap', 'printer', 'search', 'sliders-horizontal', 'circle-user', 'refresh-cw',
];
const missing = [];
const symbols = ICONS.map((name) => {
  const f = path.join(NM, 'lucide-static', 'icons', `${name}.svg`);
  if (!fs.existsSync(f)) { missing.push(name); return ''; }
  const inner = fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '');
  return `<symbol id="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</symbol>`;
});
if (missing.length) throw new Error(`Không có icon Lucide: ${missing.join(', ')}`);
const spriteFile = out('img', 'icons.svg');
fs.writeFileSync(spriteFile, `<svg xmlns="http://www.w3.org/2000/svg"><!-- Lucide (ISC License) – tạo bởi scripts/vendor.js -->${symbols.join('')}</svg>\n`);
console.log(`  ✓ public/img/icons.svg (${ICONS.length} icon, ${kb(spriteFile)})`);
