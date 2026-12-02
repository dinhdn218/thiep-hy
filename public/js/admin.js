// Trang quản trị cho chủ website
(function () {
  'use strict';
  const { api, toast, esc, modal, confirmBox, formatTime, copy } = App;
  const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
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
      ({ overview: loadStats, users: () => loadUsers(), invitations: () => loadInvitations(), orders: () => loadOrders(), partners: loadPartners, backups: loadBackups })[tab]();
    }
  }
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));

  // ------------------------------------------------------------ tổng quan
  async function loadStats() {
    try {
      const s = await api('/api/admin/stats');
      $('cUsers').textContent = num(s.users);
      $('cInv').textContent = num(s.invitations);
      $('cOrders').textContent = num(s.pendingOrders);
      $('cOrders').title = 'Đơn chuyển khoản chờ xác nhận';
      const k = (label, value, sub = '') => `<div class="kpi card"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
      $('kpis').innerHTML = [
        k('Người dùng', num(s.users), `+${num(s.newUsers7d)} trong 7 ngày${s.disabledUsers ? ` · ${num(s.disabledUsers)} bị khoá` : ''}`),
        k('Thiệp cưới', num(s.invitations), `+${num(s.newInvitations7d)} trong 7 ngày`),
        k('Đang xuất bản', num(s.published), s.blocked ? `${num(s.blocked)} thiệp bị khoá` : 'Không có thiệp bị khoá'),
        k('Lượt xem thiệp', num(s.views)),
        k('Phản hồi RSVP / Lời chúc', `${num(s.rsvps)} / ${num(s.wishes)}`),
        k('Dung lượng tệp', bytes(s.storageBytes), `${num(s.files)} tệp`),
        k('Doanh thu', vnd(s.revenue), `${vnd(s.revenue30d)} trong 30 ngày · ${num(s.paidOrders)} đơn`),
        k('Thiệp gói Cao cấp', num(s.premium), [s.pendingOrders ? `${num(s.pendingOrders)} đơn chuyển khoản chờ xác nhận` : '', s.commissionOwed ? `Hoa hồng chưa trả: ${vnd(s.commissionOwed)}` : ''].filter(Boolean).join(' · ')),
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
        item(!!sys.payment, 'Thanh toán gói Cao cấp', sys.payment === 'payos'
          ? `PayOS – tự xác nhận khi tiền về · giá ${vnd(sys.premiumPrice)}`
          : sys.payment === 'bank'
            ? `Chuyển khoản VietQR – xác nhận thủ công ở tab Đơn hàng · giá ${vnd(sys.premiumPrice)}`
            : 'Chưa bật. Đặt PAYOS_CLIENT_ID / PAYOS_API_KEY / PAYOS_CHECKSUM_KEY, hoặc PAY_BANK_BIN / PAY_BANK_ACCOUNT trong .env.'),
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
  const planTag = (i) => (i.plan === 'premium' ? ' <span class="pill gold">★ Cao cấp</span>' : '');

  function renderInvitations() {
    const body = $('invRows');
    if (!invs.length) { body.innerHTML = '<tr><td colspan="6" class="empty-sm">Không có thiệp nào.</td></tr>'; return; }
    body.innerHTML = invs.map((i) => `
      <tr class="${i.blocked ? 'dim' : ''}">
        <td><a href="/thiep/${esc(i.slug)}" target="_blank" rel="noopener"><b>${esc(i.title)}</b></a><span class="cell-sub">/thiep/${esc(i.slug)}${i.date ? ` · cưới ${esc(i.date.slice(0, 10).split('-').reverse().join('/'))}` : ''}</span></td>
        <td>${esc(i.owner_email)}</td>
        <td>${status(i)}${planTag(i)}</td>
        <td>${num(i.views)} / ${num(i.rsvp_count)} / ${num(i.wish_count)}</td>
        <td>${day(i.updated_at)}</td>
        <td class="acts">
          <button class="btn btn-ghost btn-sm" data-act="plan" data-id="${i.id}">${i.plan === 'premium' ? 'Thu hồi Cao cấp' : 'Tặng Cao cấp'}</button>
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
      if (btn.dataset.act === 'plan') {
        const toPremium = i.plan !== 'premium';
        if (!(await confirmBox(toPremium ? 'Tặng gói Cao cấp?' : 'Thu hồi gói Cao cấp?',
          toPremium ? `Thiệp “${i.title}” sẽ được mở khoá toàn bộ tính năng Cao cấp mà không cần thanh toán (không tạo đơn hàng).`
            : `Khách mời của thiệp “${i.title}” sẽ thấy bản gói Miễn phí. Chỉ nên làm khi hoàn tiền hoặc tặng nhầm.`,
          { okText: toPremium ? 'Tặng gói' : 'Thu hồi', danger: !toPremium }))) return;
        await api(`/api/admin/invitations/${i.id}`, { method: 'PATCH', body: { plan: toPremium ? 'premium' : 'free' } });
        i.plan = toPremium ? 'premium' : 'free';
        toast(toPremium ? 'Đã tặng gói Cao cấp' : 'Đã chuyển về gói Miễn phí', 'ok');
      } else if (btn.dataset.act === 'block') {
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

  // ------------------------------------------------------------ đơn hàng
  let orders = [];
  const ORDER_STATUS = {
    pending: '<span class="pill warn">Chờ thanh toán</span>',
    paid: '<span class="pill yes">Đã thanh toán</span>',
    cancelled: '<span class="pill muted">Đã huỷ</span>',
    expired: '<span class="pill muted">Hết hạn</span>',
  };
  const PROVIDER = { payos: 'PayOS', bank: 'Chuyển khoản', free: 'Miễn phí (giảm 100%)' };

  async function loadOrders(append = false) {
    const offset = append ? orders.length : 0;
    try {
      const qs = `q=${encodeURIComponent($('ordSearch').value.trim())}&status=${$('ordStatus').value}&offset=${offset}`;
      const r = await api(`/api/admin/orders?${qs}`);
      orders = append ? orders.concat(r.orders) : r.orders;
      renderOrders();
      $('ordMore').hidden = !r.hasMore;
    } catch (e) { toast(e.message, 'error'); }
  }

  function renderOrders() {
    const body = $('ordRows');
    if (!orders.length) { body.innerHTML = '<tr><td colspan="7" class="empty-sm">Chưa có đơn hàng nào.</td></tr>'; return; }
    body.innerHTML = orders.map((o) => `
      <tr class="${o.status === 'cancelled' || o.status === 'expired' ? 'dim' : ''}">
        <td><b>#${o.code}</b><span class="cell-sub">Nội dung CK: <code>${esc(o.memo)}</code></span><span class="cell-sub">${esc(PROVIDER[o.provider] || o.provider)}</span></td>
        <td>${esc(o.userEmail || '(đã xoá)')}<span class="cell-sub">${o.slug ? `<a href="/thiep/${esc(o.slug)}" target="_blank" rel="noopener">${esc(o.title)}</a>` : esc(o.title)}</span></td>
        <td><b>${vnd(o.amount)}</b>${o.discount ? `<span class="cell-sub">giá ${vnd(o.listPrice)}, giảm ${vnd(o.discount)}</span>` : ''}</td>
        <td>${o.partner ? `${esc(o.partner)}<span class="cell-sub">hoa hồng ${vnd(o.commission)}</span>` : '—'}</td>
        <td>${ORDER_STATUS[o.status] || esc(o.status)}${o.ref ? `<span class="cell-sub" title="Mã giao dịch">${esc(o.ref)}</span>` : ''}${o.note ? `<span class="cell-sub">${esc(o.note)}</span>` : ''}</td>
        <td>${formatTime(o.createdAt)}${o.paidAt ? `<span class="cell-sub">trả lúc ${formatTime(o.paidAt)}</span>` : ''}</td>
        <td class="acts">${o.status === 'pending' ? `
          <button class="btn btn-primary btn-sm" data-act="paid" data-id="${o.id}">Đã nhận tiền</button>
          <button class="btn btn-ghost btn-sm" data-act="cancel" data-id="${o.id}">Huỷ</button>`
          : o.status !== 'paid' ? `<button class="btn btn-ghost btn-sm" data-act="paid" data-id="${o.id}" title="Khách đã chuyển tiền sau khi đơn hết hạn / bị huỷ">Xác nhận đã trả</button>` : ''}</td>
      </tr>`).join('');
  }

  function askPaid(o) {
    return new Promise((resolve) => {
      let done = false;
      modal(`
        <h2>Xác nhận đã nhận tiền</h2>
        <p style="color:var(--muted);margin-top:-6px">Đơn <b>#${o.code}</b> · <b>${vnd(o.amount)}</b> · nội dung <code>${esc(o.memo)}</code> · ${esc(o.userEmail)}.
          Thiệp “${esc(o.title)}” sẽ được nâng cấp ngay và khách nhận email biên nhận.</p>
        <label class="field"><span>Mã giao dịch ngân hàng (không bắt buộc)</span><input maxlength="80" placeholder="Ví dụ: FT24123456789"></label>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-close>Huỷ</button>
          <button class="btn btn-primary" data-ok>Xác nhận đã nhận ${vnd(o.amount)}</button>
        </div>`, {
        onMount(el, close) {
          const input = el.querySelector('input');
          input.focus();
          el.querySelector('[data-ok]').addEventListener('click', () => { done = true; resolve(input.value.trim()); close(); });
        },
        onClose() { if (!done) resolve(null); },
      });
    });
  }

  $('ordRows').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const o = orders.find((x) => String(x.id) === btn.dataset.id);
    if (!o) return;
    try {
      if (btn.dataset.act === 'paid') {
        const ref = await askPaid(o);
        if (ref === null) return;
        await api(`/api/admin/orders/${o.id}/paid`, { method: 'POST', body: { ref } });
        toast(`Đã xác nhận đơn #${o.code} – thiệp đã được nâng cấp`, 'ok');
      } else if (btn.dataset.act === 'cancel') {
        if (!(await confirmBox(`Huỷ đơn #${o.code}?`, 'Chỉ huỷ khi chắc chắn khách không chuyển tiền. Khách có thể tạo đơn mới bất cứ lúc nào.', { okText: 'Huỷ đơn', danger: true }))) return;
        await api(`/api/admin/orders/${o.id}/cancel`, { method: 'POST', body: {} });
        toast('Đã huỷ đơn');
      }
      loaded.overview = false;
      loaded.invitations = false;
      loaded.partners = false;
      loadOrders();
      loadStats();
    } catch (err) { toast(err.message, 'error'); }
  });
  $('ordSearch').addEventListener('input', debounce(() => loadOrders()));
  $('ordStatus').addEventListener('change', () => loadOrders());
  $('ordMore').querySelector('button').addEventListener('click', () => loadOrders(true));

  // ------------------------------------------------------------ đối tác giới thiệu
  let partners = [];
  async function loadPartners() {
    try {
      ({ partners } = await api('/api/admin/partners'));
      renderPartners();
    } catch (e) { toast(e.message, 'error'); }
  }

  const refLink = (p) => `${location.origin}/?ref=${p.code}`;
  const reportLink = (p) => `${location.origin}/doi-tac/${p.token}`;

  function renderPartners() {
    const body = $('partnerRows');
    if (!partners.length) { body.innerHTML = '<tr><td colspan="6" class="empty-sm">Chưa có đối tác nào.</td></tr>'; return; }
    body.innerHTML = partners.map((p) => `
      <tr class="${p.active ? '' : 'dim'}">
        <td><b>${esc(p.name)}</b>${p.active ? '' : ' <span class="pill muted">Tạm dừng</span>'}<span class="cell-sub">${esc(p.contact || '')}</span></td>
        <td><code>${esc(p.code)}</code><span class="cell-sub">Khách giảm ${p.discountPct}% · hoa hồng ${p.commissionPct}%</span>
          <span class="link-row"><button class="btn btn-text btn-sm" data-act="copyRef" data-id="${p.id}">Sao chép link giới thiệu</button><button class="btn btn-text btn-sm" data-act="copyReport" data-id="${p.id}">Link báo cáo</button></span></td>
        <td>${num(p.users)}</td>
        <td>${num(p.orders)}<span class="cell-sub">${vnd(p.revenue)}</span></td>
        <td>${vnd(p.commission)}<span class="cell-sub">đã trả ${vnd(p.paidOut)}${p.owed ? ` · <b style="color:var(--warn)">còn nợ ${vnd(p.owed)}</b>` : ''}</span></td>
        <td class="acts">
          ${p.owed ? `<button class="btn btn-primary btn-sm" data-act="payout" data-id="${p.id}">Ghi nhận đã trả</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-act="edit" data-id="${p.id}">Sửa</button>
        </td>
      </tr>`).join('');
  }

  function partnerModal(p) {
    modal(`
      <h2>${p ? 'Sửa đối tác' : 'Thêm đối tác'}</h2>
      <div class="grid2">
        <label class="field"><span>Tên đối tác *</span><input name="name" maxlength="80" value="${esc(p?.name || '')}" placeholder="Studio Ảnh Cưới Mai"></label>
        <label class="field"><span>Mã giới thiệu *</span><input name="code" maxlength="30" value="${esc(p?.code || '')}" placeholder="studio-mai" spellcheck="false"><small>Chữ thường không dấu, số, dấu gạch ngang. Link: ${esc(location.origin)}/?ref=<b>mã</b></small></label>
        <label class="field"><span>Giảm giá cho khách (%)</span><input name="discountPct" type="number" min="0" max="50" value="${p ? p.discountPct : 10}"></label>
        <label class="field"><span>Hoa hồng cho đối tác (%)</span><input name="commissionPct" type="number" min="0" max="90" value="${p ? p.commissionPct : 20}"><small>Tính trên số tiền khách thực trả</small></label>
      </div>
      <label class="field"><span>Liên hệ (chỉ quản trị viên thấy)</span><input name="contact" maxlength="200" value="${esc(p?.contact || '')}" placeholder="SĐT, email, số tài khoản nhận hoa hồng…"></label>
      ${p ? `<label class="check"><input type="checkbox" name="active"${p.active ? ' checked' : ''}> Đang hoạt động (bỏ chọn để link giới thiệu ngừng áp dụng ưu đãi)</label>` : ''}
      <p class="form-error" data-err></p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-ok>${p ? 'Lưu' : 'Thêm đối tác'}</button>
      </div>`, {
      onMount(el, close) {
        const v = (n) => el.querySelector(`[name="${n}"]`);
        v('code').addEventListener('input', (e) => {
          e.target.value = e.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
        });
        el.querySelector('[data-ok]').addEventListener('click', async () => {
          const body = {
            name: v('name').value.trim(),
            code: v('code').value.trim().replace(/^-+|-+$/g, ''),
            contact: v('contact').value.trim(),
            discountPct: Number(v('discountPct').value),
            commissionPct: Number(v('commissionPct').value),
          };
          if (p) body.active = v('active').checked;
          try {
            await api(p ? `/api/admin/partners/${p.id}` : '/api/admin/partners', { method: p ? 'PATCH' : 'POST', body });
            close();
            toast(p ? 'Đã lưu đối tác' : 'Đã thêm đối tác', 'ok');
            loadPartners();
          } catch (e) { el.querySelector('[data-err]').textContent = e.message; }
        });
      },
    });
  }

  function payoutModal(p) {
    modal(`
      <h2>Ghi nhận đã trả hoa hồng</h2>
      <p style="color:var(--muted);margin-top:-6px">${esc(p.name)} đang được nợ <b>${vnd(p.owed)}</b>. Nhập số tiền bạn đã chuyển cho đối tác.</p>
      <label class="field"><span>Số tiền đã trả (đồng)</span><input type="number" min="1" step="1000" value="${p.owed}"></label>
      <p class="form-error" data-err></p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-ok>Ghi nhận</button>
      </div>`, {
      onMount(el, close) {
        el.querySelector('[data-ok]').addEventListener('click', async () => {
          try {
            await api(`/api/admin/partners/${p.id}/payout`, { method: 'POST', body: { amount: Number(el.querySelector('input').value) } });
            close();
            toast('Đã ghi nhận', 'ok');
            loaded.overview = false;
            loadPartners();
          } catch (e) { el.querySelector('[data-err]').textContent = e.message; }
        });
      },
    });
  }

  $('partnerAdd').addEventListener('click', () => partnerModal());
  $('partnerRows').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const p = partners.find((x) => String(x.id) === btn.dataset.id);
    if (!p) return;
    if (btn.dataset.act === 'edit') partnerModal(p);
    if (btn.dataset.act === 'payout') payoutModal(p);
    if (btn.dataset.act === 'copyRef') copy(refLink(p)).then(() => toast('Đã sao chép link giới thiệu', 'ok'));
    if (btn.dataset.act === 'copyReport') copy(reportLink(p)).then(() => toast('Đã sao chép link báo cáo – gửi riêng cho đối tác, ai có link đều xem được', 'ok'));
  });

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
    show(['users', 'invitations', 'orders', 'partners', 'backups'].includes(start) ? start : 'overview');
  })();
})();
