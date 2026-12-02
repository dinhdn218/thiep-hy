// Bộ dựng giao diện thiệp cưới: nhận dữ liệu thiệp → trả về HTML.
// Dùng chung cho trang thiệp công khai, khung xem trước trong trình chỉnh sửa và thư viện mẫu.
// MỌI nội dung do người dùng nhập đều phải đi qua esc()/safeUrl() trước khi chèn vào HTML.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lunar.js'), null);
  else root.InviteRenderer = factory(root.Lunar, root.QR || null);
})(typeof self !== 'undefined' ? self : this, function (Lunar, QR) {
  'use strict';

  // premium: chỉ hiển thị đầy đủ với gói Cao cấp (gói miễn phí dùng mẫu "fallback")
  const TEMPLATES = {
    blush: { name: 'Hồng Phấn', desc: 'Lãng mạn, nhẹ nhàng', swatch: ['#fffaf8', '#c4877f', '#f2dcd6'] },
    red: { name: 'Song Hỷ', desc: 'Truyền thống đỏ – vàng', swatch: ['#fff8ec', '#b3141b', '#c9a046'] },
    minimal: { name: 'Thanh Lịch', desc: 'Tối giản, hiện đại', swatch: ['#fafaf7', '#2f3a33', '#8fa593'] },
    night: { name: 'Đêm Sao', desc: 'Sang trọng xanh – vàng', swatch: ['#111d3d', '#d6b56d', '#f3ead6'], premium: true },
    garden: { name: 'Vườn Xanh', desc: 'Lá xanh, tươi mát', swatch: ['#f4f6ee', '#4d6a47', '#d9e4cc'], premium: true },
    vintage: { name: 'Hoài Niệm', desc: 'Giấy kraft cổ điển', swatch: ['#f3e8d4', '#7b4f2c', '#d6bd94'], premium: true, fonts: ['EB+Garamond:ital,wght@0,400;0,500;0,600;1,400'] },
    lotus: { name: 'Sen Hồng', desc: 'Hoa sen, nét Á Đông', swatch: ['#fff6f5', '#c0587a', '#cfe4d8'], premium: true, fonts: ['Lora:ital,wght@0,400;0,600;1,400'] },
  };

  // Phông chữ cho phép chọn (đều có bộ ký tự tiếng Việt). g: tham số Google Fonts khi cần tải thêm.
  const FONTS = {
    script: {
      greatvibes: { name: 'Great Vibes', css: "'Great Vibes', cursive" },
      dancing: { name: 'Dancing Script', css: "'Dancing Script', cursive" },
      alexbrush: { name: 'Alex Brush', css: "'Alex Brush', cursive", g: 'Alex+Brush' },
      charm: { name: 'Charm', css: "'Charm', cursive", g: 'Charm:wght@400;700' },
      playfair: { name: 'Playfair nghiêng', css: "'Playfair Display', Georgia, serif", italic: true },
      cormorant: { name: 'Cormorant nghiêng', css: "'Cormorant Garamond', Georgia, serif", italic: true },
    },
    head: {
      cormorant: { name: 'Cormorant Garamond', css: "'Cormorant Garamond', Georgia, serif" },
      playfair: { name: 'Playfair Display', css: "'Playfair Display', Georgia, serif" },
      lora: { name: 'Lora', css: "'Lora', Georgia, serif", g: 'Lora:ital,wght@0,400;0,600;1,400' },
      ebgaramond: { name: 'EB Garamond', css: "'EB Garamond', Georgia, serif", g: 'EB+Garamond:ital,wght@0,400;0,500;0,600;1,400' },
      montserrat: { name: 'Montserrat (hiện đại)', css: "'Montserrat', system-ui, sans-serif", g: 'Montserrat:wght@400;500;600' },
    },
  };
  const COLOR_RE = /^#[0-9a-f]{6}$/i;

  // ------------------------------------------------------------ ngôn ngữ
  const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const I18N = {
    vi: {
      weekdays: ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'],
      coverTitle: 'Thiệp mời cưới', coverInvite: 'Trân trọng kính mời', open: 'Mở thiệp',
      groom: 'Chú rể', bride: 'Cô dâu', groomFam: 'Nhà Trai', brideFam: 'Nhà Gái', mr: 'Ông', mrs: 'Bà',
      photoAlt: 'Ảnh cưới', inviteLine: 'Trân trọng kính mời', yourTable: 'Bàn của bạn',
      events: ['Wedding Events', 'Sự kiện cưới'], event: 'Sự kiện', month: 'Tháng', directions: 'Chỉ đường', addCal: 'Thêm vào lịch',
      calTitle: (p) => `Tháng ${pad(p.mo)} · ${p.y}`, calHead: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], cd: ['Ngày', 'Giờ', 'Phút', 'Giây'],
      story: ['Love Story', 'Chuyện tình yêu'], gallery: ['Album', 'Khoảnh khắc của chúng mình'], photo: 'Xem ảnh',
      rsvp: ['RSVP', 'Xác nhận tham dự'],
      rsvpSub: (dl) => `Để buổi tiệc được chuẩn bị chu đáo nhất, bạn vui lòng phản hồi${dl ? ` trước ngày <b>${dl}</b>` : ''} nhé!`,
      rsvpPrev: (yes, n) => `Bạn đã xác nhận: <b>${yes ? `sẽ đến${n ? ` (${n} người)` : ''}` : 'không đến được'}</b>. Gửi lại nếu bạn muốn thay đổi nhé.`,
      yourName: 'Tên của bạn', phone: 'Số điện thoại', optional: 'Không bắt buộc', namePh: 'Nguyễn Văn A',
      willCome: 'Mình sẽ đến', cantCome: 'Rất tiếc, mình bận', people: 'Số người tham dự', persons: (n) => `${n} người`,
      guestOf: 'Bạn là khách của', groomSide: 'Nhà trai', brideSide: 'Nhà gái', note: 'Ghi chú', notePh: 'Ví dụ: ăn chay, đi cùng trẻ nhỏ…',
      sendRsvp: 'Gửi xác nhận', privacy: 'Thông tin chỉ cô dâu chú rể xem được.', privacyLink: 'Chính sách bảo mật',
      wishes: ['Guestbook', 'Sổ lưu bút'], wishSub: 'Gửi đôi lời chúc phúc đến cô dâu và chú rể nhé!', wish: 'Lời chúc', wishPh: 'Chúc hai bạn trăm năm hạnh phúc…',
      sendWish: 'Gửi lời chúc', wishModerated: 'Lời chúc sẽ hiển thị sau khi cô dâu chú rể duyệt.', wishPublic: 'Tên và lời chúc sẽ hiển thị trên thiệp.',
      gifts: ['Wedding Gift', 'Hộp mừng cưới'], giftGroom: 'Mừng cưới chú rể', giftBride: 'Mừng cưới cô dâu', qrAlt: 'Mã QR chuyển khoản', saveQr: 'Lưu ảnh QR', copy: 'Sao chép',
      galbum: ['Shared Album', 'Album ảnh của khách'], galbumSub: 'Bạn có ảnh chụp trong ngày vui? Tải lên để cô dâu chú rể và mọi người cùng xem nhé!',
      galbumPick: 'Chọn ảnh để tải lên', galbumNote: 'Ảnh sẽ hiển thị công khai trên thiệp.', galbumModerated: 'Ảnh sẽ hiển thị sau khi cô dâu chú rể duyệt.',
      thanks: 'Thank you', credit: 'Tạo thiệp cưới online tại', music: 'Bật/tắt nhạc nền',
      // dùng trên trang (invite-page.js)
      previewOnly: 'Đây là bản xem trước – khách mời sẽ gửi được khi thiệp đã xuất bản.', draftOnly: 'Thiệp chưa xuất bản nên chưa nhận phản hồi.',
      needName: 'Bạn vui lòng nhập tên nhé.', needWish: 'Bạn vui lòng nhập tên và lời chúc nhé.', thankYou: 'Cảm ơn bạn!',
      thanksYes: 'Chúng mình rất mong được gặp bạn trong ngày vui.', thanksNo: 'Tiếc quá! Cảm ơn bạn đã báo cho chúng mình biết.',
      wishSent: 'Cảm ơn lời chúc của bạn ♥', wishPending: 'Cảm ơn bạn! Lời chúc sẽ hiển thị sau khi cô dâu chú rể duyệt ♥', firstWish: 'Hãy là người đầu tiên gửi lời chúc nhé!',
      married: 'Chúng mình đã về chung một nhà ♥', copied: 'Đã sao chép số tài khoản',
      qrSaved: 'Đã lưu ảnh QR – mở app ngân hàng, chọn quét mã từ ảnh', qrFailed: 'Không tạo được ảnh QR',
      ago: { now: 'vừa xong', m: (n) => `${n} phút trước`, h: (n) => `${n} giờ trước`, d: (n) => `${n} ngày trước` },
      uploading: (i, n) => `Đang tải ảnh ${i}/${n}…`, uploaded: (n) => `Đã tải lên ${n} ảnh – cảm ơn bạn!`, uploadedPending: (n) => `Đã gửi ${n} ảnh – ảnh sẽ hiện sau khi cô dâu chú rể duyệt.`,
      firstPhoto: 'Chưa có ảnh nào – hãy là người đầu tiên chia sẻ nhé!', notImage: 'chỉ nhận ảnh JPG, PNG, WEBP',
    },
    en: {
      weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      coverTitle: 'Wedding Invitation', coverInvite: 'Dear', open: 'Open',
      groom: 'Groom', bride: 'Bride', groomFam: "Groom's Family", brideFam: "Bride's Family", mr: 'Mr.', mrs: 'Mrs.',
      photoAlt: 'Wedding photo of', inviteLine: 'We joyfully invite', yourTable: 'Your table',
      events: ['Celebrations', 'Wedding Events'], event: 'Event', month: '', directions: 'Directions', addCal: 'Add to calendar',
      calTitle: (p) => `${MONTHS_EN[p.mo - 1]} ${p.y}`, calHead: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], cd: ['Days', 'Hours', 'Minutes', 'Seconds'],
      story: ['Our Story', 'Love Story'], gallery: ['Album', 'Our Moments'], photo: 'View photo',
      rsvp: ['RSVP', 'Will you join us?'],
      rsvpSub: (dl) => `Kindly let us know whether you can attend${dl ? ` by <b>${dl}</b>` : ''}.`,
      rsvpPrev: (yes, n) => `You replied: <b>${yes ? `attending${n ? ` (${n} ${n > 1 ? 'guests' : 'guest'})` : ''}` : 'not attending'}</b>. Send again if anything changes.`,
      yourName: 'Your name', phone: 'Phone number', optional: 'Optional', namePh: 'Your full name',
      willCome: "I'll be there", cantCome: "Sorry, I can't make it", people: 'Number of guests', persons: (n) => `${n} ${n > 1 ? 'guests' : 'guest'}`,
      guestOf: 'You are a guest of', groomSide: "Groom's side", brideSide: "Bride's side", note: 'Note', notePh: 'E.g. vegetarian, coming with kids…',
      sendRsvp: 'Send RSVP', privacy: 'Only the couple can see your details.', privacyLink: 'Privacy policy',
      wishes: ['Guestbook', 'Send your wishes'], wishSub: 'Leave a few words for the bride and groom!', wish: 'Your wishes', wishPh: 'Wishing you a lifetime of happiness…',
      sendWish: 'Send wishes', wishModerated: 'Your message will appear once the couple approves it.', wishPublic: 'Your name and message will be shown on the invitation.',
      gifts: ['Wedding Gift', 'Gift Box'], giftGroom: 'Gift to the groom', giftBride: 'Gift to the bride', qrAlt: 'Bank transfer QR code', saveQr: 'Save QR image', copy: 'Copy',
      galbum: ['Shared Album', 'Photos from our guests'], galbumSub: 'Took photos on our big day? Upload them so everyone can enjoy them!',
      galbumPick: 'Choose photos to upload', galbumNote: 'Photos are shown publicly on the invitation.', galbumModerated: 'Photos appear once the couple approves them.',
      thanks: 'Thank you', credit: 'Wedding invitation made with', music: 'Toggle music',
      previewOnly: 'This is a preview – guests can respond once the invitation is published.', draftOnly: 'This invitation is not published yet.',
      needName: 'Please enter your name.', needWish: 'Please enter your name and your wishes.', thankYou: 'Thank you!',
      thanksYes: 'We are so looking forward to celebrating with you.', thanksNo: "We'll miss you! Thank you for letting us know.",
      wishSent: 'Thank you for your lovely wishes ♥', wishPending: 'Thank you! Your message will appear once the couple approves it ♥', firstWish: 'Be the first to send your wishes!',
      married: 'Just married ♥', copied: 'Account number copied',
      qrSaved: 'QR image saved – open your banking app and scan it from your photos', qrFailed: 'Could not create the QR image',
      ago: { now: 'just now', m: (n) => `${n} min ago`, h: (n) => `${n} h ago`, d: (n) => `${n} days ago` },
      uploading: (i, n) => `Uploading photo ${i}/${n}…`, uploaded: (n) => `Uploaded ${n} photo${n > 1 ? 's' : ''} – thank you!`, uploadedPending: (n) => `Sent ${n} photo${n > 1 ? 's' : ''} – they will appear once approved.`,
      firstPhoto: 'No photos yet – be the first to share!', notImage: 'only JPG, PNG or WEBP images',
    },
  };
  // Lời mặc định tiếng Anh khi cô dâu chú rể chưa tự viết
  const EN_DEFAULTS = {
    greeting: 'Together with their families',
    inviteText: 'We would be honored to have you celebrate our wedding with us.',
    thankYou: 'Thank you for being part of our special day!',
    giftNote: 'If you are unable to attend, you can send your wishes and a gift through the accounts below.',
  };
  const EVENT_EN = {
    'lễ vu quy': "Bride's Family Ceremony", 'lễ thành hôn': 'Wedding Ceremony', 'tiệc cưới': 'Wedding Reception',
    'lễ ăn hỏi': 'Engagement Ceremony', 'lễ dạm ngõ': 'Pre-engagement Visit', 'lễ báo hỷ': 'Wedding Announcement',
    'tiệc báo hỷ': 'Wedding Celebration', 'lễ gia tiên': 'Ancestral Ceremony', 'lễ rước dâu': 'Bride Procession', 'lễ cưới': 'Wedding Ceremony',
  };
  const translateEvent = (title) => EVENT_EN[String(title || '').trim().toLowerCase()] || '';
  const langOf = (d, lang) => (lang === 'en' && d.bilingual ? 'en' : 'vi');

  // ------------------------------------------------------------ tiện ích an toàn
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nl2br = (s) => esc(s).replace(/\r?\n/g, '<br>');
  const enc = encodeURIComponent;
  function pad(n) { return String(n).padStart(2, '0'); }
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
  const weekday = (p, L) => L.weekdays[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()];
  const timeText = (p) => (p.h == null ? '' : `${pad(p.h)}:${pad(p.mi)}`);
  const isoVN = (p) => `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h || 0)}:${pad(p.mi || 0)}:00+07:00`;
  function lunarText(p, lang) {
    if (!Lunar) return '';
    const l = Lunar.solarToLunar(p.d, p.mo, p.y);
    return lang === 'en'
      ? `Lunar calendar: day ${l.day}, month ${l.month}${l.leap ? ' (leap)' : ''}, year of ${Lunar.canChiYear(l.year)}`
      : `Tức ngày ${pad(l.day)} tháng ${pad(l.month)}${l.leap ? ' (nhuận)' : ''} năm ${Lunar.canChiYear(l.year)}`;
  }
  function fullDateText(p, L, lang) {
    return lang === 'en'
      ? `${weekday(p, L)}, ${MONTHS_EN[p.mo - 1]} ${p.d}, ${p.y}`
      : `${weekday(p, L)}, ngày ${pad(p.d)} tháng ${pad(p.mo)} năm ${p.y}`;
  }
  const shortDate = (p, lang) => (lang === 'en' ? `${MONTHS_EN[p.mo - 1]} ${p.d}, ${p.y}` : `${pad(p.d)}/${pad(p.mo)}/${p.y}`);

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

  // ------------------------------------------------------------ màu & phông chữ tuỳ chỉnh
  function styleVars(d) {
    const s = d.style || {};
    const out = [];
    if (COLOR_RE.test(s.accent || '')) {
      const c = s.accent;
      out.push(`--accent:${c}`, `--accent-2:color-mix(in srgb, ${c} 14%, transparent)`, `--line:color-mix(in srgb, ${c} 32%, transparent)`,
        `--petal:color-mix(in srgb, ${c} 55%, #fff)`);
    }
    const script = FONTS.script[s.script];
    if (script) out.push(`--f-script:${script.css}`, `--script-style:${script.italic ? 'italic' : 'normal'}`);
    const head = FONTS.head[s.head];
    if (head) out.push(`--f-head:${head.css}`);
    return out.join(';');
  }

  /** Các họ phông cần tải thêm từ Google Fonts (ngoài bộ có sẵn trong trang thiệp) */
  function fontLinks(d) {
    d = d || {};
    const t = TEMPLATES[d.template] ? d.template : 'blush';
    const s = d.style || {};
    const list = [...(TEMPLATES[t].fonts || [])];
    const script = FONTS.script[s.script];
    const head = FONTS.head[s.head];
    if (script && script.g) list.push(script.g);
    if (head && head.g) list.push(head.g);
    return [...new Set(list)];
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
      album: { enabled: false, moderation: false },
      bilingual: false,
      style: {},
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

  // cành lá bạch đàn cho mẫu Vườn Xanh
  function eucalyptus(cls) {
    const leaves = [[18, 100, 9], [30, 86, 8], [44, 72, 7.5], [58, 58, 7], [72, 44, 6.5], [86, 30, 6], [98, 18, 5]];
    return `<svg class="branch euc ${cls}" viewBox="0 0 120 120" aria-hidden="true"><path d="M4 118C40 88 70 54 110 10" fill="none" stroke="currentColor" stroke-width="1.2"/>`
      + leaves.map(([x, y, r], i) => `<circle cx="${x + (i % 2 ? 8 : -8)}" cy="${y + (i % 2 ? 4 : -4)}" r="${r}" fill="currentColor" opacity="${i % 2 ? '.55' : '.8'}"/>`).join('')
      + '</svg>';
  }

  const LOTUS = '<svg class="lotus" viewBox="0 0 120 70" aria-hidden="true"><path d="M60 6c-9 12-9 31 0 46c9-15 9-34 0-46z" fill="currentColor"/><path d="M60 52c-15-4-27-17-29-33c13 2 25 13 29 33z" fill="currentColor" opacity=".8"/><path d="M60 52c15-4 27-17 29-33c-13 2-25 13-29 33z" fill="currentColor" opacity=".8"/><path d="M60 55c-21 2-39-6-47-21c17-2 35 6 47 21z" fill="currentColor" opacity=".5"/><path d="M60 55c21 2 39-6 47-21c-17-2-35 6-47 21z" fill="currentColor" opacity=".5"/><path d="M22 64h76" class="lotus-water" stroke-width="1.4" stroke-linecap="round"/></svg>';

  const POSTMARK = '<svg class="postmark" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="pmArc" d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1-86 0"/></defs><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="60" cy="60" r="31" fill="none" stroke="currentColor"/><text font-size="10.5" letter-spacing="2.6" fill="currentColor"><textPath href="#pmArc">SAVE THE DATE · WEDDING DAY ·</textPath></text><path d="M60 71c-9-7-14-11-14-16a6 6 0 0 1 14-3a6 6 0 0 1 14 3c0 5-5 9-14 16z" fill="currentColor"/></svg>';

  function heroOrnament(t, where) {
    if (t === 'red') return '<div class="hy" aria-hidden="true">囍</div>';
    if (t === 'night') return '<div class="stars" aria-hidden="true"></div>';
    if (t === 'blush') return branch('tl') + branch('tr');
    if (t === 'garden') return eucalyptus('tl') + eucalyptus('tr');
    if (t === 'lotus') return LOTUS;
    if (t === 'vintage' && where === 'hero') return POSTMARK;
    return '';
  }

  const initial = (name) => {
    const parts = String(name || '').trim().split(/\s+/);
    return esc((parts[parts.length - 1] || '?').charAt(0).toUpperCase());
  };

  // ------------------------------------------------------------ các phần của thiệp
  function sectionTitle(pair) {
    return `<header class="sec-head"><p class="eyebrow">${esc(pair[0])}</p><h2 class="sec-title">${esc(pair[1])}</h2>${DIVIDER}</header>`;
  }

  // nội dung tự viết: bản tiếng Anh nếu có, không thì lời mặc định (hoặc giữ tiếng Việt)
  const textOf = (ctx, vi, en, fallbackEn) => (ctx.lang === 'en' ? (has(en) ? en : (fallbackEn ?? vi)) : vi);

  function cover(d, ctx) {
    const [a, b] = ctx.couple;
    const L = ctx.L;
    return `
    <div class="cover" id="cover" role="dialog" aria-label="${esc(L.open)}">
      <div class="door left"></div><div class="door right"></div>
      <div class="cover-content">
        <p class="eyebrow">Wedding Invitation</p>
        <p class="cover-title">${esc(L.coverTitle)}</p>
        <div class="seal" aria-hidden="true">${ctx.t === 'red' ? '囍' : `${initial(a.name)}<i>&amp;</i>${initial(b.name)}`}</div>
        <h2 class="cover-names">${esc(a.name)} <span>&amp;</span> ${esc(b.name)}</h2>
        ${ctx.main ? `<p class="cover-date">${pad(ctx.main.d)} . ${pad(ctx.main.mo)} . ${ctx.main.y}</p>` : ''}
        ${has(ctx.guest) ? `<p class="cover-guest">${esc(L.coverInvite)}<strong>${esc(ctx.guest)}</strong></p>` : ''}
        <button type="button" class="cover-btn" data-open-cover>${esc(L.open)}</button>
      </div>
    </div>`;
  }

  function hero(d, ctx) {
    const [a, b] = ctx.couple;
    const L = ctx.L;
    const photo = safeUrl(d.coverPhoto);
    return `
    <section class="hero">
      ${heroOrnament(ctx.t, 'hero')}
      <p class="eyebrow">Save the date</p>
      <div class="hero-photo${photo ? '' : ' no-photo'}">
        ${photo
          ? `<img src="${esc(photo)}" alt="${esc(L.photoAlt)} ${esc(a.name)} &amp; ${esc(b.name)}">`
          : `<div class="monogram"><span>${initial(a.name)}</span><i>&amp;</i><span>${initial(b.name)}</span></div>`}
      </div>
      <h1 class="names"><span>${esc(a.name || (d.order === 'bride' ? L.bride : L.groom))}</span><span class="amp">&amp;</span><span>${esc(b.name || (d.order === 'bride' ? L.groom : L.bride))}</span></h1>
      ${ctx.main ? `<p class="hero-date"><span>${pad(ctx.main.d)}</span><i></i><span>${pad(ctx.main.mo)}</span><i></i><span>${ctx.main.y}</span></p>` : ''}
      <div class="scroll-hint" aria-hidden="true"><span></span></div>
    </section>`;
  }

  function families(d, ctx) {
    const L = ctx.L;
    const fam = (label, p) => {
      if (!has(p.father) && !has(p.mother) && !has(p.address)) return '';
      return `<div class="fam reveal">
        <h3>${esc(label)}</h3>
        ${has(p.father) ? `<p>${esc(L.mr)} <b>${esc(p.father)}</b></p>` : ''}
        ${has(p.mother) ? `<p>${esc(L.mrs)} <b>${esc(p.mother)}</b></p>` : ''}
        ${has(p.address) ? `<p class="addr">${esc(p.address)}</p>` : ''}
      </div>`;
    };
    const groom = fam(L.groomFam, d.groom || {});
    const bride = fam(L.brideFam, d.bride || {});
    if (!groom && !bride) return '';
    const list = d.order === 'bride' ? [bride, groom] : [groom, bride];
    return `<section class="families">${list[0]}<div class="fam-sep" aria-hidden="true">${ctx.t === 'red' ? '囍' : ctx.t === 'lotus' ? '❀' : '♥'}</div>${list[1]}</section>`;
  }

  function invitation(d, ctx) {
    const [a, b] = ctx.couple;
    const L = ctx.L;
    const person = (role, p) => `<div class="person"><p class="role">${esc(role)}</p><p class="pname">${esc(p.fullName || p.name)}</p></div>`;
    const roles = d.order === 'bride' ? [L.bride, L.groom] : [L.groom, L.bride];
    const greeting = textOf(ctx, d.greeting, d.greetingEn, EN_DEFAULTS.greeting);
    const inviteText = textOf(ctx, d.inviteText, d.inviteTextEn, EN_DEFAULTS.inviteText);
    return `
    <section class="invite reveal">
      ${has(ctx.guest) ? `<p class="guest-line">${esc(L.inviteLine)}<strong>${esc(ctx.guest)}</strong>${has(ctx.guestTable) ? `<span class="guest-seat">${esc(L.yourTable)}: <b>${esc(ctx.guestTable)}</b></span>` : ''}</p>` : ''}
      ${has(greeting) ? `<p class="greet">${nl2br(greeting)}</p>` : ''}
      <div class="couple">${person(roles[0], a)}<div class="amp">&amp;</div>${person(roles[1], b)}</div>
      ${has(inviteText) ? `<p class="invite-text">${nl2br(inviteText)}</p>` : ''}
    </section>`;
  }

  function events(d, ctx) {
    const L = ctx.L;
    const list = (d.events || []).filter((e) => has(e.title) || has(e.datetime) || has(e.place));
    if (!list.length) return '';
    const names = ctx.couple.map((p) => p.name).join(' & ');
    return `
    <section class="events">
      ${sectionTitle(L.events)}
      ${list.map((e) => {
        const p = parseDT(e.datetime);
        const map = mapLink(e);
        const title = ctx.lang === 'en' ? (has(e.titleEn) ? e.titleEn : translateEvent(e.title) || e.title) : e.title;
        return `<article class="event reveal">
          <h3>${esc(title || L.event)}</h3>
          ${p ? `
            <div class="ev-when">
              <span class="ev-wd">${p.h != null ? `${timeText(p)}<br>` : ''}${esc(weekday(p, L))}</span>
              <span class="ev-day">${pad(p.d)}</span>
              <span class="ev-my">${ctx.lang === 'en' ? esc(MONTHS_EN[p.mo - 1]) : `${esc(L.month)} ${pad(p.mo)}`}<br>${p.y}</span>
            </div>
            <p class="ev-lunar">(${esc(lunarText(p, ctx.lang))})</p>` : ''}
          ${has(e.place) ? `<p class="ev-place">${esc(e.place)}</p>` : ''}
          ${has(e.address) ? `<p class="ev-addr">${esc(e.address)}</p>` : ''}
          <div class="ev-actions">
            ${map ? `<a class="btn-line" href="${esc(map)}" target="_blank" rel="noopener">${esc(L.directions)}</a>` : ''}
            ${p ? `<a class="btn-line" href="${esc(gcalLink(e, p, names, ctx.url))}" target="_blank" rel="noopener">${esc(L.addCal)}</a>` : ''}
          </div>
        </article>`;
      }).join('')}
    </section>`;
  }

  function calendarCountdown(d, ctx) {
    const p = ctx.main;
    const L = ctx.L;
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
      ${sectionTitle(['Countdown', L.calTitle(p)])}
      <p class="when-full">${esc(fullDateText(p, L, ctx.lang))}${p.h != null ? ` – ${timeText(p)}` : ''}<br><small>${esc(lunarText(p, ctx.lang))}</small></p>
      <div class="cal">
        <div class="cal-head">${L.calHead.map((h) => `<span>${h}</span>`).join('')}</div>
        <div class="cal-grid">${cells}</div>
      </div>
      <div class="countdown" data-target="${esc(isoVN(p))}">
        ${['d', 'h', 'm', 's'].map((k, i) => `<div><b data-cd="${k}">--</b><span>${esc(L.cd[i])}</span></div>`).join('')}
      </div>
    </section>`;
  }

  function story(d, ctx) {
    const list = (d.story || []).filter((s) => has(s.title) || has(s.text));
    if (!list.length) return '';
    return `
    <section class="story">
      ${sectionTitle(ctx.L.story)}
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

  function gallery(d, ctx) {
    const list = (d.gallery || []).map(safeUrl).filter(Boolean);
    if (!list.length) return '';
    return `
    <section class="gallery-sec">
      ${sectionTitle(ctx.L.gallery)}
      <div class="gallery n${Math.min(list.length, 5)}">
        ${list.map((src, i) => `<button type="button" class="g-item reveal" data-lightbox="${i}" aria-label="${esc(ctx.L.photo)} ${i + 1}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join('')}
      </div>
    </section>`;
  }

  function rsvp(d, ctx) {
    if (d.rsvpEnabled === false) return '';
    const L = ctx.L;
    const dl = parseDT(d.rsvpDeadline);
    const [a, b] = d.order === 'bride' ? [['bride', L.brideSide], ['groom', L.groomSide]] : [['groom', L.groomSide], ['bride', L.brideSide]];
    const expected = Math.min(20, Math.max(1, Number(ctx.guestExpected) || 1));
    const counts = Array.from({ length: Math.max(6, expected) }, (_, i) => i + 1);
    const sel = (cond) => (cond ? ' selected' : '');
    const prev = ctx.guestRsvp;
    return `
    <section class="rsvp reveal" id="rsvp">
      ${sectionTitle(L.rsvp)}
      <p class="sec-sub">${L.rsvpSub(dl ? esc(shortDate(dl, ctx.lang)) : '')}</p>
      ${prev ? `<p class="rsvp-prev">${L.rsvpPrev(prev.attending, prev.guests)}</p>` : ''}
      <form class="rsvp-form card" novalidate>
        <label>${esc(L.yourName)} *<input name="name" maxlength="80" required value="${esc(ctx.guest || '')}" placeholder="${esc(L.namePh)}"></label>
        <label>${esc(L.phone)}<input name="phone" maxlength="20" inputmode="tel" placeholder="${esc(L.optional)}"></label>
        <div class="choice">
          <label><input type="radio" name="attending" value="1"${prev && !prev.attending ? '' : ' checked'}><span>${esc(L.willCome)}</span></label>
          <label><input type="radio" name="attending" value="0"${prev && !prev.attending ? ' checked' : ''}><span>${esc(L.cantCome)}</span></label>
        </div>
        <div class="row2" data-when-attending${prev && !prev.attending ? ' hidden' : ''}>
          <label>${esc(L.people)}<select name="guests">${counts.map((n) => `<option value="${n}"${sel(n === (prev && prev.attending ? prev.guests : expected))}>${esc(L.persons(n))}</option>`).join('')}</select></label>
          <label>${esc(L.guestOf)}<select name="side"><option value="${a[0]}"${sel(ctx.guestSide === a[0])}>${esc(a[1])}</option><option value="${b[0]}"${sel(ctx.guestSide === b[0])}>${esc(b[1])}</option></select></label>
        </div>
        <label>${esc(L.note)}<textarea name="note" rows="2" maxlength="500" placeholder="${esc(L.notePh)}"></textarea></label>
        <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="captcha-slot"></div>
        <button type="submit" class="btn-solid">${esc(L.sendRsvp)}</button>
        <p class="form-msg" role="status"></p>
        <p class="privacy-note">${esc(L.privacy)} <a href="/chinh-sach-bao-mat" target="_blank" rel="noopener">${esc(L.privacyLink)}</a></p>
      </form>
    </section>`;
  }

  function wishes(d, ctx) {
    if (d.wishesEnabled === false) return '';
    const L = ctx.L;
    return `
    <section class="wishes reveal" id="wishes">
      ${sectionTitle(L.wishes)}
      <p class="sec-sub">${esc(L.wishSub)}</p>
      <form class="wish-form card" novalidate>
        <label>${esc(L.yourName)} *<input name="name" maxlength="80" required value="${esc(ctx.guest || '')}"></label>
        <label>${esc(L.wish)} *<textarea name="message" rows="3" maxlength="1000" required placeholder="${esc(L.wishPh)}"></textarea></label>
        <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="captcha-slot"></div>
        <button type="submit" class="btn-solid">${esc(L.sendWish)}</button>
        <p class="form-msg" role="status"></p>
        <p class="privacy-note">${esc(d.wishesModeration === true ? L.wishModerated : L.wishPublic)} <a href="/chinh-sach-bao-mat" target="_blank" rel="noopener">${esc(L.privacyLink)}</a></p>
      </form>
      <div class="wish-list" aria-live="polite"></div>
    </section>`;
  }

  function gifts(d, ctx) {
    const g = d.gifts || {};
    if (!g.enabled) return '';
    const L = ctx.L;
    const card = (label, acc) => {
      if (!acc || (!has(acc.number) && !safeUrl(acc.qr))) return '';
      const qr = safeUrl(acc.qr);
      // Không tải ảnh QR riêng thì tự tạo mã VietQR từ ngân hàng + số tài khoản
      const bank = QR && QR.bankByBin(acc.bin);
      const payload = !qr && bank ? QR.vietqr({ bin: acc.bin, account: acc.number }) : '';
      const code = payload ? QR.svg(payload, { label: `${L.qrAlt} – ${label}` }) : '';
      const bankName = bank ? bank.name : acc.bank;
      return `<div class="gift card reveal">
        <h3>${esc(label)}</h3>
        ${qr ? `<img class="qr" src="${esc(qr)}" alt="${esc(L.qrAlt)} – ${esc(label)}" loading="lazy">` : ''}
        ${code ? `<div class="qr qr-svg">${code}</div><button type="button" class="save-qr" data-save-qr="${esc(payload)}" data-caption="${esc(`${bankName} · ${QR.cleanAccount(acc.number)}`)}">${esc(L.saveQr)}</button>` : ''}
        ${has(bankName) ? `<p class="bank">${esc(bankName)}</p>` : ''}
        ${has(acc.number) ? `<p class="acc"><span>${esc(acc.number)}</span><button type="button" class="copy" data-copy="${esc(String(acc.number).replace(/\s+/g, ''))}">${esc(L.copy)}</button></p>` : ''}
        ${has(acc.holder) ? `<p class="holder">${esc(acc.holder)}</p>` : ''}
      </div>`;
    };
    const cards = d.order === 'bride'
      ? card(L.giftBride, g.bride) + card(L.giftGroom, g.groom)
      : card(L.giftGroom, g.groom) + card(L.giftBride, g.bride);
    if (!cards) return '';
    const note = textOf(ctx, g.note, g.noteEn, has(g.note) ? EN_DEFAULTS.giftNote : '');
    return `
    <section class="gifts">
      ${sectionTitle(L.gifts)}
      ${has(note) ? `<p class="sec-sub">${nl2br(note)}</p>` : ''}
      <div class="gift-cards">${cards}</div>
    </section>`;
  }

  // Album chung: khách tải ảnh chụp trong ngày cưới lên (ảnh được nạp bằng JavaScript)
  function guestAlbum(d, ctx) {
    const a = d.album || {};
    if (!a.enabled) return '';
    const L = ctx.L;
    return `
    <section class="galbum reveal" id="album">
      ${sectionTitle(L.galbum)}
      <p class="sec-sub">${esc(L.galbumSub)}</p>
      <form class="ga-form card" novalidate>
        <label>${esc(L.yourName)} *<input name="name" maxlength="60" required value="${esc(ctx.guest || '')}"></label>
        <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="captcha-slot"></div>
        <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple hidden>
        <button type="button" class="btn-solid" data-ga-pick>${esc(L.galbumPick)}</button>
        <p class="form-msg" role="status"></p>
        <p class="privacy-note">${esc(a.moderation ? L.galbumModerated : L.galbumNote)}</p>
      </form>
      <div class="ga-grid" aria-live="polite"></div>
    </section>`;
  }

  function footer(d, ctx) {
    const [a, b] = ctx.couple;
    const L = ctx.L;
    const thanks = textOf(ctx, d.thankYou, d.thankYouEn, EN_DEFAULTS.thankYou);
    return `
    <footer class="thanks reveal">
      ${heroOrnament(['blush', 'garden', 'lotus'].includes(ctx.t) ? ctx.t : '', 'footer')}
      <p class="eyebrow">${esc(L.thanks)}</p>
      ${has(thanks) ? `<p class="thanks-text">${nl2br(thanks)}</p>` : ''}
      <p class="thanks-names">${esc(a.name)} &amp; ${esc(b.name)}</p>
      ${ctx.branding ? `<p class="credit">${esc(L.credit)} <a href="/" target="_blank" rel="noopener">${esc(ctx.siteName)}</a></p>` : ''}
    </footer>`;
  }

  // ------------------------------------------------------------ dựng toàn bộ thiệp
  /**
   * @param {object} d dữ liệu thiệp
   * @param {{preview?:boolean, guest?:string, draft?:boolean, notice?:string, url?:string, siteName?:string,
   *          lang?:'vi'|'en', branding?:boolean, guestTable?:string}} opts
   */
  function render(d, opts = {}) {
    d = d || {};
    const t = TEMPLATES[d.template] ? d.template : 'blush';
    const lang = langOf(d, opts.lang);
    const groom = d.groom || {};
    const bride = d.bride || {};
    const ctx = {
      t,
      lang,
      L: I18N[lang],
      couple: d.order === 'bride' ? [bride, groom] : [groom, bride],
      main: parseDT(d.weddingDate) || parseDT((d.events || [])[0]?.datetime),
      guest: opts.guest || '',
      guestSide: opts.guestSide || '',
      guestExpected: opts.guestExpected || 0,
      guestRsvp: opts.guestRsvp || null,
      guestTable: opts.guestTable || '',
      url: opts.url || '',
      siteName: opts.siteName || 'Thiệp Hỷ',
      branding: opts.branding !== false,
    };
    const music = safeUrl(d.music?.url);
    const vars = styleVars(d);
    return `
    <div class="inv theme-${t}${d.effects === false ? '' : ' fx'}" lang="${lang}"${vars ? ` style="${esc(vars)}"` : ''}>
      ${opts.notice || opts.draft ? `<div class="draft-bar">${esc(opts.notice || 'Bản nháp – chỉ bạn xem được. Hãy xuất bản để gửi cho khách mời.')}</div>` : ''}
      ${d.bilingual ? `<div class="lang-switch" role="group" aria-label="Language"><button type="button" data-lang="vi"${lang === 'vi' ? ' class="on"' : ''}>VI</button><button type="button" data-lang="en"${lang === 'en' ? ' class="on"' : ''}>EN</button></div>` : ''}
      ${opts.preview ? '' : cover(d, ctx)}
      <main class="inv-page">
        ${hero(d, ctx)}
        ${families(d, ctx)}
        ${invitation(d, ctx)}
        ${events(d, ctx)}
        ${calendarCountdown(d, ctx)}
        ${story(d, ctx)}
        ${gallery(d, ctx)}
        ${rsvp(d, ctx)}
        ${wishes(d, ctx)}
        ${gifts(d, ctx)}
        ${guestAlbum(d, ctx)}
        ${footer(d, ctx)}
      </main>
      ${music ? `<button type="button" class="music-btn" aria-label="${esc(ctx.L.music)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/></svg></button><audio class="bg-music" src="${esc(music)}" loop preload="none"></audio>` : ''}
    </div>`;
  }

  const strings = (lang) => I18N[lang === 'en' ? 'en' : 'vi'];

  return { render, sampleData, TEMPLATES, FONTS, EN_DEFAULTS, fontLinks, translateEvent, strings, langOf, esc, safeUrl, parseDT };
});
