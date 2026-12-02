// Bộ dựng giao diện thiệp cưới: nhận dữ liệu thiệp → trả về HTML.
// Dùng chung cho trang thiệp công khai, khung xem trước trong trình chỉnh sửa và thư viện mẫu.
// MỌI nội dung do người dùng nhập đều phải đi qua esc()/safeUrl() trước khi chèn vào HTML.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lunar.js'), null);
  else root.InviteRenderer = factory(root.Lunar, root.QR || null);
})(typeof self !== 'undefined' ? self : this, function (Lunar, QR) {
  'use strict';

  const TEMPLATES = {
    blush: { name: 'Hồng Phấn', desc: 'Lãng mạn, nhẹ nhàng', swatch: ['#fffaf8', '#c4877f', '#f2dcd6'] },
    red: { name: 'Song Hỷ', desc: 'Truyền thống đỏ – vàng', swatch: ['#fff8ec', '#b3141b', '#c9a046'] },
    minimal: { name: 'Thanh Lịch', desc: 'Tối giản, hiện đại', swatch: ['#fafaf7', '#2f3a33', '#8fa593'] },
    night: { name: 'Đêm Sao', desc: 'Sang trọng xanh – vàng', swatch: ['#111d3d', '#d6b56d', '#f3ead6'] },
  };
  const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  // ------------------------------------------------------------ tiện ích an toàn
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nl2br = (s) => esc(s).replace(/\r?\n/g, '<br>');
  const enc = encodeURIComponent;
  const pad = (n) => String(n).padStart(2, '0');
  function safeUrl(u) {
    u = String(u || '').trim();
    if (/^\/uploads\/[\w.-]+$/.test(u)) return u;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(u)) return u;
    return '';
  }
  const has = (s) => String(s ?? '').trim() !== '';

  // ------------------------------------------------------------ ngày giờ (giờ Việt Nam, +07:00)
  function parseDT(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(s || ''));
    if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3], h: m[4] != null ? +m[4] : null, mi: m[5] != null ? +m[5] : null };
  }
  const weekday = (p) => WEEKDAYS[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()];
  const timeText = (p) => (p.h == null ? '' : `${pad(p.h)}:${pad(p.mi)}`);
  const isoVN = (p) => `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h || 0)}:${pad(p.mi || 0)}:00+07:00`;
  function lunarText(p) {
    if (!Lunar) return '';
    const l = Lunar.solarToLunar(p.d, p.mo, p.y);
    return `Tức ngày ${pad(l.day)} tháng ${pad(l.month)}${l.leap ? ' (nhuận)' : ''} năm ${Lunar.canChiYear(l.year)}`;
  }
  function fullDateText(p) {
    return `${weekday(p)}, ngày ${pad(p.d)} tháng ${pad(p.mo)} năm ${p.y}`;
  }

  function gcalLink(ev, p, names, url) {
    const start = new Date(isoVN(p));
    const end = new Date(start.getTime() + 3 * 3600e3);
    const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + `&text=${enc(`${ev.title || 'Đám cưới'} – ${names}`)}`
      + `&dates=${f(start)}/${f(end)}`
      + `&location=${enc([ev.place, ev.address].filter(has).join(', '))}`
      + (url ? `&details=${enc(`Thiệp cưới: ${url}`)}` : '');
  }
  function mapLink(ev) {
    const direct = safeUrl(ev.mapUrl);
    if (direct) return direct;
    const qText = [ev.place, ev.address].filter(has).join(', ');
    return qText ? `https://www.google.com/maps/search/?api=1&query=${enc(qText)}` : '';
  }

  // ------------------------------------------------------------ dữ liệu mẫu
  function sampleDate(daysAhead, hour, minute) {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); // dời tới Chủ Nhật gần nhất
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:${pad(minute)}`;
  }

  function sampleData(template) {
    const day = sampleDate(70, 11, 0);
    const date = day.slice(0, 10);
    const deadline = new Date(date + 'T00:00:00');
    deadline.setDate(deadline.getDate() - 14);
    return {
      template: TEMPLATES[template] ? template : 'blush',
      order: 'groom',
      groom: { name: 'Hoàng Nam', fullName: 'Nguyễn Hoàng Nam', father: 'Nguyễn Văn Hùng', mother: 'Trần Thị Mai', address: 'Cầu Giấy, Hà Nội' },
      bride: { name: 'Minh Anh', fullName: 'Lê Minh Anh', father: 'Lê Quang Vinh', mother: 'Phạm Thu Hà', address: 'Ba Đình, Hà Nội' },
      weddingDate: day,
      greeting: 'Trân trọng báo tin lễ thành hôn của con chúng tôi',
      inviteText: 'Trân trọng kính mời bạn đến dự bữa tiệc chung vui cùng gia đình chúng tôi.\nSự hiện diện của bạn là niềm vinh hạnh cho gia đình chúng tôi!',
      coverPhoto: '',
      events: [
        { title: 'Lễ Vu Quy', datetime: `${date}T08:00`, place: 'Tư gia nhà gái', address: 'Số 12 ngõ 45 Phan Đình Phùng, Ba Đình, Hà Nội', mapUrl: '' },
        { title: 'Lễ Thành Hôn', datetime: `${date}T09:30`, place: 'Tư gia nhà trai', address: 'Số 8 ngõ 120 Trần Duy Hưng, Cầu Giấy, Hà Nội', mapUrl: '' },
        { title: 'Tiệc Cưới', datetime: `${date}T11:00`, place: 'Sảnh Hoàng Lan – Trung tâm tiệc cưới', address: '36 Đường Láng, Đống Đa, Hà Nội', mapUrl: '' },
      ],
      story: [
        { date: '2019', title: 'Lần đầu gặp gỡ', text: 'Một buổi chiều mưa ở thư viện trường, một chiếc ô và hai người lạ. Câu chuyện của chúng mình bắt đầu từ đó.' },
        { date: '2022', title: 'Chính thức yêu nhau', text: 'Sau ba năm làm bạn, anh lấy hết can đảm để nói lời yêu bên bờ Hồ Gươm.' },
        { date: '2026', title: 'Lời cầu hôn', text: 'Dưới bầu trời Đà Lạt lộng gió, anh quỳ xuống và em đã nói "Đồng ý".' },
      ],
      gallery: [],
      rsvpEnabled: true,
      rsvpDeadline: `${deadline.getFullYear()}-${pad(deadline.getMonth() + 1)}-${pad(deadline.getDate())}`,
      wishesEnabled: true,
      gifts: {
        enabled: true,
        note: 'Nếu bạn ở xa không thể đến dự, bạn có thể gửi lời chúc và quà mừng qua tài khoản dưới đây.',
        groom: { bank: 'Vietcombank', number: '0123 456 789', holder: 'NGUYEN HOANG NAM', qr: '' },
        bride: { bank: 'Techcombank', number: '1903 0000 1234', holder: 'LE MINH ANH', qr: '' },
      },
      music: { url: '' },
      effects: true,
      thankYou: 'Cảm ơn bạn đã dành thời gian quý báu để chung vui cùng chúng mình.\nHẹn gặp bạn trong ngày trọng đại!',
    };
  }

  // ------------------------------------------------------------ hoạ tiết trang trí
  const DIVIDER = `<svg class="divider" viewBox="0 0 220 24" aria-hidden="true"><path d="M0 12h88M132 12h88" stroke="currentColor" stroke-width="1"/><path d="M110 3c-5 4.5-5 13.5 0 18c5-4.5 5-13.5 0-18z" fill="currentColor"/><path d="M94 12c4-4 10-4 13 0c-3 4-9 4-13 0zM126 12c-4-4-10-4-13 0c3 4 9 4 13 0z" fill="currentColor" opacity=".6"/></svg>`;

  function branch(cls) {
    const leaves = [[22, 96, -50], [34, 80, 20], [46, 70, -60], [60, 56, 10], [70, 46, -65], [84, 34, 0], [96, 22, -70]];
    return `<svg class="branch ${cls}" viewBox="0 0 120 120" aria-hidden="true"><path d="M4 116C34 92 56 62 112 8" fill="none" stroke="currentColor" stroke-width="1.1"/>`
      + leaves.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="3.6" transform="rotate(${r} ${x} ${y})" fill="currentColor" opacity=".75"/>`).join('')
      + '<circle cx="112" cy="8" r="3.2" fill="currentColor"/><circle cx="104" cy="12" r="2" fill="currentColor" opacity=".6"/></svg>';
  }

  function heroOrnament(t) {
    if (t === 'red') return '<div class="hy" aria-hidden="true">囍</div>';
    if (t === 'night') return '<div class="stars" aria-hidden="true"></div>';
    if (t === 'blush') return branch('tl') + branch('tr');
    return '';
  }

  const initial = (name) => {
    const parts = String(name || '').trim().split(/\s+/);
    return esc((parts[parts.length - 1] || '?').charAt(0).toUpperCase());
  };

  // ------------------------------------------------------------ các phần của thiệp
  function sectionTitle(eyebrow, title) {
    return `<header class="sec-head"><p class="eyebrow">${esc(eyebrow)}</p><h2 class="sec-title">${esc(title)}</h2>${DIVIDER}</header>`;
  }

  function cover(d, ctx) {
    const [a, b] = ctx.couple;
    return `
    <div class="cover" id="cover" role="dialog" aria-label="Mở thiệp">
      <div class="door left"></div><div class="door right"></div>
      <div class="cover-content">
        <p class="eyebrow">Wedding Invitation</p>
        <p class="cover-title">Thiệp mời cưới</p>
        <div class="seal" aria-hidden="true">${ctx.t === 'red' ? '囍' : `${initial(a.name)}<i>&amp;</i>${initial(b.name)}`}</div>
        <h2 class="cover-names">${esc(a.name)} <span>&amp;</span> ${esc(b.name)}</h2>
        ${ctx.main ? `<p class="cover-date">${pad(ctx.main.d)} . ${pad(ctx.main.mo)} . ${ctx.main.y}</p>` : ''}
        ${has(ctx.guest) ? `<p class="cover-guest">Trân trọng kính mời<strong>${esc(ctx.guest)}</strong></p>` : ''}
        <button type="button" class="cover-btn" data-open-cover>Mở thiệp</button>
      </div>
    </div>`;
  }

  function hero(d, ctx) {
    const [a, b] = ctx.couple;
    const photo = safeUrl(d.coverPhoto);
    return `
    <section class="hero">
      ${heroOrnament(ctx.t)}
      <p class="eyebrow">Save the date</p>
      <div class="hero-photo${photo ? '' : ' no-photo'}">
        ${photo
          ? `<img src="${esc(photo)}" alt="Ảnh cưới ${esc(a.name)} và ${esc(b.name)}">`
          : `<div class="monogram"><span>${initial(a.name)}</span><i>&amp;</i><span>${initial(b.name)}</span></div>`}
      </div>
      <h1 class="names"><span>${esc(a.name || 'Chú rể')}</span><span class="amp">&amp;</span><span>${esc(b.name || 'Cô dâu')}</span></h1>
      ${ctx.main ? `<p class="hero-date"><span>${pad(ctx.main.d)}</span><i></i><span>${pad(ctx.main.mo)}</span><i></i><span>${ctx.main.y}</span></p>` : ''}
      <div class="scroll-hint" aria-hidden="true"><span></span></div>
    </section>`;
  }

  function families(d, ctx) {
    const fam = (label, p) => {
      if (!has(p.father) && !has(p.mother) && !has(p.address)) return '';
      return `<div class="fam reveal">
        <h3>${label}</h3>
        ${has(p.father) ? `<p>Ông <b>${esc(p.father)}</b></p>` : ''}
        ${has(p.mother) ? `<p>Bà <b>${esc(p.mother)}</b></p>` : ''}
        ${has(p.address) ? `<p class="addr">${esc(p.address)}</p>` : ''}
      </div>`;
    };
    const groom = fam('Nhà Trai', d.groom || {});
    const bride = fam('Nhà Gái', d.bride || {});
    if (!groom && !bride) return '';
    const list = d.order === 'bride' ? [bride, groom] : [groom, bride];
    return `<section class="families">${list[0]}<div class="fam-sep" aria-hidden="true">${ctx.t === 'red' ? '囍' : '♥'}</div>${list[1]}</section>`;
  }

  function invitation(d, ctx) {
    const [a, b] = ctx.couple;
    const person = (role, p) => `<div class="person"><p class="role">${role}</p><p class="pname">${esc(p.fullName || p.name)}</p></div>`;
    const roles = d.order === 'bride' ? ['Cô dâu', 'Chú rể'] : ['Chú rể', 'Cô dâu'];
    return `
    <section class="invite reveal">
      ${has(ctx.guest) ? `<p class="guest-line">Trân trọng kính mời<strong>${esc(ctx.guest)}</strong></p>` : ''}
      ${has(d.greeting) ? `<p class="greet">${nl2br(d.greeting)}</p>` : ''}
      <div class="couple">${person(roles[0], a)}<div class="amp">&amp;</div>${person(roles[1], b)}</div>
      ${has(d.inviteText) ? `<p class="invite-text">${nl2br(d.inviteText)}</p>` : ''}
    </section>`;
  }

  function events(d, ctx) {
    const list = (d.events || []).filter((e) => has(e.title) || has(e.datetime) || has(e.place));
    if (!list.length) return '';
    const names = ctx.couple.map((p) => p.name).join(' & ');
    return `
    <section class="events">
      ${sectionTitle('Wedding Events', 'Sự kiện cưới')}
      ${list.map((e) => {
        const p = parseDT(e.datetime);
        const map = mapLink(e);
        return `<article class="event reveal">
          <h3>${esc(e.title || 'Sự kiện')}</h3>
          ${p ? `
            <div class="ev-when">
              <span class="ev-wd">${p.h != null ? `${timeText(p)}<br>` : ''}${weekday(p)}</span>
              <span class="ev-day">${pad(p.d)}</span>
              <span class="ev-my">Tháng ${pad(p.mo)}<br>${p.y}</span>
            </div>
            <p class="ev-lunar">(${esc(lunarText(p))})</p>` : ''}
          ${has(e.place) ? `<p class="ev-place">${esc(e.place)}</p>` : ''}
          ${has(e.address) ? `<p class="ev-addr">${esc(e.address)}</p>` : ''}
          <div class="ev-actions">
            ${map ? `<a class="btn-line" href="${esc(map)}" target="_blank" rel="noopener">Chỉ đường</a>` : ''}
            ${p ? `<a class="btn-line" href="${esc(gcalLink(e, p, names, ctx.url))}" target="_blank" rel="noopener">Thêm vào lịch</a>` : ''}
          </div>
        </article>`;
      }).join('')}
    </section>`;
  }

  function calendarCountdown(d, ctx) {
    const p = ctx.main;
    if (!p) return '';
    const first = new Date(Date.UTC(p.y, p.mo - 1, 1)).getUTCDay();
    const offset = (first + 6) % 7; // lịch bắt đầu từ Thứ Hai
    const total = new Date(Date.UTC(p.y, p.mo, 0)).getUTCDate();
    let cells = '';
    for (let i = 0; i < offset; i++) cells += '<span></span>';
    for (let day = 1; day <= total; day++) {
      cells += day === p.d ? `<span class="on"><b>${day}</b></span>` : `<span>${day}</span>`;
    }
    return `
    <section class="when reveal">
      ${sectionTitle('Countdown', `Tháng ${pad(p.mo)} · ${p.y}`)}
      <p class="when-full">${esc(fullDateText(p))}${p.h != null ? ` – ${timeText(p)}` : ''}<br><small>${esc(lunarText(p))}</small></p>
      <div class="cal">
        <div class="cal-head"><span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span></div>
        <div class="cal-grid">${cells}</div>
      </div>
      <div class="countdown" data-target="${esc(isoVN(p))}">
        <div><b data-cd="d">--</b><span>Ngày</span></div>
        <div><b data-cd="h">--</b><span>Giờ</span></div>
        <div><b data-cd="m">--</b><span>Phút</span></div>
        <div><b data-cd="s">--</b><span>Giây</span></div>
      </div>
    </section>`;
  }

  function story(d) {
    const list = (d.story || []).filter((s) => has(s.title) || has(s.text));
    if (!list.length) return '';
    return `
    <section class="story">
      ${sectionTitle('Love Story', 'Chuyện tình yêu')}
      <div class="timeline">
        ${list.map((s) => {
          const img = safeUrl(s.photo);
          return `<div class="tl-item reveal">
            <span class="tl-dot" aria-hidden="true"></span>
            ${has(s.date) ? `<p class="tl-date">${esc(s.date)}</p>` : ''}
            ${has(s.title) ? `<h3>${esc(s.title)}</h3>` : ''}
            ${img ? `<img class="tl-img" src="${esc(img)}" alt="" loading="lazy">` : ''}
            ${has(s.text) ? `<p>${nl2br(s.text)}</p>` : ''}
          </div>`;
        }).join('')}
      </div>
    </section>`;
  }

  function gallery(d) {
    const list = (d.gallery || []).map(safeUrl).filter(Boolean);
    if (!list.length) return '';
    return `
    <section class="gallery-sec">
      ${sectionTitle('Album', 'Khoảnh khắc của chúng mình')}
      <div class="gallery n${Math.min(list.length, 5)}">
        ${list.map((src, i) => `<button type="button" class="g-item reveal" data-lightbox="${i}" aria-label="Xem ảnh ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('')}
      </div>
    </section>`;
  }

  function rsvp(d, ctx) {
    if (d.rsvpEnabled === false) return '';
    const dl = parseDT(d.rsvpDeadline);
    const [a, b] = d.order === 'bride' ? [['bride', 'Nhà gái'], ['groom', 'Nhà trai']] : [['groom', 'Nhà trai'], ['bride', 'Nhà gái']];
    const expected = Math.min(20, Math.max(1, Number(ctx.guestExpected) || 1));
    const counts = Array.from({ length: Math.max(6, expected) }, (_, i) => i + 1);
    const sel = (cond) => (cond ? ' selected' : '');
    const prev = ctx.guestRsvp;
    return `
    <section class="rsvp reveal" id="rsvp">
      ${sectionTitle('RSVP', 'Xác nhận tham dự')}
      <p class="sec-sub">Để buổi tiệc được chuẩn bị chu đáo nhất, bạn vui lòng phản hồi${dl ? ` trước ngày <b>${pad(dl.d)}/${pad(dl.mo)}/${dl.y}</b>` : ''} nhé!</p>
      ${prev ? `<p class="rsvp-prev">Bạn đã xác nhận: <b>${prev.attending ? `sẽ đến${prev.guests ? ` (${prev.guests} người)` : ''}` : 'không đến được'}</b>. Gửi lại nếu bạn muốn thay đổi nhé.</p>` : ''}
      <form class="rsvp-form card" novalidate>
        <label>Tên của bạn *<input name="name" maxlength="80" required value="${esc(ctx.guest || '')}" placeholder="Nguyễn Văn A"></label>
        <label>Số điện thoại<input name="phone" maxlength="20" inputmode="tel" placeholder="Không bắt buộc"></label>
        <div class="choice">
          <label><input type="radio" name="attending" value="1"${prev && !prev.attending ? '' : ' checked'}><span>Mình sẽ đến</span></label>
          <label><input type="radio" name="attending" value="0"${prev && !prev.attending ? ' checked' : ''}><span>Rất tiếc, mình bận</span></label>
        </div>
        <div class="row2" data-when-attending${prev && !prev.attending ? ' hidden' : ''}>
          <label>Số người tham dự<select name="guests">${counts.map((n) => `<option value="${n}"${sel(n === (prev && prev.attending ? prev.guests : expected))}>${n} người</option>`).join('')}</select></label>
          <label>Bạn là khách của<select name="side"><option value="${a[0]}"${sel(ctx.guestSide === a[0])}>${a[1]}</option><option value="${b[0]}"${sel(ctx.guestSide === b[0])}>${b[1]}</option></select></label>
        </div>
        <label>Ghi chú<textarea name="note" rows="2" maxlength="500" placeholder="Ví dụ: ăn chay, đi cùng trẻ nhỏ…"></textarea></label>
        <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="captcha-slot"></div>
        <button type="submit" class="btn-solid">Gửi xác nhận</button>
        <p class="form-msg" role="status"></p>
        <p class="privacy-note">Thông tin chỉ cô dâu chú rể xem được. <a href="/chinh-sach-bao-mat" target="_blank" rel="noopener">Chính sách bảo mật</a></p>
      </form>
    </section>`;
  }

  function wishes(d, ctx) {
    if (d.wishesEnabled === false) return '';
    return `
    <section class="wishes reveal" id="wishes">
      ${sectionTitle('Guestbook', 'Sổ lưu bút')}
      <p class="sec-sub">Gửi đôi lời chúc phúc đến cô dâu và chú rể nhé!</p>
      <form class="wish-form card" novalidate>
        <label>Tên của bạn *<input name="name" maxlength="80" required value="${esc(ctx.guest || '')}"></label>
        <label>Lời chúc *<textarea name="message" rows="3" maxlength="1000" required placeholder="Chúc hai bạn trăm năm hạnh phúc…"></textarea></label>
        <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="captcha-slot"></div>
        <button type="submit" class="btn-solid">Gửi lời chúc</button>
        <p class="form-msg" role="status"></p>
        <p class="privacy-note">${d.wishesModeration === true ? 'Lời chúc sẽ hiển thị sau khi cô dâu chú rể duyệt.' : 'Tên và lời chúc sẽ hiển thị trên thiệp.'}<a href="/chinh-sach-bao-mat" target="_blank" rel="noopener">Chính sách bảo mật</a></p>
      </form>
      <div class="wish-list" aria-live="polite"></div>
    </section>`;
  }

  function gifts(d) {
    const g = d.gifts || {};
    if (!g.enabled) return '';
    const card = (label, acc) => {
      if (!acc || (!has(acc.number) && !safeUrl(acc.qr))) return '';
      const qr = safeUrl(acc.qr);
      // Không tải ảnh QR riêng thì tự tạo mã VietQR từ ngân hàng + số tài khoản
      const bank = QR && QR.bankByBin(acc.bin);
      const payload = !qr && bank ? QR.vietqr({ bin: acc.bin, account: acc.number }) : '';
      const code = payload ? QR.svg(payload, { label: `Mã QR chuyển khoản ${label}` }) : '';
      const bankName = bank ? bank.name : acc.bank;
      return `<div class="gift card reveal">
        <h3>${label}</h3>
        ${qr ? `<img class="qr" src="${esc(qr)}" alt="Mã QR chuyển khoản ${label}" loading="lazy">` : ''}
        ${code ? `<div class="qr qr-svg">${code}</div><button type="button" class="save-qr" data-save-qr="${esc(payload)}" data-caption="${esc(`${bankName} · ${QR.cleanAccount(acc.number)}`)}">Lưu ảnh QR</button>` : ''}
        ${has(bankName) ? `<p class="bank">${esc(bankName)}</p>` : ''}
        ${has(acc.number) ? `<p class="acc"><span>${esc(acc.number)}</span><button type="button" class="copy" data-copy="${esc(String(acc.number).replace(/\s+/g, ''))}">Sao chép</button></p>` : ''}
        ${has(acc.holder) ? `<p class="holder">${esc(acc.holder)}</p>` : ''}
      </div>`;
    };
    const cards = d.order === 'bride'
      ? card('Mừng cưới cô dâu', g.bride) + card('Mừng cưới chú rể', g.groom)
      : card('Mừng cưới chú rể', g.groom) + card('Mừng cưới cô dâu', g.bride);
    if (!cards) return '';
    return `
    <section class="gifts">
      ${sectionTitle('Wedding Gift', 'Hộp mừng cưới')}
      ${has(g.note) ? `<p class="sec-sub">${nl2br(g.note)}</p>` : ''}
      <div class="gift-cards">${cards}</div>
    </section>`;
  }

  function footer(d, ctx) {
    const [a, b] = ctx.couple;
    return `
    <footer class="thanks reveal">
      ${heroOrnament(ctx.t === 'blush' ? 'blush' : '')}
      <p class="eyebrow">Thank you</p>
      ${has(d.thankYou) ? `<p class="thanks-text">${nl2br(d.thankYou)}</p>` : ''}
      <p class="thanks-names">${esc(a.name)} &amp; ${esc(b.name)}</p>
      <p class="credit">Tạo thiệp cưới online tại <a href="/" target="_blank" rel="noopener">${esc(ctx.siteName)}</a></p>
    </footer>`;
  }

  // ------------------------------------------------------------ dựng toàn bộ thiệp
  /**
   * @param {object} d dữ liệu thiệp
   * @param {{preview?:boolean, guest?:string, draft?:boolean, notice?:string, url?:string, siteName?:string}} opts
   */
  function render(d, opts = {}) {
    d = d || {};
    const t = TEMPLATES[d.template] ? d.template : 'blush';
    const groom = d.groom || {};
    const bride = d.bride || {};
    const ctx = {
      t,
      couple: d.order === 'bride' ? [bride, groom] : [groom, bride],
      main: parseDT(d.weddingDate) || parseDT((d.events || [])[0]?.datetime),
      guest: opts.guest || '',
      guestSide: opts.guestSide || '',
      guestExpected: opts.guestExpected || 0,
      guestRsvp: opts.guestRsvp || null,
      url: opts.url || '',
      siteName: opts.siteName || 'Thiệp Hỷ',
    };
    const music = safeUrl(d.music?.url);
    return `
    <div class="inv theme-${t}${d.effects === false ? '' : ' fx'}">
      ${opts.notice || opts.draft ? `<div class="draft-bar">${esc(opts.notice || 'Bản nháp – chỉ bạn xem được. Hãy xuất bản để gửi cho khách mời.')}</div>` : ''}
      ${opts.preview ? '' : cover(d, ctx)}
      <main class="inv-page">
        ${hero(d, ctx)}
        ${families(d, ctx)}
        ${invitation(d, ctx)}
        ${events(d, ctx)}
        ${calendarCountdown(d, ctx)}
        ${story(d)}
        ${gallery(d)}
        ${rsvp(d, ctx)}
        ${wishes(d, ctx)}
        ${gifts(d)}
        ${footer(d, ctx)}
      </main>
      ${music ? `<button type="button" class="music-btn" aria-label="Bật/tắt nhạc nền"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/></svg></button><audio class="bg-music" src="${esc(music)}" loop preload="none"></audio>` : ''}
    </div>`;
  }

  return { render, sampleData, TEMPLATES, esc, safeUrl, parseDT };
});
