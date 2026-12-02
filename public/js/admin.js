// Trang quản trị cho chủ website
(function () {
  'use strict';
  const { api, toast, esc, modal, confirmBox, formatTime } = App;
  const $ = (id) => document.getElementById(id);
  const num = (n) => Number(n || 0).toLocaleString('vi-VN');

  function bytes(n) {
    n = Number(n || 0);
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
    return `${(n / 1073741824).toFixed(2)} GB`;
  }
  const day = (ts) => {
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  };
  const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // ------------------------------------------------------------ tab
  const loaded = {};
  function show(tab) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    history.replaceState(null, '', `#${tab}`);
    if (!loaded[tab]) {
      loaded[tab] = true;
      ({ overview: loadStats, users: () => loadUsers(), invitations: () => loadInvitations(), backups: loadBackups })[tab]();
    }
  }
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));

  // ------------------------------------------------------------ tổng quan
  async function loadStats() {
    try {
      const s = await api('/api/admin/stats');
      $('cUsers').textContent = num(s.users);
      $('cInv').textContent = num(s.invitations);
      const k = (label, value, sub = '') => `<div class="kpi card"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
      $('kpis').innerHTML = [
        k('Người dùng', num(s.users), `+${num(s.newUsers7d)} trong 7 ngày${s.disabledUsers ? ` · ${num(s.disabledUsers)} bị khoá` : ''}`),
        k('Thiệp cưới', num(s.invitations), `+${num(s.newInvitations7d)} trong 7 ngày`),
        k('Đang xuất bản', num(s.published), s.blocked ? `${num(s.blocked)} thiệp bị khoá` : 'Không có thiệp bị khoá'),
        k('Lượt xem thiệp', num(s.views)),
        k('Phản hồi RSVP / Lời chúc', `${num(s.rsvps)} / ${num(s.wishes)}`),
        k('Dung lượng tệp', bytes(s.storageBytes), `${num(s.files)} tệp`),
      ].join('');

      const sys = s.system;
      const item = (ok, title, detail) => `<div class="sys-item card${ok ? '' : ' off'}"><i class="dot"></i><div><b>${title}</b><span>${detail}</span></div></div>`;
      const lb = sys.lastBackup;
      $('sys').innerHTML = [
        item(sys.storage.driver === 's3', 'Lưu ảnh trên cloud',
          sys.storage.driver === 's3' ? `Đang dùng bucket “${esc(sys.storage.bucket)}”` : 'Đang lưu trên ổ đĩa máy chủ. Đặt STORAGE_DRIVER=s3 và các biến S3_* để chuyển lên cloud.'),
        item(sys.mail, 'Gửi email', sys.mail ? 'SMTP đã cấu hình' : 'Chưa cấu hình SMTP – email quên mật khẩu chỉ in ra cửa sổ server.'),
        item(sys.captcha, 'Captcha chống spam', sys.captcha ? 'Cloudflare Turnstile đang bật' : 'Chưa bật Turnstile (vẫn có bẫy chống bot và giới hạn tần suất).'),
        item(!!sys.baseUrl || !sys.production, 'Địa chỉ website (BASE_URL)', sys.baseUrl ? esc(sys.baseUrl) : (sys.production ? 'Chưa đặt – link trong email sẽ không gửi được.' : 'Chưa đặt (chấp nhận được khi chạy thử trên máy).')),
        item(sys.backup.intervalHours > 0 && !sys.backup.lastError, 'Sao lưu tự động',
          (sys.backup.intervalHours > 0 ? `Mỗi ${sys.backup.intervalHours} giờ, giữ ${sys.backup.keep} bản${sys.backup.cloud ? ', có bản trên cloud' : ''}` : 'Đang tắt (BACKUP_INTERVAL_HOURS=0)')
          + (lb ? ` · Gần nhất: ${formatTime(lb.createdAt)}` : ' · Chưa có bản nào')
          + (sys.backup.lastError ? ` · Lỗi: ${esc(sys.backup.lastError)}` : '')),
        item(sys.production, 'Chế độ chạy', sys.production ? 'Production' : 'Đang chạy thử (NODE_ENV chưa phải production)'),
      ].join('');
    } catch (e) {
      $('kpis').innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }

  // ------------------------------------------------------------ người dùng
  let users = [];
  async function loadUsers(append = false) {
    const offset = append ? users.length : 0;
    try {
      const r = await api(`/api/admin/users?q=${encodeURIComponent($('userSearch').value.trim())}&offset=${offset}`);
      users = append ? users.concat(r.users) : r.users;
      renderUsers();
      $('userMore').hidden = users.length >= r.total;
    } catch (e) { toast(e.message, 'error'); }
  }

  function renderUsers() {
    const body = $('userRows');
    if (!users.length) { body.innerHTML = '<tr><td colspan="6" class="empty-sm">Không có người dùng nào.</td></tr>'; return; }
    body.innerHTML = users.map((u) => `
      <tr class="${u.disabled ? 'dim' : ''}">
        <td><b>${esc(u.name)}</b>${u.me ? ' <span class="pill info">Bạn</span>' : ''}<span class="cell-sub">${esc(u.email)}</span></td>
        <td>${u.role === 'admin' ? '<span class="pill info">Quản trị</span>' : 'Người dùng'}${u.disabled ? ' <span class="pill no">Bị khoá</span>' : ''}</td>
        <td>${num(u.invitations)}</td>
        <td>${bytes(u.storage)}</td>
        <td>${day(u.created_at)}</td>
        <td class="acts">${u.me ? '' : `
          <button class="btn btn-ghost btn-sm" data-act="lock" data-id="${u.id}">${u.disabled ? 'Mở khoá' : 'Khoá'}</button>
          <button class="btn btn-ghost btn-sm" data-act="role" data-id="${u.id}">${u.role === 'admin' ? 'Bỏ quyền QT' : 'Cấp quyền QT'}</button>
          <button class="btn btn-danger btn-sm" data-act="del" data-id="${u.id}">Xoá</button>`}
        </td>
      </tr>`).join('');
  }

  $('userRows').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const u = users.find((x) => String(x.id) === btn.dataset.id);
    if (!u) return;
    const who = `${u.name} (${u.email})`;
    try {
      if (btn.dataset.act === 'lock') {
        if (!u.disabled && !(await confirmBox('Khoá tài khoản?', `${who} sẽ bị đăng xuất, không đăng nhập được và mọi thiệp của họ sẽ tạm ngừng hiển thị với khách mời.`, { okText: 'Khoá tài khoản', danger: true }))) return;
        await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { disabled: !u.disabled } });
        u.disabled = !u.disabled;
        toast(u.disabled ? 'Đã khoá tài khoản' : 'Đã mở khoá tài khoản', 'ok');
      } else if (btn.dataset.act === 'role') {
        const toAdmin = u.role !== 'admin';
        if (!(await confirmBox(toAdmin ? 'Cấp quyền quản trị?' : 'Bỏ quyền quản trị?',
          toAdmin ? `${who} sẽ xem và quản lý được toàn bộ người dùng, thiệp và sao lưu.` : `${who} sẽ không vào được trang quản trị nữa.`,
          { okText: toAdmin ? 'Cấp quyền' : 'Bỏ quyền', danger: toAdmin }))) return;
        await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { role: toAdmin ? 'admin' : 'user' } });
        u.role = toAdmin ? 'admin' : 'user';
        toast('Đã cập nhật quyền', 'ok');
      } else if (btn.dataset.act === 'del') {
        if (!(await confirmBox('Xoá vĩnh viễn người dùng?', `Tài khoản ${who}, ${u.invitations} thiệp, ảnh đã tải lên, danh sách khách và lời chúc của họ sẽ bị xoá vĩnh viễn, không thể khôi phục (trừ khi dùng bản sao lưu).`, { okText: 'Xoá vĩnh viễn', danger: true }))) return;
        await api(`/api/admin/users/${u.id}`, { method: 'DELETE' });
        users = users.filter((x) => x !== u);
        toast('Đã xoá người dùng');
        loaded.overview = false;
      }
      renderUsers();
    } catch (err) { toast(err.message, 'error'); }
  });
  $('userSearch').addEventListener('input', debounce(() => loadUsers()));
  $('userMore').querySelector('button').addEventListener('click', () => loadUsers(true));

  // ------------------------------------------------------------ thiệp cưới
  let invs = [];
  async function loadInvitations(append = false) {
    const offset = append ? invs.length : 0;
    try {
      const qs = `q=${encodeURIComponent($('invSearch').value.trim())}&status=${$('invStatus').value}&offset=${offset}`;
      const r = await api(`/api/admin/invitations?${qs}`);
      invs = append ? invs.concat(r.invitations) : r.invitations;
      renderInvitations();
      $('invMore').hidden = !r.hasMore;
    } catch (e) { toast(e.message, 'error'); }
  }

  function status(i) {
    if (i.blocked) return `<span class="pill no">Bị khoá</span>${i.blocked_reason ? `<span class="cell-sub">${esc(i.blocked_reason)}</span>` : ''}`;
    if (i.owner_disabled) return '<span class="pill warn">Chủ thiệp bị khoá</span>';
    return i.published ? '<span class="pill yes">Đang xuất bản</span>' : '<span class="pill warn">Bản nháp</span>';
  }

  function renderInvitations() {
    const body = $('invRows');
    if (!invs.length) { body.innerHTML = '<tr><td colspan="6" class="empty-sm">Không có thiệp nào.</td></tr>'; return; }
    body.innerHTML = invs.map((i) => `
      <tr class="${i.blocked ? 'dim' : ''}">
        <td><a href="/thiep/${esc(i.slug)}" target="_blank" rel="noopener"><b>${esc(i.title)}</b></a><span class="cell-sub">/thiep/${esc(i.slug)}${i.date ? ` · cưới ${esc(i.date.slice(0, 10).split('-').reverse().join('/'))}` : ''}</span></td>
        <td>${esc(i.owner_email)}</td>
        <td>${status(i)}</td>
        <td>${num(i.views)} / ${num(i.rsvp_count)} / ${num(i.wish_count)}</td>
        <td>${day(i.updated_at)}</td>
        <td class="acts">
          <button class="btn btn-ghost btn-sm" data-act="block" data-id="${i.id}">${i.blocked ? 'Mở khoá' : 'Khoá'}</button>
          <button class="btn btn-danger btn-sm" data-act="del" data-id="${i.id}">Xoá</button>
        </td>
      </tr>`).join('');
  }

  function askReason(inv) {
    return new Promise((resolve) => {
      let done = false;
      modal(`
        <h2>Khoá thiệp “${esc(inv.title)}”</h2>
        <p style="color:var(--muted);margin-top:-6px">Khách mời sẽ không mở được thiệp. Chủ thiệp vẫn đăng nhập và chỉnh sửa được, và sẽ thấy lý do bên dưới.</p>
        <label class="field"><span>Lý do (chủ thiệp sẽ thấy)</span><textarea maxlength="300" rows="3" placeholder="Ví dụ: Nội dung vi phạm điều khoản sử dụng (mục 4)."></textarea></label>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-close>Huỷ</button>
          <button class="btn btn-primary" data-ok style="background:var(--danger)">Khoá thiệp</button>
        </div>`, {
        onMount(el, close) {
          const ta = el.querySelector('textarea');
          ta.focus();
          el.querySelector('[data-ok]').addEventListener('click', () => { done = true; resolve(ta.value.trim()); close(); });
        },
        onClose() { if (!done) resolve(null); },
      });
    });
  }

  $('invRows').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const i = invs.find((x) => String(x.id) === btn.dataset.id);
    if (!i) return;
    try {
      if (btn.dataset.act === 'block') {
        if (i.blocked) {
          await api(`/api/admin/invitations/${i.id}`, { method: 'PATCH', body: { blocked: false } });
          Object.assign(i, { blocked: false, blocked_reason: '' });
          toast('Đã mở khoá thiệp', 'ok');
        } else {
          const reason = await askReason(i);
          if (reason === null) return;
          await api(`/api/admin/invitations/${i.id}`, { method: 'PATCH', body: { blocked: true, reason } });
          Object.assign(i, { blocked: true, blocked_reason: reason });
          toast('Đã khoá thiệp', 'ok');
        }
      } else if (btn.dataset.act === 'del') {
        if (!(await confirmBox('Xoá vĩnh viễn thiệp?', `Thiệp “${i.title}” của ${i.owner_email}, kèm danh sách khách, lời chúc và ảnh sẽ bị xoá vĩnh viễn.`, { okText: 'Xoá vĩnh viễn', danger: true }))) return;
        await api(`/api/admin/invitations/${i.id}`, { method: 'DELETE' });
        invs = invs.filter((x) => x !== i);
        toast('Đã xoá thiệp');
      }
      loaded.overview = false;
      renderInvitations();
    } catch (err) { toast(err.message, 'error'); }
  });
  $('invSearch').addEventListener('input', debounce(() => loadInvitations()));
  $('invStatus').addEventListener('change', () => loadInvitations());
  $('invMore').querySelector('button').addEventListener('click', () => loadInvitations(true));

  // ------------------------------------------------------------ sao lưu
  async function loadBackups() {
    try {
      const { backups, status: st } = await api('/api/admin/backups');
      $('backupInfo').textContent = st.intervalHours > 0
        ? `Tự động sao lưu mỗi ${st.intervalHours} giờ, giữ ${st.keep} bản gần nhất${st.cloud ? ' (mỗi bản đồng thời được tải lên cloud)' : ''}.`
        : 'Sao lưu tự động đang tắt.';
      $('backupRows').innerHTML = backups.length
        ? backups.map((b) => `<tr><td><code>${esc(b.name)}</code></td><td>${bytes(b.size)}</td><td>${formatTime(b.createdAt)}</td></tr>`).join('')
        : '<tr><td colspan="3" class="empty-sm">Chưa có bản sao lưu nào.</td></tr>';
    } catch (e) { toast(e.message, 'error'); }
  }
  $('backupNow').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const { backup } = await api('/api/admin/backups', { method: 'POST' });
      toast(`Đã sao lưu ${backup.name}${backup.cloud ? ' và tải lên cloud' : ''}`, 'ok');
      loaded.overview = false;
      loadBackups();
    } catch (err) { toast(err.message, 'error'); }
    btn.disabled = false;
  });

  // ------------------------------------------------------------ khởi động
  (async function init() {
    const user = await App.me();
    if (!user) { location.href = '/login?next=/admin'; return; }
    $('userName').textContent = user.name;
    $('logout').addEventListener('click', App.logout);
    const start = location.hash.slice(1);
    loadStats();
    loaded.overview = true;
    show(['users', 'invitations', 'backups'].includes(start) ? start : 'overview');
  })();
})();
