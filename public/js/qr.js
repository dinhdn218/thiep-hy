// Mã QR: vẽ QR thành SVG/ảnh PNG và tạo nội dung chuyển khoản theo chuẩn VietQR (NAPAS).
// Dùng thư viện qrcode-generator (nạp trước file này qua /vendor/qrcode.js).
// Chạy được cả trên trình duyệt lẫn trong Node (lib/renderer-node.js).
(function (root, factory) {
  root.QR = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  // Ngân hàng hỗ trợ chuyển khoản qua VietQR: [mã BIN, tên hiển thị, tên viết tắt/biệt danh để tìm]
  // Nguồn: danh sách ngân hàng công khai của VietQR (api.vietqr.io/v2/banks).
  const BANKS = [
    ['970436', 'Vietcombank', 'vcb ngoai thuong'],
    ['970415', 'VietinBank', 'icb ctg cong thuong vietin'],
    ['970418', 'BIDV', 'bidv dau tu phat trien'],
    ['970405', 'Agribank', 'vba agri nong nghiep'],
    ['970422', 'MB Bank', 'mb mbbank quan doi'],
    ['970407', 'Techcombank', 'tcb techcom ky thuong'],
    ['970416', 'ACB', 'acb a chau'],
    ['970432', 'VPBank', 'vpb vp thinh vuong'],
    ['970423', 'TPBank', 'tpb tien phong'],
    ['970403', 'Sacombank', 'stb sacom'],
    ['970437', 'HDBank', 'hdb hd'],
    ['970441', 'VIB', 'vib quoc te'],
    ['970443', 'SHB', 'shb sai gon ha noi'],
    ['970431', 'Eximbank', 'eib exim'],
    ['970426', 'MSB', 'msb hang hai maritime'],
    ['970448', 'OCB', 'ocb phuong dong'],
    ['970440', 'SeABank', 'seab sea dong nam a'],
    ['970449', 'LPBank', 'lpb lienvietpostbank lienviet loc phat'],
    ['970428', 'Nam A Bank', 'nab namabank nam a'],
    ['970409', 'Bac A Bank', 'bab bacabank bac a'],
    ['970412', 'PVcomBank', 'pvcb pvcom'],
    ['970425', 'ABBANK', 'abb an binh'],
    ['970433', 'VietBank', 'vietbank thuong tin'],
    ['970438', 'BaoViet Bank', 'bvb baovietbank bao viet'],
    ['970452', 'KienlongBank', 'klb kienlong kien long'],
    ['970400', 'Saigonbank', 'sgicb saigon cong thuong'],
    ['970419', 'NCB', 'ncb quoc dan'],
    ['970454', 'BVBank (Bản Việt)', 'vccb vietcapitalbank ban viet bvbank'],
    ['970427', 'Viet A Bank', 'vab vietabank viet a'],
    ['970430', 'PGBank', 'pgb'],
    ['970429', 'SCB', 'scb sai gon'],
    ['970414', 'MBV', 'mbv oceanbank'],
    ['970446', 'Co-opBank', 'coopbank hop tac xa'],
    ['970444', 'Vietcombank Neo (CBBank)', 'cbb cbbank vietcombank neo'],
    ['546034', 'Cake by VPBank', 'cake'],
    ['546035', 'Ubank by VPBank', 'ubank'],
    ['963388', 'Timo', 'timo'],
    ['970424', 'Shinhan Bank', 'shbvn shinhan'],
    ['970457', 'Woori Bank', 'wvn woori'],
    ['422589', 'CIMB', 'cimb'],
    ['668888', 'KBank', 'kbank kasikorn'],
    ['970434', 'Indovina Bank', 'ivb indovina'],
    ['970462', 'Kookmin (Hà Nội)', 'kbhn kookmin'],
    ['970463', 'Kookmin (TP.HCM)', 'kbhcm kookmin'],
  ].map(([bin, name, alias]) => ({ bin, name, alias }));

  const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  const bankByBin = (bin) => BANKS.find((b) => b.bin === String(bin || '')) || null;

  /** Đoán ngân hàng từ tên người dùng gõ ("Vietcombank", "VCB", "MB"…) */
  function findBank(text) {
    const key = fold(text).replace(/ /g, '').replace(/^(nganhang|nh)/, '').replace(/bank$/, '');
    if (!key) return null;
    const norm = (x) => x.replace(/bank$/, '');
    return BANKS.find((b) => norm(fold(b.name).replace(/ /g, '')) === key || b.alias.split(' ').some((a) => norm(a) === key)) || null;
  }

  const cleanAccount = (acc) => String(acc || '').replace(/[\s.\-]/g, '');

  // ------------------------------------------------------------ VietQR (chuẩn EMVCo)
  const tlv = (id, value) => id + String(value.length).padStart(2, '0') + value;

  function crc16(str) { // CRC-16/CCITT-FALSE
    let crc = 0xffff;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  /**
   * Nội dung mã QR chuyển khoản VietQR (quét được bằng app của mọi ngân hàng Việt Nam).
   * @returns {string} chuỗi rỗng nếu thông tin chưa hợp lệ
   */
  function vietqr({ bin, account, amount, message } = {}) {
    const acc = cleanAccount(account);
    if (!bankByBin(bin) || !/^[0-9A-Za-z]{4,19}$/.test(acc)) return '';
    const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', String(bin)) + tlv('01', acc)) + tlv('02', 'QRIBFTTA');
    const amt = Math.round(Number(amount) || 0);
    let s = tlv('00', '01') + tlv('01', amt > 0 ? '12' : '11') + tlv('38', merchant) + tlv('53', '704');
    if (amt > 0) s += tlv('54', String(amt));
    s += tlv('58', 'VN');
    const msg = fold(message).toUpperCase().slice(0, 50);
    if (msg) s += tlv('62', tlv('08', msg));
    s += '6304';
    return s + crc16(s);
  }

  // ------------------------------------------------------------ vẽ mã QR
  function lib() {
    if (root.qrcode) return root.qrcode;
    return typeof qrcode !== 'undefined' ? qrcode : null; // eslint-disable-line no-undef
  }

  /** Ma trận điểm của mã QR; null nếu chưa nạp thư viện */
  function matrix(text, ecc = 'M') {
    const make = lib();
    if (!make || !text) return null;
    const q = make(0, ecc);
    // chuyển sang chuỗi byte UTF-8 vì thư viện chỉ nhận ký tự 0–255
    q.addData(unescape(encodeURIComponent(String(text))), 'Byte');
    q.make();
    return { size: q.getModuleCount(), dark: (r, c) => q.isDark(r, c) };
  }

  /** Mã QR dạng thẻ <svg> (co giãn theo khung chứa) */
  function svg(text, { ecc = 'M', margin = 3, fg = '#111', bg = '#fff', label = 'Mã QR' } = {}) {
    const m = matrix(text, ecc);
    if (!m) return '';
    const dim = m.size + margin * 2;
    let d = '';
    for (let r = 0; r < m.size; r++) {
      for (let c = 0; c < m.size; c++) {
        if (!m.dark(r, c)) continue;
        let run = 1;
        while (c + run < m.size && m.dark(r, c + run)) run++;
        d += `M${c + margin} ${r + margin}h${run}v1h-${run}z`;
        c += run - 1;
      }
    }
    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}"><rect width="${dim}" height="${dim}" fill="${bg}"/><path fill="${fg}" d="${d}"/></svg>`;
  }

  /** Ảnh PNG (data URL) để tải về / in – chỉ dùng trên trình duyệt */
  function png(text, { scale = 12, margin = 4, caption = '', ecc = 'M' } = {}) {
    const m = matrix(text, ecc);
    if (!m || typeof document === 'undefined') return '';
    const dim = (m.size + margin * 2) * scale;
    const extra = caption ? Math.round(scale * 5) : 0;
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim + extra;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#111';
    for (let r = 0; r < m.size; r++) {
      for (let c = 0; c < m.size; c++) if (m.dark(r, c)) g.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
    }
    if (caption) {
      g.font = `600 ${Math.round(scale * 2.2)}px "Be Vietnam Pro", system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText(caption, dim / 2, dim + extra / 2, dim - scale * 4);
    }
    return canvas.toDataURL('image/png');
  }

  /** Tải ảnh QR về máy */
  function download(text, filename, opts) {
    const url = png(text, opts);
    if (!url) return false;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  return { BANKS, bankByBin, findBank, cleanAccount, vietqr, crc16, matrix, svg, png, download };
});
