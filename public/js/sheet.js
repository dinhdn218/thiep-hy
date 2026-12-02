// Đọc bảng tính ngay trên trình duyệt (không gửi tệp lên máy chủ):
//  - Excel .xlsx (giải nén bằng DecompressionStream có sẵn trong trình duyệt)
//  - CSV / văn bản dán từ Excel, Google Sheets (cột cách nhau bằng Tab, dấu phẩy hoặc chấm phẩy)
// và nhận diện cột thành danh sách khách mời.
(function (root, factory) {
  root.Sheet = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------ CSV / dán từ Excel
  function parseDelimited(text) {
    text = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const first = text.split('\n', 1)[0];
    const count = (ch) => first.split(ch).length - 1;
    const sep = count('\t') ? '\t' : count(';') > count(',') ? ';' : ',';
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
    }
    row.push(cell);
    rows.push(row);
    return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
  }

  // ------------------------------------------------------------ Excel .xlsx
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  async function inflate(data) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /** Đọc các tệp bên trong một tệp zip → { tên: Uint8Array } (chỉ những tệp cần) */
  async function unzip(buffer, wanted) {
    const b = new Uint8Array(buffer);
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Tệp không phải định dạng Excel .xlsx hợp lệ.');
    const total = u16(b, eocd + 10);
    let p = u32(b, eocd + 16);
    const out = {};
    const dec = new TextDecoder();
    for (let n = 0; n < total; n++) {
      if (u32(b, p) !== 0x02014b50) break;
      const method = u16(b, p + 10);
      const size = u32(b, p + 20);
      const nameLen = u16(b, p + 28);
      const extraLen = u16(b, p + 30);
      const commentLen = u16(b, p + 32);
      const local = u32(b, p + 42);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commentLen;
      if (!wanted(name)) continue;
      const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
      const raw = b.subarray(start, start + size);
      if (method === 0) out[name] = raw;
      else if (method === 8) out[name] = await inflate(raw);
    }
    return out;
  }

  const xmlText = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()];
  });
  const textRuns = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => xmlText(m[1])).join('');
  const colIndex = (ref) => {
    const letters = /^[A-Z]+/.exec(ref || '')?.[0] || 'A';
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };

  async function readXlsx(buffer) {
    const dec = new TextDecoder();
    const files = await unzip(buffer, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
    const read = (n) => (files[n] ? dec.decode(files[n]) : '');
    // trang tính đầu tiên theo thứ tự trong sổ làm việc
    let sheetPath = 'xl/worksheets/sheet1.xml';
    const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(read('xl/workbook.xml'))?.[1];
    if (rid) {
      const rel = new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*>`).exec(read('xl/_rels/workbook.xml.rels'))?.[0];
      const target = rel && /Target="([^"]+)"/.exec(rel)?.[1];
      if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    }
    const sheet = read(sheetPath) || read(Object.keys(files).find((n) => n.startsWith('xl/worksheets/')) || '');
    if (!sheet) throw new Error('Không tìm thấy trang tính trong tệp Excel.');
    const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textRuns(m[1]));
    const rows = [];
    for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const c of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1];
        const body = c[2] || '';
        const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1];
        const type = /\bt="(\w+)"/.exec(attrs)?.[1] || 'n';
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let val = '';
        if (type === 's') val = shared[Number(v)] ?? '';
        else if (type === 'inlineStr') val = textRuns(body);
        else if (type === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (v != null) val = xmlText(v);
        row[ref ? colIndex(ref) : row.length] = String(val).trim();
      }
      rows.push(Array.from(row, (x) => x ?? ''));
    }
    return rows.filter((r) => r.some(Boolean));
  }

  /** Đọc tệp người dùng chọn → mảng các dòng */
  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.xls')) throw new Error('Tệp .xls (Excel cũ) chưa được hỗ trợ. Trong Excel chọn File → Save As → "Excel Workbook (.xlsx)" hoặc "CSV UTF-8" rồi thử lại.');
    if (name.endsWith('.xlsx')) return readXlsx(await file.arrayBuffer());
    return parseDelimited(await file.text());
  }

  // ------------------------------------------------------------ nhận diện cột → danh sách khách
  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  const HEADERS = {
    name: /^(ho (va )?ten|ten( khach( moi)?)?|khach( moi)?|name|guest|danh xung|ten goi)$/,
    group: /^(nhom|nhom khach|quan he|moi quan he|group|loai khach)$/,
    side: /^(ben|khach cua|nha|ben nao|side|thuoc|nha trai nha gai|ben trai ben gai)$/,
    expected: /^(so nguoi|so luong|sl|so khach|nguoi|so nguoi du kien|du kien|so nguoi tham du)$/,
    phone: /^(sdt|so dt|dien thoai|so dien thoai|phone|dt|mobile|zalo)$/,
    note: /^(ghi chu|note|chu thich)$/,
  };

  function detectColumns(header) {
    const map = {};
    header.forEach((h, i) => {
      const key = fold(h);
      for (const [field, re] of Object.entries(HEADERS)) if (map[field] === undefined && re.test(key)) map[field] = i;
    });
    return map.name !== undefined ? map : null;
  }

  function sideOf(v) {
    const t = fold(v);
    if (/(trai|chu re|groom|\bnt\b)/.test(t)) return 'groom';
    if (/(gai|co dau|bride|\bng\b)/.test(t)) return 'bride';
    return '';
  }

  function phoneOf(v) {
    let s = String(v || '').replace(/[^\d+]/g, '');
    if (/^[1-9]\d{8}$/.test(s)) s = `0${s}`; // Excel làm mất số 0 ở đầu
    return s.slice(0, 20);
  }

  /** Dòng bảng tính → { guests, columns, hasHeader } */
  function toGuests(rows) {
    if (!rows.length) return { guests: [], columns: {}, hasHeader: false };
    const detected = detectColumns(rows[0]);
    const columns = detected || { name: 0 };
    const body = detected ? rows.slice(1) : rows;
    const pick = (r, f) => (columns[f] === undefined ? '' : String(r[columns[f]] ?? '').trim());
    const guests = body.map((r) => ({
      name: pick(r, 'name').slice(0, 80),
      group: pick(r, 'group').slice(0, 40),
      side: sideOf(pick(r, 'side')),
      expected: Math.min(20, Math.max(1, parseInt(pick(r, 'expected'), 10) || 1)),
      phone: phoneOf(pick(r, 'phone')),
      note: pick(r, 'note').slice(0, 200),
    })).filter((g) => g.name);
    return { guests, columns, hasHeader: !!detected };
  }

  /** Tệp mẫu CSV (mở được bằng Excel, giữ dấu tiếng Việt) */
  const TEMPLATE_CSV = '\uFEFFTên khách,Nhóm,Khách của,Số người,Số điện thoại,Ghi chú\r\n'
    + 'Anh Minh & Chị Lan,Bạn đại học,Nhà trai,2,0901234567,\r\n'
    + 'Gia đình chú Tư,Họ hàng,Nhà gái,4,,Ở xa – nhắc trước 1 tuần\r\n';

  return { parseDelimited, readXlsx, readFile, unzip, detectColumns, toGuests, TEMPLATE_CSV };
});
