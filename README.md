# Thiệp Hỷ – Website tạo thiệp cưới online

Khách hàng đăng ký tài khoản, chọn mẫu, điền thông tin và nhận một đường link thiệp cưới để gửi cho khách mời.
Khách mời mở link trên điện thoại, xác nhận tham dự và gửi lời chúc.

## Chạy thử

Cần Node.js 22.13 trở lên (dùng SQLite có sẵn trong Node, không cần cài cơ sở dữ liệu).

```bash
npm install
npm run seed      # tạo tài khoản demo, tài khoản quản trị và thiệp mẫu tại /thiep/demo
npm start         # http://localhost:3000
```

Trên Windows, nếu PowerShell báo lỗi "running scripts is disabled", dùng `npm.cmd start` thay cho `npm start`.

Tài khoản do `npm run seed` tạo (chỉ để chạy thử, seed bị chặn khi `NODE_ENV=production`):

| Tài khoản | Mật khẩu | Dùng để |
|---|---|---|
| `demo@example.com` | `demo12345` | Thử tạo/sửa thiệp |
| `admin@example.com` | `admin12345` | Thử trang quản trị `/admin` |

Thiệp `/thiep/demo` do seed tạo ở gói Cao cấp, có bật album khách và song ngữ. Thiệp mới tạo ở gói Miễn phí.

Khi chưa cấu hình SMTP, email quên mật khẩu được in ra cửa sổ chạy server – bấm link trong đó để thử.

`npm test` chạy bộ kiểm thử (âm lịch, chống chèn mã, luồng tạo thiệp – xuất bản – RSVP, phân quyền, tải tệp,
quên mật khẩu, captcha, quản trị, lưu trữ cloud, sao lưu, gói Cao cấp với máy chủ PayOS giả lập, chuyển khoản,
đối tác giới thiệu, album khách, xếp bàn, song ngữ, SEO: robots, sitemap, thẻ meta, JSON-LD, noindex thiệp, liên kết nội bộ).

Cấu hình: sao chép `.env.example` thành `.env` và điền giá trị – các lệnh `npm` tự đọc tệp này.

## Tính năng

**Cho khách hàng (cô dâu, chú rể)**
- Đăng ký / đăng nhập, quản lý nhiều thiệp
- 7 mẫu: Hồng Phấn, Song Hỷ (đỏ – vàng truyền thống), Thanh Lịch (miễn phí) và Đêm Sao, Vườn Xanh, Hoài Niệm, Sen Hồng (Cao cấp)
- **Màu chủ đạo & phông chữ tự chọn** (Cao cấp): bảng màu gợi ý + chọn màu bất kỳ, 6 phông chữ viết tay và 5 phông tiêu đề (đều hỗ trợ tiếng Việt)
- Trình chỉnh sửa có xem trước trực tiếp trên khung điện thoại, tự động lưu
- Thông tin cô dâu chú rể, bố mẹ hai bên, nhiều sự kiện (vu quy, thành hôn, tiệc cưới…)
- Ngày âm lịch tính tự động ("Tức ngày 09 tháng 01 năm Đinh Mùi")
- Ảnh bìa, album ảnh (ảnh lớn được thu nhỏ ngay trên trình duyệt trước khi tải lên)
- Chuyện tình yêu, nhạc nền
- Hộp mừng cưới: chọn ngân hàng + nhập số tài khoản là tự có mã **VietQR** (quét bằng app mọi ngân hàng), khách bấm "Lưu ảnh QR"; vẫn tải được ảnh QR riêng
- Thứ tự tên chú rể trước / cô dâu trước (thiệp nhà trai / nhà gái)
- Đường link tuỳ chỉnh: `/thiep/ten-cua-ban`, bản nháp / xuất bản
- Trang Khách mời: thống kê, danh sách RSVP, lọc, xuất CSV mở bằng Excel; duyệt / ẩn lời chúc
- **Danh sách khách**: mỗi khách một link riêng (`/thiep/ten?k=MÃ`) – bìa hiện tên khách, biết ai **đã mở thiệp / chưa mở / chưa phản hồi** để nhắc;
  nhóm, nhà trai / nhà gái, số người dự kiến; sao chép lời mời kèm link, mã QR riêng từng khách; khách mở lại link sửa được phản hồi cũ
- **Nhập khách từ Excel**: tệp .xlsx / .csv hoặc dán thẳng từ Excel / Google Sheets, tự nhận cột, xem trước, bỏ tên trùng (đọc ngay trên trình duyệt)
- **Mã QR của link thiệp** để in lên thiệp giấy / bảng chào (tải PNG hoặc SVG khổ lớn)
- **Email báo ngay** cho cô dâu chú rể khi có khách xác nhận hoặc gửi lời chúc (bật/tắt từng loại, tối đa 30 email/thiệp/ngày)
- **Song ngữ Việt – Anh**: khách chọn VI / EN trên thiệp; trình duyệt tiếng nước ngoài tự mở bản tiếng Anh; chọn ngôn ngữ cho link riêng từng khách;
  câu tiếng Anh mặc định và tự dịch tên sự kiện quen thuộc (Lễ Thành Hôn → Wedding Ceremony…)
- **Xếp bàn tiệc** (trang Khách mời → Xếp bàn): thêm bàn, kéo thả hoặc bấm chọn để xếp, tự xếp theo nhà trai / nhà gái và nhóm,
  cảnh báo quá chỗ, in sơ đồ kèm bảng tra cứu tên → bàn cho lễ tân, tải CSV; tuỳ chọn cho khách thấy "Bàn của bạn" trên link riêng
- **Album ảnh của khách**: khách gửi ảnh chụp trong đám cưới ngay trên thiệp (ảnh được thu nhỏ trên điện thoại trước khi tải),
  tuỳ chọn duyệt trước khi hiện, tải toàn bộ về dạng .zip; ảnh khách gửi không tính vào dung lượng của chủ thiệp

**Gói Miễn phí / Cao cấp**
- Miễn phí: 3 mẫu cơ bản, album 6 ảnh, album khách 30 ảnh, có dòng "Tạo thiệp tại …" cuối thiệp; đầy đủ RSVP, lời chúc, VietQR, link riêng, xếp bàn, song ngữ
- Cao cấp (thanh toán một lần cho mỗi thiệp, giá đặt bằng `PREMIUM_PRICE`): thêm 4 mẫu, màu & phông chữ, nhạc nền, album 20 ảnh, album khách 1.000 ảnh, bỏ dòng giới thiệu
- Chủ thiệp thử mọi tính năng Cao cấp trong trình chỉnh sửa; khách mời thấy bản Miễn phí cho tới khi nâng cấp (chủ thiệp được nhắc khi xuất bản)
- Thanh toán **PayOS** (VietQR, tự nâng cấp khi webhook báo tiền về, trang kết quả tự hỏi lại PayOS nếu webhook chậm)
  hoặc **chuyển khoản thủ công** (hiện mã VietQR có sẵn số tiền + nội dung, quản trị viên bấm xác nhận); email biên nhận
- **Đối tác giới thiệu** (studio, wedding planner): link `/?ref=mã` (ghi nhớ 60 ngày) hoặc nhập mã khi nâng cấp → khách được giảm giá,
  đối tác nhận hoa hồng; mỗi đối tác có trang báo cáo riêng `/doi-tac/<mã bí mật>` kèm mã QR link giới thiệu

**Tài khoản & an toàn**
- **Đăng nhập bằng Google** (tự liên kết với tài khoản cùng email; tài khoản tạo bằng Google có thể đặt thêm mật khẩu)
- Quên mật khẩu qua email (link dùng một lần, hết hạn sau 60 phút, đăng xuất mọi thiết bị khi đổi)
- Đổi mật khẩu, tự xoá vĩnh viễn tài khoản cùng toàn bộ dữ liệu và ảnh
- Chống spam form đăng ký, quên mật khẩu, RSVP, lời chúc: Cloudflare Turnstile + ô bẫy bot + giới hạn tần suất theo IP
- Tuỳ chọn duyệt lời chúc trước khi hiển thị
- Hạn mức dung lượng ảnh/nhạc cho mỗi tài khoản (mặc định 300MB)
- Trang Điều khoản sử dụng (`/dieu-khoan`) và Chính sách bảo mật (`/chinh-sach-bao-mat`); bắt buộc đồng ý khi đăng ký

**Cho chủ website (`/admin`)**
- Tổng quan: số người dùng, thiệp, lượt xem, RSVP, dung lượng; trạng thái cấu hình email / captcha / cloud / sao lưu
- Người dùng: tìm kiếm, khoá / mở khoá, cấp / bỏ quyền quản trị, xoá
- Thiệp cưới: lọc theo trạng thái, khoá thiệp kèm lý do (chủ thiệp thấy lý do, khách không mở được), xoá
- Sao lưu: danh sách bản sao lưu, nút "Sao lưu ngay"
- Doanh thu, số thiệp Cao cấp, hoa hồng chưa trả; tặng / thu hồi gói Cao cấp cho từng thiệp
- Đơn hàng: lọc, tìm theo mã / email, xác nhận đã nhận tiền (chuyển khoản), huỷ; đơn chuyển khoản chưa trả tự hết hạn sau 7 ngày
- Đối tác: tạo mã giới thiệu, % giảm giá cho khách, % hoa hồng, tạm dừng, ghi nhận đã trả hoa hồng, sao chép link báo cáo

**Tìm kiếm & SEO** (để website lên Google / Cốc Cốc / Bing)
- Trang chủ dựng sẵn trên máy chủ (mẫu thiệp, bảng giá, hỏi đáp có trong HTML – công cụ tìm kiếm đọc được ngay)
- Thư viện mẫu `/mau-thiep-cuoi` và trang riêng từng mẫu `/mau-thiep-cuoi/<mẫu>` (ảnh chụp mẫu, mô tả, hợp với ai)
- Cẩm nang `/cam-nang`: 6 bài viết (thiệp cưới online, cách ghi thiệp, lời mời hay, ghi ngày âm lịch, tiền mừng cưới, checklist), có mục lục
- Công cụ miễn phí `/cong-cu`: **đổi ngày âm ↔ dương** (Can Chi ngày / tháng / năm, câu ghi trên thiệp, lịch tháng)
  và **tạo mã QR mừng cưới** (VietQR, tải PNG) – nội dung hữu ích để có lượt tìm kiếm và liên kết trỏ về
- `/robots.txt`, `/sitemap.xml`, `/site.webmanifest`; mỗi trang có tiêu đề, mô tả, canonical, Open Graph / Zalo, Twitter Card,
  dữ liệu có cấu trúc JSON-LD (Organization, WebSite, WebApplication + giá, FAQPage, BreadcrumbList, Article, ItemList)
- Ảnh chia sẻ 1200×630 riêng cho từng trang, biểu tượng ứng dụng (`npm run snapshots`)
- Thiệp của khách (`/thiep/*`), trang xem trước và ảnh tải lên luôn **noindex** – không lộ thông tin cá nhân lên Google
- Nén gzip, mã xác minh Google Search Console / Bing và Google Analytics 4 đặt qua biến môi trường
  (có GA thì chính sách bảo mật tự ghi rõ; không có thì website không dùng công cụ theo dõi nào)

**Cho khách mời**
- Bìa thiệp mở cửa kèm "Trân trọng kính mời [tên khách]"
- Lịch tháng, đồng hồ đếm ngược, chỉ đường Google Maps, thêm vào lịch
- Xác nhận tham dự, sổ lưu bút, sao chép số tài khoản mừng cưới
- Ảnh xem trước khi chia sẻ link (Open Graph) dùng ảnh bìa, chưa có ảnh bìa thì dùng ảnh của mẫu thiệp

## Giao diện

Phong cách "Hỷ sự đương đại": đỏ son, vàng kim, nền kem; hoạ tiết bụi vàng, chữ 囍, đồng tiền lồng và dải hoa văn.

- Phông chữ: **Prata** (tiêu đề), **Be Vietnam Pro** (nội dung), **Great Vibes** (chữ lồng tên). Tự phục vụ ở `public/fonts`,
  chỉ gồm bộ Latin và tiếng Việt, khai báo trong `public/css/fonts.css`.
- Màu, phông chữ, bo góc là biến CSS ở đầu `public/css/app.css` (`--red`, `--gold`, `--cream`, `--f-display`…).
  Tên cũ `--brand`, `--bg` vẫn dùng được.
- Thư viện giao diện, tự phục vụ ở `public/vendor` (không gọi CDN):
  - [Motion](https://motion.dev): hiệu ứng theo cuộn, parallax, đếm số (`window.Motion`);
  - [Lenis](https://lenis.darkroom.engineering): cuộn trang mượt trên các trang giới thiệu;
  - [Lucide](https://lucide.dev): bộ icon dạng sprite `public/img/icons.svg`, dùng bằng `<svg class="i"><use href="/img/icons.svg#tên"/></svg>`.
- Hiệu ứng: tiêu đề hiện dần từng chữ, điện thoại "sống" tự cuộn thiệp thật, bụi vàng lấp lánh, 3 bước có điện thoại dính theo cuộn,
  thẻ mẫu nghiêng 3D, xem nhanh mẫu, chuyển trang mượt (View Transitions). Tất cả tắt khi máy bật "giảm chuyển động".
- Trang quản lý (thiệp của tôi, khách mời, quản trị) dùng khung có thanh bên; trên điện thoại thanh bên thành menu trượt.

Sau khi cập nhật các gói phông chữ / thư viện trong `devDependencies`, chạy `npm run vendor` để chép lại vào `public/`
(cần icon mới thì thêm tên vào `ICONS` trong `scripts/vendor.js`). Các tệp đã chép được commit sẵn nên chạy website không cần bước này.

## Cấu trúc

```
server.js                 Express: trang, API, xác thực, tải tệp
db.js                     Bảng SQLite + câu lệnh truy vấn
seed.js                   Dữ liệu chạy thử
lib/storage.js            Lưu tệp trên ổ đĩa hoặc cloud S3/R2
lib/mailer.js             Gửi email (SMTP)
lib/captcha.js            Cloudflare Turnstile + bẫy bot
lib/backup.js             Sao lưu CSDL tự động
lib/accounts.js           Mật khẩu, xoá thiệp / tài khoản kèm tệp
lib/admin.js              API trang quản trị
lib/notify.js             Email báo khách xác nhận / gửi lời chúc
lib/google.js             Đăng nhập bằng Google (OAuth + PKCE)
lib/billing.js            Gói Cao cấp: giá, PayOS (tạo link, webhook), chuyển khoản, đối tác giới thiệu
lib/album.js              Album ảnh khách gửi (vé tải ảnh, duyệt, tải .zip)
lib/seating.js            Lưu sơ đồ xếp bàn, số bàn trên link riêng của khách
lib/site.js               Trang giới thiệu (trang chủ, mẫu thiệp, cẩm nang, công cụ), thẻ SEO, JSON-LD, robots.txt, sitemap.xml
lib/content/templates.js  Nội dung trang giới thiệu từng mẫu thiệp
lib/content/articles.js   Bài viết cẩm nang
scripts/snapshots.js      Chụp ảnh chia sẻ, ảnh mẫu thiệp, biểu tượng bằng Chrome/Edge chạy ẩn (khung ảnh ở scripts/og/)
scripts/vendor.js         Chép phông chữ, Motion, Lenis và icon Lucide từ node_modules vào public/ (`npm run vendor`)
scripts/make-admin.js     Cấp quyền quản trị cho một email
scripts/migrate-uploads.js  Chuyển ảnh cũ từ máy chủ lên cloud
lib/renderer-node.js      Nạp bộ dựng thiệp vào Node (seed, test)
views/                    Trang HTML (trang chủ, đăng nhập, bảng điều khiển, chỉnh sửa, khách mời, thiệp)
public/js/invite-render.js  Dựng HTML thiệp từ dữ liệu – dùng chung cho thiệp thật và xem trước
public/js/invite-page.js    Tương tác trên thiệp (bìa, nhạc, RSVP, lời chúc, album…)
public/js/lunar.js          Đổi dương lịch ↔ âm lịch, Can Chi ngày / tháng / năm
public/js/site.js           Hiệu ứng trang giới thiệu: menu, cuộn mượt, hiện dần, điện thoại tự cuộn, bụi vàng, lọc mẫu, xem nhanh
public/js/common.js         Tiện ích trang quản lý: gọi API, thông báo, hộp thoại, thanh bên
public/js/tools.js          Công cụ đổi ngày âm dương và tạo mã QR mừng cưới
public/img/og, public/img/tpl  Ảnh chia sẻ và ảnh mẫu thiệp do `npm run snapshots` tạo
public/js/qr.js             Mã VietQR + vẽ mã QR (SVG/PNG)
public/js/sheet.js          Đọc Excel .xlsx / CSV trên trình duyệt
public/js/plans.js          Giới hạn gói Miễn phí / Cao cấp – dùng chung cho máy chủ và trình duyệt
public/js/billing.js        Hộp thoại nâng cấp (bảng so sánh, mã giới thiệu, VietQR chuyển khoản)
public/js/seating.js        Sơ đồ xếp bàn (kéo thả, tự xếp, in)
public/css/invite.css       Giao diện 7 mẫu thiệp
public/css/app.css          Giao diện website và trang quản lý (biến màu, phông chữ, hiệu ứng)
public/css/fonts.css, public/fonts/  Phông chữ tự phục vụ (do `npm run vendor` tạo)
public/vendor/              Motion, Lenis (do `npm run vendor` tạo)
public/img/icons.svg        Bộ icon Lucide (do `npm run vendor` tạo)
data/                     Cơ sở dữ liệu và ảnh/nhạc đã tải lên (tự tạo khi chạy)
```

Thêm mẫu thiệp mới: thêm một mục vào `TEMPLATES` trong `invite-render.js` (thêm `premium: true` nếu là mẫu Cao cấp), một khối `.theme-<tên>` trong `invite.css`,
phần giới thiệu trong `lib/content/templates.js`, rồi chạy `npm run snapshots` (server đang chạy) để có ảnh mẫu và ảnh chia sẻ.
Thêm bài cẩm nang: thêm một mục vào `ARTICLES` trong `lib/content/articles.js` (`slug`, `title`, `description` 70–200 ký tự,
`published`, `updated`, `body` HTML chia mục bằng `<h2>`, đặt `{{CTA}}` ở chỗ muốn chèn khối mời tạo thiệp),
rồi chạy `npm run snapshots` để tạo ảnh chia sẻ. Bài mới tự có trong sitemap, trang cẩm nang và chân trang.
Đổi quyền lợi từng gói: sửa `LIMITS` và `FEATURES` trong `public/js/plans.js`.

## Biến môi trường

Xem đầy đủ kèm ví dụ trong `.env.example`.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `3000` | Cổng chạy |
| `NODE_ENV` | – | Đặt `production` khi chạy thật (cookie Secure, cache, chặn seed) |
| `BASE_URL` | tự nhận | Địa chỉ website – **bắt buộc khi production** để gửi link đặt lại mật khẩu |
| `TRUST_PROXY` | – | Đặt `1` khi chạy sau Nginx / proxy / Cloudflare |
| `DATA_DIR` | `./data` | Nơi lưu CSDL, tệp tải lên và bản sao lưu |
| `SITE_NAME` | `Thiệp Hỷ` | Tên hiển thị |
| `CONTACT_EMAIL` | – | Email liên hệ hiển thị trong điều khoản / chính sách |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | – | Gửi email (quên mật khẩu, báo khách phản hồi) |
| `NOTIFY_DAILY_LIMIT` | `30` | Số email báo tin tối đa mỗi thiệp mỗi ngày |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | – | Bật "Tiếp tục với Google" (redirect URI: `<BASE_URL>/auth/google/callback`) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | – | Bật captcha Cloudflare Turnstile |
| `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`, `S3_PUBLIC_URL` | – | Lưu ảnh trên Cloudflare R2 / S3 |
| `UPLOAD_QUOTA_MB` | `300` | Dung lượng tối đa mỗi tài khoản |
| `BACKUP_INTERVAL_HOURS` | `24` | Chu kỳ sao lưu (0 = tắt) |
| `BACKUP_KEEP` | `14` | Số bản sao lưu giữ lại |
| `PREMIUM_PRICE` | `199000` | Giá gói Cao cấp cho mỗi thiệp (đồng) |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | – | Thanh toán PayOS, tự xác nhận (webhook: `<BASE_URL>/api/payos/webhook`) |
| `PAY_BANK_BIN`, `PAY_BANK_ACCOUNT`, `PAY_BANK_HOLDER` | – | Chuyển khoản thủ công qua VietQR khi chưa dùng PayOS |
| `GOOGLE_SITE_VERIFICATION` | – | Mã xác minh Google Search Console (phần `content` của thẻ meta) |
| `BING_SITE_VERIFICATION` | – | Mã xác minh Bing Webmaster Tools (thẻ `msvalidate.01`) |
| `GA_MEASUREMENT_ID` | – | Google Analytics 4 (`G-XXXXXXX`); không đặt = không theo dõi |

## Trước khi đưa lên mạng

1. Chạy sau HTTPS (Nginx/Caddy) với `NODE_ENV=production`, `TRUST_PROXY=1`, `BASE_URL=https://ten-mien-cua-ban`.
2. Cấu hình SMTP (email quên mật khẩu, báo khách phản hồi) và khoá Cloudflare Turnstile (captcha).
   Nếu muốn đăng nhập bằng Google: tạo OAuth client trong Google Cloud Console (hướng dẫn trong `.env.example`),
   khai báo redirect URI `https://ten-mien-cua-ban/auth/google/callback` và hoàn tất màn hình xin quyền (OAuth consent screen).
3. Tạo bucket Cloudflare R2 / S3, điền biến `S3_*`, rồi chạy `npm run migrate-uploads` nếu đã có ảnh trên máy.
4. Đăng ký tài khoản của bạn trên website, rồi chạy `npm run make-admin -- email@cua-ban.com` để có quyền quản trị.
5. Đặt `CONTACT_EMAIL`, đọc lại và chỉnh `views/terms.html`, `views/privacy.html` cho đúng thực tế
   (đây là bản mẫu – nên nhờ người có chuyên môn pháp lý rà soát).
6. Thanh toán: đặt `PREMIUM_PRICE`; với PayOS điền 3 khoá `PAYOS_*` và khai báo webhook `https://ten-mien-cua-ban/api/payos/webhook`
   trong my.payos.vn (PayOS gửi một yêu cầu thử để xác nhận URL – server trả thành công). Nếu chưa có PayOS, điền `PAY_BANK_*`
   rồi vào `/admin` → Đơn hàng để xác nhận các khoản chuyển khoản. Bổ sung chính sách hoàn tiền trong `views/terms.html` (mục 3).
7. Lên Google (SEO): `BASE_URL` phải là tên miền thật có HTTPS – mọi link canonical, sitemap, ảnh chia sẻ dùng địa chỉ này.
   - Google Search Console: thêm website (loại "Tiền tố URL"), chọn xác minh bằng thẻ HTML, chép mã vào `GOOGLE_SITE_VERIFICATION`,
     khởi động lại rồi bấm Xác minh; vào Sơ đồ trang web → gửi `sitemap.xml`. Bing Webmaster Tools: nhập từ Search Console
     hoặc dùng `BING_SITE_VERIFICATION` (kết quả Bing cũng dùng cho DuckDuckGo, Yahoo).
   - Mở thử link trang chủ / một mẫu thiệp trong Zalo, Facebook để kiểm tra ảnh chia sẻ (Facebook: công cụ Sharing Debugger).
   - Tạo Google Business Profile (nếu có địa chỉ / số điện thoại), trang Facebook, kênh TikTok trỏ về website.
   - Liên kết trỏ về: nhờ studio, wedding planner, nhà hàng tiệc cưới (đối tác giới thiệu) đặt link website; mỗi thiệp miễn phí
     đã có dòng "Tạo thiệp tại …" ở cuối. Viết thêm bài cẩm nang đều đặn (mỗi tuần 1–2 bài) theo câu hỏi khách hay tìm.
   - Sau khi đổi giao diện mẫu hoặc thêm bài: chạy `npm run snapshots` để cập nhật ảnh.
8. Sao lưu: bản sao lưu nằm ở `data/backups` (kèm bản trên cloud nếu bật S3). Nên sao chép định kỳ ra nơi khác.
   Khôi phục: dừng server, xoá `data/app.db-wal` và `data/app.db-shm` (nếu có), thay `data/app.db` bằng bản sao lưu (đổi tên thành `app.db`), rồi khởi động lại.

Chưa có: thanh toán MoMo / VNPay, xuất hoá đơn điện tử, đăng nhập bằng Zalo, gửi thiệp tự động qua Zalo OA / SMS.
