// Trang báo cáo riêng của đối tác giới thiệu (mở bằng link bí mật /doi-tac/<token>, không cần đăng nhập)
(function () {
  'use strict';
  const { api, esc, toast, copy, formatTime } = App;
  const $ = (id) => document.getElementById(id);
  const vnd = (n) => `${Number(n || 0).toLocaleString('vi-VN')}đ`;
  const num = (n) => Number(n || 0).toLocaleString('vi-VN');
  const token = location.pathname.split('/').pop();

  async function init() {
    let data;
    try {
      data = await api(`/api/partner/${encodeURIComponent(token)}`);
    } catch (e) {
      $('pSub').textContent = e.message;
      return;
    }
    const { partner: p, orders } = data;
    document.title = `${p.name} – Báo cáo đối tác`;
    $('pName').textContent = p.name;
    $('pSub').textContent = p.active
      ? `Mã giới thiệu ${p.code} · khách được giảm ${p.discountPct}% · bạn nhận ${p.commissionPct}% hoa hồng`
      : 'Chương trình giới thiệu của bạn đang tạm dừng – vui lòng liên hệ chúng tôi.';

    $('content').innerHTML = `
      <div class="card ref-card">
        <div>
          <h2>Link giới thiệu của bạn</h2>
          <p>Gửi link này hoặc in mã QR cho cô dâu chú rể. Ai đăng ký tài khoản qua link trong vòng 60 ngày sẽ được ${p.discountPct ? `<b>giảm ${p.discountPct}%</b> khi nâng cấp gói Cao cấp` : 'ghi nhận là khách của bạn'}; bạn nhận <b>${p.commissionPct}%</b> trên mỗi đơn họ thanh toán. Khách cũng có thể tự nhập mã <b>${esc(p.code)}</b> khi nâng cấp.</p>
          <div class="share-box"><input class="input" readonly value="${esc(p.link)}"><button type="button" class="btn btn-primary" data-copy>Sao chép</button></div>
        </div>
        <div class="qr-big">${window.QR ? QR.svg(p.link, { label: 'Mã QR link giới thiệu' }) : ''}</div>
      </div>
      <div class="kpis">
        <div class="kpi card"><span>Người đăng ký qua bạn</span><b>${num(p.users)}</b></div>
        <div class="kpi card"><span>Đơn đã thanh toán</span><b>${num(p.orders)}</b><small style="display:block;color:var(--muted);font-size:12.5px">${vnd(p.revenue)} doanh thu</small></div>
        <div class="kpi card"><span>Hoa hồng đã nhận</span><b>${vnd(p.paidOut)}</b></div>
        <div class="kpi card"><span>Hoa hồng chờ thanh toán</span><b style="color:var(--brand)">${vnd(p.owed)}</b></div>
      </div>
      <h2 style="font-size:18px;margin:26px 0 12px">Đơn hàng từ khách của bạn</h2>
      <div class="card table-wrap">
        <table class="tbl">
          <thead><tr><th>Mã đơn</th><th>Ngày thanh toán</th><th>Khách trả</th><th>Hoa hồng</th></tr></thead>
          <tbody>${orders.length ? orders.map((o) => `<tr><td>#${o.code}</td><td>${formatTime(o.paidAt)}</td><td>${vnd(o.amount)}</td><td><b>${vnd(o.commission)}</b></td></tr>`).join('')
            : '<tr><td colspan="4" class="empty-sm">Chưa có đơn nào – hãy chia sẻ link giới thiệu nhé!</td></tr>'}</tbody>
        </table>
      </div>
      <p class="hint" style="margin-top:14px">Hoa hồng được tổng hợp và chuyển khoản định kỳ theo thoả thuận. Đây là link báo cáo riêng của bạn – đừng chia sẻ công khai.</p>`;
    $('content').querySelector('[data-copy]').addEventListener('click', () => copy(p.link).then(() => toast('Đã sao chép link giới thiệu', 'ok')));
    $('content').querySelector('input').addEventListener('focus', (e) => e.target.select());
  }

  init();
})();
