// Tương tác trên trang thiệp: mở bìa, nhạc nền, đếm ngược, album, RSVP, sổ lưu bút, album ảnh khách, song ngữ…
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
  let coverOpened = false;
  let lang = boot.lang || '';
  let premium = !!boot.premium;
  let L = R.strings('vi');

  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => Array.from(el.querySelectorAll(sel));

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'inv-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  async function api(path, body, { headers = {}, raw } = {}) {
    const res = await fetch(path, {
      method: body || raw ? 'POST' : 'GET',
      headers: raw ? headers : body ? { 'Content-Type': 'application/json', ...headers } : headers,
      body: raw || (body ? JSON.stringify(body) : undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Có lỗi xảy ra, vui lòng thử lại.');
      Object.assign(err, { status: res.status, data });
      throw err;
    }
    return data;
  }

  // Thiệp chỉ nhận RSVP/lời chúc/ảnh thật khi đã xuất bản
  function liveOrExplain() {
    if (boot.preview) { toast(L.previewOnly); return false; }
    if (boot.draft) { toast(L.draftOnly); return false; }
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

  // ------------------------------------------------------------ phông chữ tự chọn / của mẫu
  const loadedFonts = new Set();
  function loadFonts(data) {
    for (const spec of R.fontLinks(data)) {
      if (loadedFonts.has(spec)) continue;
      loadedFonts.add(spec);
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
      document.head.appendChild(link);
    }
  }

  // ------------------------------------------------------------ dựng trang
  function mount(data, { keepScroll = false } = {}) {
    timers.forEach(clearInterval);
    timers = [];
    current = data;
    if (!lang) lang = data.bilingual && !String(navigator.language || 'vi').toLowerCase().startsWith('vi') ? 'en' : 'vi';
    const shown = R.langOf(data, lang);
    L = R.strings(shown);
    document.documentElement.lang = shown;
    const y = window.scrollY;
    loadFonts(data);
    root.innerHTML = R.render(data, {
      preview: !!boot.preview,
      guest: boot.guest,
      draft: boot.draft,
      notice: boot.notice,
      guestSide: boot.guestSide,
      guestExpected: boot.guestExpected,
      guestRsvp: boot.guestRsvp,
      guestTable: boot.guestTable,
      siteName: boot.siteName,
      lang: shown,
      branding: !premium,
      url: boot.slug ? `${location.origin}/thiep/${boot.slug}` : '',
    });
    initCover();
    initLang();
    initMusic();
    initCountdown();
    initReveal();
    initGallery(data);
    initRsvp();
    initWishes();
    initCopy();
    initAlbum();
    initEffects(data);
    if (keepScroll) window.scrollTo(0, y);
    firstMount = false;
  }

  function initCover() {
    const cover = $('#cover');
    if (!cover) return;
    if (coverOpened) { cover.classList.add('gone'); return; }
    document.body.classList.add('locked');
    $('[data-open-cover]', cover).addEventListener('click', () => {
      coverOpened = true;
      cover.classList.add('opening');
      playMusic();
      setTimeout(() => {
        cover.classList.add('gone');
        document.body.classList.remove('locked');
      }, reduceMotion ? 50 : 1300);
    });
  }

  function initLang() {
    $$('[data-lang]').forEach((btn) => btn.addEventListener('click', () => {
      if (btn.dataset.lang === R.langOf(current, lang)) return;
      lang = btn.dataset.lang;
      const audio = $('.bg-music');
      const playing = audio && !audio.paused;
      mount(current, { keepScroll: true });
      if (playing) playMusic();
    }));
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
        box.textContent = L.married;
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
    if (boot.preview || reduceMotion || !('IntersectionObserver' in window) || !firstMount) {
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

  function openLightbox(photos, index, captions = []) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.innerHTML = '<img alt=""><p class="lb-cap"></p><button class="lb-close" aria-label="Đóng">×</button>'
      + (photos.length > 1 ? '<button class="lb-prev" aria-label="‹">‹</button><button class="lb-next" aria-label="›">›</button>' : '');
    const img = lb.querySelector('img');
    const cap = lb.querySelector('.lb-cap');
    const show = (i) => {
      index = (i + photos.length) % photos.length;
      img.src = photos[index];
      cap.textContent = captions[index] || '';
    };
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
      if (!body.name) { msg.classList.add('err'); msg.textContent = L.needName; return; }
      if (!liveOrExplain()) return;
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        Object.assign(body, await antiSpam(form));
        if (boot.guestCode) body.k = boot.guestCode;
        await api(`/api/public/${encodeURIComponent(boot.slug)}/rsvp`, body);
        const done = document.createElement('div');
        done.className = 'rsvp-thanks';
        done.innerHTML = `<p class="big">${R.esc(L.thankYou)}</p><p>${R.esc(body.attending ? L.thanksYes : L.thanksNo)}</p>`;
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
    if (s < 60) return L.ago.now;
    if (s < 3600) return L.ago.m(Math.floor(s / 60));
    if (s < 86400) return L.ago.h(Math.floor(s / 3600));
    if (s < 7 * 86400) return L.ago.d(Math.floor(s / 86400));
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function wishHtml(w) {
    return `<div class="wish"><b>${R.esc(w.name)}</b><time>${timeAgo(w.created_at)}</time><p>${R.esc(w.message)}</p></div>`;
  }

  let wishCache = null;
  function initWishes() {
    const box = $('.wish-list');
    const form = $('.wish-form');
    if (!box || !form) return;
    armCaptcha(form);
    const renderList = (list) => {
      wishCache = list;
      box.innerHTML = list.length ? list.map(wishHtml).join('') : `<p class="wish-empty">${R.esc(L.firstWish)}</p>`;
    };
    if (boot.preview) {
      renderList([
        { name: 'Thu Trang', message: 'Chúc hai bạn trăm năm hạnh phúc, sớm có tin vui nhé!', created_at: Date.now() - 2 * 3600e3 },
        { name: 'Anh Tuấn', message: 'Mừng cho hai đứa! Hẹn gặp ở tiệc cưới.', created_at: Date.now() - 26 * 3600e3 },
      ]);
    } else if (boot.draft) {
      renderList([]);
    } else if (wishCache) {
      renderList(wishCache); // đổi ngôn ngữ: không cần tải lại
    } else {
      api(`/api/public/${encodeURIComponent(boot.slug)}/wishes`).then((r) => renderList(r.wishes)).catch(() => renderList([]));
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('.form-msg', form);
      const fd = new FormData(form);
      let body = { name: String(fd.get('name') || '').trim(), message: String(fd.get('message') || '').trim() };
      msg.classList.remove('err');
      if (!body.name || !body.message) { msg.classList.add('err'); msg.textContent = L.needWish; return; }
      if (!liveOrExplain()) return;
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        body = { ...body, ...(await antiSpam(form)) };
        const { wish, pending } = await api(`/api/public/${encodeURIComponent(boot.slug)}/wishes`, body);
        if (wish && !pending) {
          $('.wish-empty', box)?.remove();
          box.insertAdjacentHTML('afterbegin', wishHtml(wish));
          wishCache = [wish, ...(wishCache || [])];
        }
        form.elements.namedItem('message').value = '';
        msg.textContent = pending ? L.wishPending : L.wishSent;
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
      copyText(btn.dataset.copy).then(() => toast(L.copied));
    }));
    // Lưu ảnh QR để mở bằng app ngân hàng trên chính điện thoại này (quét từ thư viện ảnh)
    $$('[data-save-qr]').forEach((btn) => btn.addEventListener('click', () => {
      const ok = window.QR && QR.download(btn.dataset.saveQr, 'ma-qr-mung-cuoi.png', { caption: btn.dataset.caption });
      toast(ok ? L.qrSaved : L.qrFailed);
    }));
  }

  // ------------------------------------------------------------ album ảnh khách chụp
  // Thu nhỏ ảnh trên điện thoại trước khi gửi (nhanh hơn, đỡ tốn dung lượng 4G của khách)
  async function shrink(file) {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.2 * 1024 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob || file;
  }

  let albumCache = null;
  function initAlbum() {
    const form = $('.ga-form');
    const grid = $('.ga-grid');
    if (!form || !grid) return;
    const input = form.elements.namedItem('photos');
    const msg = $('.form-msg', form);
    const pick = $('[data-ga-pick]', form);
    let ticket = null;
    let shown = 30;
    armCaptcha(form);

    const render = (list) => {
      albumCache = list;
      if (!list.length) { grid.innerHTML = `<p class="ga-empty">${R.esc(L.firstPhoto)}</p>`; return; }
      grid.innerHTML = list.slice(0, shown).map((p, i) => `<button type="button" class="ga-item" data-ga="${i}">${p.url ? `<img src="${R.esc(p.url)}" alt="" loading="lazy">` : ''}<span>${R.esc(p.uploader)}</span></button>`).join('')
        + (list.length > shown ? `<button type="button" class="ga-more" data-ga-more>+ ${list.length - shown}</button>` : '');
    };
    grid.addEventListener('click', (e) => {
      if (e.target.closest('[data-ga-more]')) { shown += 60; render(albumCache); return; }
      const item = e.target.closest('[data-ga]');
      const list = (albumCache || []).filter((p) => p.url);
      if (!item || !list.length) return;
      openLightbox(list.map((p) => p.url), +item.dataset.ga, list.map((p) => p.uploader));
    });

    if (boot.preview) render([{ uploader: 'Thu Trang' }, { uploader: 'Anh Tuấn' }, { uploader: 'Quốc Bảo' }]);
    else if (boot.draft) render([]);
    else if (albumCache) render(albumCache);
    else api(`/api/public/${encodeURIComponent(boot.slug)}/album`).then((r) => render(r.photos)).catch(() => render([]));

    pick.addEventListener('click', () => {
      msg.classList.remove('err');
      msg.textContent = '';
      if (!String(form.elements.namedItem('name').value || '').trim()) { msg.classList.add('err'); msg.textContent = L.needName; return; }
      if (!liveOrExplain()) return;
      input.click();
    });

    const getTicket = async () => {
      const body = { name: String(form.elements.namedItem('name').value || '').trim(), ...(await antiSpam(form)) };
      try {
        ({ ticket } = await api(`/api/public/${encodeURIComponent(boot.slug)}/album/ticket`, body));
      } finally {
        resetCaptcha(form);
      }
    };

    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []).slice(0, 30);
      input.value = '';
      if (!files.length) return;
      pick.disabled = true;
      msg.classList.remove('err');
      let sent = 0;
      let pendingCount = 0;
      const errors = [];
      try {
        if (!ticket) await getTicket();
        for (let i = 0; i < files.length; i++) {
          msg.textContent = L.uploading(i + 1, files.length);
          const f = files[i];
          if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { errors.push(`${f.name}: ${L.notImage}`); continue; }
          const blob = await shrink(f);
          const send = () => api(`/api/public/${encodeURIComponent(boot.slug)}/album`, null, { raw: blob, headers: { 'Content-Type': blob.type || f.type, 'X-Album-Ticket': ticket } });
          let r;
          try {
            r = await send();
          } catch (err) {
            if (err.data?.ticket) { await getTicket(); r = await send(); } else throw err;
          }
          sent++;
          if (r.pending) pendingCount++;
          else render([r.photo, ...(albumCache || [])]);
        }
      } catch (err) {
        errors.push(err.message);
      }
      pick.disabled = false;
      if (errors.length) { msg.classList.add('err'); msg.textContent = `${sent ? `${L.uploaded(sent)} ` : ''}${errors[0]}`; return; }
      msg.textContent = pendingCount ? L.uploadedPending(sent) : L.uploaded(sent);
    });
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
      if (e.data.type === 'invite:data') {
        if (typeof e.data.premium === 'boolean') premium = e.data.premium;
        mount(e.data.data, { keepScroll: !firstMount });
      }
      if (e.data.type === 'invite:lang' && current) {
        lang = e.data.lang === 'en' ? 'en' : 'vi';
        mount(current, { keepScroll: true });
      }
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
