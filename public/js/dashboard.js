// Bảng điều khiển: danh sách thiệp của người dùng
(function () {
  'use strict';
  const { api, toast, esc, modal, confirmBox, copy, formatDate } = App;
  const T = InviteRenderer.TEMPLATES;
  const list = document.getElementById('list');

  async function init() {
    const user = await App.me();
    if (!user) { location.href = '/login'; return; }
    document.getElementById('userName').textContent = user.name;
    document.getElementById('avatar').textContent = (user.name.trim().split(/\s+/).pop() || '?').charAt(0).toUpperCase();
    document.getElementById('logout').addEventListener('click', App.logout);
    document.getElementById('accountBtn').addEventListener('click', () => accountModal(user));
    document.getElementById('adminLink').hidden = user.role !== 'admin';
    document.getElementById('newBtn').addEventListener('click', () => pickTemplate());
    document.querySelectorAll('[data-new-invite]').forEach((b) => b.addEventListener('click', () => pickTemplate()));

    const params = new URLSearchParams(location.search);
    const wanted = params.get('new');
    if (wanted) {
      history.replaceState(null, '', '/dashboard');
      pickTemplate(T[wanted] ? wanted : 'blush');
    }
    load();
  }

  async function load() {
    try {
      const { invitations } = await api('/api/invitations');
      render(invitations);
    } catch (e) {
      list.innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }

  function thumb(inv) {
    const sw = (T[inv.template] || T.blush).swatch;
    const [a, b] = inv.title.split(' & ');
    const mono = `${esc((a || '').trim().split(/\s+/).pop()?.charAt(0) || '')} &amp; ${esc((b || '').trim().split(/\s+/).pop()?.charAt(0) || '')}`;
    return `<div class="inv-thumb" style="background:linear-gradient(135deg, ${sw[0]}, ${sw[2]});color:${sw[1]}">
      ${InviteRenderer.safeUrl(inv.cover) ? `<img src="${esc(inv.cover)}" alt="">` : `<span class="mono">${mono}</span>`}
      ${inv.blocked
        ? '<span class="badge blocked">Bị khoá</span>'
        : `<span class="badge ${inv.published ? 'live' : 'draft'}">${inv.published ? 'Đã xuất bản' : 'Bản nháp'}</span>`}
      ${inv.plan === 'premium' ? '<span class="badge premium plan-badge">Cao cấp</span>' : ''}
    </div>`;
  }

  function render(items) {
    list.removeAttribute('aria-busy');
    if (!items.length) {
      list.innerHTML = `
        <div class="card empty">
          <h2>Bạn chưa có thiệp nào</h2>
          <p>Bắt đầu với một mẫu thiệp có sẵn nội dung, sau đó thay bằng thông tin của hai bạn.</p>
          <button class="btn btn-primary btn-lg" data-new>Tạo thiệp đầu tiên</button>
        </div>`;
      list.querySelector('[data-new]').addEventListener('click', () => pickTemplate());
      return;
    }
    list.innerHTML = `<div class="inv-grid">${items.map((inv, i) => `
      <article class="inv-card card" data-id="${inv.id}" style="--i:${Math.min(i, 8)}">
        ${thumb(inv)}
        <div class="inv-body">
          <h3>${esc(inv.title)}</h3>
          <div class="meta">${esc(formatDate(inv.date))} · Mẫu ${esc((T[inv.template] || T.blush).name)}</div>
          <div class="stats">
            <div><b>${inv.views}</b><span>Lượt xem</span></div>
            <div><b>${inv.guestCount}</b><span>Khách sẽ đến</span></div>
            <div><b>${inv.wishCount}</b><span>Lời chúc</span></div>
          </div>
        </div>
        <div class="inv-actions">
          <a class="btn btn-primary btn-sm" href="/editor/${inv.id}">Chỉnh sửa</a>
          <a class="btn btn-ghost btn-sm" href="/manage/${inv.id}">Khách mời</a>
          <a class="btn btn-ghost btn-sm" href="/thiep/${esc(inv.slug)}" target="_blank" rel="noopener">Xem</a>
          ${inv.published && !inv.blocked ? `<button class="btn btn-ghost btn-sm" data-copy="${esc(inv.slug)}">Sao chép link</button>` : ''}
          ${inv.plan === 'premium' ? '' : `<button class="btn btn-text btn-sm gold-text" data-upgrade="${inv.id}" data-title="${esc(inv.title)}">★ Nâng cấp</button>`}
          <button class="btn btn-text btn-sm" data-del="${inv.id}" title="Xoá thiệp" aria-label="Xoá thiệp">Xoá</button>
        </div>
      </article>`).join('')}</div>`;

    list.querySelectorAll('[data-copy]').forEach((btn) => btn.addEventListener('click', () => {
      copy(`${location.origin}/thiep/${btn.dataset.copy}`).then(() => toast('Đã sao chép đường link thiệp', 'ok'));
    }));
    list.querySelectorAll('[data-upgrade]').forEach((btn) => btn.addEventListener('click', () => {
      Billing.upgradeModal({ id: btn.dataset.upgrade, title: btn.dataset.title, onPaid: load });
    }));
    list.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', async () => {
      const ok = await confirmBox('Xoá thiệp này?', 'Thiệp, danh sách xác nhận tham dự và lời chúc sẽ bị xoá vĩnh viễn. Link đã gửi cho khách sẽ không mở được nữa.', { okText: 'Xoá vĩnh viễn', danger: true });
      if (!ok) return;
      try {
        await api(`/api/invitations/${btn.dataset.del}`, { method: 'DELETE' });
        toast('Đã xoá thiệp');
        load();
      } catch (e) { toast(e.message, 'error'); }
    }));
  }

  // ------------------------------------------------------------ tài khoản: đổi mật khẩu, xoá tài khoản
  function accountModal(user) {
    modal(`
      <h2>Tài khoản</h2>
      <p style="color:var(--muted);margin-top:-6px">${esc(user.name)} · ${esc(user.email)}${user.google ? ' · <span class="pill muted">Đã liên kết Google</span>' : ''}</p>
      <form id="pwForm" novalidate style="margin-top:22px">
        <h3 style="margin:0 0 12px;font-size:16px">${user.hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}</h3>
        ${user.hasPassword
          ? '<label class="field"><span>Mật khẩu hiện tại</span><input name="current" type="password" autocomplete="current-password"></label>'
          : '<p style="color:var(--muted);font-size:14px;margin:-4px 0 12px">Bạn đang đăng nhập bằng Google. Đặt mật khẩu nếu muốn đăng nhập thêm bằng email.</p>'}
        <div class="grid2">
          <label class="field"><span>Mật khẩu mới</span><input name="password" type="password" autocomplete="new-password" placeholder="Ít nhất 8 ký tự"></label>
          <label class="field"><span>Nhập lại mật khẩu mới</span><input name="confirm" type="password" autocomplete="new-password"></label>
        </div>
        <p class="form-error" data-err></p>
        <button class="btn btn-primary">Lưu mật khẩu mới</button>
      </form>
      <hr style="border:0;border-top:1px solid var(--border);margin:28px 0 22px">
      <form id="delForm" novalidate>
        <h3 style="margin:0 0 6px;font-size:16px;color:var(--danger)">Xoá tài khoản</h3>
        <p style="color:var(--muted);font-size:14px;margin:0 0 14px">Toàn bộ thiệp, ảnh đã tải lên, danh sách khách mời và lời chúc sẽ bị xoá vĩnh viễn, không thể khôi phục. Link đã gửi cho khách sẽ không mở được nữa.</p>
        ${user.hasPassword
          ? '<label class="field"><span>Nhập mật khẩu để xác nhận</span><input name="password" type="password" autocomplete="current-password"></label>'
          : '<label class="field"><span>Nhập email của bạn để xác nhận</span><input name="confirm" type="email" autocomplete="off"></label>'}
        <p class="form-error" data-err></p>
        <button class="btn btn-danger" style="white-space:normal">Xoá vĩnh viễn tài khoản</button>
      </form>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Đóng</button></div>`, {
      onMount(el, close) {
        const pw = el.querySelector('#pwForm');
        pw.addEventListener('submit', async (e) => {
          e.preventDefault();
          const err = pw.querySelector('[data-err]');
          const btn = pw.querySelector('button');
          const [current, password, confirm] = ['current', 'password', 'confirm'].map((n) => pw.elements.namedItem(n)?.value ?? '');
          err.textContent = '';
          if (user.hasPassword && !current) { err.textContent = 'Vui lòng nhập mật khẩu hiện tại.'; return; }
          if (password.length < 8) { err.textContent = 'Mật khẩu mới cần ít nhất 8 ký tự.'; return; }
          if (password !== confirm) { err.textContent = 'Hai mật khẩu mới không khớp.'; return; }
          btn.disabled = true;
          try {
            await api('/api/account/password', { method: 'POST', body: { current, password } });
            pw.reset();
            toast(user.hasPassword ? 'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.' : 'Đã đặt mật khẩu – từ nay bạn đăng nhập được bằng email hoặc Google.', 'ok');
            if (!user.hasPassword) { user.hasPassword = 1; close(); }
          } catch (ex) { err.textContent = ex.message; }
          btn.disabled = false;
        });

        const del = el.querySelector('#delForm');
        del.addEventListener('submit', async (e) => {
          e.preventDefault();
          const err = del.querySelector('[data-err]');
          const btn = del.querySelector('button');
          const password = del.elements.namedItem('password')?.value ?? '';
          const confirmEmail = del.elements.namedItem('confirm')?.value.trim() ?? '';
          err.textContent = '';
          if (user.hasPassword && !password) { err.textContent = 'Vui lòng nhập mật khẩu để xác nhận.'; return; }
          if (!user.hasPassword && confirmEmail.toLowerCase() !== user.email.toLowerCase()) { err.textContent = 'Email xác nhận không đúng.'; return; }
          const ok = await confirmBox('Xoá vĩnh viễn tài khoản?', 'Mọi dữ liệu của bạn sẽ bị xoá và không thể khôi phục.', { okText: 'Xoá tài khoản', danger: true });
          if (!ok) return;
          btn.disabled = true;
          try {
            await api('/api/account', { method: 'DELETE', body: { password, confirm: confirmEmail } });
            location.href = '/';
          } catch (ex) {
            err.textContent = ex.message;
            btn.disabled = false;
          }
        });
      },
    });
  }

  function pickTemplate(selected = 'blush') {
    let choice = selected;
    modal(`
      <h2>Chọn mẫu thiệp</h2>
      <p style="color:var(--muted);margin-top:-6px">Bạn có thể đổi mẫu bất cứ lúc nào trong trình chỉnh sửa.</p>
      <div class="pick-grid">
        ${Object.entries(T).map(([k, t]) => `
          <button type="button" class="pick${k === choice ? ' on' : ''}" data-t="${k}">
            <div class="pick-swatch" style="background:linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[2]});color:${t.swatch[1]}">N &amp; A</div>
            <b>${esc(t.name)}</b><small>${esc(t.desc)}${t.premium ? '<br><span class="gold-text">★ Cao cấp</span>' : ''}</small>
          </button>`).join('')}
      </div>
      <p class="hint" style="margin-top:12px">Mẫu ★ Cao cấp dùng thử thoải mái trong trình chỉnh sửa; khách mời sẽ thấy mẫu này sau khi bạn nâng cấp thiệp.</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-create>Tạo thiệp</button>
      </div>`, {
      onMount(el) {
        el.querySelectorAll('.pick').forEach((b) => b.addEventListener('click', () => {
          choice = b.dataset.t;
          el.querySelectorAll('.pick').forEach((x) => x.classList.toggle('on', x === b));
        }));
        const createBtn = el.querySelector('[data-create]');
        createBtn.addEventListener('click', async () => {
          createBtn.disabled = true;
          try {
            const { id } = await api('/api/invitations', { method: 'POST', body: { data: InviteRenderer.sampleData(choice) } });
            location.href = `/editor/${id}`;
          } catch (err) {
            toast(err.message, 'error');
            createBtn.disabled = false;
          }
        });
      },
    });
  }

  init();
})();
