// Trình chỉnh sửa thiệp: biểu mẫu bên trái, xem trước trực tiếp bên phải, tự động lưu.
(function () {
  'use strict';
  const { api, toast, esc, modal, copy, upload, confirmBox } = App;
  const R = InviteRenderer;
  const id = location.pathname.split('/').pop();
  const form = document.getElementById('form');
  const frame = document.getElementById('preview');
  const $ = (s) => document.getElementById(s);

  let inv = null;
  let data = null;
  let previewReady = false;
  let saveTimer = null;
  let previewTimer = null;
  let saving = false;
  let dirty = false;

  // ------------------------------------------------------------ đọc/ghi theo đường dẫn "gifts.groom.bank", "events.0.title"
  const get = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  function set(o, path, val) {
    const keys = path.split('.');
    let cur = o;
    for (let i = 0; i < keys.length - 1; i++) {
      if (cur[keys[i]] == null || typeof cur[keys[i]] !== 'object') cur[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {};
      cur = cur[keys[i]];
    }
    cur[keys[keys.length - 1]] = val;
  }

  function normalize(d) {
    d = d && typeof d === 'object' ? d : {};
    d.groom = d.groom || {};
    d.bride = d.bride || {};
    for (const k of ['events', 'story', 'gallery']) if (!Array.isArray(d[k])) d[k] = [];
    d.gifts = d.gifts || { enabled: false };
    d.gifts.groom = d.gifts.groom || {};
    d.gifts.bride = d.gifts.bride || {};
    d.music = d.music || { url: '' };
    d.album = d.album && typeof d.album === 'object' ? d.album : { enabled: false, moderation: false };
    d.style = d.style && typeof d.style === 'object' ? d.style : {};
    if (d.bilingual === undefined) d.bilingual = false;
    for (const k of ['effects', 'rsvpEnabled', 'wishesEnabled', 'notifyRsvp', 'notifyWishes']) if (d[k] === undefined) d[k] = true;
    return d;
  }

  // ------------------------------------------------------------ khởi tạo
  async function init() {
    try {
      inv = await api(`/api/invitations/${id}`);
    } catch (e) {
      $('edTitle').textContent = e.message;
      return;
    }
    data = normalize(inv.data);
    buildTemplatePicker();
    buildStylePickers();
    buildBankSelects();
    form.querySelectorAll('[data-en]').forEach((el) => { el.placeholder = R.EN_DEFAULTS[el.dataset.en] || ''; });
    form.querySelectorAll('[data-k]').forEach(fill);
    renderList('events');
    renderList('story');
    renderGallery();
    refreshImages(form);
    $('slugPrefix').textContent = `${location.host}/thiep/`;
    $('slug').value = inv.slug;
    updateHeader();
    updatePublishUI();
    updatePlanUI();
    bind();
    $('publishBtn').disabled = !!inv.blocked;
    sendPreview(true);
    notifyInfo();
    // quay lại từ trang thanh toán bị huỷ: mở lại hộp thoại nâng cấp
    if (new URLSearchParams(location.search).has('upgrade')) {
      history.replaceState(null, '', location.pathname);
      if (!isPremium()) openUpgrade();
    }
  }

  // Email nhận thông báo khi có khách phản hồi
  async function notifyInfo() {
    try {
      const [user, config] = await Promise.all([App.me(), api('/api/config')]);
      if (user) form.querySelector('[data-notify-email]').textContent = `(${user.email})`;
      const hint = form.querySelector('[data-notify-hint]');
      if (!config.mailConfigured) {
        hint.hidden = false;
        hint.textContent = config.devMail
          ? 'Máy chủ chưa cấu hình gửi email (SMTP) – khi chạy thử, email thông báo được in ra cửa sổ server.'
          : 'Website chưa cấu hình gửi email nên tạm thời chưa gửi được thông báo.';
      }
    } catch { /* không quan trọng */ }
  }

  // Danh sách ngân hàng cho mã VietQR
  function buildBankSelects() {
    const options = '<option value="">— Chọn ngân hàng —</option>'
      + QR.BANKS.map((b) => `<option value="${b.bin}">${esc(b.name)}</option>`).join('');
    form.querySelectorAll('[data-bank-select]').forEach((sel) => { sel.innerHTML = options; });
    ['groom', 'bride'].forEach(bankHint);
  }
  function bankHint(who) {
    const acc = data.gifts[who];
    const el = form.querySelector(`[data-bank-hint="${who}"]`);
    const legacy = !acc.bin && acc.bank;
    el.hidden = !legacy;
    if (legacy) el.textContent = `Đang ghi "${acc.bank}". Chọn ngân hàng trong danh sách để tự tạo mã QR.`;
  }

  function fill(el) {
    const v = get(data, el.dataset.k);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v ?? '';
  }

  // ------------------------------------------------------------ lưu tự động
  function setState(state, msg) {
    const el = $('saveState');
    el.className = `save-state ${state}`;
    el.textContent = state === 'saving' ? 'Đang lưu…' : state === 'error' ? (msg || 'Lỗi khi lưu') : 'Đã lưu';
  }

  function changed() {
    dirty = true;
    setState('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 900);
    sendPreview();
    updateHeader();
    updatePlanBanner();
  }

  async function save() {
    clearTimeout(saveTimer);
    if (saving) { saveTimer = setTimeout(save, 400); return; }
    if (!dirty) return;
    saving = true;
    dirty = false;
    setState('saving');
    try {
      await api(`/api/invitations/${id}`, { method: 'PUT', body: { data } });
      setState(dirty ? 'saving' : 'saved');
    } catch (e) {
      dirty = true;
      setState('error', e.message);
    } finally {
      saving = false;
      if (dirty) saveTimer = setTimeout(save, 1500);
    }
  }

  async function flush() {
    while (saving) await new Promise((r) => setTimeout(r, 100));
    if (dirty) await save();
    return !dirty;
  }

  window.addEventListener('beforeunload', (e) => {
    if (dirty || saving) { e.preventDefault(); e.returnValue = ''; }
  });

  // ------------------------------------------------------------ xem trước
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    if (e.data?.type === 'invite:ready') { previewReady = true; previewLang = 'vi'; sendPreview(true); }
  });

  function sendPreview(now) {
    if (!previewReady || !data) return;
    clearTimeout(previewTimer);
    const send = () => frame.contentWindow.postMessage({ type: 'invite:data', data, premium: isPremium() }, location.origin);
    if (now) send(); else previewTimer = setTimeout(send, 120);
  }

  function scrollPreview(selector) {
    if (previewReady && selector) frame.contentWindow.postMessage({ type: 'invite:scroll', selector }, location.origin);
  }

  // Khung xem trước hiện bản tiếng Anh khi đang sửa mục "Song ngữ"
  let previewLang = 'vi';
  function setPreviewLang(lang) {
    if (!previewReady || lang === previewLang) return;
    previewLang = lang;
    frame.contentWindow.postMessage({ type: 'invite:lang', lang }, location.origin);
  }

  function fitPhone() {
    const box = document.querySelector('.ed-preview');
    const phone = $('phone');
    if (!box.clientHeight) return;
    const pw = Math.max(240, Math.min(380, (box.clientHeight - 110) / 2.06, box.clientWidth - 40));
    phone.style.setProperty('--pw', `${pw}px`);
    phone.style.setProperty('--ps', String((pw - 20) / 390));
  }
  window.addEventListener('resize', fitPhone);
  fitPhone();

  // ------------------------------------------------------------ chọn mẫu
  function buildTemplatePicker() {
    const box = $('tplPick');
    box.innerHTML = Object.entries(R.TEMPLATES).map(([k, t]) => `
      <button type="button" class="pick${data.template === k ? ' on' : ''}" data-tpl="${k}" title="${esc(t.desc)}${t.premium ? ' · mẫu Cao cấp' : ''}">
        <div class="pick-swatch" style="background:linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[2]});color:${t.swatch[1]}">N&amp;A</div>
        <b>${esc(t.name)}</b>
        ${t.premium ? '<i class="pro-star" aria-label="Mẫu Cao cấp">★</i>' : ''}
      </button>`).join('');
  }

  // ------------------------------------------------------------ màu chủ đạo & phông chữ (gói Cao cấp)
  const ACCENTS = ['#c4877f', '#c2566e', '#b3141b', '#c0587a', '#8e5ea2', '#2f6f8f', '#4d6a47', '#7b4f2c', '#b08a3e', '#2f3a33'];
  function buildStylePickers() {
    form.querySelectorAll('[data-font]').forEach((sel) => {
      sel.innerHTML = '<option value="">Theo mẫu thiệp</option>'
        + Object.entries(R.FONTS[sel.dataset.font]).map(([k, f]) => `<option value="${k}">${esc(f.name)}</option>`).join('');
    });
    renderColors();
  }
  function renderColors() {
    const cur = /^#[0-9a-f]{6}$/i.test(data.style.accent || '') ? data.style.accent.toLowerCase() : '';
    const custom = cur && !ACCENTS.includes(cur);
    $('colorPick').innerHTML = `<button type="button" class="swatch auto${cur ? '' : ' on'}" data-accent="" title="Dùng màu của mẫu thiệp">Theo mẫu</button>`
      + ACCENTS.map((c) => `<button type="button" class="swatch${cur === c ? ' on' : ''}" data-accent="${c}" style="background:${c}" aria-label="Màu ${c}"></button>`).join('')
      + `<label class="swatch custom${custom ? ' on' : ''}" title="Chọn màu khác"${custom ? ` style="background:${cur}"` : ''}>＋<input type="color" id="accentInput" value="${cur || '#c2566e'}" aria-label="Chọn màu khác"></label>`;
  }

  // ------------------------------------------------------------ gói Miễn phí / Cao cấp
  const isPremium = () => inv?.plan === 'premium';

  function updatePlanUI() {
    const premium = isPremium();
    const chip = $('planChip');
    chip.hidden = false;
    chip.className = `plan-chip${premium ? ' premium' : ''}`;
    chip.textContent = premium ? '★ Cao cấp' : 'Gói Miễn phí';
    chip.title = premium ? 'Thiệp đã mở khoá toàn bộ tính năng' : 'Bấm "Nâng cấp" để mở khoá mẫu cao cấp, nhạc nền, màu sắc riêng…';
    $('upgradeBtn').hidden = premium;
    document.body.classList.toggle('is-premium', premium);
    const lim = Plans.limits(inv.plan);
    $('albumHint').innerHTML = `Gói ${premium ? 'Cao cấp' : 'Miễn phí'} nhận tối đa <b>${lim.guestAlbum.toLocaleString('vi-VN')} ảnh</b>${premium ? '' : ` (Cao cấp: ${Plans.LIMITS.premium.guestAlbum.toLocaleString('vi-VN')} ảnh)`}. <a href="/manage/${inv.id}#album">Xem ảnh khách đã gửi →</a>`;
    updatePlanBanner();
    renderGallery();
  }

  function updatePlanBanner() {
    const banner = $('planBanner');
    const used = isPremium() ? [] : Plans.premiumUsage(data);
    banner.hidden = !used.length;
    if (!used.length) return;
    banner.innerHTML = `<div><b>Thiệp đang dùng tính năng Cao cấp</b><span>${used.map((u) => esc(u.label)).join(' · ')}</span>
      <small>Khung xem trước hiện đầy đủ, còn khách mời sẽ thấy bản gói Miễn phí cho tới khi bạn nâng cấp.</small></div>
      <button type="button" class="btn btn-gold btn-sm" data-upgrade>★ Nâng cấp</button>`;
  }

  function openUpgrade() {
    Billing.upgradeModal({
      id: inv.id,
      title: coupleTitle(),
      onPaid() {
        inv.plan = 'premium';
        updatePlanUI();
        sendPreview(true);
      },
    });
  }

  // Xuất bản khi đang dùng tính năng Cao cấp mà chưa nâng cấp: hỏi người dùng muốn làm gì
  function premiumGate(used) {
    return new Promise((resolve) => {
      let choice = 'cancel';
      modal(`
        <h2 style="font-size:22px">Thiệp đang dùng tính năng Cao cấp</h2>
        <p style="color:var(--muted);margin:-4px 0 8px">Với gói Miễn phí, khách mời sẽ chưa thấy:</p>
        <ul class="plan-list">${used.map((u) => `<li>${esc(u.label)}</li>`).join('')}</ul>
        <p class="hint">Bạn có thể xuất bản ngay rồi nâng cấp sau – thiệp tự hiện đầy đủ ngay khi nâng cấp xong, không cần gửi lại link.</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-text" data-close>Huỷ</button>
          <button type="button" class="btn btn-ghost" data-choice="free">Xuất bản bản Miễn phí</button>
          <button type="button" class="btn btn-gold" data-choice="upgrade">★ Nâng cấp</button>
        </div>`, {
        onMount(el, close) {
          el.querySelectorAll('[data-choice]').forEach((b) => b.addEventListener('click', () => { choice = b.dataset.choice; close(); }));
        },
        onClose() { resolve(choice); },
      });
    });
  }

  // ------------------------------------------------------------ tên sự kiện tiếng Anh (mục Song ngữ)
  function renderEventsEn() {
    const box = $('eventsEn');
    box.innerHTML = data.events.map((e, i) => `
      <label class="field"><span>Sự kiện ${i + 1}${e.title ? ` – "${esc(e.title)}"` : ''}</span>
        <input data-k="events.${i}.titleEn" maxlength="60" placeholder="${esc(R.translateEvent(e.title) || 'Wedding Celebration')}"></label>`).join('');
    box.querySelectorAll('[data-k]').forEach(fill);
  }

  // ------------------------------------------------------------ danh sách lặp (sự kiện, chuyện tình)
  const LISTS = {
    events: {
      box: 'eventsList', max: 6,
      label: (i) => `Sự kiện ${i + 1}`,
      blank: () => ({ title: '', datetime: data.weddingDate || '', place: '', address: '', mapUrl: '' }),
      fields: (i) => `
        <div class="row">
          <label class="field"><span>Tên sự kiện</span><input data-k="events.${i}.title" list="evTitles" maxlength="60"></label>
          <label class="field"><span>Ngày giờ</span><input type="datetime-local" data-k="events.${i}.datetime"></label>
        </div>
        <label class="field"><span>Địa điểm</span><input data-k="events.${i}.place" maxlength="100" placeholder="Tư gia nhà trai / Tên nhà hàng"></label>
        <label class="field"><span>Địa chỉ</span><input data-k="events.${i}.address" maxlength="160"></label>
        <label class="field" style="margin-bottom:0"><span>Link Google Maps</span><input data-k="events.${i}.mapUrl" maxlength="400" placeholder="Không bắt buộc – để trống sẽ tự tìm theo địa chỉ"></label>`,
    },
    story: {
      box: 'storyList', max: 10,
      label: (i) => `Cột mốc ${i + 1}`,
      blank: () => ({ date: '', title: '', text: '', photo: '' }),
      fields: (i) => `
        <div class="row">
          <label class="field"><span>Thời gian</span><input data-k="story.${i}.date" maxlength="30" placeholder="Mùa thu 2020"></label>
          <label class="field"><span>Tiêu đề</span><input data-k="story.${i}.title" maxlength="60"></label>
        </div>
        <label class="field"><span>Kể chuyện</span><textarea data-k="story.${i}.text" rows="2" maxlength="500"></textarea></label>
        <div class="img-field" data-img="story.${i}.photo" style="margin-bottom:0">
          <div class="img-thumb"></div>
          <div><span class="label">Ảnh minh hoạ</span><div class="btns"><button type="button" class="btn btn-ghost btn-sm" data-upload>Tải ảnh</button><button type="button" class="btn btn-text btn-sm" data-clear>Xoá</button></div></div>
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
        </div>`,
    },
  };

  function renderList(name) {
    const cfg = LISTS[name];
    const arr = data[name];
    const box = $(cfg.box);
    box.innerHTML = arr.length ? arr.map((_, i) => `
      <div class="li" data-list="${name}" data-idx="${i}">
        <div class="li-head">
          <b>${cfg.label(i)}</b>
          <button type="button" class="icon-btn" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="Chuyển lên">↑</button>
          <button type="button" class="icon-btn" data-move="1" ${i === arr.length - 1 ? 'disabled' : ''} aria-label="Chuyển xuống">↓</button>
          <button type="button" class="icon-btn del" data-remove aria-label="Xoá mục này">✕</button>
        </div>
        ${cfg.fields(i)}
      </div>`).join('') : '<p class="hint" style="margin:0 0 10px">Chưa có mục nào – phần này sẽ được ẩn trên thiệp.</p>';
    box.querySelectorAll('[data-k]').forEach(fill);
    refreshImages(box);
    form.querySelector(`[data-add="${name}"]`).disabled = arr.length >= cfg.max;
    if (name === 'events') renderEventsEn();
  }

  // ------------------------------------------------------------ ảnh
  function refreshImages(scope) {
    scope.querySelectorAll('.img-field').forEach((f) => {
      const url = R.safeUrl(get(data, f.dataset.img));
      f.querySelector('.img-thumb').innerHTML = url ? `<img src="${esc(url)}" alt="">` : '＋';
      f.querySelector('[data-clear]').hidden = !url;
    });
  }

  async function handleImage(field, file) {
    if (!file) return;
    field.classList.add('busy');
    try {
      const url = await upload(file);
      set(data, field.dataset.img, url);
      refreshImages(field.parentElement);
      changed();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      field.classList.remove('busy');
    }
  }

  const GALLERY_MAX = 20;
  function renderGallery() {
    const g = data.gallery;
    const freeMax = isPremium() ? Infinity : Plans.LIMITS.free.gallery;
    $('galGrid').innerHTML = g.map((src, i) => `
      <div class="gal-item${i === 0 ? ' first' : ''}${i >= freeMax ? ' over' : ''}">
        <img src="${esc(R.safeUrl(src))}" alt="Ảnh ${i + 1}">
        <div class="tools">
          <button type="button" data-gal-move="${i}:-1" ${i === 0 ? 'disabled' : ''} aria-label="Sang trái">←</button>
          <button type="button" data-gal-del="${i}" aria-label="Xoá ảnh">✕</button>
          <button type="button" data-gal-move="${i}:1" ${i === g.length - 1 ? 'disabled' : ''} aria-label="Sang phải">→</button>
        </div>
      </div>`).join('');
    $('galCount').textContent = `(${g.length}/${GALLERY_MAX})`;
    $('galAdd').disabled = g.length >= GALLERY_MAX;
    const hint = $('galHint');
    hint.hidden = g.length <= freeMax;
    hint.textContent = `Gói Miễn phí hiện ${Plans.LIMITS.free.gallery} ảnh đầu cho khách (ảnh mờ chưa hiển thị). Nâng cấp gói Cao cấp để hiện đủ ${GALLERY_MAX} ảnh.`;
  }

  async function addGallery(files) {
    const room = GALLERY_MAX - data.gallery.length;
    const list = Array.from(files).slice(0, room);
    if (files.length > room) toast(`Album tối đa ${GALLERY_MAX} ảnh – chỉ thêm ${room} ảnh đầu.`);
    const btn = $('galAdd');
    btn.disabled = true;
    for (let i = 0; i < list.length; i++) {
      btn.textContent = `Đang tải ảnh ${i + 1}/${list.length}…`;
      try {
        data.gallery.push(await upload(list[i]));
        renderGallery();
        changed();
      } catch (e) {
        toast(`${list[i].name}: ${e.message}`, 'error');
      }
    }
    btn.textContent = '+ Thêm ảnh vào album';
    renderGallery();
  }

  const AUDIO_TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg' };
  async function uploadMusic(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const type = AUDIO_TYPES[ext] || file.type;
    if (!Object.values(AUDIO_TYPES).includes(type) && type !== 'audio/x-m4a') { toast('Chỉ hỗ trợ tệp MP3, M4A hoặc OGG.', 'error'); return; }
    if (file.size > 15 * 1024 * 1024) { toast('Tệp nhạc tối đa 15MB.', 'error'); return; }
    const btn = $('musicUpload');
    btn.disabled = true;
    btn.textContent = 'Đang tải…';
    try {
      const url = await upload(new Blob([file], { type }), { image: false });
      set(data, 'music.url', url);
      form.querySelector('[data-k="music.url"]').value = url;
      changed();
      toast('Đã tải nhạc lên', 'ok');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Tải lên';
    }
  }

  // ------------------------------------------------------------ đầu trang, đường link, xuất bản
  function coupleTitle() {
    const g = data.groom.name || 'Chú rể';
    const b = data.bride.name || 'Cô dâu';
    return data.order === 'bride' ? `${b} & ${g}` : `${g} & ${b}`;
  }

  function updateHeader() {
    const title = coupleTitle();
    $('edTitle').textContent = title;
    document.title = `${title} – Chỉnh sửa thiệp`;
    $('viewLink').href = `/thiep/${inv.slug}`;
  }

  function updatePublishUI() {
    const btn = $('publishBtn');
    const banner = $('blockedBanner');
    banner.hidden = !inv.blocked;
    if (inv.blocked) {
      banner.textContent = `Thiệp đã bị quản trị viên khoá nên khách mời không xem được.${inv.blockedReason ? ` Lý do: ${inv.blockedReason}.` : ''} Bạn vẫn chỉnh sửa được; vui lòng liên hệ hỗ trợ nếu cần mở khoá.`;
      btn.textContent = 'Bị khoá';
      btn.disabled = true;
      $('pubState').textContent = 'Bị quản trị viên khoá';
      $('pubHint').textContent = 'Khách mời không mở được thiệp này.';
      $('unpublishBtn').hidden = true;
      return;
    }
    btn.textContent = inv.published ? 'Chia sẻ thiệp' : 'Xuất bản';
    $('pubState').textContent = inv.published ? 'Đang xuất bản' : 'Bản nháp';
    $('pubHint').textContent = inv.published
      ? 'Khách mời có thể mở thiệp bằng đường link.'
      : 'Chỉ bạn xem được. Bấm "Xuất bản" để gửi cho khách.';
    $('unpublishBtn').hidden = !inv.published;
  }

  function openSection(selector) {
    const sec = form.querySelector(selector)?.closest('details');
    if (sec) { sec.open = true; sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  async function publish() {
    if (inv.published) return shareModal();
    if (!data.groom.name?.trim() || !data.bride.name?.trim()) {
      toast('Bạn hãy nhập tên cô dâu và chú rể trước khi xuất bản.', 'error');
      return openSection('[data-k="groom.name"]');
    }
    if (!data.weddingDate) {
      toast('Bạn hãy chọn ngày cưới trước khi xuất bản.', 'error');
      return openSection('[data-k="weddingDate"]');
    }
    const used = isPremium() ? [] : Plans.premiumUsage(data);
    if (used.length) {
      const choice = await premiumGate(used);
      if (choice === 'upgrade') return openUpgrade();
      if (choice !== 'free') return;
    }
    const btn = $('publishBtn');
    btn.disabled = true;
    try {
      if (!(await flush())) throw new Error('Chưa lưu được thay đổi, vui lòng thử lại.');
      const res = await api(`/api/invitations/${id}`, { method: 'PUT', body: { published: true } });
      inv.published = res.published;
      updatePublishUI();
      shareModal(true);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      btn.disabled = !!inv.blocked;
    }
  }

  function shareModal(justPublished) {
    const url = `${location.origin}/thiep/${inv.slug}`;
    modal(`
      <h2>${justPublished ? 'Thiệp đã được xuất bản!' : 'Chia sẻ thiệp'}</h2>
      <p style="color:var(--muted);margin-top:-6px">Gửi đường link này cho khách mời qua Zalo, Messenger, SMS…</p>
      <div class="share-box"><input class="input" readonly value="${esc(url)}"><button type="button" class="btn btn-primary" data-copy>Sao chép</button></div>
      <p class="hint" style="margin-top:14px">Mẹo: ở trang <b>Khách mời</b> bạn có thể tạo link riêng cho từng khách – bìa thiệp hiện tên khách và bạn biết được ai đã mở thiệp.</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-qr>Mã QR để in</button>
        <a class="btn btn-ghost" href="/manage/${inv.id}#guests">Link riêng từng khách</a>
        <a class="btn btn-ghost" href="${esc(url)}" target="_blank" rel="noopener">Mở thiệp</a>
        <button type="button" class="btn btn-text" data-close>Đóng</button>
      </div>`, {
      onMount(el) {
        el.querySelector('[data-copy]').addEventListener('click', () => copy(url).then(() => toast('Đã sao chép đường link', 'ok')));
        el.querySelector('[data-qr]').addEventListener('click', () => App.qrModal(url, { caption: coupleTitle(), filename: `qr-${inv.slug}` }));
        el.querySelector('input').addEventListener('focus', (e) => e.target.select());
      },
    });
  }

  function cleanSlug(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-+/, '').slice(0, 60);
  }

  async function saveSlug() {
    const input = $('slug');
    const msg = $('slugMsg');
    const value = input.value.replace(/-+$/, '');
    input.value = value;
    if (value === inv.slug) { msg.textContent = 'Đường link không thay đổi.'; return; }
    if (inv.published && !(await confirmBox('Đổi đường link?', 'Link cũ bạn đã gửi cho khách sẽ không mở được nữa.', { okText: 'Đổi link' }))) return;
    try {
      const res = await api(`/api/invitations/${id}`, { method: 'PUT', body: { slug: value } });
      inv.slug = res.slug;
      msg.style.color = '';
      msg.textContent = `Đã lưu: ${location.host}/thiep/${res.slug}`;
      updateHeader();
      toast('Đã cập nhật đường link', 'ok');
    } catch (e) {
      msg.style.color = 'var(--danger)';
      msg.textContent = e.message;
    }
  }

  // ------------------------------------------------------------ sự kiện giao diện
  function bind() {
    const onField = (e) => {
      const el = e.target;
      if (!el.dataset.k) return;
      set(data, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value);
      const bankSide = el.dataset.k.match(/^gifts\.(groom|bride)\.bin$/);
      if (bankSide) {
        data.gifts[bankSide[1]].bank = QR.bankByBin(el.value)?.name || '';
        bankHint(bankSide[1]);
      }
      if (/^events\.\d+\.title$/.test(el.dataset.k)) renderEventsEn();
      changed();
    };
    form.addEventListener('input', onField);
    form.addEventListener('input', (e) => {
      if (e.target.id !== 'accentInput') return;
      data.style.accent = e.target.value.toLowerCase();
      const lab = e.target.closest('.swatch');
      $('colorPick').querySelectorAll('.swatch').forEach((s) => s.classList.toggle('on', s === lab));
      lab.style.background = e.target.value;
      changed();
    });
    form.addEventListener('change', (e) => { if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') onField(e); });

    form.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;

      if (t.dataset.accent !== undefined) {
        data.style.accent = t.dataset.accent;
        renderColors();
        changed();
        return;
      }
      if (t.hasAttribute('data-upgrade')) { openUpgrade(); return; }
      if (t.dataset.tpl) {
        data.template = t.dataset.tpl;
        form.querySelectorAll('[data-tpl]').forEach((b) => b.classList.toggle('on', b === t));
        changed();
        return;
      }
      if (t.dataset.add) {
        const name = t.dataset.add;
        data[name].push(LISTS[name].blank());
        renderList(name);
        changed();
        const items = $(LISTS[name].box).querySelectorAll('.li');
        items[items.length - 1]?.querySelector('input')?.focus();
        return;
      }
      const li = t.closest('.li');
      if (li && (t.dataset.move || t.hasAttribute('data-remove'))) {
        const name = li.dataset.list;
        const i = Number(li.dataset.idx);
        const arr = data[name];
        if (t.hasAttribute('data-remove')) arr.splice(i, 1);
        else {
          const j = i + Number(t.dataset.move);
          if (j < 0 || j >= arr.length) return;
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        renderList(name);
        changed();
        return;
      }
      const field = t.closest('.img-field');
      if (field && t.hasAttribute('data-upload')) { field.querySelector('input[type=file]').click(); return; }
      if (field && t.hasAttribute('data-clear')) {
        set(data, field.dataset.img, '');
        refreshImages(field.parentElement);
        changed();
        return;
      }
      if (t.dataset.galDel !== undefined) {
        data.gallery.splice(Number(t.dataset.galDel), 1);
        renderGallery();
        changed();
        return;
      }
      if (t.dataset.galMove) {
        const [i, d] = t.dataset.galMove.split(':').map(Number);
        const g = data.gallery;
        if (i + d < 0 || i + d >= g.length) return;
        [g[i], g[i + d]] = [g[i + d], g[i]];
        renderGallery();
        changed();
      }
    });

    form.addEventListener('change', (e) => {
      const input = e.target;
      if (input.type !== 'file') return;
      if (input.id === 'galInput') addGallery(input.files);
      else if (input.id === 'musicInput') uploadMusic(input.files[0]);
      else if (input.closest('.img-field')) handleImage(input.closest('.img-field'), input.files[0]);
      setTimeout(() => { input.value = ''; }, 0);
    });

    $('galAdd').addEventListener('click', () => $('galInput').click());
    $('musicUpload').addEventListener('click', () => $('musicInput').click());

    // mở một mục thì đóng các mục khác và cuộn khung xem trước tới phần tương ứng
    form.querySelectorAll('details.sec').forEach((d) => d.addEventListener('toggle', () => {
      if (!d.open) { if (d.id === 'langSec') setPreviewLang('vi'); return; }
      form.querySelectorAll('details.sec[open]').forEach((o) => { if (o !== d) o.open = false; });
      setPreviewLang(d.id === 'langSec' ? 'en' : 'vi');
      scrollPreview(d.dataset.scroll);
    }));

    $('slug').addEventListener('input', (e) => { e.target.value = cleanSlug(e.target.value); });
    $('slug').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveSlug(); } });
    $('saveSlug').addEventListener('click', saveSlug);
    $('publishBtn').addEventListener('click', publish);
    $('upgradeBtn').addEventListener('click', openUpgrade);
    $('unpublishBtn').addEventListener('click', async () => {
      if (!(await confirmBox('Ngừng xuất bản?', 'Khách mời sẽ không mở được thiệp cho tới khi bạn xuất bản lại.', { okText: 'Ngừng xuất bản', danger: true }))) return;
      try {
        const res = await api(`/api/invitations/${id}`, { method: 'PUT', body: { published: false } });
        inv.published = res.published;
        updatePublishUI();
        toast('Thiệp đã chuyển về bản nháp');
      } catch (e) { toast(e.message, 'error'); }
    });

    document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b));
      document.body.classList.toggle('show-preview', b.dataset.view === 'preview');
      fitPhone();
    }));

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    });
  }

  init();
})();
