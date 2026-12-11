const travelDocuments = (() => {
const nexaLegalName = "CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE";
const nexaRegisteredAddress = "232A Lê Cao Lãng, Khu phố 12, Phường Phú Thạnh, Thành phố Hồ Chí Minh";
const nexaTravelLicense = "79-0585/2026/SDL-GP LHNĐ";
const nexaPolicy = "https://www.nextadventure.vn/chinh-sach";

const formatMoney = new Intl.NumberFormat("vi-VN", { useGrouping: true, maximumFractionDigits: 20 });
const money = (value) => formatMoney.format(value || 0) + ' đ';
function build(o, g, templates, date, { showPayment = true } = {}) {
  const profile = g.profile || {};
  const tour = `${o.tour} · Khởi hành ${o.date} · Mã đơn ${o.id} · Mã khách ${g.id}`;
  const company = `${nexaLegalName}
Trụ sở · ${nexaRegisteredAddress}
Hotline · 0983 477 598 | Email · info@nextadventure.vn`;
  const guest = `Họ và tên · ${profile.name || g.name}
Điện thoại · ${profile.phone || g.phone || "Chưa cung cấp"}
Địa chỉ · ${profile.address || "Chưa cung cấp"}`;

  return {
    contract: `${company}

CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DỊCH VỤ DU LỊCH NỘI ĐỊA
Số tham chiếu: ${g.id}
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
    waiver: `${company}

BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA
Mẫu thử nghiệm · Ngày lập ${date}

THÔNG TIN KHÁCH HÀNG
${guest}
Ngày sinh · ${profile.dob || "Chưa cung cấp"}
${tour}

Biên bản ghi nhận việc khách tự nguyện tham gia chương trình và các nguyên tắc phối hợp an toàn trước và trong hành trình.

ĐIỀU 1. CAM KẾT VỀ SỨC KHỎE
Khách tự đánh giá khả năng tham gia theo yêu cầu của cung đường. Khách khai báo trung thực tình trạng sức khỏe, dị ứng hoặc yếu tố có thể ảnh hưởng đến an toàn và báo ngay khi có thay đổi. Nếu cần, khách tham khảo ý kiến nhân viên y tế trước khi tham gia.

ĐIỀU 2. NHẬN BIẾT RỦI RO
Hoạt động ngoài trời có thể gặp thời tiết thay đổi, địa hình trơn dốc, côn trùng, trượt ngã, mất nước, kiệt sức hoặc chấn thương. NEXA phổ biến rủi ro cụ thể của chương trình và thực hiện biện pháp an toàn phù hợp. Xác nhận của khách không loại trừ trách nhiệm pháp lý của NEXA.

ĐIỀU 3. TUÂN THỦ HƯỚNG DẪN
Khách đi đúng lộ trình, giữ liên lạc với đoàn, chỉ tách đoàn hoặc đổi lộ trình khi được hướng dẫn viên đồng ý, sử dụng trang bị theo hướng dẫn và giữ gìn môi trường. NEXA có thể dừng hoạt động của khách khi có nguy cơ mất an toàn và phối hợp phương án rời hành trình phù hợp. Hoạt động đu dây Chư Bluk áp dụng thêm biên bản riêng tại điểm tổ chức.

ĐIỀU 4. SƠ CỨU, CẤP CỨU VÀ BẢO HIỂM
Khi có sự cố, NEXA có thể hỗ trợ sơ cứu, liên hệ người được chỉ định, gọi cấp cứu hoặc hỗ trợ di chuyển đến cơ sở y tế. Quyết định chuyên môn thuộc về người có thẩm quyền. Quyền lợi bảo hiểm theo hợp đồng bảo hiểm của chuyến và quy định áp dụng.

ĐIỀU 5. ĐIỀU CHỈNH, TẠM DỪNG HOẶC HỦY HOẠT ĐỘNG
NEXA có thể thay đổi hoặc dừng hành trình khi điều kiện an toàn, thời tiết hoặc yêu cầu của cơ quan có thẩm quyền đòi hỏi. NEXA thông báo sớm nhất có thể. Đổi lịch, bảo lưu hoặc hoàn tiền theo hợp đồng, chính sách áp dụng và pháp luật.

ĐIỀU 6. TÀI SẢN CÁ NHÂN
Khách chủ động bảo quản đồ cá nhân và báo hướng dẫn viên khi thất lạc. Trách nhiệm đối với tài sản được xác định theo thỏa thuận và pháp luật.

ĐIỀU 7. BẢO VỆ DỮ LIỆU CÁ NHÂN
Thông tin định danh, liên hệ và thông tin cần thiết của chuyến được dùng theo mục đích đã thông báo, như tổ chức tour, bảo hiểm và hỗ trợ khẩn cấp. Thông tin sức khỏe chỉ dùng cho nhu cầu an toàn và hỗ trợ liên quan, với quyền truy cập giới hạn theo nhiệm vụ. Việc sử dụng hình ảnh nhận diện cho truyền thông có lựa chọn đồng ý riêng.

ĐIỀU 8. ỨNG XỬ VÀ PHẢN ÁNH
Khách tôn trọng người tham gia, người dân địa phương và quyền riêng tư. Khách có thể phản ánh, khiếu nại hoặc cung cấp thông tin trung thực theo quy định pháp luật.

ĐIỀU 9. XÁC NHẬN
Khách đọc văn bản và thông tin chuyến, xác nhận đã hiểu các yêu cầu an toàn và tự nguyện tham gia trước khi ký. Thao tác ký trên bản thử nghiệm chỉ dùng để kiểm tra quy trình.

ĐẠI DIỆN NEXA · XÁC NHẬN CỦA KHÁCH HÀNG
${templates.waiver || ""}`,
  };
}

return { build, legalName: nexaLegalName };
})();
if (typeof module === "object") module.exports = travelDocuments;
