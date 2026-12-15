const travelDocuments = (() => {
const nexaLegalName = "CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE";
const nexaRegisteredAddress = "232A Lê Cao Lãng, Khu phố 12, Phường Phú Thạnh, Thành phố Hồ Chí Minh";
const nexaTravelLicense = "79-0585/2026/SDL-GP LHNĐ";
const nexaPolicy = "https://www.nextadventure.vn/chinh-sach";

const formatMoney = new Intl.NumberFormat("vi-VN", { useGrouping: true, maximumFractionDigits: 20 });
const money = (value) => formatMoney.format(value || 0) + ' đ';
function formatBirthDate(value) {
  return String(value ?? "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

function parseBirthDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(iso);
  return match[3] !== "0000" && Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

function formatDocumentBirthDate(source) {
  return source.replace(/^(Ngày sinh(?:\s*·|:) *)(\d{4}-\d{2}-\d{2})$/gm,
    (_, label, date) => label + formatBirthDate(date));
}

function build(o, g, templates, date, { showPayment = true, maskIdentity = false } = {}) {
  const profile = g.profile || {};
  const tour = `${o.tour} · Khởi hành ${o.date}`;
  const company = `${nexaLegalName}
Trụ sở · ${nexaRegisteredAddress}
Hotline · 0983 477 598 | Email · info@nextadventure.vn`;
  const guest = `Họ và tên · ${profile.name || g.name}
Điện thoại · ${profile.phone || g.phone || "Chưa cung cấp"}
Địa chỉ · ${profile.address || "Chưa cung cấp"}`;

  const rawIdentity = String(profile.identity || "").trim();
  const identity = rawIdentity && maskIdentity
    ? "••••" + (rawIdentity.length > 4 ? rawIdentity.slice(-4) : "")
    : rawIdentity || "Chưa cung cấp";
  const isBgm = /\bbu[\s._-]+gia[\s._-]+map\b/.test(String(o.tour || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase());
  const guestCount = Array.isArray(o.guests) && o.guests.length
    ? o.guests.length + " người"
    : "Theo xác nhận đặt tour";

  return {
    contract: `${company}

CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DỊCH VỤ DU LỊCH NỘI ĐỊA
Số: ${g.id}
TP. Hồ Chí Minh, ngày ${date.replace(/^(..)\/(..)\/(....)$/, "$1 tháng $2 năm $3")}
Mẫu thử nghiệm

Căn cứ Bộ luật Dân sự số 91/2015/QH13, Luật Du lịch số 09/2017/QH14 và Luật Giao dịch điện tử số 20/2023/QH15.

BÊN A · ĐƠN VỊ TỔ CHỨC
${nexaLegalName}
Mã số thuế · 0319637178
Giấy phép kinh doanh dịch vụ lữ hành nội địa · ${nexaTravelLicense}
Đại diện · Trần Thị Anh Thư, Tổng Giám đốc
Tài khoản · 1069487648 tại Vietcombank
Chủ tài khoản · CTCP TM VA DV DU LICH NEXT ADVENTURE

BÊN B · KHÁCH HÀNG THAM GIA
${guest}

ĐIỀU 1. CHƯƠNG TRÌNH DU LỊCH
${tour}
Lịch trình, điểm đón trả khách, dịch vụ bao gồm và các khoản ngoài giá tour được ghi trong xác nhận đặt tour mà Bên A gửi cho Bên B.

ĐIỀU 2. SỐ LƯỢNG KHÁCH
Văn bản này áp dụng cho một suất đăng ký. Điều kiện khởi hành của đoàn theo xác nhận đặt tour. Nếu đoàn không đủ khách, NEXA thông báo chậm nhất 2 ngày trước khởi hành và đề xuất lịch hoặc đoàn khác. Khách không chọn phương án thay thế được hoàn toàn bộ số tiền đã thanh toán trong 7 ngày làm việc kể từ khi xác nhận hoàn.

ĐIỀU 3. GIÁ DỊCH VỤ VÀ THANH TOÁN
${showPayment ? `Giá suất đăng ký · ${money(g.price)}
Cọc yêu cầu · ${g.deposit == null ? "Theo xác nhận đặt tour" : money(g.deposit)}
Đã ghi nhận thanh toán · ${money(g.paid)}
Còn phải thanh toán · ${money(Math.max(0, g.price - g.paid))}` : "Giá và số tiền thanh toán theo xác nhận đặt tour."}
Hạn thanh toán và ngoại lệ theo xác nhận đặt tour. Chính sách chung yêu cầu đặt cọc trong 24 giờ, hoàn tất thanh toán trước 7 ngày và gửi form trước 5 ngày. Khách thanh toán qua tài khoản của Bên A hoặc phương thức đã xác nhận với NEXA.

ĐIỀU 4. TRÁCH NHIỆM CỦA CÁC BÊN
NEXA cung cấp dịch vụ đã thỏa thuận, thông tin hành trình, hướng dẫn an toàn và bảo hiểm du lịch theo quy định. Phạm vi, thời gian bảo hiểm và quyền lợi chi trả theo điều khoản bảo hiểm áp dụng cho tour.
Khách thanh toán đúng hạn, cung cấp thông tin cần thiết chính xác và tuân thủ hướng dẫn an toàn, quy định của điểm đến và pháp luật.

ĐIỀU 5. ĐỔI LỊCH, HỦY TOUR VÀ BẤT KHẢ KHÁNG
Khách gửi yêu cầu đổi hoặc hủy qua kênh liên hệ NEXA và nhận xác nhận đã tiếp nhận. Với yêu cầu hủy, tính theo thời điểm trước giờ khởi hành: từ 168 giờ giữ khoản cọc áp dụng cho suất đã đặt, từ 120 đến dưới 168 giờ tính 30% giá tour, từ 72 đến dưới 120 giờ tính 50%, dưới 72 giờ hoặc không có mặt tính 100%.
Với yêu cầu đổi lịch, từ 168 giờ áp dụng đổi theo chính sách NEXA, từ 120 đến dưới 168 giờ hỗ trợ một lần và thu chênh lệch nếu tour mới có giá cao hơn. Dưới 120 giờ áp dụng chính sách hủy. Khoản bảo lưu do khách chủ động dời tour có thời hạn 3 tháng nếu đủ điều kiện. Lịch lễ, Tết áp dụng điều kiện công bố cho chuyến đi.
Khi bất khả kháng, NEXA thông báo và phối hợp với khách để điều chỉnh hoặc dừng chuyến. Theo chính sách công bố, khoản đã thanh toán được bảo lưu 100% trong 12 tháng và không thu phí hủy trong trường hợp này. Quyền và nghĩa vụ của các bên được xác định theo thỏa thuận và pháp luật.
Chính sách công bố · ${nexaPolicy}

ĐIỀU 6. VI PHẠM VÀ GIẢI QUYẾT TRANH CHẤP
Bên vi phạm chịu trách nhiệm đối với thiệt hại theo thỏa thuận và quy định pháp luật. Hai bên ưu tiên giải quyết phản ánh qua kênh liên hệ của NEXA. Mỗi bên có quyền đưa tranh chấp đến cơ quan có thẩm quyền.

ĐIỀU 7. HIỆU LỰC
Hợp đồng áp dụng cùng xác nhận đặt tour và các nội dung hai bên đã thống nhất. Các bên có thể lưu bản văn bản đã xác nhận để đối chiếu. Việc hoàn tất tour không làm mất quyền yêu cầu xử lý các nghĩa vụ còn tồn tại.

ĐIỀU 8. PHƯƠNG THỨC XÁC NHẬN
Khi áp dụng chính thức, hình thức giao kết điện tử, việc xác định người xác nhận và lưu bản văn bản được thực hiện theo thỏa thuận và pháp luật về giao dịch điện tử. Thao tác ký trên bản thử nghiệm chỉ dùng để kiểm tra quy trình.

ĐẠI DIỆN BÊN A · XÁC NHẬN CỦA BÊN B
${templates.contract || ""}`,
    waiver: `${nexaLegalName}
Địa chỉ: Lầu 3, số 140 Hoa Lan, phường Cầu Kiệu, TP. Hồ Chí Minh
Mã số thuế: 0319637178 Điện thoại: 0902580375

BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA TOUR
“Biên bản cam kết và xác nhận” này được lập và thực hiện vào ngày ${date}, bởi Công ty Cổ phần Thương mại và Dịch vụ Du lịch Next Adventure (sau đây gọi là “NEXA”), và:

Ông/Bà: ${profile.name || g.name || "Chưa cung cấp"}

Ngày sinh: ${formatBirthDate(profile.dob) || "Chưa cung cấp"}

Số CMND / Hộ chiếu / CCCD: ${identity}

(sau đây được gọi là “Khách hàng”).

Xét rằng: NEXA hoạt động kinh doanh du lịch mạo hiểm, bao gồm dịch vụ vận chuyển, lưu trú, leo núi, cắm trại và các hoạt động khám phá hang động, hiking, trekking mạo hiểm cho khách hàng;

Xét rằng: Khách hàng có nhu cầu sử dụng một hoặc nhiều loại hình dịch vụ du lịch mạo hiểm do NEXA cung cấp;

Và xét rằng: NEXA sẵn sàng cung cấp dịch vụ du lịch cho khách hàng kèm theo các điều khoản và điều kiện cụ thể dưới đây:

ĐIỀU 1. CAM KẾT VỀ SỨC KHỎE
Khách hàng hiểu và xác nhận rằng Tour bao gồm hoạt động hiking, trekking và các hoạt động ngoài trời khác có yêu cầu nhất định về sức khỏe và thể lực. Khách hàng cam kết tự đánh giá và tự chịu trách nhiệm về việc bảo đảm tình trạng sức khỏe, thể lực của mình phù hợp để tham gia Tour một cách an toàn.

Khách hàng cam kết các thông tin liên quan đến tình trạng sức khỏe do mình cung cấp (nếu có) là trung thực, đầy đủ và chính xác. Trường hợp Khách hàng mắc bệnh nền, dị ứng hoặc có tình trạng sức khỏe có thể ảnh hưởng đến việc tham gia Tour, NEXA khuyến nghị Khách hàng cân nhắc không tham gia Tour hoặc chỉ tham gia sau khi đã tham khảo ý kiến của bác sĩ hoặc người có chuyên môn y tế phù hợp.

Khách hàng tự chịu trách nhiệm đối với mọi hậu quả phát sinh do việc cố ý che giấu hoặc cung cấp thông tin không trung thực, không đầy đủ hoặc không chính xác về tình trạng sức khỏe của mình, bao gồm cả thiệt hại đối với bản thân hoặc người khác.

ĐIỀU 2. XÁC NHẬN VÀ CHẤP NHẬN CÁC RỦI RO
Hoạt động hiking, trekking và các hoạt động ngoài trời khác luôn tiềm ẩn những rủi ro khách quan vốn có, bao gồm nhưng không giới hạn ở điều kiện thời tiết thay đổi, địa hình hiểm trở hoặc trơn trượt, côn trùng, động vật, cây đổ, đá rơi, té ngã, va chạm, mất nước, kiệt sức, chấn thương, các vấn đề sức khỏe phát sinh trong quá trình tham gia hoặc các sự kiện khách quan khác nằm ngoài khả năng kiểm soát hợp lý của NEXA. Mặc dù NEXA đã và sẽ áp dụng các biện pháp hợp lý nhằm bảo đảm an toàn phù hợp với tính chất của Tour, NEXA không thể loại bỏ hoàn toàn mọi rủi ro hoặc bảo đảm không xảy ra sự cố, tai nạn hoặc thương tích trong quá trình tham gia.

Trên cơ sở đã được cung cấp đầy đủ thông tin nêu trên, Khách hàng xác nhận đã hiểu rõ và cam kết tự chịu trách nhiệm đối với các rủi ro phát sinh (nếu có) khi tham gia Tour.

ĐIỀU 3. TUÂN THỦ QUY ĐỊNH
Khách hàng cam kết tuân thủ Cam kết này, Thông tin Tour và mọi hướng dẫn hợp pháp do NEXA hoặc hướng dẫn viên phổ biến trước và trong thời gian diễn ra Tour.

Để bảo đảm an toàn cho toàn bộ đoàn, Khách hàng cam kết:

• đi đúng lộ trình do NEXA quy định;
• không tự ý tách đoàn hoặc thay đổi lộ trình khi chưa được NEXA chấp thuận;
• tuân thủ hướng dẫn của NEXA;
• không tham gia Tour trong tình trạng mất khả năng kiểm soát hành vi hoặc không đủ điều kiện sức khỏe;
• không thực hiện các hành vi có thể gây nguy hiểm cho bản thân hoặc Khách hàng khác;
• không xả rác, phá hoại môi trường hoặc vi phạm quy định của khu vực tổ chức Tour.

và các hành vi khác mà NEXA xác định là có nguy cơ ảnh hưởng đến an toàn của Tour, Khách hàng hoặc người khác.

Trong trường hợp Khách hàng vi phạm các quy định nêu trên, NEXA có quyền từ chối cho Khách hàng tiếp tục tham gia hoặc yêu cầu Khách hàng rời khỏi Tour. Việc áp dụng biện pháp nêu trên nhằm bảo đảm an toàn cho Khách hàng và những người khác, không được xem là hành vi vi phạm nghĩa vụ của NEXA.

Trường hợp Khách hàng bị chấm dứt quyền tham gia Tour theo quy định tại Điều này, Khách hàng tự chịu các chi phí phát sinh liên quan đến việc rời khỏi Tour và không có quyền yêu cầu NEXA bồi thường hoặc hoàn trả các khoản phí tham gia (nếu có).

ĐIỀU 4. CHĂM SÓC Y TẾ, CẤP CỨU VÀ BẢO HIỂM
Trong trường hợp xảy ra tai nạn, chấn thương hoặc các tình huống khẩn cấp ảnh hưởng đến sức khỏe hoặc tính mạng của Khách hàng trong thời gian diễn ra Tour, Khách hàng đồng ý để NEXA hỗ trợ thực hiện các biện pháp cần thiết nhằm bảo đảm an toàn, bao gồm nhưng không giới hạn việc sơ cứu ban đầu, liên hệ người thân, gọi dịch vụ cấp cứu hoặc đưa Khách hàng đến cơ sở y tế phù hợp.

Khách hàng đồng ý rằng việc lựa chọn biện pháp xử lý sẽ do NEXA quyết định trên cơ sở điều kiện thực tế tại thời điểm xảy ra sự cố, nhằm ưu tiên bảo đảm an toàn cho Khách hàng. Khách hàng hiểu rằng mọi quyết định chuyên môn liên quan đến việc khám, cấp cứu hoặc điều trị sẽ do cơ sở y tế và nhân viên y tế có thẩm quyền thực hiện theo quy định của pháp luật.

Khách hàng tự chịu trách nhiệm xem xét và quyết định việc tham gia các sản phẩm bảo hiểm phù hợp với nhu cầu của mình để bảo đảm quyền lợi trong quá trình tham gia Tour.

ĐIỀU 5. ĐIỀU CHỈNH, TẠM DỪNG HOẶC HỦY TOUR TRONG TRƯỜNG HỢP BẤT KHẢ KHÁNG
Nhằm bảo đảm an toàn cho Khách hàng hoặc để đáp ứng yêu cầu quản lý của cơ quan nhà nước có thẩm quyền, NEXA có quyền điều chỉnh, tạm dừng hoặc hủy toàn bộ hoặc một phần Tour trong các trường hợp sau đây:

a) xảy ra thiên tai, thời tiết bất lợi hoặc các điều kiện tự nhiên không bảo đảm an toàn;

b) xảy ra dịch bệnh, tình trạng khẩn cấp hoặc các sự kiện ảnh hưởng đến sức khỏe cộng đồng;

c) có yêu cầu hoặc quyết định của cơ quan nhà nước có thẩm quyền;

d) phát sinh sự kiện bất khả kháng hoặc các tình huống khác mà theo đánh giá hợp lý của NEXA có thể ảnh hưởng đến an toàn của Khách hàng hoặc việc tổ chức Tour.

Trong các trường hợp nêu trên, NEXA sẽ thông báo cho Khách hàng trong phạm vi hợp lý và có thể áp dụng các biện pháp cần thiết, bao gồm nhưng không giới hạn ở việc điều chỉnh lịch trình, thay đổi cung đường, thay đổi địa điểm, thay đổi thời gian tổ chức hoặc hủy một phần/toàn bộ Tour.

Việc điều chỉnh, tạm dừng hoặc hủy Tour theo Điều này không được xem là hành vi vi phạm nghĩa vụ của NEXA. Việc hoàn trả chi phí (nếu có) sẽ được thực hiện theo chính sách của NEXA được công bố tại thời điểm xử lý.

ĐIỀU 6. TÀI SẢN CÁ NHÂN
NEXA khuyến nghị Khách hàng không mang theo tài sản có giá trị hoặc không cần thiết cho việc tham gia Tour.

Khách hàng tự quyết định việc mang theo, quản lý, bảo quản và sử dụng tài sản cá nhân trong suốt thời gian tham gia Tour. Mọi rủi ro phát sinh đối với tài sản cá nhân trong quá trình tham gia Tour thuộc trách nhiệm của Khách hàng. NEXA không chịu trách nhiệm đối với việc mất mát, thất lạc hoặc hư hỏng tài sản cá nhân, trừ trường hợp phát sinh từ lỗi của NEXA theo quy định của pháp luật.

ĐIỀU 7. DỮ LIỆU CÁ NHÂN
Trong quá trình tổ chức Tour, NEXA có thể ghi hình, chụp ảnh, ghi âm và các hoạt động xử lý dữ liệu cá nhân khác của Khách hàng nhằm phục vụ việc tổ chức Tour, bảo đảm an toàn, xử lý các tình huống khẩn cấp, truyền thông, quảng bá hợp pháp cho Tour và thực hiện các nghĩa vụ khác theo quy định của pháp luật.

Khách hàng đồng ý, cho phép NEXA xử lý dữ liệu cá nhân của mình cho các mục đích nêu trên theo Cam kết này và Chính sách bảo vệ dữ liệu cá nhân của NEXA.

ĐIỀU 8. ỨNG XỬ VÀ PHÁT NGÔN
Khách hàng cam kết không thực hiện các hành vi sau đây:

a) đăng tải, phát tán hoặc cung cấp các thông tin sai sự thật, chưa được kiểm chứng;

b) vu khống, xúc phạm danh dự, nhân phẩm, uy tín của tổ chức, cá nhân có liên quan;

c) sử dụng hình ảnh, thông tin hoặc tài liệu liên quan đến Tour để thực hiện hành vi vi phạm pháp luật;

d) thực hiện các hành vi khác vi phạm pháp luật hoặc xâm phạm quyền, lợi ích hợp pháp của NEXA hoặc tổ chức, cá nhân có liên quan đến Tour.

ĐIỀU 9. HIỆU LỰC
Trước khi tích chọn vào ô “Tôi đã đọc, hiểu và đồng ý với Cam kết tham gia Tour và Xác nhận chấp nhận rủi ro” + Ký và nhấn nút “Xác nhận/Gửi đơn đăng ký”, Khách hàng cần đọc kỹ Cam kết này và bảo đảm rằng mình:

• đã đọc, hiểu đầy đủ nội dung của Cam kết này và Thông tin Tour được công bố trên website chính thức của NEXA tại thời điểm đăng ký;
• đã tự đánh giá tình trạng sức khỏe, khả năng tham gia Tour và hiểu rõ các quyền, nghĩa vụ cũng như các rủi ro có thể phát sinh;
• việc đăng ký tham gia Tour là tự nguyện, không được thực hiện do nhầm lẫn, lừa dối hoặc ép buộc.

NEXA và Khách hàng cùng đồng ý thực hiện và ký tên (dưới hình thức online) và có hiệu lực từ thời điểm ký kết. Biên bản cam kết này được lưu online trên hệ thống của NEXA, khi cần thiết sẽ được in ra và sử dụng.

${isBgm ? `PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: ${o.tour}.
Thời gian: ${o.date} đến ${o.endDate || o.date}.
Số lượng khách: ${guestCount}.

2. LỊCH TRÌNH TÓM TẮT
- 00:00: Tập trung tại TP.HCM, check-in, phổ biến chương trình và khởi hành.
- 05:00: Đến VQG Bù Gia Mập, tới Nhà Dài, vệ sinh cá nhân.
- 05:45: Ăn sáng.
- 06:30: Xuất phát trekking.
- 08:30: Check-in Cây Đổ.
- 09:30: Zipline vượt suối.
- 10:30: Tắm suối nguyên sinh.
- 11:30: Ăn trưa picnic bên suối.
- 12:30: Trekking trở ra, về Trạm 2.
- 15:30: Về Trạm 2, tắm rửa, thay đồ và nghỉ ngơi.
- 17:00: Ăn tối đặc sản địa phương.
- 18:00: Khởi hành về TP.HCM.
- Khoảng 22:30: Về đến TP.HCM, kết thúc hành trình.

3. DỊCH VỤ BAO GỒM
- Xe đưa đón khứ hồi TP.HCM ↔ Vườn quốc gia.
- 3 bữa ăn (sáng – trưa – tối).
- Trưởng đoàn NEXA và kiểm lâm địa phương dẫn đường.
- Vé vào Vườn quốc gia.
- Gậy trekking – áo phao cứu hộ – nước uống 1,5 lít/khách.
- Bộ dụng cụ sơ cứu dã ngoại chuyên dụng.
- Bảo hiểm du lịch dã ngoại – thuế VAT.
- Cameraman suốt hành trình.
- Huy chương NEXA.

4. DỊCH VỤ KHÔNG BAO GỒM
- Chi phí cá nhân ngoài chương trình.
- Tip tự nguyện cho hướng dẫn viên và đội hỗ trợ.
- Thuốc cá nhân và chi phí y tế ngoài phạm vi bảo hiểm.

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

` : ""}ĐẠI DIỆN NEXA · XÁC NHẬN CỦA KHÁCH HÀNG
${templates.waiver || ""}`,
  };
}

function withCurrentWaiver(signed, order, guest, templates, date, options) {
  if (!signed?.waiver || signed.waiver.includes("\nBIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA TOUR\n")) return signed;
  const archivedDob = signed.waiver.match(/^Ngày sinh[ 	]*(?:·|:)[ 	]*([^\r\n]+)$/m)?.[1]?.trim();
  const profile = {
    ...guest.profile,
    name: guest.profile?.name || documentGuestName(signed.waiver, guest.name),
    dob: guest.profile?.dob || (archivedDob === "Chưa cung cấp" ? "" : archivedDob),
  };
  const waiver = build(order, { ...guest, profile }, templates, date, options).waiver.replace(
    "\nĐẠI DIỆN NEXA · XÁC NHẬN CỦA KHÁCH HÀNG",
    "\nBản dùng để kiểm thử nội bộ. Chữ ký bên dưới lấy từ biên bản cũ.\n\nĐẠI DIỆN NEXA · XÁC NHẬN CỦA KHÁCH HÀNG",
  );
  return { ...signed, waiver };
}

function documentGuestName(source, fallback = "") {
  const name = source.match(/^(?:Họ và tên\s*[·:]|Ông\/Bà:)\s*([^\r\n]+)$/m)?.[1]?.trim();
  return name && name !== "Chưa cung cấp" ? name : fallback;
}

const waiverTitle = /^BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA(?: TOUR)?$/m;
const waiverPersonalLine = /^(?:Ông\/Bà:|Số CMND \/ Hộ chiếu \/ CCCD:|Ngày sinh[: ·]|Họ và tên ·|Điện thoại ·|Địa chỉ ·)/;

return { build, withCurrentWaiver, documentGuestName, waiverTitle, waiverPersonalLine, formatBirthDate, parseBirthDate, formatDocumentBirthDate, legalName: nexaLegalName };
})();
if (typeof module === "object") module.exports = travelDocuments;
