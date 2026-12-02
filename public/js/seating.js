// Sơ đồ xếp bàn tiệc (trang Khách mời → tab "Xếp bàn").
// Bấm chọn khách rồi bấm vào bàn, hoặc kéo thả; thay đổi được lưu tự động.
window.Seating = (function () {
  'use strict';
  const { api, toast, esc, modal, confirmBox } = App;

  let ctx = null;      // { id, title, slug, guests(), rsvps(), bilingual }
  let seating = null;  // { tables:[{id,name,seats,side,members:[key]}], showToGuests }
  let box = null;
  let selected = null; // khoá khách đang được chọn để xếp
  let saveTimer = null;
  let pending = false;
  let poolQuery = '';
  let poolSide = '';
  let onlyYes = false;

  const sideName = (s) => (s === 'groom' ? 'Nhà trai' : s === 'bride' ? 'Nhà gái' : '');
  const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

  // ------------------------------------------------------------ dữ liệu
  /** Mọi "người" có thể xếp bàn: khách trong danh sách + khách tự xác nhận qua link chung */
  function people() {
    const map = new Map();
    for (const g of ctx.guests()) {
      const status = g.rsvp ? (g.rsvp.attending ? 'yes' : 'no') : 'pending';
      const count = status === 'yes' ? g.rsvp.guests : status === 'no' ? 0 : g.expected;
      map.set(`g:${g.id}`, { key: `g:${g.id}`, name: g.name, count, side: g.side || '', group: g.group || '', status });
    }
    for (const r of ctx.rsvps()) {
      if (!r.attending || r.guest_id) continue;
      map.set(`r:${r.id}`, { key: `r:${r.id}`, name: r.name, count: r.guests, side: r.side || '', group: '', status: 'yes', self: true });
    }
    return map;
  }

  function stats(all) {
    const used = (t) => t.members.reduce((s, k) => s + (all.get(k)?.count || 0), 0);
    const seated = new Set(seating.tables.flatMap((t) => t.members));
    const waiting = [...all.values()].filter((p) => !seated.has(p.key) && p.status !== 'no' && (!onlyYes || p.status === 'yes'));
    return {
      used,
      seated,
      waiting,
      capacity: seating.tables.reduce((s, t) => s + t.seats, 0),
      seatedPeople: seating.tables.reduce((s, t) => s + used(t), 0),
      waitingPeople: waiting.reduce((s, p) => s + p.count, 0),
    };
  }

  // ------------------------------------------------------------ lưu tự động
  function setState(state) {
    const el = box.querySelector('[data-save-state]');
    el.className = `save-state ${state}`;
    el.textContent = state === 'saving' ? 'Đang lưu…' : state === 'error' ? 'Lỗi khi lưu – sẽ thử lại' : 'Đã lưu';
  }
  function save() {
    pending = true;
    setState('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await api(`/api/invitations/${ctx.id}/seating`, { method: 'PUT', body: seating });
        pending = false;
        setState('saved');
      } catch (e) {
        setState('error');
        toast(e.message, 'error');
        saveTimer = setTimeout(save, 4000);
      }
    }, 600);
  }
  window.addEventListener('beforeunload', (e) => { if (pending) { e.preventDefault(); e.returnValue = ''; } });

  // ------------------------------------------------------------ thao tác
  function unseat(key) {
    seating.tables.forEach((t) => { t.members = t.members.filter((k) => k !== key); });
  }
  function assign(key, tableId) {
    const t = seating.tables.find((x) => x.id === tableId);
    if (!t || t.members.includes(key)) return;
    const all = people();
    const p = all.get(key);
    if (!p) return;
    unseat(key);
    t.members.push(key);
    const used = t.members.reduce((s, k) => s + (all.get(k)?.count || 0), 0);
    if (used > t.seats) toast(`${t.name} đang có ${used} người, nhiều hơn ${t.seats} ghế`, 'error');
    selected = null;
    save();
    renderDynamic();
  }

  function tableModal(t) {
    const isNew = !t;
    const n = seating.tables.length;
    modal(`<h2>${isNew ? 'Thêm bàn' : 'Sửa bàn'}</h2>
      <div class="grid2">
        <label class="field"><span>Tên bàn</span><input name="name" maxlength="40" value="${esc(t ? t.name : `Bàn ${n + 1}`)}"></label>
        <label class="field"><span>Số ghế</span><input name="seats" type="number" min="1" max="50" value="${t ? t.seats : 10}"></label>
        <label class="field"><span>Dành cho</span><select name="side">
          <option value="">Cả hai bên</option>
          <option value="groom"${t?.side === 'groom' ? ' selected' : ''}>Nhà trai</option>
          <option value="bride"${t?.side === 'bride' ? ' selected' : ''}>Nhà gái</option>
        </select></label>
        ${isNew ? '<label class="field"><span>Số bàn cần thêm</span><input name="count" type="number" min="1" max="50" value="1"><small>Thêm nhiều bàn cùng lúc sẽ tự đặt tên Bàn 1, Bàn 2…</small></label>' : ''}
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-ok>${isNew ? 'Thêm' : 'Lưu'}</button>
      </div>`, {
      onMount(el, close) {
        el.querySelector('[name="name"]').select();
        const submit = () => {
          const v = (k) => el.querySelector(`[name="${k}"]`)?.value.trim();
          const seats = Math.min(50, Math.max(1, parseInt(v('seats'), 10) || 10));
          const side = v('side') || '';
          if (isNew) {
            const count = Math.min(50, Math.max(1, parseInt(v('count'), 10) || 1));
            if (seating.tables.length + count > 300) { toast('Tối đa 300 bàn.', 'error'); return; }
            for (let i = 0; i < count; i++) {
              const name = count === 1 ? (v('name') || `Bàn ${n + 1}`).slice(0, 40) : `Bàn ${n + i + 1}`;
              seating.tables.push({ id: newId(), name, seats, side, members: [] });
            }
          } else {
            Object.assign(t, { name: (v('name') || t.name).slice(0, 40), seats, side });
          }
          close();
          save();
          renderDynamic();
        };
        el.querySelector('[data-ok]').addEventListener('click', submit);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); submit(); } });
      },
    });
  }

  function autoModal() {
    modal(`<h2>Tự xếp bàn</h2>
      <p style="color:var(--muted);margin-top:-6px">Xếp khách vào bàn theo bên nhà trai / nhà gái và theo nhóm (bạn đại học, đồng nghiệp…). Bạn vẫn kéo thả để chỉnh lại sau.</p>
      <label class="field" style="max-width:200px"><span>Số ghế mỗi bàn</span><input name="seats" type="number" min="2" max="50" value="10"></label>
      <label class="check"><input type="checkbox" name="split" checked> Tách riêng bàn nhà trai và nhà gái</label>
      <label class="check"><input type="checkbox" name="group" checked> Người cùng nhóm ngồi cùng bàn khi có thể</label>
      <label class="check"><input type="checkbox" name="yes"${onlyYes ? ' checked' : ''}> Chỉ xếp khách đã xác nhận sẽ đến (bỏ qua khách chưa phản hồi)</label>
      <div class="seg" style="margin-top:6px">
        <label class="check"><input type="radio" name="mode" value="keep" checked> Chỉ xếp khách chưa có bàn – giữ nguyên các bàn hiện tại</label>
        <label class="check"><input type="radio" name="mode" value="reset"> Xếp lại toàn bộ từ đầu</label>
      </div>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-close>Huỷ</button>
        <button class="btn btn-primary" data-ok>Xếp bàn</button>
      </div>`, {
      onMount(el, close) {
        el.querySelector('[data-ok]').addEventListener('click', async () => {
          const f = (n) => el.querySelector(`[name="${n}"]`);
          const reset = el.querySelector('[name="mode"]:checked').value === 'reset';
          if (reset && seating.tables.some((t) => t.members.length)
            && !(await confirmBox('Xếp lại toàn bộ?', 'Các bàn hiện tại và cách xếp bạn đã làm sẽ bị thay thế.', { okText: 'Xếp lại', danger: true }))) return;
          const placed = autoArrange({
            seats: Math.min(50, Math.max(2, parseInt(f('seats').value, 10) || 10)),
            split: f('split').checked,
            byGroup: f('group').checked,
            yesOnly: f('yes').checked,
            reset,
          });
          close();
          save();
          renderDynamic();
          toast(placed ? `Đã xếp ${placed} khách vào ${seating.tables.length} bàn` : 'Không còn khách nào cần xếp', 'ok');
        });
      },
    });
  }

  /** Xếp tự động: gom theo bên + nhóm, nhóm đông xếp trước, mỗi người vào bàn vừa chỗ nhất */
  function autoArrange({ seats, split, byGroup, yesOnly, reset }) {
    const all = people();
    if (reset) seating.tables = [];
    const seated = new Set(seating.tables.flatMap((t) => t.members));
    const todo = [...all.values()].filter((p) => !seated.has(p.key) && p.status !== 'no' && p.count > 0 && (!yesOnly || p.status === 'yes'));
    const buckets = new Map();
    for (const p of todo) {
      const k = `${split ? p.side : ''}|${byGroup ? norm(p.group) : ''}`;
      if (!buckets.has(k)) buckets.set(k, { side: split ? p.side : '', group: byGroup ? p.group : '', list: [] });
      buckets.get(k).list.push(p);
    }
    const sideOrder = { groom: 0, bride: 1, '': 2 };
    const size = (b) => b.list.reduce((s, p) => s + p.count, 0);
    const ordered = [...buckets.values()].sort((a, b) => sideOrder[a.side] - sideOrder[b.side]
      || (!a.group - !b.group) || size(b) - size(a));
    const used = (t) => t.members.reduce((s, k) => s + (all.get(k)?.count || 0), 0);
    let n = seating.tables.length;
    let placed = 0;
    for (const b of ordered) {
      b.list.sort((x, y) => y.count - x.count || x.name.localeCompare(y.name, 'vi'));
      for (const p of b.list) {
        const fits = seating.tables.filter((t) => (!split || t.side === b.side) && used(t) + p.count <= t.seats);
        let t = b.group ? fits.find((x) => x.members.some((k) => norm(all.get(k)?.group) === norm(b.group))) : null;
        if (!t && fits.length) t = fits.sort((x, y) => (x.seats - used(x)) - (y.seats - used(y)))[0];
        if (!t) {
          if (seating.tables.length >= 300) break;
          t = { id: newId(), name: `Bàn ${++n}`, seats: Math.max(seats, p.count), side: split ? b.side : '', members: [] };
          seating.tables.push(t);
        }
        t.members.push(p.key);
        placed++;
      }
    }
    return placed;
  }

  // ------------------------------------------------------------ in & tải về
  function rowsForExport() {
    const all = people();
    const rows = [];
    for (const t of seating.tables) {
      for (const k of t.members) {
        const p = all.get(k);
        if (p) rows.push({ table: t.name, seats: t.seats, ...p });
      }
    }
    return rows;
  }

  function exportCsv() {
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const st = { yes: 'Sẽ đến', no: 'Không đến', pending: 'Chưa phản hồi' };
    const rows = [['Bàn', 'Số ghế', 'Khách', 'Số người', 'Nhóm', 'Khách của', 'Tình trạng']]
      .concat(rowsForExport().map((r) => [r.table, r.seats, r.name, r.count, r.group, sideName(r.side), st[r.status]]));
    App.saveBlob(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `so-do-ban-${ctx.slug}.csv`);
  }

  function printPlan() {
    const all = people();
    const index = rowsForExport().filter((r) => r.status !== 'no').sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Sơ đồ bàn – ${esc(ctx.title)}</title>
      <style>
        body { font-family: 'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif; margin: 28px; color: #222; }
        h1 { font-size: 22px; margin: 0 0 2px; } h2 { font-size: 16px; margin: 26px 0 10px; }
        .sub { margin: 0 0 18px; color: #666; font-size: 13px; }
        .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
        .t { border: 1px solid #bbb; border-radius: 8px; padding: 10px 12px; break-inside: avoid; }
        .t h3 { display: flex; justify-content: space-between; gap: 8px; margin: 0 0 6px; font-size: 15px; }
        .t h3 small { font-weight: 400; color: #666; }
        .t ol { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.55; }
        .t li span { color: #777; }
        .idx { columns: 3; column-gap: 24px; font-size: 13px; line-height: 1.7; }
        .idx div { display: flex; justify-content: space-between; gap: 8px; border-bottom: 1px dotted #ccc; break-inside: avoid; }
        @media print { body { margin: 10mm; } }
      </style></head><body>
      <h1>Sơ đồ bàn tiệc · ${esc(ctx.title)}</h1>
      <p class="sub">${seating.tables.length} bàn · in lúc ${new Date().toLocaleString('vi-VN')}</p>
      <div class="grid">${seating.tables.map((t) => {
        const members = t.members.map((k) => all.get(k)).filter((p) => p && p.status !== 'no');
        const used = members.reduce((s, p) => s + p.count, 0);
        return `<div class="t"><h3>${esc(t.name)}<small>${used}/${t.seats} ghế${t.side ? ` · ${sideName(t.side)}` : ''}</small></h3>
          <ol>${members.map((p) => `<li>${esc(p.name)}${p.count > 1 ? ` <span>(${p.count} người)</span>` : ''}</li>`).join('') || '<li><span>Trống</span></li>'}</ol></div>`;
      }).join('')}</div>
      ${index.length ? `<h2>Tra cứu nhanh theo tên khách</h2><div class="idx">${index.map((r) => `<div><span>${esc(r.name)}</span><b>${esc(r.table)}</b></div>`).join('')}</div>` : ''}
      </body></html>`;
    const w = window.open('', '_blank');
    if (!w) { toast('Trình duyệt chặn cửa sổ mới – hãy cho phép cửa sổ bật lên để in.', 'error'); return; }
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  // ------------------------------------------------------------ giao diện
  function renderSkeleton() {
    box.innerHTML = `
      <div class="seat-top">
        <div class="guest-stats seat-stats" data-stats></div>
        <div class="seat-actions">
          <button class="btn btn-primary btn-sm" type="button" data-s="add">+ Thêm bàn</button>
          <button class="btn btn-ghost btn-sm" type="button" data-s="auto">Tự xếp bàn</button>
          <button class="btn btn-ghost btn-sm" type="button" data-s="print">In sơ đồ</button>
          <button class="btn btn-ghost btn-sm" type="button" data-s="csv">Tải CSV</button>
          <button class="btn btn-text btn-sm" type="button" data-s="clear">Xoá sơ đồ</button>
          <span class="save-state" data-save-state>Đã lưu</span>
        </div>
      </div>
      <label class="switch seat-switch"><div><b>Cho khách xem số bàn của mình</b><small>Khách mở link riêng sẽ thấy "Bàn của bạn: …" ngay dưới lời chào trên thiệp. Chỉ áp dụng cho khách trong Danh sách khách.</small></div><input type="checkbox" data-s="show"${seating.showToGuests ? ' checked' : ''}></label>
      <div class="seat-board">
        <aside class="seat-pool card" data-drop="pool">
          <div class="seat-pool-head"><b>Chưa xếp bàn</b><span class="count" data-pool-count></span></div>
          <input class="input" type="search" data-s="q" placeholder="Tìm khách, nhóm…">
          <div class="seat-pool-filters">
            <select class="input" data-s="side"><option value="">Cả hai bên</option><option value="groom">Nhà trai</option><option value="bride">Nhà gái</option></select>
            <label class="check" style="margin:0"><input type="checkbox" data-s="yes"${onlyYes ? ' checked' : ''}> Chỉ khách đã xác nhận</label>
          </div>
          <div class="seat-list" data-pool></div>
          <p class="hint" style="margin:10px 0 0">Bấm chọn một khách rồi bấm vào bàn (hoặc kéo thả). Bấm vào đây khi đang chọn khách đã xếp để bỏ khỏi bàn.</p>
        </aside>
        <div class="seat-tables" data-tables></div>
      </div>`;
  }

  function renderDynamic() {
    const all = people();
    const s = stats(all);
    seating.tables.forEach((t) => { t.members = t.members.filter((k) => all.has(k)); });

    box.querySelector('[data-stats]').innerHTML = `
      <div><b>${seating.tables.length}</b><span>bàn · ${s.capacity} ghế</span></div>
      <div><b>${s.seatedPeople}</b><span>người đã có bàn</span></div>
      <div><b>${s.waitingPeople}</b><span>người chưa xếp bàn</span></div>
      <div><b>${Math.max(0, s.capacity - s.seatedPeople)}</b><span>ghế còn trống</span></div>`;

    const q = norm(poolQuery);
    const pool = s.waiting
      .filter((p) => (!poolSide || p.side === poolSide) && (!q || norm(p.name).includes(q) || norm(p.group).includes(q)))
      .sort((a, b) => (a.group || '\uffff').localeCompare(b.group || '\uffff', 'vi') || a.name.localeCompare(b.name, 'vi'));
    box.querySelector('[data-pool-count]').textContent = s.waiting.length;
    box.querySelector('[data-pool]').innerHTML = pool.map((p) => `
      <div class="seat-chip${selected === p.key ? ' sel' : ''}${p.status === 'pending' ? ' pending' : ''}" draggable="true" data-key="${p.key}" tabindex="0" role="button" aria-pressed="${selected === p.key}">
        <b>${esc(p.name)}</b><span>${p.count} người${p.group ? ` · ${esc(p.group)}` : ''}${p.side ? ` · ${sideName(p.side)}` : ''}${p.status === 'pending' ? ' · chưa phản hồi' : ''}</span>
      </div>`).join('') || `<p class="empty-sm" style="padding:18px 6px">${s.waiting.length ? 'Không có khách phù hợp.' : ctx.guests().length || ctx.rsvps().length ? 'Mọi khách đều đã có bàn 🎉' : 'Chưa có khách – hãy thêm ở tab "Danh sách khách".'}</p>`;

    box.querySelector('[data-tables]').innerHTML = seating.tables.map((t) => {
      const used = s.used(t);
      const pct = Math.min(100, Math.round((used / t.seats) * 100));
      return `<div class="seat-table card${used > t.seats ? ' over' : ''}${selected ? ' can-drop' : ''}" data-drop="${t.id}">
        <div class="st-head">
          <b>${esc(t.name)}</b>${t.side ? `<span class="pill muted">${sideName(t.side)}</span>` : ''}
          <span class="st-fill">${used}/${t.seats}</span>
          <button type="button" class="icon-btn" data-edit="${t.id}" aria-label="Sửa ${esc(t.name)}">✎</button>
          <button type="button" class="icon-btn del" data-del="${t.id}" aria-label="Xoá ${esc(t.name)}">✕</button>
        </div>
        <div class="st-bar"><i style="width:${pct}%"></i></div>
        <ul>${t.members.map((k) => {
          const p = all.get(k);
          return `<li class="${p.status}${selected === k ? ' sel' : ''}" draggable="true" data-key="${k}" tabindex="0">
            <span class="nm">${esc(p.name)}${p.status === 'no' ? ' <em>(không đến)</em>' : p.status === 'pending' ? ' <em>(chưa phản hồi)</em>' : ''}</span>
            <span class="ct">${p.count}</span>
            <button type="button" data-unseat="${k}" aria-label="Bỏ ${esc(p.name)} khỏi bàn">✕</button></li>`;
        }).join('')}</ul>
        ${t.members.length ? '' : '<p class="st-empty">Kéo khách vào đây</p>'}
      </div>`;
    }).join('') || `<div class="card empty-sm" style="grid-column:1/-1">
        <p style="margin:0 0 12px">Chưa có bàn nào. Thêm bàn thủ công hoặc để hệ thống tự xếp theo danh sách khách.</p>
        <button class="btn btn-primary btn-sm" type="button" data-s="auto">Tự xếp bàn</button>
        <button class="btn btn-ghost btn-sm" type="button" data-s="add">+ Thêm bàn</button></div>`;
  }

  function bind() {
    box.addEventListener('input', (e) => {
      if (e.target.dataset.s === 'q') { poolQuery = e.target.value; renderDynamic(); }
    });
    box.addEventListener('change', (e) => {
      const k = e.target.dataset.s;
      if (k === 'side') { poolSide = e.target.value; renderDynamic(); }
      if (k === 'yes') { onlyYes = e.target.checked; renderDynamic(); }
      if (k === 'show') { seating.showToGuests = e.target.checked; save(); }
    });
    box.addEventListener('click', async (e) => {
      const btn = e.target.closest('button');
      if (btn?.dataset.s === 'add') return tableModal();
      if (btn?.dataset.s === 'auto') return autoModal();
      if (btn?.dataset.s === 'print') return printPlan();
      if (btn?.dataset.s === 'csv') return exportCsv();
      if (btn?.dataset.s === 'clear') {
        if (!seating.tables.length) return;
        if (!(await confirmBox('Xoá sơ đồ bàn?', 'Toàn bộ bàn và cách xếp sẽ bị xoá (danh sách khách vẫn giữ nguyên).', { okText: 'Xoá sơ đồ', danger: true }))) return;
        seating.tables = [];
        save();
        return renderDynamic();
      }
      if (btn?.dataset.edit) return tableModal(seating.tables.find((t) => t.id === btn.dataset.edit));
      if (btn?.dataset.del) {
        const t = seating.tables.find((x) => x.id === btn.dataset.del);
        if (t.members.length && !(await confirmBox(`Xoá ${t.name}?`, `${t.members.length} khách ở bàn này sẽ chuyển về "Chưa xếp bàn".`, { okText: 'Xoá bàn', danger: true }))) return;
        seating.tables = seating.tables.filter((x) => x !== t);
        save();
        return renderDynamic();
      }
      if (btn?.dataset.unseat) {
        unseat(btn.dataset.unseat);
        if (selected === btn.dataset.unseat) selected = null;
        save();
        return renderDynamic();
      }
      const item = e.target.closest('[data-key]');
      if (item) {
        selected = selected === item.dataset.key ? null : item.dataset.key;
        return renderDynamic();
      }
      const drop = e.target.closest('[data-drop]');
      if (drop && selected) {
        if (drop.dataset.drop === 'pool') {
          unseat(selected);
          selected = null;
          save();
          renderDynamic();
        } else assign(selected, drop.dataset.drop);
      }
    });
    box.addEventListener('keydown', (e) => {
      const item = e.target.closest('[data-key]');
      if (item && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); item.click(); }
      if (e.key === 'Escape' && selected) { selected = null; renderDynamic(); }
    });

    // kéo thả
    box.addEventListener('dragstart', (e) => {
      const item = e.target.closest('[data-key]');
      if (!item) return;
      e.dataTransfer.setData('text/plain', item.dataset.key);
      e.dataTransfer.effectAllowed = 'move';
      box.classList.add('dragging');
    });
    box.addEventListener('dragend', () => {
      box.classList.remove('dragging');
      box.querySelectorAll('.drop-on').forEach((x) => x.classList.remove('drop-on'));
    });
    box.addEventListener('dragover', (e) => {
      const drop = e.target.closest('[data-drop]');
      if (!drop) return;
      e.preventDefault();
      box.querySelectorAll('.drop-on').forEach((x) => { if (x !== drop) x.classList.remove('drop-on'); });
      drop.classList.add('drop-on');
    });
    box.addEventListener('drop', (e) => {
      const drop = e.target.closest('[data-drop]');
      const key = e.dataTransfer.getData('text/plain');
      if (!drop || !/^[gr]:\d+$/.test(key)) return;
      e.preventDefault();
      drop.classList.remove('drop-on');
      if (drop.dataset.drop === 'pool') {
        unseat(key);
        save();
        renderDynamic();
      } else assign(key, drop.dataset.drop);
    });
  }

  /** Gọi mỗi khi mở tab Xếp bàn (danh sách khách có thể đã thay đổi) */
  async function show(el, context) {
    ctx = context;
    if (!seating) {
      box = el;
      box.innerHTML = '<div class="empty-sm">Đang tải sơ đồ bàn…</div>';
      try {
        ({ seating } = await api(`/api/invitations/${ctx.id}/seating`));
      } catch (e) {
        box.innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
        return;
      }
      renderSkeleton();
      bind();
    }
    renderDynamic();
  }

  return { show, autoArrange: (opts) => autoArrange(opts) };
})();
