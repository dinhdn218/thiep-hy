// Tiện ích dùng chung cho các trang quản trị (gọi API, thông báo, hộp thoại xác nhận…)
window.App = (function () {
  'use strict';

  async function api(path, { method = 'GET', body, raw, contentType } = {}) {
    const opts = { method, headers: {} };
    if (raw) {
      opts.body = raw;
      opts.headers['Content-Type'] = contentType;
    } else if (body !== undefined) {
      opts.body = JSON.stringify(body);
      opts.headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !path.startsWith('/api/auth')) {
      location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
      throw new Error('Phiên đăng nhập đã hết hạn.');
    }
    if (!res.ok) {
      const err = new Error(data.error || 'Có lỗi xảy ra, vui lòng thử lại.');
      err.field = data.field;
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function toast(msg, type = '') {
    let box = document.querySelector('.toasts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'toasts';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3200);
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function modal(html, { onMount, onClose } = {}) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      // hiệu ứng đóng ngắn rồi mới gỡ khỏi trang (bỏ qua khi người dùng muốn giảm chuyển động)
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) bg.remove();
      else { bg.classList.add('out'); bg.style.pointerEvents = 'none'; setTimeout(() => bg.remove(), 210); }
      document.removeEventListener('keydown', onKey);
      onClose?.();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(bg);
    onMount?.(bg.querySelector('.modal'), close);
    return close;
  }

  function confirmBox(title, text, { okText = 'Đồng ý', danger = false } = {}) {
    return new Promise((resolve) => {
      let ok = false;
      modal(`
        <h2 style="font-size:22px">${esc(title)}</h2>
        <p style="color:var(--muted);margin:0">${esc(text)}</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-close>Huỷ</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okText)}</button>
        </div>`, {
        onMount(el, close) {
          const btn = el.querySelector('[data-ok]');
          btn.addEventListener('click', () => { ok = true; close(); });
          btn.focus();
        },
        onClose: () => resolve(ok),
      });
    });
  }

  function copy(text) {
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

  function formatDate(value) {
    const p = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
    return p ? `${p[3]}/${p[2]}/${p[1]}` : 'Chưa chọn ngày';
  }

  function formatTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    location.href = '/';
  }

  // Thông tin người đang đăng nhập (gọi API một lần cho mỗi trang)
  let mePromise = null;
  function me() {
    mePromise = mePromise || api('/api/me').then((r) => r.user);
    return mePromise;
  }

  // Khung ứng dụng có thanh bên: mở/đóng menu trên điện thoại, điền tên người dùng, nút đăng xuất
  function shell() {
    const root = document.querySelector('.shell');
    if (!root) return;
    let scrim = null;
    const set = (open) => {
      root.classList.toggle('side-open', open);
      root.querySelectorAll('[data-side-toggle]').forEach((b) => b.setAttribute('aria-expanded', String(open)));
      if (open && !scrim) {
        scrim = document.createElement('div');
        scrim.className = 'side-scrim';
        scrim.addEventListener('click', () => set(false));
        root.appendChild(scrim);
      } else if (!open && scrim) { scrim.remove(); scrim = null; }
    };
    root.addEventListener('click', (e) => { if (e.target.closest('[data-side-toggle]')) set(!root.classList.contains('side-open')); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('side-open')) set(false); });
    root.querySelectorAll('[data-logout]').forEach((b) => b.addEventListener('click', logout));
    if (!root.querySelector('[data-user-name], [data-user-email], [data-user-avatar], [data-admin-only]')) return;
    me().then((u) => {
      if (!u) return;
      root.querySelectorAll('[data-user-name]').forEach((el) => { el.textContent = u.name; });
      root.querySelectorAll('[data-user-email]').forEach((el) => { el.textContent = u.email || ''; });
      root.querySelectorAll('[data-user-avatar]').forEach((el) => { el.textContent = (u.name.trim().split(/\s+/).pop() || '?').charAt(0).toUpperCase(); });
      root.querySelectorAll('[data-admin-only]').forEach((el) => { el.hidden = u.role !== 'admin'; });
    }).catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', shell);
  else shell();

  // Thu nhỏ ảnh lớn ngay trên trình duyệt trước khi tải lên (nhanh hơn, tiết kiệm dung lượng)
  async function prepareImage(file, maxSide = 1800) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const keepPng = file.type === 'image/png' && file.size < 3 * 1024 * 1024;
    const blob = await new Promise((r) => canvas.toBlob(r, keepPng ? 'image/png' : 'image/jpeg', 0.86));
    return blob || file;
  }

  async function upload(file, { image = true } = {}) {
    const body = image ? await prepareImage(file) : file;
    const type = body.type || file.type;
    const { url } = await api('/api/upload', { method: 'POST', raw: body, contentType: type });
    return url;
  }

  function saveBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // Mã QR của một đường link để in lên thiệp giấy (cần nạp /vendor/qrcode.js và /js/qr.js)
  function qrModal(url, { title = 'Mã QR của thiệp', caption = '', filename = 'ma-qr-thiep' } = {}) {
    if (!window.QR) { toast('Chưa tải được công cụ tạo mã QR', 'error'); return; }
    const svg = QR.svg(url, { ecc: 'Q', margin: 4, label: title });
    modal(`
      <h2>${esc(title)}</h2>
      <p style="color:var(--muted);margin-top:-6px">In mã này lên thiệp giấy, bảng chào mừng hoặc bàn tiệc – khách quét bằng camera điện thoại là mở được thiệp.</p>
      <div class="qr-big">${svg}</div>
      ${caption ? `<p class="qr-caption">${esc(caption)}</p>` : ''}
      <p class="qr-url">${esc(url)}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-text" data-close>Đóng</button>
        <button type="button" class="btn btn-ghost" data-svg>Tải SVG (in khổ lớn)</button>
        <button type="button" class="btn btn-primary" data-png>Tải ảnh PNG</button>
      </div>`, {
      onMount(el) {
        el.querySelector('[data-png]').addEventListener('click', () => {
          QR.download(url, `${filename}.png`, { ecc: 'Q', scale: 16, caption });
        });
        el.querySelector('[data-svg]').addEventListener('click', () => {
          saveBlob(new Blob([svg], { type: 'image/svg+xml' }), `${filename}.svg`);
        });
      },
    });
  }

  return { api, toast, esc, modal, confirmBox, copy, formatDate, formatTime, logout, me, upload, qrModal, saveBlob, shell };
})();
