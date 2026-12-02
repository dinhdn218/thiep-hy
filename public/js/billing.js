// Hộp thoại nâng cấp gói Cao cấp (dùng ở trình chỉnh sửa và trang "Thiệp của tôi").
// Cần: common.js, invite-render.js, plans.js; với chuyển khoản thủ công cần thêm /vendor/qrcode.js + qr.js.
window.Billing = (function () {
  'use strict';
  const { api, toast, esc, modal, copy } = App;
  const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;

  function featureTable() {
    return `<table class="plan-table">
      <thead><tr><th></th><th>Miễn phí</th><th>Cao cấp</th></tr></thead>
      <tbody>${Plans.FEATURES.map(([f, a, b]) => `<tr><td>${esc(f)}</td><td>${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join('')}</tbody>
    </table>`;
  }

  /**
   * @param {{id:number|string, title:string, onPaid?:Function}} opts
   */
  async function upgradeModal({ id, title, onPaid }) {
    let info;
    try {
      info = await api('/api/billing');
    } catch (e) {
      toast(e.message, 'error');
      return;
    }
    let poll = null;
    modal(`
      <div data-step="offer">
        <h2>Nâng cấp gói Cao cấp</h2>
        <p style="color:var(--muted);margin-top:-6px">Cho thiệp <b>${esc(title)}</b> · thanh toán một lần, dùng mãi cho thiệp này.</p>
        ${featureTable()}
        <div class="price-box">
          ${info.discount ? `<s>${vnd(info.price)}</s>` : ''}<b>${vnd(info.amount)}</b>
          ${info.partner ? `<span class="pill yes">Giảm ${info.partner.discountPct}% – giới thiệu bởi ${esc(info.partner.name)}</span>` : ''}
        </div>
        ${info.partner ? '' : `<details class="ref-box"><summary>Bạn có mã giới thiệu của studio / wedding planner?</summary>
          <label class="field" style="margin-top:10px"><span>Mã giới thiệu</span><input name="partnerCode" maxlength="30" autocomplete="off" placeholder="vd. studio-mai"></label></details>`}
        ${info.method ? '' : '<p class="alert warn" style="margin-top:14px">Website chưa bật thanh toán trực tuyến. Vui lòng liên hệ bộ phận hỗ trợ để được nâng cấp.</p>'}
        <p class="form-error" data-err></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close>Để sau</button>
          <button type="button" class="btn btn-primary" data-pay${info.method ? '' : ' disabled'}>${info.method === 'bank' ? 'Lấy thông tin chuyển khoản' : `Thanh toán ${vnd(info.amount)}`}</button>
        </div>
        ${info.method === 'payos' ? '<p class="hint" style="text-align:right;margin:8px 0 0">Chuyển khoản qua mã VietQR bằng app ngân hàng bất kỳ – thiệp được nâng cấp ngay khi tiền về.</p>' : ''}
      </div>
      <div data-step="bank" hidden></div>
      <div data-step="done" hidden>
        <h2>Đã nâng cấp gói Cao cấp ♥</h2>
        <p style="color:var(--muted)">Cảm ơn bạn! Thiệp <b>${esc(title)}</b> đã mở khoá toàn bộ tính năng Cao cấp. Khách mời sẽ thấy ngay khi mở lại thiệp.</p>
        <div class="modal-actions"><button type="button" class="btn btn-primary" data-close>Tuyệt vời</button></div>
      </div>`, {
      onMount(el) {
        const err = el.querySelector('[data-err]');
        const payBtn = el.querySelector('[data-pay]');
        const showDone = () => {
          clearInterval(poll);
          el.querySelectorAll('[data-step]').forEach((s) => { s.hidden = s.dataset.step !== 'done'; });
          onPaid?.();
        };
        payBtn.addEventListener('click', async () => {
          err.textContent = '';
          payBtn.disabled = true;
          try {
            const partnerCode = el.querySelector('[name="partnerCode"]')?.value.trim() || undefined;
            const res = await api(`/api/invitations/${id}/upgrade`, { method: 'POST', body: { partnerCode } });
            if (res.paid) return showDone();
            if (res.checkoutUrl) { location.href = res.checkoutUrl; return; }
            if (res.bank) {
              showBank(el, res);
              poll = setInterval(async () => {
                try {
                  const { order } = await api(`/api/orders/${res.order.code}`);
                  if (order.status === 'paid') showDone();
                } catch { /* thử lại lần sau */ }
              }, 6000);
            }
          } catch (e) {
            err.textContent = e.message;
            payBtn.disabled = false;
          }
        });
      },
      onClose() { clearInterval(poll); },
    });
  }

  function showBank(el, { order, bank }) {
    const box = el.querySelector('[data-step="bank"]');
    const row = (label, value, copyValue) => `<div class="pay-row"><span>${label}</span><b>${esc(value)}</b>${copyValue ? `<button type="button" class="btn btn-text btn-sm" data-copy="${esc(copyValue)}">Sao chép</button>` : ''}</div>`;
    box.innerHTML = `
      <h2>Chuyển khoản để nâng cấp</h2>
      <p style="color:var(--muted);margin-top:-6px">Quét mã bằng app ngân hàng – số tiền và nội dung đã được điền sẵn. Vui lòng giữ nguyên nội dung chuyển khoản <b>${esc(bank.memo)}</b>.</p>
      <div class="pay-grid">
        <div class="qr-big" style="max-width:220px;margin:0">${window.QR ? QR.svg(bank.qr, { label: 'Mã QR chuyển khoản' }) : ''}</div>
        <div>
          ${row('Ngân hàng', bank.bankName)}
          ${row('Số tài khoản', bank.account, bank.account)}
          ${bank.holder ? row('Chủ tài khoản', bank.holder) : ''}
          ${row('Số tiền', vnd(order.amount), String(order.amount))}
          ${row('Nội dung', bank.memo, bank.memo)}
        </div>
      </div>
      <p class="alert info" style="margin-top:14px">Thiệp sẽ được nâng cấp sau khi chúng tôi xác nhận đã nhận tiền (thường trong giờ làm việc). Cửa sổ này tự cập nhật – bạn cũng có thể đóng lại, chúng tôi sẽ gửi email khi xong.</p>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Đóng</button></div>`;
    box.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy).then(() => toast('Đã sao chép', 'ok'))));
    el.querySelectorAll('[data-step]').forEach((s) => { s.hidden = s.dataset.step !== 'bank'; });
  }

  return { upgradeModal, featureTable, vnd };
})();
