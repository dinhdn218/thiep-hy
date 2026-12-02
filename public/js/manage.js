// Quản lý khách mời: danh sách xác nhận tham dự, lời chúc, tạo link mời theo tên
(function () {
  'use strict';
  const { api, toast, esc, modal, confirmBox, copy, formatDate, formatTime } = App;
  const id = location.pathname.split('/').pop();
  const $ = (s) => document.getElementById(s);
  let inv = null;
  let rsvps = [];
  let wishes = [];

  const sideName = (s) => (s === 'groom' ? 'Nhà trai' : s === 'bride' ? 'Nhà gái' : '—');

  async function init() {
    try {
      const [i, r, w] = await Promise.all([
        api(`/api/invitations/${id}`),
        api(`/api/invitations/${id}/rsvps`),
        api(`/api/invitations/${id}/wishes`),
      ]);
      inv = i;
      rsvps = r.rsvps;
      wishes = w.wishes;
    } catch (e) {
      $('title').textContent = e.message;
      return;
    }
    const d = inv.data || {};
    const g = d.groom?.name || 'Chú rể';
    const b = d.bride?.name || 'Cô dâu';
    const title = d.order === 'bride' ? `${b} & ${g}` : `${g} & ${b}`;
    $('title').textContent = title;
    document.title = `Khách mời · ${title}`;
    $('subtitle').textContent = `Ngày cưới ${formatDate(d.weddingDate)} · ${inv.blocked ? 'Bị quản trị viên khoá' : inv.published ? 'Đã xuất bản' : 'Bản nháp'}`;
    $('editLink').href = `/editor/${id}`;
    $('viewLink').href = `/thiep/${inv.slug}`;
    $('kViews').textContent = inv.views;
    $('draftWarn').hidden = inv.published && !inv.blocked;
    if (inv.blocked) $('draftWarn').textContent = 'Thiệp đang bị quản trị viên khoá – khách mời không mở được link.';

    renderKpis();
    renderRsvps();
    renderWishes();
    initGuests(title).then(() => { guestsReady = true; if (location.hash === '#seating') showSeating(); })
      .catch((e) => toast(e.message, 'error'));
    loadAlbum();
    bindAlbum();
    bindTabs();
    $('search').addEventListener('input', renderRsvps);
    $('filter').addEventListener('change', renderRsvps);
    $('exportBtn').addEventListener('click', exportCsv);
  }

  function bindTabs() {
    const show = (tab) => {
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
      if (tab === 'seating' && guestsReady) showSeating();
      if (tab === 'album') loadAlbum();
    };
    document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      show(b.dataset.tab);
      history.replaceState(null, '', `#${b.dataset.tab}`);
    }));
    const hash = location.hash.slice(1);
    if (['rsvp', 'wishes', 'guests', 'seating', 'album'].includes(hash)) show(hash);
    if (hash === 'links') show('guests'); // link cũ
  }

  function renderKpis() {
    const yes = rsvps.filter((r) => r.attending);
    const people = (list) => list.reduce((s, r) => s + r.guests, 0);
    $('kResp').textContent = rsvps.length;
    $('kGuests').textContent = people(yes);
    $('kSides').textContent = `${people(yes.filter((r) => r.side === 'groom'))} / ${people(yes.filter((r) => r.side === 'bride'))}`;
    $('cRsvp').textContent = rsvps.length;
    $('cWish').textContent = wishes.length;
  }

  function filtered() {
    const q = $('search').value.trim().toLowerCase();
    const f = $('filter').value;
    return rsvps.filter((r) => {
      if (f === 'yes' && !r.attending) return false;
      if (f === 'no' && r.attending) return false;
      if ((f === 'groom' || f === 'bride') && r.side !== f) return false;
      return !q || r.name.toLowerCase().includes(q) || r.phone.includes(q);
    });
  }

  function renderRsvps() {
    const list = filtered();
    if (!rsvps.length) {
      $('rsvpTable').innerHTML = '<div class="empty-sm">Chưa có ai xác nhận tham dự. Hãy gửi link thiệp cho khách mời nhé!</div>';
      return;
    }
    $('rsvpTable').innerHTML = `<table class="tbl">
      <thead><tr><th>Khách mời</th><th>Tham dự</th><th>Số người</th><th>Khách của</th><th>Ghi chú</th><th>Thời gian</th><th></th></tr></thead>
      <tbody>${list.map((r) => `<tr>
        <td><b>${esc(r.name)}</b>${r.phone ? `<br><span class="hint" style="margin:0">${esc(r.phone)}</span>` : ''}</td>
        <td><span class="pill ${r.attending ? 'yes' : 'no'}">${r.attending ? 'Sẽ đến' : 'Không đến'}</span></td>
        <td>${r.attending ? r.guests : '—'}</td>
        <td>${sideName(r.side)}</td>
        <td class="note">${esc(r.note) || '—'}</td>
        <td class="hint" style="margin:0;white-space:nowrap">${formatTime(r.created_at)}</td>
        <td><button class="icon-btn del" data-del-rsvp="${r.id}" aria-label="Xoá phản hồi">✕</button></td>
      </tr>`).join('') || '<tr><td colspan="7" class="empty-sm">Không có kết quả phù hợp.</td></tr>'}</tbody>
    </table>`;
    $('rsvpTable').querySelectorAll('[data-del-rsvp]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!(await confirmBox('Xoá phản hồi này?', 'Phản hồi sẽ bị xoá vĩnh viễn.', { okText: 'Xoá', danger: true }))) return;
      try {
        await api(`/api/invitations/${id}/rsvps/${btn.dataset.delRsvp}`, { method: 'DELETE' });
        rsvps = rsvps.filter((r) => String(r.id) !== btn.dataset.delRsvp);
        renderKpis();
        renderRsvps();
      } catch (e) { toast(e.message, 'error'); }
    }));
  }

  function exportCsv() {
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // chặn công thức khi mở bằng Excel
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = [['Tên', 'Số điện thoại', 'Tham dự', 'Số người', 'Khách của', 'Ghi chú', 'Thời gian']]
      .concat(filtered().map((r) => [r.name, r.phone, r.attending ? 'Có' : 'Không', r.attending ? r.guests : 0, sideName(r.side), r.note, formatTime(r.created_at)]));
    const csv = '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `khach-moi-${inv.slug}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function renderWishes() {
    const box = $('wishList');
    if (!wishes.length) { box.innerHTML = '<div class="empty-sm">Chưa có lời chúc nào.</div>'; return; }
    box.innerHTML = wishes.map((w) => `
      <div class="wish-row${w.hidden ? ' hidden-wish' : ''}">
        <div class="avatar">${esc(w.name.trim().charAt(0).toUpperCase())}</div>
        <div class="body"><b>${esc(w.name)}</b><time>${formatTime(w.created_at)}</time>${w.hidden ? ` <span class="pill no">${inv.data?.wishesModeration ? 'Chờ duyệt / đang ẩn' : 'Đã ẩn'}</span>` : ''}<p>${esc(w.message)}</p></div>
        <div class="acts">
          <button class="btn btn-ghost btn-sm" data-toggle="${w.id}">${w.hidden ? (inv.data?.wishesModeration ? 'Duyệt & hiện' : 'Hiện lại') : 'Ẩn'}</button>
          <button class="icon-btn del" data-del-wish="${w.id}" aria-label="Xoá lời chúc">✕</button>
        </div>
      </div>`).join('');
    box.querySelectorAll('[data-toggle]').forEach((btn) => btn.addEventListener('click', async () => {
      const w = wishes.find((x) => String(x.id) === btn.dataset.toggle);
      try {
        await api(`/api/invitations/${id}/wishes/${w.id}`, { method: 'PATCH', body: { hidden: !w.hidden } });
        w.hidden = w.hidden ? 0 : 1;
        renderWishes();
      } catch (e) { toast(e.message, 'error'); }
    }));
    box.querySelectorAll('[data-del-wish]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!(await confirmBox('Xoá lời chúc này?', 'Lời chúc sẽ bị xoá vĩnh viễn.', { okText: 'Xoá', danger: true }))) return;
      try {
        await api(`/api/invitations/${id}/wishes/${btn.dataset.delWish}`, { method: 'DELETE' });
        wishes = wishes.filter((w) => String(w.id) !== btn.dataset.delWish);
        renderKpis();
        renderWishes();
      } catch (e) { toast(e.message, 'error'); }
    }));
  }

  // ------------------------------------------------------------ xếp bàn
  let guestsReady = false;
  function showSeating() {
    Seating.show($('seatingPane'), {
      id,
      title,
      slug: inv.slug,
      guests: () => guests,
      rsvps: () => rsvps,
    });
  }

  // ------------------------------------------------------------ album ảnh khách gửi lên thiệp
  let album = null;
  async function loadAlbum() {
    try {
      album = await api(`/api/invitations/${id}/album`);
      renderAlbum();
    } catch (e) {
      $('albumBox').innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }

  function renderAlbum() {
    const { photos, limit } = album;
    const cfg = inv.data?.album || {};
    const waiting = photos.filter((p) => p.hidden).length;
    $('cAlbum').textContent = photos.length;
    const head = `<div class="toolbar">
      <p class="hint" style="margin:0;max-width:640px">${cfg.enabled
        ? `Khách đã gửi <b>${photos.length}</b> / ${limit.toLocaleString('vi-VN')} ảnh${cfg.moderation ? ` · ảnh mới cần bạn bấm "Hiện" mới xuất hiện trên thiệp${waiting ? ` (<b>${waiting}</b> ảnh đang chờ)` : ''}` : ''}.`
        : `Album khách đang tắt. Bật ở <a href="/editor/${id}">trình chỉnh sửa</a> → mục "Album ảnh của khách" để khách gửi ảnh chụp trong ngày cưới.`}</p>
      ${photos.length ? `<a class="btn btn-primary btn-sm" href="/api/invitations/${id}/album.zip" download>Tải tất cả ảnh (.zip)</a>` : ''}
    </div>`;
    $('albumBox').innerHTML = head + (photos.length
      ? `<div class="album-grid">${photos.map((p) => `
        <figure class="album-item${p.hidden ? ' is-hidden' : ''}" data-pid="${p.id}">
          <a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="Ảnh của ${esc(p.uploader || 'khách')}" loading="lazy"></a>
          ${p.hidden ? `<span class="pill no">${cfg.moderation ? 'Chờ duyệt' : 'Đang ẩn'}</span>` : ''}
          <figcaption><b>${esc(p.uploader || 'Khách')}</b><span>${formatTime(p.createdAt)}</span></figcaption>
          <div class="album-acts">
            <button class="btn btn-ghost btn-sm" type="button" data-album-toggle>${p.hidden ? (cfg.moderation ? 'Duyệt & hiện' : 'Hiện') : 'Ẩn'}</button>
            <button class="icon-btn del" type="button" data-album-del aria-label="Xoá ảnh">✕</button>
          </div>
        </figure>`).join('')}</div>`
      : `<div class="card empty-sm">Chưa có ảnh nào.${cfg.enabled ? ' Khi khách gửi ảnh từ thiệp, ảnh sẽ hiện ở đây.' : ''}</div>`);
  }

  function bindAlbum() {
    $('albumBox').addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      const fig = e.target.closest('[data-pid]');
      if (!btn || !fig || !album) return;
      const p = album.photos.find((x) => String(x.id) === fig.dataset.pid);
      if (!p) return;
      try {
        if (btn.hasAttribute('data-album-toggle')) {
          await api(`/api/invitations/${id}/album/${p.id}`, { method: 'PATCH', body: { hidden: !p.hidden } });
          p.hidden = !p.hidden;
        } else if (btn.hasAttribute('data-album-del')) {
          if (!(await confirmBox('Xoá ảnh này?', 'Ảnh sẽ bị xoá vĩnh viễn khỏi album.', { okText: 'Xoá ảnh', danger: true }))) return;
          await api(`/api/invitations/${id}/album/${p.id}`, { method: 'DELETE' });
          album.photos = album.photos.filter((x) => x !== p);
        }
        renderAlbum();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  // ------------------------------------------------------------ danh sách khách mời (mỗi khách một link riêng)
  let guests = [];
  let title = '';
  const tplKey = () => `msgtpl:${id}`;
  const guestUrl = (g) => `${location.origin}/thiep/${inv.slug}?k=${g.code}`;
  const template = () => localStorage.getItem(tplKey())
    || `Trân trọng kính mời {ten} đến dự lễ cưới của ${title}.\nThiệp mời: {link}`;
  const message = (g) => template().replaceAll('{ten}', g.name).replaceAll('{link}', guestUrl(g));

  function guestStatus(g) {
    if (g.rsvp) {
      return g.rsvp.attending
        ? `<span class="pill yes">Sẽ đến · ${g.rsvp.guests} người</span>`
        : '<span class="pill no">Không đến</span>';
    }
    if (g.openCount) {
      return `<span class="pill warn">Đã xem${g.openCount > 1 ? ` · ${g.openCount} lần` : ''}</span><span class="cell-sub">lần cuối ${formatTime(g.lastOpenedAt)}</span>`;
    }
    return '<span class="pill muted">Chưa mở</span>';
  }

  function guestFiltered() {
    const q = $('gSearch').value.trim().toLowerCase();
    const f = $('gFilter').value;
    const grp = $('gGroup').value;
    return guests.filter((g) => {
      if (grp && g.group !== grp) return false;
      if (f === 'unopened' && (g.openCount || g.rsvp)) return false;
      if (f === 'opened' && (!g.openCount || g.rsvp)) return false;
      if (f === 'pending' && g.rsvp) return false;
      if (f === 'yes' && !(g.rsvp && g.rsvp.attending)) return false;
      if (f === 'no' && !(g.rsvp && !g.rsvp.attending)) return false;
      if (f === 'groom' || f === 'bride') { if (g.side !== f) return false; }
      return !q || g.name.toLowerCase().includes(q) || g.group.toLowerCase().includes(q) || g.phone.includes(q);
    });
  }

  function renderGuests() {
    $('cGuests').textContent = guests.length;
    const opened = guests.filter((g) => g.openCount || g.rsvp).length;
    const replied = guests.filter((g) => g.rsvp).length;
    const coming = guests.reduce((s, g) => s + (g.rsvp && g.rsvp.attending ? g.rsvp.guests : 0), 0);
    const expected = guests.reduce((s, g) => s + g.expected, 0);
    $('guestStats').innerHTML = guests.length ? `
      <div><b>${guests.length}</b><span>khách (dự kiến ${expected} người)</span></div>
      <div><b>${opened}</b><span>đã mở thiệp</span></div>
      <div><b>${replied}</b><span>đã phản hồi</span></div>
      <div><b>${coming}</b><span>người sẽ đến</span></div>` : '';
    $('guestStats').hidden = !guests.length;

    const groups = [...new Set(guests.map((g) => g.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    const cur = $('gGroup').value;
    $('gGroup').innerHTML = '<option value="">Mọi nhóm</option>' + groups.map((g) => `<option${g === cur ? ' selected' : ''}>${esc(g)}</option>`).join('');
    $('gGroup').hidden = !groups.length;
    $('groupList').innerHTML = groups.map((g) => `<option value="${esc(g)}">`).join('');

    const list = guestFiltered();
    $('guestFoot').hidden = !guests.length;
    if (!guests.length) {
      $('guestTable').innerHTML = `<div class="empty-sm">
        <p style="margin:0 0 6px"><b>Chưa có khách nào trong danh sách.</b></p>
        <p style="margin:0 0 14px">Thêm khách để tạo link riêng cho từng người: bìa thiệp hiện tên khách, và bạn biết ai đã mở thiệp, ai chưa phản hồi để nhắc.</p>
        <button class="btn btn-primary btn-sm" data-act="add">+ Thêm khách</button>
        <button class="btn btn-ghost btn-sm" data-act="import">Nhập từ Excel</button></div>`;
      return;
    }
    $('guestTable').innerHTML = `<table class="tbl">
      <thead><tr><th>Khách mời</th><th>Khách của</th><th>Dự kiến</th><th>Tình trạng</th><th></th></tr></thead>
      <tbody>${list.map((g) => `<tr data-gid="${g.id}">
        <td><b>${esc(g.name)}</b>${g.lang === 'en' ? ' <span class="pill muted" title="Link riêng mở bản tiếng Anh">EN</span>' : ''}<span class="cell-sub">${[g.group, g.phone].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</span></td>
        <td>${sideName(g.side)}</td>
        <td>${g.expected} người</td>
        <td>${guestStatus(g)}</td>
        <td class="acts">
          <button class="btn btn-primary btn-sm" data-act="msg" title="Sao chép lời mời kèm link riêng để dán vào Zalo/Messenger">Sao chép lời mời</button>
          <button class="btn btn-ghost btn-sm" data-act="link">Link</button>
          <button class="btn btn-ghost btn-sm" data-act="qr">QR</button>
          <button class="btn btn-ghost btn-sm" data-act="edit">Sửa</button>
          <button class="icon-btn del" data-act="del" aria-label="Xoá khách">✕</button>
        </td>
      </tr>`).join('') || '<tr><td colspan="5" class="empty-sm">Không có khách phù hợp.</td></tr>'}</tbody>
    </table>`;
  }

  function guestForm(g = {}) {
    return `
      <label class="field"><span>Tên khách (hiện trên bìa thiệp) *</span><input name="name" maxlength="80" value="${esc(g.name || '')}" placeholder="Anh Minh &amp; Chị Lan"></label>
      <div class="grid2">
        <label class="field"><span>Nhóm</span><input name="group" maxlength="40" list="groupList" value="${esc(g.group || '')}" placeholder="Bạn đại học, Đồng nghiệp…"></label>
        <label class="field"><span>Khách của</span><select name="side">
          <option value="">—</option>
          <option value="groom"${g.side === 'groom' ? ' selected' : ''}>Nhà trai</option>
          <option value="bride"${g.side === 'bride' ? ' selected' : ''}>Nhà gái</option>
        </select></label>
        <label class="field"><span>Số người dự kiến</span><input name="expected" type="number" min="1" max="20" value="${g.expected || 1}"></label>
        <label class="field"><span>Số điện thoại</span><input name="phone" maxlength="20" inputmode="tel" value="${esc(g.phone || '')}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Ghi chú riêng</span><input name="note" maxlength="200" value="${esc(g.note || '')}" placeholder="Chỉ bạn thấy"></label>
        <label class="field"><span>Ngôn ngữ thiệp</span><select name="lang">
          <option value="">Tiếng Việt</option>
          <option value="en"${g.lang === 'en' ? ' selected' : ''}>English</option>
        </select>${inv.data?.bilingual ? '' : '<small>Cần bật "Song ngữ" trong trình chỉnh sửa</small>'}</label>
      </div>
      <p class="form-error" data-err></p>`;
  }
  const readForm = (el) => Object.fromEntries(['name', 'group', 'side', 'expected', 'phone', 'note', 'lang']
    .map((k) => [k, el.querySelector(`[name="${k}"]`).value.trim()]));

  function addGuestModal() {
    modal(`<h2>Thêm khách mời</h2>${guestForm()}
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Đóng</button>
        <button class="btn btn-ghost" data-more>Lưu &amp; thêm khách khác</button>
        <button class="btn btn-primary" data-save>Lưu</button>
      </div>`, {
      onMount(el, close) {
        const nameInput = el.querySelector('[name="name"]');
        nameInput.focus();
        const save = async (again) => {
          const body = readForm(el);
          const err = el.querySelector('[data-err]');
          if (!body.name) { err.textContent = 'Vui lòng nhập tên khách.'; return; }
          try {
            ({ guests } = await api(`/api/invitations/${id}/guests`, { method: 'POST', body }));
            renderGuests();
            toast(`Đã thêm ${body.name}`, 'ok');
            if (!again) { close(); return; }
            nameInput.value = '';
            el.querySelector('[name="phone"]').value = '';
            el.querySelector('[name="note"]').value = '';
            err.textContent = '';
            nameInput.focus();
          } catch (e) { err.textContent = e.message; }
        };
        el.querySelector('[data-save]').addEventListener('click', () => save(false));
        el.querySelector('[data-more]').addEventListener('click', () => save(true));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save(true); } });
      },
    });
  }

  function editGuestModal(g) {
    modal(`<h2>Sửa thông tin khách</h2>${guestForm(g)}
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-save>Lưu</button>
      </div>`, {
      onMount(el, close) {
        el.querySelector('[data-save]').addEventListener('click', async () => {
          const body = readForm(el);
          if (!body.name) { el.querySelector('[data-err]').textContent = 'Vui lòng nhập tên khách.'; return; }
          try {
            await api(`/api/invitations/${id}/guests/${g.id}`, { method: 'PATCH', body });
            Object.assign(g, body, { expected: Math.min(20, Math.max(1, parseInt(body.expected, 10) || 1)) });
            renderGuests();
            close();
          } catch (e) { el.querySelector('[data-err]').textContent = e.message; }
        });
      },
    });
  }

  function templateModal() {
    modal(`<h2>Mẫu tin nhắn mời</h2>
      <p style="color:var(--muted);margin-top:-6px">Dùng <b>{ten}</b> cho tên khách và <b>{link}</b> cho link riêng của khách. Mẫu được lưu trên trình duyệt này.</p>
      <label class="field"><textarea rows="6" maxlength="1000"></textarea></label>
      <div class="modal-actions">
        <button class="btn btn-text" data-reset>Khôi phục mặc định</button>
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-save>Lưu mẫu</button>
      </div>`, {
      onMount(el, close) {
        const ta = el.querySelector('textarea');
        ta.value = template();
        el.querySelector('[data-reset]').addEventListener('click', () => { localStorage.removeItem(tplKey()); close(); toast('Đã khôi phục mẫu mặc định'); });
        el.querySelector('[data-save]').addEventListener('click', () => {
          if (!ta.value.includes('{link}')) { toast('Mẫu cần có {link} để khách mở được thiệp.', 'error'); return; }
          localStorage.setItem(tplKey(), ta.value);
          close();
          toast('Đã lưu mẫu tin nhắn', 'ok');
        });
      },
    });
  }

  function exportGuestsCsv() {
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const status = (g) => (g.rsvp ? (g.rsvp.attending ? `Sẽ đến (${g.rsvp.guests} người)` : 'Không đến') : g.openCount ? 'Đã xem, chưa phản hồi' : 'Chưa mở');
    const rows = [['Tên', 'Nhóm', 'Khách của', 'Số người dự kiến', 'Số điện thoại', 'Ghi chú', 'Tình trạng', 'Số lần mở', 'Link riêng']]
      .concat(guestFiltered().map((g) => [g.name, g.group, sideName(g.side), g.expected, g.phone, g.note, status(g), g.openCount, guestUrl(g)]));
    App.saveBlob(new Blob(['\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `danh-sach-khach-${inv.slug}.csv`);
  }

  async function initGuests(coupleTitle) {
    title = coupleTitle;
    ({ guests } = await api(`/api/invitations/${id}/guests`));
    renderGuests();
    ['gSearch', 'gFilter', 'gGroup'].forEach((k) => $(k).addEventListener(k === 'gSearch' ? 'input' : 'change', renderGuests));
    $('gAdd').addEventListener('click', addGuestModal);
    $('gImport').addEventListener('click', () => importModal());
    $('gTpl').addEventListener('click', templateModal);
    $('gExport').addEventListener('click', exportGuestsCsv);
    $('gCopyLinks').addEventListener('click', () => {
      const list = guestFiltered();
      copy(list.map((g) => `${g.name}: ${guestUrl(g)}`).join('\n')).then(() => toast(`Đã sao chép link của ${list.length} khách`, 'ok'));
    });
    $('gDeleteAll').addEventListener('click', async () => {
      if (!(await confirmBox('Xoá toàn bộ danh sách khách?', `${guests.length} khách và link riêng của họ sẽ bị xoá; link đã gửi vẫn mở được thiệp nhưng không hiện tên khách nữa. Phản hồi tham dự đã nhận vẫn được giữ.`, { okText: 'Xoá toàn bộ', danger: true }))) return;
      try {
        ({ guests } = await api(`/api/invitations/${id}/guests/delete`, { method: 'POST', body: { all: true } }));
        renderGuests();
      } catch (e) { toast(e.message, 'error'); }
    });
    $('qrBtn').addEventListener('click', () => App.qrModal(`${location.origin}/thiep/${inv.slug}`, { caption: title, filename: `qr-${inv.slug}` }));

    $('guestTable').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      if (btn.dataset.act === 'add') return addGuestModal();
      if (btn.dataset.act === 'import') return importModal();
      const g = guests.find((x) => String(x.id) === btn.closest('tr')?.dataset.gid);
      if (!g) return;
      if (btn.dataset.act === 'msg') copy(message(g)).then(() => toast(`Đã sao chép lời mời cho ${g.name} – dán vào Zalo/Messenger để gửi`, 'ok'));
      if (btn.dataset.act === 'link') copy(guestUrl(g)).then(() => toast('Đã sao chép link riêng', 'ok'));
      if (btn.dataset.act === 'qr') App.qrModal(guestUrl(g), { title: `Mã QR mời ${g.name}`, caption: g.name, filename: `qr-${inv.slug}-${g.code}` });
      if (btn.dataset.act === 'edit') editGuestModal(g);
      if (btn.dataset.act === 'del') {
        if (!(await confirmBox(`Xoá ${g.name}?`, 'Khách sẽ bị xoá khỏi danh sách. Link đã gửi vẫn mở được thiệp nhưng không hiện tên nữa.', { okText: 'Xoá', danger: true }))) return;
        try {
          await api(`/api/invitations/${id}/guests/${g.id}`, { method: 'DELETE' });
          guests = guests.filter((x) => x !== g);
          renderGuests();
        } catch (err) { toast(err.message, 'error'); }
      }
    });

    // chuyển danh sách tên cũ (trước đây chỉ lưu trên trình duyệt) vào danh sách khách
    const legacyKey = `guests:${id}`;
    const legacy = (localStorage.getItem(legacyKey) || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (legacy.length) {
      // giữ nguyên trên trình duyệt cho tới khi người dùng chuyển vào hoặc bấm bỏ qua
      $('legacyBox').hidden = false;
      $('legacyBox').querySelector('b').textContent = legacy.length;
      $('legacyBox').querySelector('[data-migrate]').addEventListener('click', async () => {
        const have = new Set(guests.map((g) => g.name.trim().toLowerCase()));
        const fresh = [...new Set(legacy)].filter((name) => !have.has(name.toLowerCase()));
        try {
          if (fresh.length) ({ guests } = await api(`/api/invitations/${id}/guests`, { method: 'POST', body: { guests: fresh.slice(0, 1000).map((name) => ({ name: name.slice(0, 80) })) } }));
          localStorage.removeItem(legacyKey);
          $('legacyBox').hidden = true;
          renderGuests();
          toast(fresh.length ? `Đã chuyển ${fresh.length} khách vào danh sách` : 'Các tên này đã có trong danh sách', 'ok');
        } catch (e) { toast(e.message, 'error'); }
      });
      $('legacyBox').querySelector('[data-dismiss]').addEventListener('click', async () => {
        if (!(await confirmBox('Bỏ danh sách tên cũ?', `${legacy.length} tên đã nhập trước đây trên trình duyệt này sẽ bị xoá (không ảnh hưởng danh sách khách hiện tại).`, { okText: 'Bỏ danh sách cũ', danger: true }))) return;
        localStorage.removeItem(legacyKey);
        $('legacyBox').hidden = true;
      });
    }
  }

  // Nhập danh sách khách từ Excel / CSV / dán trực tiếp – tệp được đọc ngay trên trình duyệt
  function importModal() {
    const FIELD_NAMES = { name: 'Tên khách', group: 'Nhóm', side: 'Khách của', expected: 'Số người', phone: 'Số điện thoại', note: 'Ghi chú' };
    let parsed = null; // { guests, columns, hasHeader }
    modal(`<h2>Nhập danh sách khách</h2>
      <p style="color:var(--muted);margin-top:-6px">Chọn tệp Excel (.xlsx) hoặc CSV, hoặc chọn các ô trong Excel / Google Sheets rồi dán vào ô bên dưới.
        Dòng đầu nên là tiêu đề cột: <b>Tên khách</b>, Nhóm, Khách của (nhà trai/nhà gái), Số người, Số điện thoại, Ghi chú.
        <a href="#" data-template>Tải file mẫu</a></p>
      <label class="btn btn-ghost btn-sm" style="cursor:pointer">Chọn tệp…
        <input type="file" accept=".xlsx,.csv,.txt,.tsv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label>
      <span class="hint" data-file style="margin-left:8px"></span>
      <label class="field" style="margin-top:12px"><span>…hoặc dán vào đây</span>
        <textarea rows="5" placeholder="Tên khách&#9;Nhóm&#9;Khách của&#9;Số người&#10;Anh Minh &amp; Chị Lan&#9;Bạn đại học&#9;Nhà trai&#9;2"></textarea></label>
      <div data-preview></div>
      <label class="check" data-skip-wrap hidden><input type="checkbox" data-skip checked> Bỏ qua tên đã có trong danh sách</label>
      <p class="form-error" data-err></p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-save disabled>Nhập</button>
      </div>`, {
      onMount(el, close) {
        const err = el.querySelector('[data-err]');
        const ta = el.querySelector('textarea');
        const fileInput = el.querySelector('input[type="file"]');
        const saveBtn = el.querySelector('[data-save]');
        const skip = el.querySelector('[data-skip]');
        const existing = new Set(guests.map((g) => g.name.trim().toLowerCase()));

        const toAdd = () => {
          if (!parsed) return [];
          const seen = new Set();
          return parsed.guests.filter((g) => {
            const key = g.name.toLowerCase();
            if (skip.checked && (existing.has(key) || seen.has(key))) return false;
            seen.add(key);
            return true;
          });
        };

        const render = () => {
          const box = el.querySelector('[data-preview]');
          el.querySelector('[data-skip-wrap]').hidden = !parsed || !parsed.guests.length;
          if (!parsed) { box.innerHTML = ''; saveBtn.disabled = true; return; }
          if (!parsed.guests.length) {
            box.innerHTML = '<p class="hint">Không tìm thấy tên khách nào. Kiểm tra lại cột "Tên khách".</p>';
            saveBtn.disabled = true;
            return;
          }
          const list = toAdd();
          const dup = parsed.guests.length - list.length;
          const cols = Object.keys(FIELD_NAMES).filter((f) => parsed.columns[f] !== undefined);
          const room = 2000 - guests.length;
          box.innerHTML = `
            <p class="hint" style="margin:4px 0 8px">
              ${parsed.hasHeader ? `Đã nhận cột: <b>${cols.map((f) => FIELD_NAMES[f]).join(', ')}</b>.` : 'Không thấy dòng tiêu đề – mỗi dòng được hiểu là một tên khách (cột đầu tiên).'}
              Sẽ nhập <b>${list.length}</b> khách${dup ? `, bỏ qua ${dup} tên trùng` : ''}.
              ${list.length > room ? `<br><span style="color:var(--danger)">Danh sách tối đa 2000 khách – chỉ còn chỗ cho ${Math.max(0, room)} khách.</span>` : ''}
            </p>
            <div class="table-wrap" style="max-height:220px;overflow:auto;border:1px solid var(--border);border-radius:10px">
              <table class="tbl"><thead><tr><th>Tên khách</th><th>Nhóm</th><th>Khách của</th><th>Số người</th><th>SĐT</th></tr></thead>
              <tbody>${list.slice(0, 50).map((g) => `<tr><td>${esc(g.name)}</td><td>${esc(g.group)}</td><td>${sideName(g.side)}</td><td>${g.expected}</td><td>${esc(g.phone)}</td></tr>`).join('')}
              ${list.length > 50 ? `<tr><td colspan="5" class="hint">… và ${list.length - 50} khách nữa</td></tr>` : ''}</tbody></table>
            </div>`;
          saveBtn.disabled = !list.length || list.length > room;
          saveBtn.textContent = list.length ? `Nhập ${list.length} khách` : 'Nhập';
        };

        const useRows = (rows) => {
          err.textContent = '';
          parsed = rows.length ? Sheet.toGuests(rows) : null;
          render();
        };

        el.querySelector('[data-template]').addEventListener('click', (e) => {
          e.preventDefault();
          App.saveBlob(new Blob([Sheet.TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' }), 'mau-danh-sach-khach.csv');
        });
        fileInput.addEventListener('change', async () => {
          const file = fileInput.files[0];
          if (!file) return;
          el.querySelector('[data-file]').textContent = file.name;
          ta.value = '';
          if (file.size > 5 * 1024 * 1024) { parsed = null; render(); err.textContent = 'Tệp quá lớn (tối đa 5 MB).'; return; }
          try { useRows(await Sheet.readFile(file)); } catch (e) { parsed = null; render(); err.textContent = e.message || 'Không đọc được tệp.'; }
          fileInput.value = '';
        });
        ta.addEventListener('input', () => {
          el.querySelector('[data-file]').textContent = '';
          useRows(Sheet.parseDelimited(ta.value));
        });
        skip.addEventListener('change', render);
        ta.focus();

        saveBtn.addEventListener('click', async () => {
          const list = toAdd();
          if (!list.length) return;
          saveBtn.disabled = true;
          saveBtn.textContent = 'Đang nhập…';
          let added = 0;
          try {
            for (let i = 0; i < list.length; i += 1000) {
              const res = await api(`/api/invitations/${id}/guests`, { method: 'POST', body: { guests: list.slice(i, i + 1000) } });
              guests = res.guests;
              added += res.added;
            }
            renderGuests();
            close();
            toast(`Đã nhập ${added} khách vào danh sách`, 'ok');
          } catch (e) {
            if (added) renderGuests();
            err.textContent = added ? `Đã nhập ${added} khách, phần còn lại lỗi: ${e.message}` : e.message;
            saveBtn.disabled = false;
            saveBtn.textContent = 'Thử lại';
          }
        });
      },
    });
  }

  init();
})();
