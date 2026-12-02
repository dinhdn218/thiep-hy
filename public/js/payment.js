// Trang khách quay về sau khi thanh toán ở PayOS: hỏi máy chủ đơn đã được trả chưa.
(function () {
  'use strict';
  const { api, esc } = App;
  const box = document.getElementById('box');
  const params = new URLSearchParams(location.search);
  const code = params.get('order') || '';
  const cancelled = params.has('cancel');
  const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
  let tries = 0;

  function view(kind, icon, title, text, actions) {
    box.className = `card pay-result ${kind}`;
    box.innerHTML = `<div class="icon">${icon}</div><h1>${title}</h1><p>${text}</p><div class="actions">${actions}</div>`;
  }
  const editor = (o) => (o?.invitationId ? `/editor/${o.invitationId}` : '/dashboard');

  async function check() {
    let order;
    try {
      ({ order } = await api(`/api/orders/${encodeURIComponent(code)}`));
    } catch (e) {
      view('fail', '!', 'Không tìm thấy đơn hàng', esc(e.message), '<a class="btn btn-primary" href="/dashboard">Về Thiệp của tôi</a>');
      return;
    }
    if (order.status === 'paid') {
      view('ok', '✓', 'Thanh toán thành công',
        `Đã nhận ${vnd(order.amount)} cho đơn <b>${esc(order.memo)}</b>. Thiệp của bạn đã được nâng cấp lên gói Cao cấp – khách mời sẽ thấy đầy đủ ngay khi mở lại thiệp. Biên nhận đã được gửi qua email.`,
        `<a class="btn btn-primary" href="${editor(order)}">Tiếp tục chỉnh sửa thiệp</a><a class="btn btn-ghost" href="/dashboard">Thiệp của tôi</a>`);
      return;
    }
    if (cancelled || order.status === 'cancelled' || order.status === 'expired') {
      view('fail', '×', cancelled ? 'Bạn đã huỷ thanh toán' : 'Đơn hàng không còn hiệu lực',
        'Chưa có khoản tiền nào được trừ. Bạn có thể thử lại bất cứ lúc nào.',
        `<a class="btn btn-primary" href="${editor(order)}?upgrade=1">Thử lại</a><a class="btn btn-ghost" href="/dashboard">Thiệp của tôi</a>`);
      return;
    }
    tries++;
    if (tries < 40) {
      if (tries === 3) {
        box.querySelector('p').textContent = 'Ngân hàng đôi khi cần thêm ít phút để báo tiền về. Trang sẽ tự cập nhật.';
      }
      setTimeout(check, 3000);
      return;
    }
    view('', '⏳', 'Đang chờ xác nhận thanh toán',
      `Chúng tôi chưa nhận được thông báo tiền về cho đơn <b>${esc(order.memo)}</b>. Nếu bạn đã chuyển khoản, thiệp sẽ tự được nâng cấp khi ngân hàng xác nhận và bạn sẽ nhận email. Cần hỗ trợ, hãy gửi mã đơn này cho chúng tôi.`,
      `<button class="btn btn-primary" type="button" data-retry>Kiểm tra lại</button><a class="btn btn-ghost" href="${editor(order)}">Về trình chỉnh sửa</a>`);
    box.querySelector('[data-retry]').addEventListener('click', () => { tries = 30; check(); });
  }

  if (!/^\d{1,12}$/.test(code)) {
    view('fail', '!', 'Thiếu mã đơn hàng', 'Đường link không hợp lệ.', '<a class="btn btn-primary" href="/dashboard">Về Thiệp của tôi</a>');
  } else {
    check();
  }
})();
