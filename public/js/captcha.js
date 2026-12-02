// Gắn Cloudflare Turnstile vào biểu mẫu (chỉ khi website đã cấu hình khoá captcha).
window.Captcha = (function () {
  'use strict';
  let loading;

  function load() {
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        window.__turnstileReady = () => resolve(window.turnstile);
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__turnstileReady';
        s.async = true;
        s.onerror = () => { loading = null; reject(new Error('Không tải được captcha. Kiểm tra kết nối mạng.')); };
        document.head.appendChild(s);
      });
    }
    return loading;
  }

  const NONE = { enabled: false, token: () => '', reset() {} };

  /**
   * @param {HTMLElement} container nơi hiển thị ô xác minh
   * @param {string|null} siteKey khoá công khai; null = captcha đang tắt
   */
  async function mount(container, siteKey, { theme = 'light' } = {}) {
    if (!siteKey || !container) return NONE;
    try {
      const ts = await load();
      const id = ts.render(container, { sitekey: siteKey, theme, appearance: 'interaction-only' });
      return {
        enabled: true,
        token: () => ts.getResponse(id) || '',
        reset: () => { try { ts.reset(id); } catch { /* widget đã bị gỡ */ } },
      };
    } catch (err) {
      container.textContent = err.message;
      return { enabled: true, token: () => '', reset() {} };
    }
  }

  return { mount, NOT_READY: 'Đang xác minh bạn không phải robot, vui lòng đợi giây lát rồi bấm lại.' };
})();
