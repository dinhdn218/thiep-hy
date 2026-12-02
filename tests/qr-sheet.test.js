// Kiểm thử: mã VietQR mừng cưới, mã QR quét được, đọc danh sách khách từ Excel / CSV / dán từ bảng tính.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import jsQR from 'jsqr';
import { makeXlsx } from './xlsx-fixture.js';

const { QR, InviteRenderer } = await import('../lib/renderer-node.js');

// tệp sheet.js chạy trên trình duyệt → nạp vào môi trường có các API tương ứng của Node
const sandbox = { Blob, Response, DecompressionStream, TextDecoder };
sandbox.self = sandbox;
vm.runInNewContext(fs.readFileSync(new URL('../public/js/sheet.js', import.meta.url), 'utf8'), sandbox);
const { Sheet } = sandbox;
const plain = (v) => JSON.parse(JSON.stringify(v));

/** Vẽ ma trận QR thành ảnh điểm ảnh rồi giải mã bằng jsQR (như camera điện thoại) */
function scan(text) {
  const m = QR.matrix(text);
  const scale = 4;
  const margin = 4;
  const dim = (m.size + margin * 2) * scale;
  const px = new Uint8ClampedArray(dim * dim * 4).fill(255);
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (!m.dark(r, c)) continue;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const i = (((r + margin) * scale + y) * dim + (c + margin) * scale + x) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
      }
    }
  }
  const found = jsQR(px, dim, dim);
  return found && new TextDecoder().decode(new Uint8Array(found.binaryData));
}

/** Tách chuỗi EMVCo (mã-độ dài-giá trị) */
function tlv(s) {
  const out = {};
  for (let i = 0; i < s.length;) {
    const len = Number(s.slice(i + 2, i + 4));
    out[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return out;
}

test('VietQR: đúng chuẩn EMVCo/NAPAS, có mã kiểm tra CRC, quét được', () => {
  assert.equal(QR.crc16('123456789'), '29B1', 'CRC-16/CCITT-FALSE');
  const vcb = QR.findBank('Vietcombank');
  assert.equal(vcb.bin, '970436');

  const payload = QR.vietqr({ bin: '970436', account: '0123 456-789' });
  const top = tlv(payload);
  assert.equal(top['00'], '01');
  assert.equal(top['01'], '11', 'mã tĩnh – khách tự nhập số tiền');
  assert.equal(top['53'], '704', 'VND');
  assert.equal(top['58'], 'VN');
  const merchant = tlv(top['38']);
  assert.equal(merchant['00'], 'A000000727');
  assert.equal(merchant['02'], 'QRIBFTTA');
  assert.deepEqual(tlv(merchant['01']), { '00': '970436', '01': '0123456789' });
  assert.equal(payload.slice(-4), QR.crc16(payload.slice(0, -4)));

  const withAmount = tlv(QR.vietqr({ bin: '970436', account: '0123456789', amount: 500000, message: 'Mung cuoi' }));
  assert.equal(withAmount['01'], '12');
  assert.equal(withAmount['54'], '500000');

  assert.equal(QR.vietqr({ bin: '000000', account: '0123456789' }), '', 'ngân hàng không có trong danh sách');
  assert.equal(QR.vietqr({ bin: '970436', account: '12' }), '', 'số tài khoản quá ngắn');

  assert.equal(scan(payload), payload);
});

test('mã QR link thiệp quét ra đúng link (kể cả tên có dấu)', () => {
  const link = 'https://thiephy.vn/thiep/nam-anh-2027?k=AbCd2345';
  assert.equal(scan(link), link);
  const vn = 'https://thiephy.vn/thiep/nam-anh?to=Chú Tư & cô Năm';
  assert.equal(scan(vn), vn);
  assert.match(QR.svg(link), /^<svg[^>]+viewBox="0 0 \d+ \d+"/);
});

test('hộp mừng cưới trên thiệp: có mã VietQR khi chọn ngân hàng, giữ ảnh QR tự tải lên', () => {
  const d = InviteRenderer.sampleData('blush');
  d.gifts = { enabled: true, groom: { bin: '970436', bank: 'Vietcombank', number: '0123456789', holder: 'NGUYEN VAN NAM' }, bride: {} };
  let html = InviteRenderer.render(d, {});
  assert.ok(html.includes('qr-svg'), 'có mã QR tự tạo');
  assert.ok(html.includes('data-save-qr'), 'có nút lưu ảnh QR');

  d.gifts.groom = { bank: 'Vietcombank', number: '0123456789', holder: 'NGUYEN VAN NAM' };
  html = InviteRenderer.render(d, {});
  assert.ok(!html.includes('qr-svg'), 'chưa chọn ngân hàng theo danh sách → không tự tạo mã');

  d.gifts.groom = { bin: '970436', number: '0123456789', qr: '/uploads/0123456789abcdef01234567.png' };
  html = InviteRenderer.render(d, {});
  assert.ok(html.includes('/uploads/0123456789abcdef01234567.png') && !html.includes('qr-svg'), 'ưu tiên ảnh QR tự tải lên');
});

test('dán từ Excel / CSV: nhận diện dấu phân cách, ô có ngoặc kép, BOM', () => {
  assert.deepEqual(plain(Sheet.parseDelimited('Tên\tNhóm\r\nAnh Minh\tBạn bè\r\n\r\n')), [['Tên', 'Nhóm'], ['Anh Minh', 'Bạn bè']]);
  assert.deepEqual(plain(Sheet.parseDelimited('\uFEFFTên;Số người\nChú Tư;4')), [['Tên', 'Số người'], ['Chú Tư', '4']]);
  assert.deepEqual(plain(Sheet.parseDelimited('Tên,Ghi chú\n"Minh, Lan","nói ""chào"""\n')), [['Tên', 'Ghi chú'], ['Minh, Lan', 'nói "chào"']]);
  assert.deepEqual(plain(Sheet.parseDelimited('"Dòng\nmới",x')), [['Dòng\nmới', 'x']]);
});

test('nhận diện cột danh sách khách (tiêu đề tiếng Việt có/không dấu)', () => {
  const rows = [
    ['STT', 'Họ và tên', 'Mối quan hệ', 'Khách của', 'SL', 'SĐT', 'Ghi chú'],
    ['1', 'Anh Minh & Chị Lan', 'Bạn đại học', 'Nhà trai', '2', '901234567', ''],
    ['2', 'Gia đình chú Tư', 'Họ hàng', 'nha gai', '', '+84 912 345 678', 'Ở xa'],
    ['3', '', 'Trống', '', '', '', ''],
    ['4', 'Cô Hoa', '', 'Cô dâu', '50', '', ''],
  ];
  const { guests, columns, hasHeader } = Sheet.toGuests(rows);
  assert.equal(hasHeader, true);
  assert.deepEqual(plain(columns), { name: 1, group: 2, side: 3, expected: 4, phone: 5, note: 6 });
  assert.deepEqual(plain(guests), [
    { name: 'Anh Minh & Chị Lan', group: 'Bạn đại học', side: 'groom', expected: 2, phone: '0901234567', note: '' },
    { name: 'Gia đình chú Tư', group: 'Họ hàng', side: 'bride', expected: 1, phone: '+84912345678', note: 'Ở xa' },
    { name: 'Cô Hoa', group: '', side: 'bride', expected: 20, phone: '', note: '' },
  ]);

  // không có dòng tiêu đề: cột đầu là tên
  const bare = Sheet.toGuests([['Anh Minh'], ['Chị Lan', 'bỏ qua']]);
  assert.equal(bare.hasHeader, false);
  assert.deepEqual(plain(bare.guests.map((g) => g.name)), ['Anh Minh', 'Chị Lan']);

  // tệp mẫu tải về đọc lại được
  const tpl = Sheet.toGuests(Sheet.parseDelimited(Sheet.TEMPLATE_CSV));
  assert.equal(tpl.guests.length, 2);
  assert.deepEqual([tpl.guests[0].side, tpl.guests[0].expected, tpl.guests[1].side], ['groom', 2, 'bride']);
});

test('đọc tệp Excel .xlsx (chuỗi dùng chung, số, ô trống, ký tự đặc biệt)', async () => {
  const xlsx = makeXlsx([
    ['Tên khách', 'Nhóm', 'Khách của', 'Số người', 'Số điện thoại'],
    ['Anh Minh & Chị Lan', 'Bạn <đại học>', 'Nhà trai', 2, 901234567],
    ['Gia đình chú Tư', '', 'Nhà gái', 4, ''],
  ]);
  const rows = plain(await Sheet.readXlsx(xlsx.buffer.slice(xlsx.byteOffset, xlsx.byteOffset + xlsx.byteLength)));
  assert.deepEqual(rows, [
    ['Tên khách', 'Nhóm', 'Khách của', 'Số người', 'Số điện thoại'],
    ['Anh Minh & Chị Lan', 'Bạn <đại học>', 'Nhà trai', '2', '901234567'],
    ['Gia đình chú Tư', '', 'Nhà gái', '4'],
  ]);
  const { guests } = Sheet.toGuests(rows);
  assert.deepEqual(plain(guests[0]), { name: 'Anh Minh & Chị Lan', group: 'Bạn <đại học>', side: 'groom', expected: 2, phone: '0901234567', note: '' });
  assert.equal(guests[1].expected, 4);

  await assert.rejects(Sheet.readXlsx(new TextEncoder().encode('không phải excel').buffer), /không phải định dạng Excel/);
  await assert.rejects(Sheet.readFile({ name: 'cu.xls' }), /\.xls/);
});
