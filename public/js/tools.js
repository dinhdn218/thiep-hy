// Công cụ miễn phí: đổi ngày âm dương (/cong-cu/doi-ngay-am-duong) và tạo mã QR mừng cưới (/cong-cu/tao-ma-qr-mung-cuoi).
// Mọi tính toán chạy trên trình duyệt, không gửi dữ liệu lên máy chủ.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const old = btn.textContent;
      btn.textContent = 'Đã sao chép';
      setTimeout(() => { btn.textContent = old; }, 1500);
    } catch { /* trình duyệt không cho sao chép */ }
  }

  // ---------------------------------------------------------------- đổi ngày âm dương
  function lunarTool() {
    const box = $('lunarTool');
    if (!box || !window.Lunar) return;
    const L = window.Lunar;
    const out = $('lunarResult');
    const cal = $('lunarCal');
    let mode = 's2l';
    let current = null; // ngày dương đang chọn {day, month, year}
    let view = null; // tháng đang xem trên lịch {month, year}

    const now = new Date();
    const today = { day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear() };
    const iso = (d) => `${d.year}-${pad(d.month)}-${pad(d.day)}`;
    const same = (a, b) => a && b && a.day === b.day && a.month === b.month && a.year === b.year;
    const inRange = (y) => y >= 1900 && y <= 2099;

    function show(solar) {
      current = solar;
      view = { month: solar.month, year: solar.year };
      const l = L.solarToLunar(solar.day, solar.month, solar.year);
      const yearName = L.canChiYear(l.year);
      const line = `Tức ngày ${pad(l.day)} tháng ${pad(l.month)}${l.leap ? ' nhuận' : ''} năm ${yearName}`;
      out.innerHTML = `
        <div class="res-row"><span>Dương lịch</span><b>${WEEKDAYS[L.weekday(solar.day, solar.month, solar.year)]}, ${pad(solar.day)}/${pad(solar.month)}/${solar.year}</b></div>
        <div class="res-row"><span>Âm lịch</span><b>Ngày ${pad(l.day)} tháng ${pad(l.month)}${l.leap ? ' (nhuận)' : ''} năm ${yearName}</b></div>
        <div class="res-row"><span>Can Chi</span><b>Ngày ${L.canChiDay(solar.day, solar.month, solar.year)} · Tháng ${L.canChiMonth(l.month, l.year)} · Năm ${yearName}</b></div>
        <div class="res-line"><span>Ghi trên thiệp</span><q>${esc(line)}</q><button type="button" class="btn btn-ghost btn-sm" data-copy>Sao chép</button></div>`;
      out.querySelector('[data-copy]').addEventListener('click', (e) => copyText(line, e.currentTarget));
      drawCal();
    }

    function fromSolarInput() {
      const v = $('solarDate').value;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
      if (!m || !inRange(+m[1])) return;
      show({ day: +m[3], month: +m[2], year: +m[1] });
    }

    function fromLunarInput() {
      const y = Number($('lYear').value);
      if (!inRange(y)) { out.innerHTML = '<p class="muted">Nhập năm từ 1900 đến 2099.</p>'; return; }
      const s = L.lunarToSolar(Number($('lDay').value), Number($('lMonth').value), y, $('lLeap').checked);
      if (!s) {
        out.innerHTML = `<p class="alert warn">Không có ngày này trong lịch âm năm ${y}${$('lLeap').checked ? ' (năm này có thể không có tháng nhuận như vậy)' : ' (tháng thiếu chỉ có 29 ngày)'}.</p>`;
        return;
      }
      $('solarDate').value = iso(s);
      show(s);
    }

    function drawCal() {
      const { month, year } = view;
      const first = L.weekday(1, month, year); // 0 = Chủ Nhật
      const days = new Date(year, month, 0).getDate();
      const lead = (first + 6) % 7; // tuần bắt đầu từ Thứ Hai
      let cells = '';
      for (let i = 0; i < lead; i++) cells += '<span class="lc-empty"></span>';
      for (let d = 1; d <= days; d++) {
        const l = L.solarToLunar(d, month, year);
        const date = { day: d, month, year };
        const cls = [same(date, current) ? 'sel' : '', same(date, today) ? 'today' : '', l.day === 1 ? 'lfirst' : ''].filter(Boolean).join(' ');
        cells += `<button type="button" class="${cls}" data-d="${d}" aria-label="Ngày ${d}/${month}/${year}, âm lịch ${l.day}/${l.month}"><b>${d}</b><small>${l.day === 1 ? `${l.day}/${l.month}${l.leap ? 'N' : ''}` : l.day}</small></button>`;
      }
      const mid = L.solarToLunar(15, month, year);
      cal.innerHTML = `
        <div class="lc-head">
          <button type="button" class="btn btn-text btn-sm" data-nav="-1" aria-label="Tháng trước">‹</button>
          <div><b>Tháng ${pad(month)}/${year}</b><small>Năm ${L.canChiYear(mid.year)} (âm lịch)</small></div>
          <button type="button" class="btn btn-text btn-sm" data-nav="1" aria-label="Tháng sau">›</button>
        </div>
        <div class="lc-grid lc-wd">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => `<span>${w}</span>`).join('')}</div>
        <div class="lc-grid">${cells}</div>`;
    }

    cal.addEventListener('click', (e) => {
      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        let m = view.month + Number(navBtn.dataset.nav);
        let y = view.year;
        if (m < 1) { m = 12; y--; }
        if (m > 12) { m = 1; y++; }
        if (!inRange(y)) return;
        view = { month: m, year: y };
        drawCal();
        return;
      }
      const day = e.target.closest('[data-d]');
      if (day) {
        const s = { day: Number(day.dataset.d), month: view.month, year: view.year };
        $('solarDate').value = iso(s);
        show(s);
      }
    });

    box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.mode;
      box.querySelectorAll('[data-mode]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
      box.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== mode; });
      if (mode === 'l2s' && current) {
        const l = L.solarToLunar(current.day, current.month, current.year);
        $('lDay').value = l.day; $('lMonth').value = l.month; $('lYear').value = l.year; $('lLeap').checked = l.leap;
      }
    }));
    $('solarDate').addEventListener('change', fromSolarInput);
    ['lDay', 'lMonth', 'lYear', 'lLeap'].forEach((id) => $(id).addEventListener('change', fromLunarInput));
    $('lYear').addEventListener('input', () => { if (String($('lYear').value).length === 4) fromLunarInput(); });

    $('solarDate').value = iso(today);
    show(today);
  }

  // ---------------------------------------------------------------- mã QR mừng cưới
  function qrTool() {
    const form = $('qrTool');
    if (!form || !window.QR) return;
    let payload = '';
    let caption = '';

    function update() {
      const bank = QR.bankByBin($('qrBank').value);
      const acc = QR.cleanAccount($('qrAcc').value);
      payload = bank ? QR.vietqr({ bin: bank.bin, account: acc, message: $('qrMsg').value }) : '';
      const name = $('qrName').value.trim();
      caption = bank && payload ? [bank.name, acc, name].filter(Boolean).join(' · ') : '';
      $('qrPreview').innerHTML = payload ? QR.svg(payload, { label: 'Mã QR mừng cưới' })
        : `<p class="muted">${bank && acc ? 'Số tài khoản chưa hợp lệ (4–19 chữ số hoặc chữ cái).' : 'Chọn ngân hàng và nhập số tài khoản để tạo mã QR.'}</p>`;
      $('qrCaption').textContent = caption;
      $('qrDownload').disabled = !payload;
    }
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('submit', (e) => e.preventDefault());
    $('qrDownload').addEventListener('click', () => {
      if (payload) QR.download(payload, 'ma-qr-mung-cuoi.png', { caption, scale: 14 });
    });
    update();
  }

  lunarTool();
  qrTool();
})();
