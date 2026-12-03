// Hiệu ứng cho các trang giới thiệu (trang chủ, mẫu thiệp, cẩm nang, công cụ).
// Dùng Lenis (cuộn mượt) và Motion (chuyển động theo cuộn, đếm số) nếu đã nạp; thiếu thư viện thì trang vẫn chạy bình thường.
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const M = window.Motion;
  const icon = (n) => `<svg class="i" aria-hidden="true"><use href="/img/icons.svg#${n}"/></svg>`;

  // ---------------------------------------------------------------- cuộn mượt
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.11, anchors: { offset: -84 }, prevent: (node) => node.closest?.('.modal-bg, .nav-sheet') });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }

  // ---------------------------------------------------------------- thanh điều hướng
  const nav = $('.nav');
  const sheet = $('#navSheet');
  const menuBtn = $('.nav-menu');
  if (nav) {
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  if (menuBtn && sheet) {
    const setOpen = (open) => {
      sheet.hidden = !open;
      nav.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.innerHTML = icon(open ? 'x' : 'menu');
    };
    menuBtn.addEventListener('click', () => setOpen(sheet.hidden));
    sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) setOpen(false); });
  }
  // đã đăng nhập: đổi nút sang "Thiệp của tôi"
  fetch('/api/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    const cta = $('#navCta');
    if (d && d.user && cta) cta.innerHTML = `<a class="btn btn-primary" href="/dashboard">${icon('layout-dashboard')}Thiệp của tôi</a>`;
  }).catch(() => {});

  // ---------------------------------------------------------------- xuất hiện khi cuộn tới
  const counted = new WeakSet();
  function countUp(el) {
    if (counted.has(el)) return;
    counted.add(el);
    const to = Number(el.dataset.count);
    if (reduce || !M) { el.textContent = to; return; }
    M.animate(0, to, { duration: 1.6, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { el.textContent = Math.round(v); } });
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      en.target.classList.add('in');
      $$('[data-count]', en.target).forEach(countUp);
      if (en.target.matches('[data-count]')) countUp(en.target);
      io.unobserve(en.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }) : null;
  const reveal = (els) => els.forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
  reveal($$('[data-reveal], .tile, .facts-in'));

  // ---------------------------------------------------------------- phần đầu trang chủ
  const hero = $('.hero');
  if (hero) {
    const go = () => hero.classList.add('ready');
    requestAnimationFrame(() => requestAnimationFrame(go));
    setTimeout(go, 400); // dự phòng khi tab chạy nền (rAF bị tạm dừng)
    $$('.chip', hero).forEach((c, i) => setTimeout(() => c.classList.add('in'), reduce ? 0 : 1100 + i * 650));
    // điện thoại "sống": sau khi trang tải xong, thay ảnh bằng thiệp thật và tự cuộn chậm
    const phone = $('[data-live]', hero);
    if (phone && !reduce && window.innerWidth > 560) {
      window.addEventListener('load', () => {
        const start = () => {
          const scr = $('.phone-screen', phone);
          const fr = document.createElement('iframe');
          fr.src = `/preview?template=${encodeURIComponent(phone.dataset.live)}`;
          fr.title = 'Thiệp cưới mẫu Song Hỷ';
          fr.tabIndex = -1;
          fr.setAttribute('aria-hidden', 'true');
          fr.style.opacity = '0';
          fr.style.transition = 'opacity .8s';
          fr.addEventListener('load', () => {
            setTimeout(() => { fr.style.opacity = '1'; setTimeout(() => $('img', scr)?.remove(), 900); autoScroll(fr); }, 600);
          });
          scr.appendChild(fr);
        };
        (window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(start, { timeout: 2500 });
      });
    }
    // chuyển động lệch tầng khi cuộn
    if (M && !reduce) {
      const ph = $('.hero-phone', hero);
      if (ph) M.scroll(M.animate(ph, { y: [0, 90], rotate: [-4, 2] }, { ease: 'linear' }), { target: hero, offset: ['start start', 'end start'] });
      const halo = $('.halo', hero);
      if (halo) M.scroll(M.animate(halo, { scale: [1, 1.25], opacity: [1, 0.4] }, { ease: 'linear' }), { target: hero, offset: ['start start', 'end start'] });
      const copy = $('.hero-copy', hero);
      if (copy) M.scroll(M.animate(copy, { y: [0, -50], opacity: [1, 0.2] }, { ease: 'linear' }), { target: hero, offset: ['start start', 'end start'] });
    }
  }

  function autoScroll(frame) {
    let doc;
    try { doc = frame.contentWindow.document; } catch { return; }
    let paused = false;
    let pos = 0;
    let dir = 1;
    let wait = 90;
    const host = frame.closest('.phone');
    host.addEventListener('mouseenter', () => { paused = true; });
    host.addEventListener('mouseleave', () => { paused = false; });
    let visible = true;
    if (io) new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);
    const tick = () => {
      const el = doc.scrollingElement || doc.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      if (!paused && visible && !document.hidden && max > 0) {
        if (wait > 0) wait--;
        else {
          pos += dir * 0.9;
          if (pos >= max) { pos = max; dir = -1; wait = 120; }
          if (pos <= 0) { pos = 0; dir = 1; wait = 160; }
          el.scrollTop = pos;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- bụi vàng lấp lánh
  function goldDust(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let parts = [];
    let running = false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(110, Math.round((w * h) / 9000));
      parts = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.6 + 0.4,
        vy: -(Math.random() * 0.25 + 0.06), vx: (Math.random() - 0.5) * 0.12,
        t: Math.random() * Math.PI * 2, s: Math.random() * 0.02 + 0.008,
      }));
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.t += p.s; p.x += p.vx; p.y += p.vy;
        if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
        const a = 0.35 + Math.sin(p.t) * 0.35;
        ctx.beginPath();
        ctx.fillStyle = `rgba(236, 208, 140, ${Math.max(0.05, a)})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.r > 1.5 && a > 0.55) { // vài hạt lớn có tia sáng
          ctx.fillStyle = `rgba(255, 240, 200, ${a * 0.25})`;
          ctx.fillRect(p.x - p.r * 3, p.y - 0.4, p.r * 6, 0.8);
          ctx.fillRect(p.x - 0.4, p.y - p.r * 3, 0.8, p.r * 6);
        }
      }
      if (running) requestAnimationFrame(draw);
    };
    size();
    window.addEventListener('resize', () => { size(); if (!running) draw(); });
    if (reduce) { draw(); return; }
    const setRun = (on) => { if (on && !running) { running = true; requestAnimationFrame(draw); } else if (!on) running = false; };
    if (io) new IntersectionObserver(([e]) => setRun(e.isIntersecting && !document.hidden)).observe(canvas);
    else setRun(true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) setRun(false); });
  }
  $$('canvas.dust').forEach(goldDust);

  // ---------------------------------------------------------------- ba bước (điện thoại đứng yên)
  const steps = $$('.step[data-step]');
  const screens = $$('.screen[data-screen]');
  function typeIn(screen) {
    $$('[data-type]', screen).forEach((el, i) => {
      const text = el.dataset.type;
      if (reduce) { el.textContent = text; return; }
      clearInterval(el._t);
      el.textContent = '';
      el.classList.add('typing');
      let n = 0;
      setTimeout(() => {
        el._t = setInterval(() => {
          el.textContent = text.slice(0, ++n);
          if (n >= text.length) { clearInterval(el._t); el.classList.remove('typing'); }
        }, 55);
      }, i * 650);
    });
  }
  function showStep(i) {
    steps.forEach((s) => s.classList.toggle('on', Number(s.dataset.step) === i));
    screens.forEach((s) => {
      const on = Number(s.dataset.screen) === i;
      if (on && !s.classList.contains('on')) typeIn(s);
      s.classList.toggle('on', on);
    });
  }
  if (steps.length && io) {
    const sio = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) showStep(Number(en.target.dataset.step));
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach((s) => sio.observe(s));
  }

  // mã QR minh hoạ (không quét được – chỉ để trang trí)
  $$('[data-fake-qr]').forEach((el) => {
    const n = 21;
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="none" stroke="#3a0d10" stroke-width="1" transform="translate(.5 .5)" /><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#3a0d10"/>`;
    let cells = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const inFinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (!inFinder && rnd() > 0.52) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    el.innerHTML = `<svg viewBox="0 0 ${n} ${n}" width="100%" height="100%" shape-rendering="crispEdges"><g fill="#3a0d10">${cells}</g>${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</svg>`;
  });

  // tên khách đổi lần lượt trên thiệp minh hoạ
  $$('[data-names]').forEach((el) => {
    const names = el.dataset.names.split('|');
    if (reduce || names.length < 2) return;
    let i = 0;
    setInterval(() => {
      if (document.hidden) return;
      i = (i + 1) % names.length;
      el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
        el.textContent = names[i];
        el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      };
    }, 2600);
  });

  // ---------------------------------------------------------------- thẻ mẫu: nghiêng 3D, xem nhanh, bộ lọc
  if (!reduce && window.matchMedia('(hover: hover)').matches) {
    $$('[data-tilt]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${(-y * 10).toFixed(2)}deg`);
      });
      el.addEventListener('pointerleave', () => { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
    });
  }

  function modal(html) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    const prev = document.activeElement;
    const close = () => {
      bg.classList.add('out');
      document.removeEventListener('keydown', onKey);
      lenis?.start();
      setTimeout(() => { bg.remove(); prev?.focus?.(); }, 200);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(bg);
    lenis?.stop();
    bg.querySelector('[data-close]')?.focus();
    return close;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quick]');
    if (!b) return;
    const k = b.dataset.quick;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    modal(`<div class="quick">
        <div class="phone" style="--pw:280px;--ps:.668"><div class="phone-screen"><iframe src="/preview?template=${encodeURIComponent(k)}" title="Xem trước mẫu ${esc(b.dataset.name)}"></iframe></div></div>
        <div>
          <span class="pill ${b.dataset.premium === '1' ? 'gold' : 'muted'}">${b.dataset.premium === '1' ? '★ Cao cấp' : 'Miễn phí'}</span>
          <h2>Mẫu ${esc(b.dataset.name)}</h2>
          <p>${esc(b.dataset.desc)}. Cuộn trong khung điện thoại để xem thiệp như khách mời sẽ thấy – nội dung mẫu sẽ được thay bằng thông tin của bạn.</p>
          <div class="modal-actions" style="justify-content:flex-start">
            <a class="btn btn-primary" href="/dashboard?new=${encodeURIComponent(k)}">Dùng mẫu này ${icon('arrow-right')}</a>
            <a class="btn btn-ghost" href="/mau-thiep-cuoi/${encodeURIComponent(k)}">Chi tiết mẫu</a>
            <button type="button" class="btn btn-text" data-close>Đóng</button>
          </div>
        </div>
      </div>`);
  });

  const filters = $$('[data-filter]');
  filters.forEach((btn) => btn.addEventListener('click', () => {
    const f = btn.dataset.filter;
    filters.forEach((b) => { const on = b === btn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    let i = 0;
    $$('#tplLib .tpl-card').forEach((card) => {
      const show = f === 'all' || card.dataset.tags.split(' ').includes(f);
      card.classList.toggle('hide', !show);
      if (show && !reduce) card.animate([{ opacity: 0, transform: 'translateY(16px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: (i++) * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    });
  }));

  // ---------------------------------------------------------------- hỏi đáp mở / đóng mượt
  $$('.faq details').forEach((d) => {
    const sum = $('summary', d);
    sum.addEventListener('click', (e) => {
      if (reduce || !d.animate) return;
      e.preventDefault();
      if (d._anim) d._anim.cancel();
      const from = d.offsetHeight;
      const opening = !d.open;
      if (opening) d.open = true;
      const to = opening ? d.scrollHeight : sum.offsetHeight;
      d.style.overflow = 'hidden';
      d._anim = d.animate({ height: [`${from}px`, `${to}px`] }, { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
      d._anim.onfinish = () => { d._anim = null; d.style.overflow = ''; if (!opening) d.open = false; };
    });
  });
})();
