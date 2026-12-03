// Bài viết mục Cẩm nang (/cam-nang/<slug>).
// body là HTML: mỗi <h2> trở thành một mục trong "Nội dung bài viết"; {{CTA}} được thay bằng khối mời tạo thiệp.
// Muốn thêm bài: thêm một phần tử vào mảng (bài mới nhất đặt lên đầu), ảnh chia sẻ tạo bằng `npm run snapshots`.
export const ARTICLES = [
  {
    slug: 'thiep-cuoi-online-la-gi',
    title: 'Thiệp cưới online là gì? Cách gửi thiệp cưới qua Zalo, Messenger lịch sự',
    description: 'Thiệp cưới online là gì, có lịch sự không, gửi cho ai và gửi thế nào cho khéo. Kèm tin nhắn mời cưới mẫu và cách tạo thiệp online miễn phí trong 5 phút.',
    published: '2026-12-03',
    updated: '2026-12-03',
    body: `
<p>Vài năm gần đây, bên cạnh tấm thiệp giấy quen thuộc, ngày càng nhiều cặp đôi gửi thêm <b>thiệp cưới online</b> – một đường link mở ra tấm thiệp đầy đủ thông tin ngay trên điện thoại. Bài viết này giải thích thiệp cưới online là gì, khi nào nên dùng, và cách gửi sao cho vẫn giữ được sự trang trọng.</p>

<h2>Thiệp cưới online là gì?</h2>
<p>Thiệp cưới online (còn gọi là thiệp cưới điện tử hay website cưới) là một trang web nhỏ dành riêng cho đám cưới của bạn. Khách mời chỉ cần bấm vào link, không phải cài ứng dụng hay đăng nhập. Khác với việc gửi một tấm ảnh chụp thiệp giấy, thiệp online có thể:</p>
<ul>
  <li>Hiện <b>tên riêng của từng khách</b> trên bìa thiệp, như "Trân trọng kính mời anh Minh".</li>
  <li>Ghi rõ lịch từng buổi lễ (lễ vu quy, lễ thành hôn, tiệc cưới) kèm <b>nút chỉ đường Google Maps</b> và nút thêm vào lịch điện thoại.</li>
  <li>Cho khách <b>xác nhận tham dự</b> và số người đi cùng, giúp bạn chốt số bàn chính xác hơn.</li>
  <li>Có sổ lưu bút để khách gửi lời chúc, album ảnh cưới, nhạc nền và hộp mừng cưới với mã QR chuyển khoản.</li>
  <li>Sửa được bất cứ lúc nào: đổi giờ đón khách hay địa điểm, khách mở lại link là thấy thông tin mới.</li>
</ul>

<h2>Gửi thiệp cưới online có bị coi là thiếu lịch sự?</h2>
<p>Câu trả lời phụ thuộc vào người nhận. Với bạn bè, đồng nghiệp, người ở xa hay khách quen nhắn tin hằng ngày, thiệp online là cách mời tiện lợi và hoàn toàn bình thường. Với ông bà, cô chú lớn tuổi, thầy cô hay cấp trên, nhiều gia đình vẫn coi trọng việc <b>trao thiệp giấy tận tay</b> hoặc ít nhất là gọi điện mời trước.</p>
<p>Cách làm được nhiều cặp đôi chọn là kết hợp cả hai:</p>
<ul>
  <li>In một số lượng thiệp giấy vừa đủ cho người lớn tuổi và khách cần sự trang trọng.</li>
  <li>In <b>mã QR</b> của thiệp online lên thiệp giấy để khách quét là xem được bản đồ, lịch lễ và xác nhận tham dự.</li>
  <li>Gửi link thiệp online cho bạn bè, đồng nghiệp và những người bạn không có dịp gặp trực tiếp.</li>
</ul>
<p>Dù gửi kiểu nào, một lời nhắn riêng có tên người nhận luôn khiến lời mời ấm áp hơn nhiều so với việc dán link vào nhóm chat.</p>

<h2>Cách gửi thiệp cưới qua Zalo, Messenger cho khéo</h2>
<p>Vài nguyên tắc nhỏ giúp lời mời online vẫn chu đáo:</p>
<ul>
  <li><b>Gửi riêng từng người</b> thay vì đăng vào nhóm chung. Nếu thiệp có link riêng theo tên khách, mỗi người sẽ thấy tên mình trên bìa.</li>
  <li><b>Gửi trước 2–4 tuần</b> để khách sắp xếp thời gian, và nhắn nhắc lại 2–3 ngày trước ngày cưới.</li>
  <li><b>Kèm một câu mời bằng lời của bạn</b> trước khi gửi link, đừng chỉ gửi mỗi đường link.</li>
  <li>Với khách quan trọng, gọi một cuộc điện thoại ngắn rồi mới gửi thiệp.</li>
</ul>
<p>Một vài tin nhắn mời cưới mẫu bạn có thể dùng:</p>
<blockquote>Chào anh Minh, cuối tháng này em cưới rồi ạ! Em gửi anh thiệp mời, trong thiệp có giờ và bản đồ đến nhà hàng. Anh sắp xếp đến chung vui cùng vợ chồng em nhé.</blockquote>
<blockquote>Hà ơi, tụi mình chính thức "về chung một nhà" rồi! Gửi cậu tấm thiệp nho nhỏ, nhớ bấm xác nhận giúp mình là cậu đi mấy người nha.</blockquote>
<blockquote>Kính gửi cô Lan, con xin phép gửi cô thiệp mời đám cưới của con vào Chủ Nhật, ngày 14/02/2027. Con rất mong được đón cô đến chung vui cùng gia đình ạ.</blockquote>
<p>Xem thêm nhiều mẫu khác trong bài <a href="/cam-nang/loi-moi-dam-cuoi-hay">lời mời đám cưới hay</a>.</p>

{{CTA}}

<h2>Tạo thiệp cưới online trong 5 phút</h2>
<p>Với Thiệp Hỷ, bạn tạo thiệp hoàn toàn miễn phí theo ba bước:</p>
<ol>
  <li><b>Chọn mẫu thiệp</b> trong <a href="/mau-thiep-cuoi">thư viện mẫu</a>. Thiệp có sẵn nội dung mẫu để bạn sửa cho nhanh.</li>
  <li><b>Điền thông tin</b>: tên cô dâu chú rể, hai bên gia đình, giờ lễ, địa điểm, ảnh cưới. Ngày âm lịch được ghi tự động.</li>
  <li><b>Xuất bản và gửi link</b>: sao chép link chung, hoặc nhập danh sách khách để tạo link riêng có tên từng người.</li>
</ol>
<p>Sau khi gửi, trang quản lý khách cho bạn biết ai đã xác nhận, bao nhiêu người đến, khách nhà trai hay nhà gái, và tải danh sách ra Excel để xếp bàn.</p>

<h2>Câu hỏi thường gặp</h2>
<p><b>Khách mời có cần tải ứng dụng không?</b> Không. Thiệp mở được trên mọi trình duyệt điện thoại và máy tính.</p>
<p><b>Gửi thiệp rồi có sửa được không?</b> Được. Mọi thay đổi hiện ngay khi khách mở lại link, nên bạn không phải gửi lại thiệp mới.</p>
<p><b>Thiệp online có thay được thiệp giấy không?</b> Với nhiều cặp đôi trẻ thì có, nhưng nếu gia đình có nhiều khách lớn tuổi, bạn nên in thêm một ít thiệp giấy và in mã QR của thiệp online lên đó.</p>
`,
  },
  {
    slug: 'cach-ghi-thiep-cuoi',
    title: 'Cách ghi thiệp cưới đúng chuẩn: tên khách mời, ngày âm lịch, địa điểm (kèm mẫu)',
    description: 'Hướng dẫn cách ghi thiệp cưới chi tiết: thông tin hai bên gia đình, thứ bậc con trong nhà, ngày dương và âm lịch, tên khách mời, lễ vu quy, lễ thành hôn. Kèm lỗi thường gặp.',
    published: '2026-12-03',
    updated: '2026-12-03',
    body: `
<p>Một tấm thiệp cưới tuy nhỏ nhưng chứa khá nhiều thông tin, và chỉ cần sai một chữ trong tên hay lệch một ngày âm lịch cũng khiến gia đình phải in lại. Dưới đây là cách ghi thiệp cưới theo thứ tự từng phần, kèm mẫu để bạn đối chiếu.</p>

<h2>Bố cục cơ bản của một tấm thiệp cưới</h2>
<p>Thiệp cưới Việt Nam thường gồm các phần sau:</p>
<ol>
  <li><b>Thông tin hai bên gia đình</b>: họ tên bố mẹ và địa chỉ nhà trai, nhà gái.</li>
  <li><b>Tên cô dâu và chú rể</b>, thường kèm thứ bậc trong gia đình.</li>
  <li><b>Lời mời</b> và tên buổi lễ: lễ vu quy, lễ thành hôn hoặc tiệc cưới.</li>
  <li><b>Thời gian</b>: giờ, thứ, ngày dương lịch và ngày âm lịch tương ứng.</li>
  <li><b>Địa điểm</b> tổ chức lễ hoặc tiệc.</li>
  <li><b>Tên khách mời</b>, viết tay hoặc in riêng cho từng người.</li>
</ol>

<h2>Cách ghi thông tin hai bên gia đình</h2>
<p>Thông tin gia đình ghi theo mẫu "Ông … – Bà …" kèm địa chỉ, ví dụ:</p>
<blockquote>NHÀ TRAI<br>Ông: Nguyễn Văn Hùng<br>Bà: Trần Thị Mai<br>Cầu Giấy, Hà Nội</blockquote>
<p>Theo thói quen phổ biến, <b>thiệp do nhà trai phát</b> đặt thông tin nhà trai bên trái và tên chú rể trước; <b>thiệp do nhà gái phát</b> thì ngược lại: nhà gái bên trái, tên cô dâu trước. Vì vậy nhiều gia đình in hai phiên bản thiệp riêng cho hai bên.</p>
<p>Thứ bậc của cô dâu chú rể trong nhà thường ghi là <b>Trưởng nam, Thứ nam, Út nam</b> (con trai) và <b>Trưởng nữ, Thứ nữ, Út nữ</b> (con gái). Nếu bố hoặc mẹ đã mất, nhiều gia đình vẫn ghi tên kèm chữ "Cố" (ví dụ "Ông: Cố Nguyễn Văn A") hoặc chỉ ghi tên người còn sống – bạn nên hỏi ý kiến người lớn trong nhà.</p>

<h2>Tên các buổi lễ: vu quy, thành hôn, tiệc cưới</h2>
<ul>
  <li><b>Lễ Vu Quy</b>: lễ của nhà gái, ngày con gái về nhà chồng.</li>
  <li><b>Lễ Thành Hôn</b> (hoặc <b>Lễ Tân Hôn</b>): lễ của nhà trai đón dâu về nhà.</li>
  <li><b>Tiệc cưới / Tiệc mừng</b>: buổi tiệc chiêu đãi khách mời, có thể chung hoặc riêng hai bên.</li>
</ul>
<p>Nếu tổ chức nhiều buổi, hãy ghi rõ giờ và địa điểm của từng buổi để khách không nhầm.</p>

<h2>Cách ghi ngày giờ dương lịch và âm lịch</h2>
<p>Thiệp cưới thường ghi ngày dương lịch kèm ngày âm lịch trong ngoặc hoặc ở dòng dưới. Mẫu hay dùng:</p>
<blockquote>Vào lúc 11 giờ 00, Chủ Nhật, ngày 14 tháng 02 năm 2027<br>(Tức ngày 09 tháng 01 năm Đinh Mùi)</blockquote>
<p>Một vài lưu ý:</p>
<ul>
  <li>Ghi <b>giờ đón khách</b> hoặc giờ khai tiệc rõ ràng; nếu ghi giờ làm lễ, hãy chắc chắn khách hiểu nên đến lúc nào.</li>
  <li>Các ngày tháng 1 và đầu tháng 2 dương lịch có thể vẫn thuộc năm âm lịch cũ, nên đừng tự suy năm Can Chi theo năm dương.</li>
  <li>Luôn kiểm tra lại ngày âm bằng công cụ <a href="/cong-cu/doi-ngay-am-duong">đổi ngày âm dương</a> trước khi in.</li>
</ul>
<p>Xem hướng dẫn chi tiết trong bài <a href="/cam-nang/cach-ghi-ngay-am-lich-tren-thiep-cuoi">cách ghi ngày âm lịch trên thiệp cưới</a>.</p>

<h2>Cách ghi tên khách mời</h2>
<p>Tên khách mời là phần thể hiện sự trân trọng nhiều nhất, nên được viết tay nắn nót bằng bút mực, không viết tắt. Cách xưng hô gợi ý:</p>
<ul>
  <li>Người lớn tuổi, cấp trên: <b>"Kính mời: Ông bà Nguyễn Văn A"</b>, <b>"Kính mời: Cô Lan và gia đình"</b>.</li>
  <li>Anh chị, đồng nghiệp: <b>"Trân trọng kính mời: Anh Minh"</b>, <b>"Anh Minh và chị Hà"</b>.</li>
  <li>Bạn bè thân: <b>"Thân mời: Bạn Hà và người thương"</b>.</li>
</ul>
<p>Ngoài phong bì có thể ghi "Kính gửi" kèm tên và địa chỉ nếu gửi qua bưu điện. Với thiệp online, mỗi khách có thể nhận một link riêng và thấy tên mình ngay trên bìa thiệp mà bạn không phải viết tay từng tấm.</p>

{{CTA}}

<h2>Những lỗi thường gặp khi ghi thiệp cưới</h2>
<ul>
  <li><b>Sai ngày âm lịch</b> hoặc sai năm Can Chi, nhất là với đám cưới tháng 1, tháng 2.</li>
  <li><b>Thiếu địa chỉ cụ thể</b>: chỉ ghi tên nhà hàng mà không ghi sảnh, tầng hoặc đường.</li>
  <li><b>Sai chính tả tên</b> khách mời hoặc tên bố mẹ – hãy nhờ người khác đọc soát lại.</li>
  <li><b>Thứ trong tuần không khớp với ngày</b> do sửa ngày nhưng quên sửa thứ.</li>
  <li><b>Gửi thiệp quá sát ngày</b>, khiến khách khó sắp xếp thời gian.</li>
</ul>
<p>Thiệp online giúp tránh phần lớn các lỗi này: thứ và ngày âm được tính tự động, địa điểm có nút chỉ đường, và nếu có sai sót bạn chỉ cần sửa một lần.</p>
`,
  },
  {
    slug: 'loi-moi-dam-cuoi-hay',
    title: 'Lời mời đám cưới hay: 30 mẫu trang trọng, thân mật và dễ thương',
    description: 'Tổng hợp 30 mẫu lời mời đám cưới hay để in trên thiệp hoặc nhắn qua Zalo: trang trọng cho gia đình, thân mật cho bạn bè, dễ thương, hài hước và mẫu song ngữ Việt – Anh.',
    published: '2026-12-03',
    updated: '2026-12-03',
    body: `
<p>Lời mời là phần đầu tiên khách đọc trên thiệp, và cũng là nơi thể hiện cá tính của hai bạn. Dưới đây là 30 mẫu lời mời đám cưới chia theo từng hoàn cảnh. Bạn có thể dùng nguyên văn hoặc sửa lại cho hợp giọng văn của mình.</p>

<h2>Lời mời đám cưới trang trọng</h2>
<p>Phù hợp in trên thiệp gửi ông bà, cô chú, thầy cô, cấp trên và đối tác:</p>
<ol>
  <li>Trân trọng kính mời Quý khách đến dự buổi tiệc chung vui cùng gia đình chúng tôi.</li>
  <li>Sự hiện diện của Quý khách là niềm vinh hạnh cho gia đình chúng tôi.</li>
  <li>Gia đình chúng tôi trân trọng kính mời Quý khách đến dự Lễ Thành Hôn của hai con.</li>
  <li>Kính mời Quý khách đến chung vui và chúc phúc cho hai cháu trong ngày trọng đại.</li>
  <li>Trân trọng báo tin Lễ Vu Quy của con gái chúng tôi và kính mời Quý khách tới dự.</li>
  <li>Thật vinh dự khi được đón tiếp Quý khách trong ngày vui của gia đình.</li>
  <li>Rất mong Quý khách dành chút thời gian quý báu đến chung vui cùng chúng tôi.</li>
</ol>

<h2>Lời mời thân mật cho bạn bè, đồng nghiệp</h2>
<ol start="8">
  <li>Ngày vui của tụi mình sẽ trọn vẹn hơn khi có bạn ở đó.</li>
  <li>Chúng mình cưới rồi! Mời bạn đến chung vui và cùng nâng ly với tụi mình nhé.</li>
  <li>Đến chung vui cùng chúng mình nha – có tiệc ngon, có nhạc hay và có cả hai đứa đang rất hạnh phúc.</li>
  <li>Sau bao năm bạn chứng kiến chuyện tình của tụi mình, giờ là lúc chứng kiến cái kết đẹp nhất.</li>
  <li>Cảm ơn bạn đã đồng hành cùng chúng mình, và mong bạn tiếp tục có mặt trong ngày đặc biệt này.</li>
  <li>Mời anh chị em phòng mình đến dự tiệc cưới của em, nhớ đến sớm để chụp ảnh cùng cô dâu chú rể nhé!</li>
  <li>Một chương mới bắt đầu, và chúng mình muốn bạn có mặt ở trang đầu tiên.</li>
</ol>

<h2>Lời mời dễ thương, hài hước</h2>
<ol start="15">
  <li>Sau nhiều năm "hẹn hò không lương", cuối cùng tụi mình cũng ký hợp đồng trọn đời. Mời bạn đến làm chứng!</li>
  <li>Thông báo: chúng mình chính thức "chốt đơn" nhau. Tiệc mừng xin mời bạn ghé!</li>
  <li>Từ nay bớt đi hai người độc thân, thêm một bữa tiệc thật vui. Bạn đến nhé!</li>
  <li>Cô dâu đã chọn váy, chú rể đã tập cười – chỉ còn thiếu bạn thôi.</li>
  <li>Đến ăn cưới tụi mình đi, hứa không phát biểu quá 5 phút!</li>
  <li>Hai đứa mình quyết định về chung một nhà, mời bạn đến "tân gia" sớm nhất.</li>
</ol>

<h2>Tin nhắn mời cưới qua Zalo, Messenger</h2>
<p>Khi gửi link thiệp online, hãy thêm một câu mời riêng trước đường link:</p>
<ol start="21">
  <li>Chào anh, Chủ Nhật 14/02 tới em cưới ạ. Em gửi anh thiệp mời, trong thiệp có bản đồ và giờ đón khách. Mong anh sắp xếp đến chung vui!</li>
  <li>Hello cậu, tụi mình cưới rồi nè! Thiệp đây nha, cậu bấm xác nhận giúp mình là đi mấy người để mình đặt chỗ nhé.</li>
  <li>Con chào cô chú, con xin phép gửi thiệp mời đám cưới của con. Con rất mong cô chú đến chung vui cùng gia đình ạ.</li>
  <li>Gửi cả nhà thiệp cưới của em, ai ở xa không về được thì để lại lời chúc trong thiệp cho em vui nha!</li>
  <li>Nhắc nhẹ: còn 3 ngày nữa là đám cưới tụi mình rồi. Hẹn gặp bạn tối thứ Bảy nhé!</li>
</ol>

{{CTA}}

<h2>Lời mời song ngữ Việt – Anh</h2>
<p>Dành cho đám cưới có bạn bè, đồng nghiệp nước ngoài:</p>
<ol start="26">
  <li>Together with our families, we joyfully invite you to celebrate our wedding. – Cùng hai bên gia đình, chúng mình hân hoan mời bạn đến chung vui trong ngày cưới.</li>
  <li>Your presence would mean the world to us. – Sự có mặt của bạn là món quà ý nghĩa nhất với chúng mình.</li>
  <li>Please join us as we begin our forever. – Mời bạn đến cùng chúng mình mở đầu hành trình mãi mãi.</li>
  <li>We would be honored to have you celebrate with us. – Thật vinh dự khi được bạn đến chung vui.</li>
  <li>Love, laughter and happily ever after – please come and celebrate with us! – Tình yêu, tiếng cười và hạnh phúc trọn đời – mời bạn đến chung vui!</li>
</ol>
<p>Nếu dùng thiệp online của Thiệp Hỷ, bạn có thể bật chế độ <b>song ngữ</b>: khách nước ngoài sẽ thấy bản tiếng Anh, khách Việt thấy bản tiếng Việt, cùng một tấm thiệp.</p>

<h2>Mẹo viết lời mời của riêng bạn</h2>
<ul>
  <li><b>Giữ ngắn gọn</b>: một đến hai câu là đủ, phần thông tin chi tiết đã có ở các mục khác của thiệp.</li>
  <li><b>Hợp với người nhận</b>: dùng "Quý khách", "Kính mời" cho thiệp gia đình; "bạn", "tụi mình" cho thiệp bạn bè.</li>
  <li><b>Thống nhất giọng văn</b> giữa lời mời, lời cảm ơn và tin nhắn gửi kèm.</li>
  <li><b>Tránh đùa quá trớn</b> trên thiệp gửi người lớn tuổi; để những câu hài hước cho tin nhắn riêng với bạn bè.</li>
</ul>
<p>Đọc thêm: <a href="/cam-nang/cach-ghi-thiep-cuoi">cách ghi thiệp cưới đúng chuẩn</a>.</p>
`,
  },
  {
    slug: 'cach-ghi-ngay-am-lich-tren-thiep-cuoi',
    title: 'Cách ghi ngày âm lịch trên thiệp cưới (kèm bảng năm Can Chi 2025–2030)',
    description: 'Hướng dẫn ghi ngày âm lịch trên thiệp cưới: mẫu câu "tức ngày… tháng… năm…", cách ghi tháng nhuận, tháng Giêng, tháng Chạp, bảng năm Can Chi và công cụ đổi ngày âm dương.',
    published: '2026-12-03',
    updated: '2026-12-03',
    body: `
<p>Ở Việt Nam, ngày cưới thường được chọn theo lịch âm, nên hầu hết thiệp cưới đều ghi cả ngày dương lịch và ngày âm lịch. Phần này nhìn đơn giản nhưng lại hay sai nhất. Bài viết hướng dẫn cách ghi đúng và cách kiểm tra lại trước khi in.</p>

<h2>Mẫu câu ghi ngày âm lịch phổ biến</h2>
<p>Cách ghi thông dụng là đặt ngày dương lịch trước, ngày âm lịch sau với chữ "tức":</p>
<blockquote>Vào lúc 11 giờ 00, Chủ Nhật, ngày 14 tháng 02 năm 2027<br>(Tức ngày 09 tháng 01 năm Đinh Mùi)</blockquote>
<p>Một số biến thể cũng hay gặp:</p>
<ul>
  <li>"Nhằm ngày 09 tháng Giêng năm Đinh Mùi"</li>
  <li>"Ngày 09/01 năm Đinh Mùi (âm lịch)"</li>
  <li>Chỉ ghi ngày âm lịch ở thiệp nhà trai/nhà gái tổ chức tại tư gia, còn thiệp mời tiệc nhà hàng ghi ngày dương.</li>
</ul>
<p>Không có quy định bắt buộc nào, quan trọng là <b>ngày dương, thứ và ngày âm phải khớp nhau</b>.</p>

<h2>Cách gọi tên tháng âm lịch</h2>
<p>Trên thiệp, tháng âm lịch có thể ghi bằng số (tháng 01, tháng 12) hoặc bằng tên gọi truyền thống:</p>
<ul>
  <li><b>Tháng Giêng</b>: tháng 1 âm lịch.</li>
  <li><b>Tháng Chạp</b>: tháng 12 âm lịch.</li>
  <li><b>Tháng Một</b>: tháng 11 âm lịch theo cách gọi miền Bắc.</li>
</ul>
<p>Nếu khách mời đến từ nhiều vùng miền, ghi bằng số là cách an toàn nhất.</p>

<h2>Bảng năm Can Chi 2025–2030</h2>
<table>
  <thead><tr><th>Năm âm lịch</th><th>Tên năm</th><th>Mùng 1 Tết (dương lịch)</th></tr></thead>
  <tbody>
    <tr><td>2025</td><td>Ất Tỵ</td><td>29/01/2025</td></tr>
    <tr><td>2026</td><td>Bính Ngọ</td><td>17/02/2026</td></tr>
    <tr><td>2027</td><td>Đinh Mùi</td><td>06/02/2027</td></tr>
    <tr><td>2028</td><td>Mậu Thân</td><td>26/01/2028</td></tr>
    <tr><td>2029</td><td>Kỷ Dậu</td><td>13/02/2029</td></tr>
    <tr><td>2030</td><td>Canh Tuất</td><td>02/02/2030</td></tr>
  </tbody>
</table>
<p><b>Lưu ý quan trọng:</b> năm âm lịch chỉ đổi sau mùng 1 Tết. Ví dụ đám cưới ngày 20/01/2027 dương lịch vẫn thuộc <b>năm Bính Ngọ</b> (ngày 13 tháng Chạp), không phải năm Đinh Mùi. Đây là lỗi rất hay gặp trên thiệp cưới mùa cưới cuối năm.</p>

{{CTA}}

<h2>Ghi tháng nhuận thế nào?</h2>
<p>Khoảng hai đến ba năm lịch âm lại có một tháng nhuận. Gần đây nhất là <b>tháng 6 nhuận năm 2025</b> (Ất Tỵ), và sắp tới là <b>tháng 5 nhuận năm 2028</b> (Mậu Thân). Khi ngày cưới rơi vào tháng nhuận, hãy ghi rõ chữ "nhuận", ví dụ: "Tức ngày 10 tháng 5 nhuận năm Mậu Thân".</p>

<h2>Có cần ghi ngày Can Chi không?</h2>
<p>Một số gia đình muốn ghi thêm Can Chi của ngày hoặc tháng, ví dụ "ngày Giáp Tý, tháng Nhâm Dần". Đây không phải phần bắt buộc trên thiệp cưới hiện đại. Nếu muốn ghi, bạn tra bằng <a href="/cong-cu/doi-ngay-am-duong">công cụ đổi ngày âm dương</a> – công cụ hiển thị Can Chi của ngày, tháng và năm.</p>

<h2>Kiểm tra lại trước khi in</h2>
<ol>
  <li>Đổi ngày dương sang âm bằng <a href="/cong-cu/doi-ngay-am-duong">công cụ đổi ngày âm dương</a>.</li>
  <li>Đối chiếu thứ trong tuần với ngày dương lịch.</li>
  <li>Kiểm tra năm Can Chi, đặc biệt với đám cưới từ tháng 12 đến tháng 2 dương lịch.</li>
  <li>Nhờ một người khác đọc soát toàn bộ phần ngày giờ.</li>
</ol>
<p>Với thiệp cưới online của Thiệp Hỷ, bạn chỉ cần chọn ngày dương lịch, thiệp tự ghi thứ và dòng "Tức ngày … tháng … năm …" theo lịch âm Việt Nam, kèm lịch tháng và đồng hồ đếm ngược.</p>
`,
  },
  {
    slug: 'di-dam-cuoi-mung-bao-nhieu',
    title: 'Đi đám cưới mừng bao nhiêu là hợp lý? Gợi ý theo từng mối quan hệ',
    description: 'Đi đám cưới mừng bao nhiêu tiền là vừa: gợi ý mức tiền mừng cưới theo mối quan hệ, khi đi một mình hay đi cùng người thương, khi không đến được và cách mừng cưới qua mã QR.',
    published: '2026-12-03',
    updated: '2026-12-03',
    body: `
<p>"Đi đám cưới mừng bao nhiêu?" là câu hỏi muôn thuở mỗi mùa cưới. Không có con số chuẩn cho tất cả mọi người – mức tiền mừng phụ thuộc vào mối quan hệ, nơi tổ chức tiệc, vùng miền và khả năng tài chính của bạn. Bài viết đưa ra các mức tham khảo phổ biến để bạn dễ cân nhắc.</p>

<h2>Những yếu tố nên cân nhắc</h2>
<ul>
  <li><b>Mức độ thân thiết</b>: bạn thân, họ hàng gần thường mừng nhiều hơn người quen xã giao.</li>
  <li><b>Nơi tổ chức</b>: tiệc ở khách sạn, nhà hàng lớn thường có chi phí mỗi suất cao hơn tiệc tại nhà.</li>
  <li><b>Đi một mình hay đi cùng người khác</b>: đi hai người thì mức mừng thường cao hơn.</li>
  <li><b>Có qua có lại</b>: nếu trước đây cô dâu chú rể từng mừng cưới bạn, nhiều người mừng lại bằng hoặc nhỉnh hơn số tiền đã nhận.</li>
  <li><b>Khả năng tài chính</b>: món quà quý nhất vẫn là sự có mặt và lời chúc chân thành – đừng để tiền mừng trở thành gánh nặng.</li>
</ul>

<h2>Mức tiền mừng cưới tham khảo theo mối quan hệ</h2>
<p>Các mức dưới đây là con số nhiều người tham khảo ở thành phố lớn khi đi một mình; ở nông thôn hoặc tiệc tại gia, mức mừng thường thấp hơn.</p>
<table>
  <thead><tr><th>Mối quan hệ</th><th>Mức tham khảo</th></tr></thead>
  <tbody>
    <tr><td>Người quen, đồng nghiệp ít tiếp xúc</td><td>300.000 – 500.000đ</td></tr>
    <tr><td>Đồng nghiệp cùng nhóm, bạn bè bình thường</td><td>500.000đ</td></tr>
    <tr><td>Bạn thân</td><td>500.000 – 1.000.000đ trở lên</td></tr>
    <tr><td>Cấp trên, đối tác</td><td>500.000 – 1.000.000đ</td></tr>
    <tr><td>Bạn rất thân, anh chị em, họ hàng gần</td><td>Từ 1.000.000đ, hoặc một món quà có ý nghĩa</td></tr>
  </tbody>
</table>
<p>Các con số chỉ mang tính tham khảo; mỗi gia đình, mỗi nhóm bạn có thể có "lệ" riêng.</p>

<h2>Đi cùng người yêu, vợ chồng hoặc con nhỏ</h2>
<p>Khi đi hai người, nhiều người mừng gấp khoảng 1,5 đến 2 lần mức đi một mình, vì cô dâu chú rể phải chuẩn bị thêm suất ăn. Nếu đi cùng con nhỏ, bạn có thể mừng thêm một chút hoặc báo trước để gia đình xếp chỗ phù hợp.</p>

<h2>Không đến được thì có cần gửi tiền mừng?</h2>
<p>Không bắt buộc, nhưng nếu thân thiết, bạn có thể gửi tiền mừng qua người quen hoặc chuyển khoản kèm lời chúc. Mức gửi thường thấp hơn khi đến dự, vì gia đình không phải chuẩn bị suất ăn cho bạn. Đừng quên nhắn một lời chúc và lời xin lỗi vì không đến được.</p>

{{CTA}}

<h2>Mừng cưới qua mã QR có được không?</h2>
<p>Ngày càng nhiều đám cưới đặt <b>mã QR mừng cưới</b> trên thiệp hoặc ở bàn đón khách, đặc biệt hữu ích cho khách ở xa. Khi chuyển khoản, bạn nên ghi nội dung rõ ràng như "Minh mung cuoi Nam Anh" để cô dâu chú rể biết ai đã gửi.</p>
<p>Nếu bạn là cô dâu chú rể, có thể tạo mã QR mừng cưới miễn phí bằng <a href="/cong-cu/tao-ma-qr-mung-cuoi">công cụ tạo mã QR mừng cưới</a>, hoặc bật <b>hộp mừng cưới</b> ngay trong thiệp online của Thiệp Hỷ: thiệp hiển thị mã VietQR và số tài khoản của cả hai bên, có nút sao chép nhanh.</p>

<h2>Vài lưu ý khi bỏ phong bì</h2>
<ul>
  <li>Ghi tên bạn (và người đi cùng) lên phong bì để gia đình biết ai đã mừng.</li>
  <li>Có thể viết thêm một lời chúc ngắn ở mặt sau phong bì.</li>
  <li>Bỏ phong bì vào thùng mừng cưới hoặc gửi trực tiếp người được gia đình nhờ giữ, tránh đưa vội cho người lạ.</li>
</ul>
`,
  },
  {
    slug: 'checklist-chuan-bi-dam-cuoi',
    title: 'Checklist chuẩn bị đám cưới từ A–Z theo từng mốc thời gian',
    description: 'Checklist chuẩn bị đám cưới chi tiết theo mốc 6–12 tháng, 3–6 tháng, 1–2 tháng, 1 tuần trước cưới và sau đám cưới: ngân sách, khách mời, thiệp cưới, nhà hàng, giấy tờ, xếp bàn.',
    published: '2026-12-03',
    updated: '2026-12-03',
    body: `
<p>Chuẩn bị đám cưới gồm rất nhiều đầu việc nhỏ, và cách tốt nhất để không bỏ sót là chia theo mốc thời gian. Dưới đây là checklist tham khảo; bạn có thể rút ngắn nếu thời gian chuẩn bị ít hơn.</p>

<h2>6–12 tháng trước đám cưới</h2>
<ul>
  <li>Hai bạn thống nhất <b>ngân sách</b> và ai chi trả những khoản nào.</li>
  <li>Bàn với hai bên gia đình để chọn <b>ngày cưới</b> và quy mô tổ chức.</li>
  <li>Lập <b>danh sách khách mời sơ bộ</b> để ước tính số bàn.</li>
  <li>Tham khảo và đặt cọc <b>nhà hàng, sảnh tiệc</b> hoặc địa điểm tổ chức.</li>
  <li>Chọn studio và lên lịch <b>chụp ảnh cưới</b>.</li>
</ul>

<h2>3–6 tháng trước</h2>
<ul>
  <li>Chọn <b>váy cưới, áo dài, vest</b>; đặt may hoặc thuê.</li>
  <li>Đặt <b>nhẫn cưới</b>.</li>
  <li>Chốt <b>MC, ban nhạc, trang trí, hoa cưới</b> và người trang điểm.</li>
  <li>Thống nhất các nghi lễ: dạm ngõ, ăn hỏi, lễ cưới, rước dâu.</li>
  <li>Chuẩn bị giấy tờ và <b>đăng ký kết hôn</b> tại Ủy ban nhân dân cấp xã nơi cư trú của một trong hai người.</li>
</ul>

<h2>1–2 tháng trước</h2>
<ul>
  <li>Chốt <b>danh sách khách mời</b>, chia theo nhà trai, nhà gái và nhóm (họ hàng, bạn bè, đồng nghiệp).</li>
  <li>Làm <b>thiệp cưới</b>: in thiệp giấy cho người lớn tuổi, tạo <a href="/cam-nang/thiep-cuoi-online-la-gi">thiệp cưới online</a> để gửi bạn bè và người ở xa.</li>
  <li>Kiểm tra kỹ <a href="/cam-nang/cach-ghi-thiep-cuoi">cách ghi thiệp</a>, đặc biệt là ngày âm lịch.</li>
  <li>Gửi thiệp trước ngày cưới khoảng <b>2–4 tuần</b>.</li>
  <li>Chuẩn bị lễ ăn hỏi: tráp, đội bê tráp, trang phục.</li>
</ul>

{{CTA}}

<h2>1–2 tuần trước</h2>
<ul>
  <li>Tổng hợp <b>xác nhận tham dự</b> và báo số bàn chính thức cho nhà hàng.</li>
  <li><b>Xếp bàn tiệc</b>: chia theo hai bên gia đình, xếp những người quen nhau ngồi cùng bàn, in sơ đồ cho lễ tân.</li>
  <li>Duyệt <b>kịch bản lễ</b> với MC và nhà hàng: giờ đón khách, giờ làm lễ, thứ tự phát biểu.</li>
  <li>Thử trang phục lần cuối, thử trang điểm.</li>
  <li><b>Nhắc khách</b> bằng tin nhắn, kèm lại link thiệp có bản đồ.</li>
</ul>

<h2>1–3 ngày trước</h2>
<ul>
  <li>Gọi xác nhận lại với nhà hàng, xe hoa, thợ ảnh, trang điểm.</li>
  <li>Chuẩn bị phong bì cảm ơn đội bê tráp, phù dâu phù rể, người hỗ trợ.</li>
  <li>Phân công người giữ tiền mừng, người đón khách mỗi bên.</li>
  <li>Sạc đầy điện thoại, chuẩn bị bộ đồ dự phòng và hộp kim chỉ nhỏ.</li>
</ul>

<h2>Ngày cưới</h2>
<ul>
  <li>Ăn sáng đầy đủ và có mặt sớm theo lịch trang điểm.</li>
  <li>Giao các việc phát sinh cho người được phân công, để hai bạn tận hưởng ngày vui.</li>
  <li>Đặt mã QR thiệp cưới ở bàn đón khách để khách gửi lời chúc và ảnh chụp trong tiệc.</li>
</ul>

<h2>Sau đám cưới</h2>
<ul>
  <li>Nhắn <b>lời cảm ơn</b> đến khách mời; có thể cập nhật lời cảm ơn và ảnh tiệc ngay trên thiệp online.</li>
  <li>Tải về <b>ảnh khách chụp</b> và lời chúc làm kỷ niệm.</li>
  <li>Đối chiếu tiền mừng với danh sách khách để ghi nhớ.</li>
  <li>Thanh toán nốt các khoản với nhà hàng và nhà cung cấp.</li>
</ul>
<p>Thiệp Hỷ giúp bạn gói gọn nhiều đầu việc trong cùng một nơi: gửi thiệp có tên từng khách, nhận xác nhận tham dự, xếp bàn tự động, nhận lời chúc và album ảnh của khách.</p>
`,
  },
];
