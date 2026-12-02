// Tương tác trên trang thiệp: mở bìa, nhạc nền, đếm ngược, album, RSVP, sổ lưu bút…
// Ở chế độ xem trước (iframe trong trình chỉnh sửa) trang nhận dữ liệu qua postMessage.
(function () {
  'use strict';
  const boot = window.__BOOT__ || {};
  const R = window.InviteRenderer;
  const root = document.getElementById('app');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timers = [];
  let current = null;
  let firstMount = true;

  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => Array.from(el.querySelectorAll(sel));

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'inv-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  async function api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Có lỗi xảy ra, vui lòng thử lại.');
    return data;
  }

  // Thiệp chỉ nhận RSVP/lời chúc thật khi đã xuất bản
  function liveOrExplain() {
    if (boot.preview) { toast('Đây là bản xem trước – khách mời sẽ gửi được khi thiệp đã xuất bản.'); return false; }
    if (boot.draft) { toast('Thiệp chưa xuất bản nên chưa nhận phản hồi.'); return false; }
    return true;
  }

  // ------------------------------------------------------------ chống spam
  // Ô xác minh Cloudflare chỉ được tải khi khách bắt đầu điền biểu mẫu (đỡ tải trang cho người chỉ xem thiệp).
  const captchas = new WeakMap();
  function captchaFor(form) {
    if (!boot.captchaSiteKey || boot.preview || boot.draft || !window.Captcha) return null;
    let p = captchas.get(form);
    if (!p) {
      p = Captcha.mount($('.captcha-slot', form), boot.captchaSiteKey, { theme: current?.template === 'night' ? 'dark' : 'light' });
      captchas.set(form, p);
    }
    return p;
  }
  function armCaptcha(form) {
    if (boot.captchaSiteKey) form.addEventListener('focusin', () => captchaFor(form), { once: true });
  }
  async function antiSpam(form) {
    const out = { website: form.elements.namedItem('website')?.value || '' };
    const p = captchaFor(form);
    if (p) {
      const c = await p;
      if (c.enabled) {
        out.captchaToken = c.token();
        if (!out.captchaToken) throw new Error(Captcha.NOT_READY);
      }
    }
    return out;
  }
  async function resetCaptcha(form) {
    const p = captchas.get(form);
    if (p) (await p).reset();
  }

  // ------------------------------------------------------------ dựng trang
  function mount(data, { keepScroll = false } = {}) {
    timers.forEach(clearInterval);
    timers = [];
    current = data;
    const y = window.scrollY;
    root.innerHTML = R.render(data, {
      preview: !!boot.preview,
      guest: boot.guest,
      draft: boot.draft,
      notice: boot.notice,
      guestSide: boot.guestSide,
      guestExpected: boot.guestExpected,
      guestRsvp: boot.guestRsvp,
      siteName: boot.siteName,
      url: boot.slug ? `${location.origin}/thiep/${boot.slug}` : '',
    });
    initCover();
    initMusic();
    initCountdown();
    initReveal();
    initGallery(data);
    initRsvp();
    initWishes();
    initCopy();
    initEffects(data);
    if (keepScroll) window.scrollTo(0, y);
    firstMount = false;
  }

  function initCover() {
    const cover = $('#cover');
    if (!cover) return;
    document.body.classList.add('locked');
    $('[data-open-cover]', cover).addEventListener('click', () => {
      cover.classList.add('opening');
      playMusic();
      setTimeout(() => {
        cover.classList.add('gone');
        document.body.classList.remove('locked');
      }, reduceMotion ? 50 : 1300);
    });
  }

  function playMusic() {
    const audio = $('.bg-music');
    const btn = $('.music-btn');
    if (!audio) return;
    audio.play().then(() => btn.classList.add('playing')).catch(() => btn.classList.remove('playing'));
  }

  function initMusic() {
    const audio = $('.bg-music');
    const btn = $('.music-btn');
    if (!audio || !btn) return;
    btn.addEventListener('click', () => {
      if (audio.paused) playMusic();
      else { audio.pause(); btn.classList.remove('playing'); }
    });
  }

  function initCountdown() {
    const box = $('.countdown');
    if (!box) return;
    const target = new Date(box.dataset.target).getTime();
    const set = (k, v) => { const el = $(`[data-cd="${k}"]`, box); if (el) el.textContent = String(v).padStart(2, '0'); };
    const tick = () => {
      const diff = target - Date.now();
      if (Number.isNaN(target)) return;
      if (diff <= 0) {
        box.classList.add('done');
        box.textContent = 'Chúng mình đã về chung một nhà ♥';
        timers.forEach(clearInterval);
        return;
      }
      set('d', Math.floor(diff / 864e5));
      set('h', Math.floor(diff / 36e5) % 24);
      set('m', Math.floor(diff / 6e4) % 60);
      set('s', Math.floor(diff / 1e3) % 60);
    };
    tick();
    timers.push(setInterval(tick, 1000));
  }

  function initReveal() {
    const items = $$('.reveal');
    if (boot.preview || reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    items.forEach((el) => io.observe(el));
  }

  function initGallery(data) {
    const photos = (data.gallery || []).map(R.safeUrl).filter(Boolean);
    $$('[data-lightbox]').forEach((btn) => btn.addEventListener('click', () => openLightbox(photos, +btn.dataset.lightbox)));
  }

  function openLightbox(photos, index) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.innerHTML = '<img alt=""><button class="lb-close" aria-label="Đóng">×</button>'
      + (photos.length > 1 ? '<button class="lb-prev" aria-label="Ảnh trước">‹</button><button class="lb-next" aria-label="Ảnh sau">›</button>' : '');
    const img = lb.querySelector('img');
    const show = (i) => { index = (i + photos.length) % photos.length; img.src = photos[index]; };
    const close = () => { lb.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(index - 1);
      if (e.key === 'ArrowRight') show(index + 1);
    };
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.classList.contains('lb-close')) close();
      if (e.target.classList.contains('lb-prev')) show(index - 1);
      if (e.target.classList.contains('lb-next')) show(index + 1);
    });
    let startX = null;
    lb.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      if (startX == null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 40) show(index + (dx < 0 ? 1 : -1));
      startX = null;
    });
    document.addEventListener('keydown', onKey);
    show(index);
    root.querySelector('.inv').appendChild(lb);
  }

  function initRsvp() {
    const form = $('.rsvp-form');
    if (!form) return;
    const extra = $('[data-when-attending]', form);
    armCaptcha(form);
    form.addEventListener('change', (e) => {
      if (e.target.name === 'attending') extra.hidden = e.target.value !== '1';
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('.form-msg', form);
      const fd = new FormData(form);
      const body = {
        name: String(fd.get('name') || '').trim(),
        phone: fd.get('phone'),
        attending: fd.get('attending') === '1',
        guests: fd.get('guests'),
        side: fd.get('side'),
        note: fd.get('note'),
      };
      msg.classList.remove('err');
      if (!body.name) { msg.classList.add('err'); msg.textContent = 'Bạn vui lòng nhập tên nhé.'; return; }
      if (!liveOrExplain()) return;
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        Object.assign(body, await antiSpam(form));
        if (boot.guestCode) body.k = boot.guestCode;
        await api(`/api/public/${encodeURIComponent(boot.slug)}/rsvp`, body);
        const done = document.createElement('div');
        done.className = 'rsvp-thanks';
        done.innerHTML = `<p class="big">Cảm ơn bạn!</p><p>${body.attending
          ? 'Chúng mình rất mong được gặp bạn trong ngày vui.'
          : 'Tiếc quá! Cảm ơn bạn đã báo cho chúng mình biết.'}</p>`;
        form.replaceWith(done);
      } catch (err) {
        msg.classList.add('err');
        msg.textContent = err.message;
        btn.disabled = false;
        resetCaptcha(form);
      }
    });
  }

  function timeAgo(ts) {
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 60) return 'vừa xong';
    if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
    if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
    if (s < 7 * 86400) return `${Math.floor(s / 86400)} ngày trước`;
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function wishHtml(w) {
    return `<div class="wish"><b>${R.esc(w.name)}</b><time>${timeAgo(w.created_at)}</time><p>${R.esc(w.message)}</p></div>`;
  }

  function initWishes() {
    const box = $('.wish-list');
    const form = $('.wish-form');
    if (!box || !form) return;
    armCaptcha(form);
    const renderList = (list) => {
      box.innerHTML = list.length ? list.map(wishHtml).join('') : '<p class="wish-empty">Hãy là người đầu tiên gửi lời chúc nhé!</p>';
    };
    if (boot.preview) {
      renderList([
        { name: 'Thu Trang', message: 'Chúc hai bạn trăm năm hạnh phúc, sớm có tin vui nhé!', created_at: Date.now() - 2 * 3600e3 },
        { name: 'Anh Tuấn', message: 'Mừng cho hai đứa! Hẹn gặp ở tiệc cưới.', created_at: Date.now() - 26 * 3600e3 },
      ]);
    } else if (boot.draft) {
      renderList([]);
    } else {
      api(`/api/public/${encodeURIComponent(boot.slug)}/wishes`).then((r) => renderList(r.wishes)).catch(() => renderList([]));
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('.form-msg', form);
      const fd = new FormData(form);
      let body = { name: String(fd.get('name') || '').trim(), message: String(fd.get('message') || '').trim() };
      msg.classList.remove('err');
      if (!body.name || !body.message) { msg.classList.add('err'); msg.textContent = 'Bạn vui lòng nhập tên và lời chúc nhé.'; return; }
      if (!liveOrExplain()) return;
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        body = { ...body, ...(await antiSpam(form)) };
        const { wish, pending } = await api(`/api/public/${encodeURIComponent(boot.slug)}/wishes`, body);
        if (wish && !pending) {
          $('.wish-empty', box)?.remove();
          box.insertAdjacentHTML('afterbegin', wishHtml(wish));
        }
        form.elements.namedItem('message').value = '';
        msg.textContent = pending
          ? 'Cảm ơn bạn! Lời chúc sẽ hiển thị sau khi cô dâu chú rể duyệt ♥'
          : 'Cảm ơn lời chúc của bạn ♥';
      } catch (err) {
        msg.classList.add('err');
        msg.textContent = err.message;
      } finally {
        btn.disabled = false;
        resetCaptcha(form); // mỗi mã xác minh chỉ dùng được một lần
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    return Promise.resolve();
  }

  function initCopy() {
    $$('[data-copy]').forEach((btn) => btn.addEventListener('click', () => {
      copyText(btn.dataset.copy).then(() => toast('Đã sao chép số tài khoản'));
    }));
    // Lưu ảnh QR để mở bằng app ngân hàng trên chính điện thoại này (quét từ thư viện ảnh)
    $$('[data-save-qr]').forEach((btn) => btn.addEventListener('click', () => {
      const ok = window.QR && QR.download(btn.dataset.saveQr, 'ma-qr-mung-cuoi.png', { caption: btn.dataset.caption });
      toast(ok ? 'Đã lưu ảnh QR – mở app ngân hàng, chọn quét mã từ ảnh' : 'Không tạo được ảnh QR');
    }));
  }

  function initEffects(data) {
    if (data.effects === false || reduceMotion) return;
    const box = document.createElement('div');
    box.className = 'petals';
    box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 14; i++) {
      const p = document.createElement('span');
      p.className = 'petal';
      const scale = 0.6 + Math.random() * 0.8;
      p.style.left = `${Math.random() * 100}%`;
      p.style.animationDuration = `${10 + Math.random() * 10}s`;
      p.style.animationDelay = `${-Math.random() * 20}s`;
      p.style.scale = String(scale);
      box.appendChild(p);
    }
    root.querySelector('.inv').appendChild(box);
  }

  // ------------------------------------------------------------ khởi động
  if (boot.preview) {
    document.documentElement.classList.add('is-preview');
    mount(R.sampleData(boot.sample || 'blush'));
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === 'invite:data') mount(e.data.data, { keepScroll: !firstMount });
      if (e.data.type === 'invite:scroll') {
        const el = root.querySelector(e.data.selector);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    if (window.parent !== window) window.parent.postMessage({ type: 'invite:ready' }, location.origin);
  } else {
    mount(boot.data || {});
    // báo đã mở thiệp (chỉ tính khách thật, không tính chủ thiệp xem thử)
    if (!boot.draft && !boot.owner && boot.slug) {
      fetch(`/api/public/${encodeURIComponent(boot.slug)}/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(boot.guestCode ? { k: boot.guestCode } : {}),
        keepalive: true,
      }).catch(() => {});
    }
  }
})();
