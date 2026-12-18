const travelDocuments = (() => {
const nexaLegalName = "CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE";
const nexaRegisteredAddress = "232A Lê Cao Lãng, Khu phố 12, Phường Phú Thạnh, Thành phố Hồ Chí Minh";
const nexaTravelLicense = "79-0585/2026/SDL-GP LHNĐ";
const nexaPolicy = "https://www.nextadventure.vn/chinh-sach";

const multiRouteContractBody = `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DU LỊCH TRONG NƯỚC
Số: {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước CHXHCN Việt Nam khóa XIII thông qua ngày 24/11/2015;
Căn cứ Luật Du lịch số 09/2017/QH14 được Quốc hội nước CHXHCN Việt Nam khóa XIV thông qua ngày 19/06/2017;
Căn cứ Luật Thương mại số 36/2005/QH11 được Quốc hội nước CHXHCN Việt Nam khóa XI thông qua ngày 14/06/2005.

Hôm nay, ngày {{ngay_ky}}, tại TP. Hồ Chí Minh, chúng tôi gồm các bên sau:

BÊN A: CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE (NEXA)
Địa chỉ: 140 Hoa Lan, phường Cầu Kiệu, TP. Hồ Chí Minh.
Mã số thuế: 0319637178.
Giấy phép kinh doanh dịch vụ lữ hành: 79-0585/2026/SDL-GP LHNĐ.
Người đại diện: Trần Thị Anh Thư.    Chức vụ: Tổng Giám đốc.
Điện thoại: 0983 477 598.
Tài khoản: 1069487648, tại Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank).
Chủ tài khoản: CTCP TM VA DV DU LICH NEXT ADVENTURE.

BÊN B: KHÁCH HÀNG THAM GIA TOUR
Họ và tên: {{ho_ten_khach_hang}}.
Số CCCD/CMND/Hộ chiếu: {{so_giay_to}}.
Số điện thoại: {{so_dien_thoai}}.
Sau khi thỏa thuận, hai bên thống nhất giao kết hợp đồng với các điều khoản cụ thể sau:

ĐIỀU 1. CHƯƠNG TRÌNH DU LỊCH
Bên A tổ chức và Bên B đăng ký tham gia chương trình du lịch có nội dung, thời gian, lịch trình và phạm vi dịch vụ được thể hiện tại Phụ lục 01 đính kèm hợp đồng.

ĐIỀU 2. SỐ LƯỢNG KHÁCH DU LỊCH
Số lượng khách đăng ký tham gia chương trình được xác định tại Phụ lục 01 của hợp đồng.

ĐIỀU 3. GIÁ DỊCH VỤ VÀ PHƯƠNG THỨC THANH TOÁN
Tổng giá trị hợp đồng (đã bao gồm VAT) được tính bằng giá niêm yết {{gia_niem_yet}} đồng/khách × số lượng khách đăng ký tại Phụ lục 01, tương ứng {{tong_gia_tri_niem_yet}} đồng (Bằng chữ: {{tong_gia_tri_niem_yet_bang_chu}}).
Giá trị thực tế của hợp đồng được điều chỉnh tăng hoặc giảm theo các khoản giảm giá, ưu đãi, giá trị bảo lưu được sử dụng và dịch vụ phát sinh do hai bên thống nhất, được ghi nhận khi quyết toán tour.
Bên B tham gia thanh toán cho Bên A thành 02 đợt như sau:
• Đợt 1: Đặt cọc tối thiểu 500.000 đồng/khách (Bằng chữ: Năm trăm nghìn đồng/khách). Tổng tiền cọc tối thiểu bằng 500.000 đồng nhân với số lượng khách đăng ký tại Phụ lục 01.
• Đợt 2: Thanh toán giá dịch vụ còn lại trước ngày khởi hành 07 ngày.
Phương thức thanh toán: Tiền mặt hoặc chuyển khoản qua tài khoản ngân hàng của Bên A.

ĐIỀU 4. TRÁCH NHIỆM CỦA CÁC BÊN
Trách nhiệm của Bên A:
• Cung cấp đầy đủ thông tin về chương trình, dịch vụ, điểm đến;
• Mua bảo hiểm cho khách du lịch trong toàn bộ hành trình theo quy định;
• Sử dụng hướng dẫn viên có chuyên môn để hướng dẫn khách hàng, chịu trách nhiệm về hoạt động hướng dẫn;
• Chấp hành, phổ biến cho khách hàng tuân thủ quy định pháp luật tại điểm đến, tôn trọng bản sắc văn hóa địa phương;
• Áp dụng các biện pháp bảo đảm an toàn tính mạng, sức khỏe, tài sản cho hành khách.
Trách nhiệm của Bên B:
• Thực hiện nghiêm túc nội quy của khu du lịch, cơ sở cung cấp dịch vụ và hướng dẫn viên;
• Thanh toán phí dịch vụ đầy đủ, đúng hạn theo thỏa thuận tại hợp đồng này;
• Đối với khách dưới 18 tuổi: cha, mẹ hoặc người giám hộ hợp pháp ký hợp đồng và các cam kết liên quan thay cho khách, đồng thời chịu trách nhiệm quản lý, chăm sóc khách trong suốt hành trình.

ĐIỀU 5. BẢO LƯU VÀ HỦY TOUR

5.1. Bảo lưu
• Từ 07 ngày trở lên trước ngày khởi hành: hoãn/dời sang ngày khác miễn phí, bảo lưu trong 03 tháng kể từ ngày Bên B thông báo cho Bên A.
• Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành: được dời 01 lần, chịu phí chênh lệch nếu tour mới có giá cao hơn.

5.2. Hủy tour
Trường hợp Bên B hủy tour, phí hủy được tính theo thời điểm Bên A nhận được thông báo hủy so với thời điểm khởi hành như sau:
THỜI ĐIỂM HỦY	PHÍ HỦY	HOÀN LẠI
Từ 07 ngày trở lên trước ngày khởi hành	Mất cọc 500.000 đồng/khách	Hoàn phần còn lại (nếu đã thanh toán)
Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành	30% tổng giá tour	Hoàn 70% còn lại
Từ 03 ngày đến dưới 05 ngày trước ngày khởi hành	50% tổng giá tour	Hoàn 50% còn lại
Dưới 72 giờ trước giờ khởi hành hoặc không báo	100% tổng giá tour	Không hoàn
Yêu cầu hủy hoặc bảo lưu được gửi qua kênh liên hệ chính thức của NEXA và chỉ hoàn tất khi hai bên xác nhận phương án xử lý.

5.3. Trường hợp NEXA hủy tour và hoàn tiền
Trường hợp NEXA hủy tour, Bên B được hoàn 100% khoản đã thanh toán cho tour bị hủy. Khoản hoàn tiền được thực hiện trong 07 ngày làm việc kể từ khi hai bên xác nhận phương án hoàn tiền và thông tin nhận tiền.
Trường hợp có sự kiện bất khả kháng, hai bên thực hiện theo Điều 6 của hợp đồng, đồng thời thống nhất việc bảo lưu hoặc hoàn trả các khoản chi phí liên quan theo quy định pháp luật.

ĐIỀU 6. LOẠI TRỪ TRÁCH NHIỆM TRONG TRƯỜNG HỢP BẤT KHẢ KHÁNG
Sự kiện bất khả kháng là các sự kiện xảy ra khách quan, không thể lường trước được và không thể khắc phục được mặc dù đã áp dụng mọi biện pháp cần thiết trong khả năng cho phép. Sự kiện bất khả kháng bao gồm thiên tai, dịch bệnh, yêu cầu của cơ quan chính quyền, của đơn vị quản lý điểm đến hoặc cơ quan có thẩm quyền, và các sự kiện tương tự.
Nếu vì sự kiện bất khả kháng mà Bên A không thực hiện đúng nghĩa vụ, Bên A sẽ được miễn trách nhiệm.
Khi xảy ra sự kiện bất khả kháng, Bên A có trách nhiệm thông báo kịp thời cho Bên B về sự kiện và phương án khắc phục hậu quả.

ĐIỀU 7. PHẠT VI PHẠM HỢP ĐỒNG
Trừ trường hợp miễn trách nhiệm tại Điều 6, bên nào không thực hiện đúng nghĩa vụ gây thiệt hại cho bên còn lại thì phải chịu trách nhiệm bồi thường thiệt hại theo quy định pháp luật.

ĐIỀU 8. ĐIỀU KHOẢN THI HÀNH
Hợp đồng này có hiệu lực kể từ ngày ký. Phụ lục 01 đính kèm là bộ phận không thể tách rời và được xác nhận cùng hợp đồng.
Hợp đồng tự động thanh lý khi các bên hoàn tất toàn bộ nghĩa vụ.
Hợp đồng được lập dưới dạng văn bản điện tử.

ĐIỀU 9. THỎA THUẬN VỀ PHƯƠNG THỨC KÝ KẾT
Hai bên đồng ý rằng hợp đồng này có thể được giao kết thông qua phương thức điện tử (chữ ký số, chữ ký ảnh, hoặc xác nhận qua hệ thống phần mềm trực tuyến).
Chữ ký điện tử/xác nhận của Bên B được lưu trữ trên hệ thống phần mềm của Bên A có giá trị ràng buộc pháp lý tương đương chữ ký tay trực tiếp theo quy định của Luật Giao dịch điện tử.

ĐẠI DIỆN BÊN A	ĐẠI DIỆN BÊN B
NEXA	KHÁCH HÀNG
(Ký, đóng dấu)	(Ký và xác nhận điện tử)
Trần Thị Anh Thư	{{ho_ten_khach_hang}}`;

const routeContractTemplates = {
  "bu gia map": `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DU LỊCH TRONG NƯỚC
Số: {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước CHXHCN Việt Nam khóa XIII thông qua ngày 24/11/2015;
Căn cứ Luật Du lịch số 09/2017/QH14 được Quốc hội nước CHXHCN Việt Nam khóa XIV thông qua ngày 19/06/2017;
Căn cứ Luật Thương mại số 36/2005/QH11 được Quốc hội nước CHXHCN Việt Nam khóa XI thông qua ngày 14/06/2005.

Hôm nay, ngày {{ngay_ky}}, tại TP. Hồ Chí Minh, chúng tôi gồm các bên sau:

BÊN A: CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE (NEXA)
Địa chỉ: 140 Hoa Lan, phường Cầu Kiệu, TP. Hồ Chí Minh.
Mã số thuế: 0319637178.
Giấy phép kinh doanh dịch vụ lữ hành: 79-0585/2026/SDL-GP LHNĐ.
Người đại diện: Trần Thị Anh Thư.    Chức vụ: Tổng Giám đốc.
Điện thoại: 0983 477 598.
Tài khoản: 1069487648, tại Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank).
Chủ tài khoản: CTCP TM VA DV DU LICH NEXT ADVENTURE.

BÊN B: KHÁCH HÀNG THAM GIA TOUR
Họ và tên: {{ho_ten_khach_hang}}.
Số CCCD/CMND/Hộ chiếu: {{so_giay_to}}.
Số điện thoại: {{so_dien_thoai}}.
Sau khi thỏa thuận, hai bên thống nhất giao kết hợp đồng với các điều khoản cụ thể sau:

ĐIỀU 1. CHƯƠNG TRÌNH DU LỊCH
Bên A tổ chức và Bên B đăng ký tham gia chương trình du lịch có nội dung, thời gian, lịch trình và phạm vi dịch vụ được thể hiện tại Phụ lục 01 đính kèm hợp đồng.

ĐIỀU 2. SỐ LƯỢNG KHÁCH DU LỊCH
Số lượng khách đăng ký tham gia chương trình được xác định tại Phụ lục 01 của hợp đồng.

ĐIỀU 3. GIÁ DỊCH VỤ VÀ PHƯƠNG THỨC THANH TOÁN
Tổng giá trị hợp đồng (đã bao gồm VAT) được tính bằng giá niêm yết {{gia_niem_yet}} đồng/khách × số lượng khách đăng ký tại Phụ lục 01, tương ứng {{tong_gia_tri_niem_yet}} đồng (Bằng chữ: {{tong_gia_tri_niem_yet_bang_chu}}).
Giá trị thực tế của hợp đồng được điều chỉnh tăng hoặc giảm theo các khoản giảm giá, ưu đãi, giá trị bảo lưu được sử dụng và dịch vụ phát sinh do hai bên thống nhất, được ghi nhận khi quyết toán tour.
Bên B tham gia thanh toán cho Bên A thành 02 đợt như sau:
• Đợt 1: Đặt cọc tối thiểu 500.000 đồng/khách (Bằng chữ: Năm trăm nghìn đồng/khách). Tổng tiền cọc tối thiểu bằng 500.000 đồng nhân với số lượng khách đăng ký tại Phụ lục 01.
• Đợt 2: Thanh toán giá dịch vụ còn lại trước ngày khởi hành 07 ngày.
Phương thức thanh toán: Tiền mặt hoặc chuyển khoản qua tài khoản ngân hàng của Bên A.

ĐIỀU 4. TRÁCH NHIỆM CỦA CÁC BÊN
Trách nhiệm của Bên A:
• Cung cấp đầy đủ thông tin về chương trình, dịch vụ, điểm đến;
• Mua bảo hiểm cho khách du lịch trong toàn bộ hành trình theo quy định;
• Sử dụng hướng dẫn viên có chuyên môn để hướng dẫn khách hàng, chịu trách nhiệm về hoạt động hướng dẫn;
• Chấp hành, phổ biến cho khách hàng tuân thủ quy định pháp luật tại điểm đến, tôn trọng bản sắc văn hóa địa phương;
• Áp dụng các biện pháp bảo đảm an toàn tính mạng, sức khỏe, tài sản cho hành khách.
Trách nhiệm của Bên B:
• Thực hiện nghiêm túc nội quy của khu du lịch, cơ sở cung cấp dịch vụ và hướng dẫn viên;
• Thanh toán phí dịch vụ đầy đủ, đúng hạn theo thỏa thuận tại hợp đồng này;
• Đối với khách dưới 18 tuổi: cha, mẹ hoặc người giám hộ hợp pháp ký hợp đồng và các cam kết liên quan thay cho khách, đồng thời chịu trách nhiệm quản lý, chăm sóc khách trong suốt hành trình.

ĐIỀU 5. BẢO LƯU VÀ HỦY TOUR

5.1. Bảo lưu
• Từ 07 ngày trở lên trước ngày khởi hành: hoãn/dời sang ngày khác miễn phí, bảo lưu trong 03 tháng kể từ ngày Bên B thông báo cho Bên A.
• Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành: được dời 01 lần, chịu phí chênh lệch nếu tour mới có giá cao hơn.

5.2. Hủy tour
Trường hợp Bên B hủy tour, phí hủy được tính theo thời điểm Bên A nhận được thông báo hủy so với thời điểm khởi hành như sau:
THỜI ĐIỂM HỦY	PHÍ HỦY	HOÀN LẠI
Từ 07 ngày trở lên trước ngày khởi hành	Mất cọc 500.000 đồng/khách	Hoàn phần còn lại (nếu đã thanh toán)
Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành	30% tổng giá tour	Hoàn 70% còn lại
Từ 03 ngày đến dưới 05 ngày trước ngày khởi hành	50% tổng giá tour	Hoàn 50% còn lại
Dưới 72 giờ trước giờ khởi hành hoặc không báo	100% tổng giá tour	Không hoàn
Yêu cầu hủy hoặc bảo lưu được gửi qua kênh liên hệ chính thức của NEXA và chỉ hoàn tất khi hai bên xác nhận phương án xử lý.

5.3. Trường hợp NEXA hủy tour và hoàn tiền
Trường hợp NEXA hủy tour, Bên B được hoàn 100% khoản đã thanh toán cho tour bị hủy. Khoản hoàn tiền được thực hiện trong 07 ngày làm việc kể từ khi hai bên xác nhận phương án hoàn tiền và thông tin nhận tiền.
Trường hợp có sự kiện bất khả kháng, hai bên thực hiện theo Điều 6 của hợp đồng, đồng thời thống nhất việc bảo lưu hoặc hoàn trả các khoản chi phí liên quan theo quy định pháp luật.

ĐIỀU 6. LOẠI TRỪ TRÁCH NHIỆM TRONG TRƯỜNG HỢP BẤT KHẢ KHÁNG
Sự kiện bất khả kháng là các sự kiện xảy ra khách quan, không thể lường trước được và không thể khắc phục được mặc dù đã áp dụng mọi biện pháp cần thiết trong khả năng cho phép. Sự kiện bất khả kháng bao gồm thiên tai, dịch bệnh, yêu cầu của cơ quan chính quyền, của Ban Quản lý Vườn quốc gia hoặc cơ quan có thẩm quyền, và các sự kiện tương tự.
Nếu vì sự kiện bất khả kháng mà Bên A không thực hiện đúng nghĩa vụ, Bên A sẽ được miễn trách nhiệm.
Khi xảy ra sự kiện bất khả kháng, Bên A có trách nhiệm thông báo kịp thời cho Bên B về sự kiện và phương án khắc phục hậu quả.

ĐIỀU 7. PHẠT VI PHẠM HỢP ĐỒNG
Trừ trường hợp miễn trách nhiệm tại Điều 6, bên nào không thực hiện đúng nghĩa vụ gây thiệt hại cho bên còn lại thì phải chịu trách nhiệm bồi thường thiệt hại theo quy định pháp luật.

ĐIỀU 8. ĐIỀU KHOẢN THI HÀNH
Hợp đồng này có hiệu lực kể từ ngày ký. Phụ lục 01 đính kèm là bộ phận không thể tách rời và được xác nhận cùng hợp đồng.
Hợp đồng tự động thanh lý khi các bên hoàn tất toàn bộ nghĩa vụ.
Hợp đồng được lập dưới dạng văn bản điện tử.

ĐIỀU 9. THỎA THUẬN VỀ PHƯƠNG THỨC KÝ KẾT
Hai bên đồng ý rằng hợp đồng này có thể được giao kết thông qua phương thức điện tử (chữ ký số, chữ ký ảnh, hoặc xác nhận qua hệ thống phần mềm trực tuyến).
Chữ ký điện tử/xác nhận của Bên B được lưu trữ trên hệ thống phần mềm của Bên A có giá trị ràng buộc pháp lý tương đương chữ ký tay trực tiếp theo quy định của Luật Giao dịch điện tử.

ĐẠI DIỆN BÊN A	ĐẠI DIỆN BÊN B
NEXA	KHÁCH HÀNG
(Ký, đóng dấu)	(Ký và xác nhận điện tử)
Trần Thị Anh Thư	{{ho_ten_khach_hang}}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Trekking & Tắm suối Vườn quốc gia Bù Gia Mập (1 ngày).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Lịch trình tóm tắt
00:00 – Tập trung tại TP.HCM, check-in, phổ biến chương trình và khởi hành.
05:00 – Đến VQG Bù Gia Mập, tới Nhà Dài, vệ sinh cá nhân.
05:45 – Ăn sáng.
06:30 – Xuất phát trekking.
08:30 – Check-in Cây Đổ.
09:30 – Zipline vượt suối.
10:30 – Tắm suối nguyên sinh.
11:30 – Ăn trưa picnic bên suối.
12:30 – Trekking trở ra, về Trạm 2.
15:30 – Về Trạm 2, tắm rửa, thay đồ và nghỉ ngơi.
17:00 – Ăn tối đặc sản địa phương.
18:00 – Khởi hành về TP.HCM.
Khoảng 22:30 – Về đến TP.HCM, kết thúc hành trình.

Dịch vụ bao gồm
- Xe đưa đón khứ hồi TP.HCM ↔ Vườn quốc gia.
- 3 bữa ăn (sáng – trưa – tối).
- Trưởng đoàn NEXA và kiểm lâm địa phương dẫn đường.
- Vé vào Vườn quốc gia.
- Gậy trekking – áo phao cứu hộ – nước uống 1,5 lít/khách.
- Bộ dụng cụ sơ cứu dã ngoại chuyên dụng.
- Bảo hiểm du lịch dã ngoại – thuế VAT.
- Cameraman suốt hành trình.
- Huy chương NEXA.

Dịch vụ không bao gồm
- Chi phí cá nhân ngoài chương trình.
- Tip tự nguyện cho hướng dẫn viên và đội hỗ trợ.
- Thuốc cá nhân và chi phí y tế ngoài phạm vi bảo hiểm.

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
  "langbiang": `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DU LỊCH TRONG NƯỚC
Số: {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước CHXHCN Việt Nam khóa XIII thông qua ngày 24/11/2015;
Căn cứ Luật Du lịch số 09/2017/QH14 được Quốc hội nước CHXHCN Việt Nam khóa XIV thông qua ngày 19/06/2017;
Căn cứ Luật Thương mại số 36/2005/QH11 được Quốc hội nước CHXHCN Việt Nam khóa XI thông qua ngày 14/06/2005.

Hôm nay, ngày {{ngay_ky}}, tại TP. Hồ Chí Minh, chúng tôi gồm các bên sau:

BÊN A: CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE (NEXA)
Địa chỉ: 140 Hoa Lan, phường Cầu Kiệu, TP. Hồ Chí Minh.
Mã số thuế: 0319637178.
Giấy phép kinh doanh dịch vụ lữ hành: 79-0585/2026/SDL-GP LHNĐ.
Người đại diện: Trần Thị Anh Thư.    Chức vụ: Tổng Giám đốc.
Điện thoại: 0983 477 598.
Tài khoản: 1069487648, tại Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank).
Chủ tài khoản: CTCP TM VA DV DU LICH NEXT ADVENTURE.

BÊN B: KHÁCH HÀNG THAM GIA TOUR
Họ và tên: {{ho_ten_khach_hang}}.
Số CCCD/CMND/Hộ chiếu: {{so_giay_to}}.
Số điện thoại: {{so_dien_thoai}}.
Sau khi thỏa thuận, hai bên thống nhất giao kết hợp đồng với các điều khoản cụ thể sau:

ĐIỀU 1. CHƯƠNG TRÌNH DU LỊCH
Bên A tổ chức và Bên B đăng ký tham gia chương trình du lịch có nội dung, thời gian, lịch trình và phạm vi dịch vụ được thể hiện tại Phụ lục 01 đính kèm hợp đồng.

ĐIỀU 2. SỐ LƯỢNG KHÁCH DU LỊCH
Số lượng khách đăng ký tham gia chương trình được xác định tại Phụ lục 01 của hợp đồng.

ĐIỀU 3. GIÁ DỊCH VỤ VÀ PHƯƠNG THỨC THANH TOÁN
Tổng giá trị hợp đồng (đã bao gồm VAT) được tính bằng giá niêm yết {{gia_niem_yet}} đồng/khách × số lượng khách đăng ký tại Phụ lục 01, tương ứng {{tong_gia_tri_niem_yet}} đồng (Bằng chữ: {{tong_gia_tri_niem_yet_bang_chu}}).
Giá trị thực tế của hợp đồng được điều chỉnh tăng hoặc giảm theo các khoản giảm giá, ưu đãi, giá trị bảo lưu được sử dụng và dịch vụ phát sinh do hai bên thống nhất, được ghi nhận khi quyết toán tour.
Bên B tham gia thanh toán cho Bên A thành 02 đợt như sau:
• Đợt 1: Đặt cọc tối thiểu 500.000 đồng/khách (Bằng chữ: Năm trăm nghìn đồng/khách). Tổng tiền cọc tối thiểu bằng 500.000 đồng nhân với số lượng khách đăng ký tại Phụ lục 01.
• Đợt 2: Thanh toán giá dịch vụ còn lại trước ngày khởi hành 07 ngày.
Phương thức thanh toán: Tiền mặt hoặc chuyển khoản qua tài khoản ngân hàng của Bên A.

ĐIỀU 4. TRÁCH NHIỆM CỦA CÁC BÊN
Trách nhiệm của Bên A:
• Cung cấp đầy đủ thông tin về chương trình, dịch vụ, điểm đến;
• Mua bảo hiểm cho khách du lịch trong toàn bộ hành trình theo quy định;
• Sử dụng hướng dẫn viên có chuyên môn để hướng dẫn khách hàng, chịu trách nhiệm về hoạt động hướng dẫn;
• Chấp hành, phổ biến cho khách hàng tuân thủ quy định pháp luật tại điểm đến, tôn trọng bản sắc văn hóa địa phương;
• Áp dụng các biện pháp bảo đảm an toàn tính mạng, sức khỏe, tài sản cho hành khách.
Trách nhiệm của Bên B:
• Thực hiện nghiêm túc nội quy của khu du lịch, cơ sở cung cấp dịch vụ và hướng dẫn viên;
• Thanh toán phí dịch vụ đầy đủ, đúng hạn theo thỏa thuận tại hợp đồng này;
• Đối với khách dưới 18 tuổi: cha, mẹ hoặc người giám hộ hợp pháp ký hợp đồng và các cam kết liên quan thay cho khách, đồng thời chịu trách nhiệm quản lý, chăm sóc khách trong suốt hành trình.

ĐIỀU 5. BẢO LƯU VÀ HỦY TOUR

5.1. Bảo lưu
• Từ 07 ngày trở lên trước ngày khởi hành: hoãn/dời sang ngày khác miễn phí, bảo lưu trong 03 tháng kể từ ngày Bên B thông báo cho Bên A.
• Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành: được dời 01 lần, chịu phí chênh lệch nếu tour mới có giá cao hơn.

5.2. Hủy tour
Trường hợp Bên B hủy tour, phí hủy được tính theo thời điểm Bên A nhận được thông báo hủy so với thời điểm khởi hành như sau:
THỜI ĐIỂM HỦY	PHÍ HỦY	HOÀN LẠI
Từ 07 ngày trở lên trước ngày khởi hành	Mất cọc 500.000 đồng/khách	Hoàn phần còn lại (nếu đã thanh toán)
Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành	30% tổng giá tour	Hoàn 70% còn lại
Từ 03 ngày đến dưới 05 ngày trước ngày khởi hành	50% tổng giá tour	Hoàn 50% còn lại
Dưới 72 giờ trước giờ khởi hành hoặc không báo	100% tổng giá tour	Không hoàn
Yêu cầu hủy hoặc bảo lưu được gửi qua kênh liên hệ chính thức của NEXA và chỉ hoàn tất khi hai bên xác nhận phương án xử lý.

5.3. Trường hợp NEXA hủy tour và hoàn tiền
Trường hợp NEXA hủy tour, Bên B được hoàn 100% khoản đã thanh toán cho tour bị hủy. Khoản hoàn tiền được thực hiện trong 07 ngày làm việc kể từ khi hai bên xác nhận phương án hoàn tiền và thông tin nhận tiền.
Trường hợp có sự kiện bất khả kháng, hai bên thực hiện theo Điều 6 của hợp đồng, đồng thời thống nhất việc bảo lưu hoặc hoàn trả các khoản chi phí liên quan theo quy định pháp luật.

ĐIỀU 6. LOẠI TRỪ TRÁCH NHIỆM TRONG TRƯỜNG HỢP BẤT KHẢ KHÁNG
Sự kiện bất khả kháng là các sự kiện xảy ra khách quan, không thể lường trước được và không thể khắc phục được mặc dù đã áp dụng mọi biện pháp cần thiết trong khả năng cho phép. Sự kiện bất khả kháng bao gồm thiên tai, dịch bệnh, yêu cầu của cơ quan chính quyền, của Ban Quản lý khu du lịch hoặc cơ quan có thẩm quyền, và các sự kiện tương tự.
Nếu vì sự kiện bất khả kháng mà Bên A không thực hiện đúng nghĩa vụ, Bên A sẽ được miễn trách nhiệm.
Khi xảy ra sự kiện bất khả kháng, Bên A có trách nhiệm thông báo kịp thời cho Bên B về sự kiện và phương án khắc phục hậu quả.

ĐIỀU 7. PHẠT VI PHẠM HỢP ĐỒNG
Trừ trường hợp miễn trách nhiệm tại Điều 6, bên nào không thực hiện đúng nghĩa vụ gây thiệt hại cho bên còn lại thì phải chịu trách nhiệm bồi thường thiệt hại theo quy định pháp luật.

ĐIỀU 8. ĐIỀU KHOẢN THI HÀNH
Hợp đồng này có hiệu lực kể từ ngày ký. Phụ lục 01 đính kèm là bộ phận không thể tách rời và được xác nhận cùng hợp đồng.
Hợp đồng tự động thanh lý khi các bên hoàn tất toàn bộ nghĩa vụ.
Hợp đồng được lập dưới dạng văn bản điện tử.

ĐIỀU 9. THỎA THUẬN VỀ PHƯƠNG THỨC KÝ KẾT
Hai bên đồng ý rằng hợp đồng này có thể được giao kết thông qua phương thức điện tử (chữ ký số, chữ ký ảnh, hoặc xác nhận qua hệ thống phần mềm trực tuyến).
Chữ ký điện tử/xác nhận của Bên B được lưu trữ trên hệ thống phần mềm của Bên A có giá trị ràng buộc pháp lý tương đương chữ ký tay trực tiếp theo quy định của Luật Giao dịch điện tử.

ĐẠI DIỆN BÊN A	ĐẠI DIỆN BÊN B
NEXA	KHÁCH HÀNG
(Ký, đóng dấu)	(Ký và xác nhận điện tử)
Trần Thị Anh Thư	{{ho_ten_khach_hang}}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Trekking Đỉnh Langbiang (1 ngày).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Lịch trình tóm tắt
22:00 – Tập trung tại TP.HCM, check-in, phổ biến chương trình và khởi hành đi Đà Lạt.
06:00 – Đến Đà Lạt, lên xe trung chuyển đến chân núi Langbiang.
06:30 – Chân núi Langbiang: vệ sinh cá nhân, ăn sáng.
07:30 – Xuất phát: nhận gậy leo núi, nghe hướng dẫn an toàn, bắt đầu hành trình.
12:00 – Đỉnh 2.167 m: check-in chóp Langbiang, toàn cảnh Lâm Đồng, nhận huy chương NEXA.
13:00 – Di chuyển tới bãi trại, bữa trưa nhẹ, nghỉ ngơi.
14:00 – Xuống núi theo con đường mòn rợp bóng thông.
16:00 – Hoàn thành chặng trekking, về chân núi, vệ sinh cá nhân.
17:30 – Kết thúc chương trình tại Đà Lạt, xe đưa khách về trung tâm Đà Lạt.
22:30 – Di chuyển về TP.HCM.

Dịch vụ bao gồm
- Xe di chuyển.
- Ăn sáng, ăn trưa.
- Tắm rửa sau trekking.
- Trưởng đoàn NEXA và người dẫn đường địa phương.
- Vé vào khu du lịch Langbiang.
- Gậy trekking – áo mưa – nước uống 1,5 lít/khách.
- Cameraman suốt hành trình.
- Bảo hiểm du lịch dã ngoại – thuế VAT.
- Vali y tế sơ cứu dã ngoại chuyên dụng.
- Huy chương NEXA.

Dịch vụ không bao gồm
- Chi phí cá nhân ngoài chương trình.
- Ăn tối và các bữa ăn ngoài chương trình.
- Thuốc cá nhân và chi phí y tế ngoài bảo hiểm.
- Đặc sản và quà lưu niệm Đà Lạt.
- Tip tự nguyện cho hướng dẫn viên và đội hỗ trợ.

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
  "lomburr": `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DU LỊCH TRONG NƯỚC
Số: {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

Căn cứ Bộ luật Dân sự số 91/2015/QH13 được Quốc hội nước CHXHCN Việt Nam khóa XIII thông qua ngày 24/11/2015;
Căn cứ Luật Du lịch số 09/2017/QH14 được Quốc hội nước CHXHCN Việt Nam khóa XIV thông qua ngày 19/06/2017;
Căn cứ Luật Thương mại số 36/2005/QH11 được Quốc hội nước CHXHCN Việt Nam khóa XI thông qua ngày 14/06/2005.

Hôm nay, ngày {{ngay_ky}}, tại TP. Hồ Chí Minh, chúng tôi gồm các bên sau:

BÊN A: CÔNG TY CỔ PHẦN THƯƠNG MẠI VÀ DỊCH VỤ DU LỊCH NEXT ADVENTURE (NEXA)
Địa chỉ: 140 Hoa Lan, phường Cầu Kiệu, TP. Hồ Chí Minh.
Mã số thuế: 0319637178.
Giấy phép kinh doanh dịch vụ lữ hành: 79-0585/2026/SDL-GP LHNĐ.
Người đại diện: Trần Thị Anh Thư.    Chức vụ: Tổng Giám đốc.
Điện thoại: 0983 477 598.
Tài khoản: 1069487648, tại Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank).
Chủ tài khoản: CTCP TM VA DV DU LICH NEXT ADVENTURE.

BÊN B: KHÁCH HÀNG THAM GIA TOUR
Họ và tên: {{ho_ten_khach_hang}}.
Số CCCD/CMND/Hộ chiếu: {{so_giay_to}}.
Số điện thoại: {{so_dien_thoai}}.
Sau khi thỏa thuận, hai bên thống nhất giao kết hợp đồng với các điều khoản cụ thể sau:

ĐIỀU 1. CHƯƠNG TRÌNH DU LỊCH
Bên A tổ chức và Bên B đăng ký tham gia chương trình du lịch có nội dung, thời gian, lịch trình và phạm vi dịch vụ được thể hiện tại Phụ lục 01 đính kèm hợp đồng.

ĐIỀU 2. SỐ LƯỢNG KHÁCH DU LỊCH
Số lượng khách đăng ký tham gia chương trình được xác định tại Phụ lục 01 của hợp đồng.

ĐIỀU 3. GIÁ DỊCH VỤ VÀ PHƯƠNG THỨC THANH TOÁN
Tổng giá trị hợp đồng (đã bao gồm VAT) được tính bằng giá niêm yết {{gia_niem_yet}} đồng/khách × số lượng khách đăng ký tại Phụ lục 01, tương ứng {{tong_gia_tri_niem_yet}} đồng (Bằng chữ: {{tong_gia_tri_niem_yet_bang_chu}}).
Giá trị thực tế của hợp đồng được điều chỉnh tăng hoặc giảm theo các khoản giảm giá, ưu đãi, giá trị bảo lưu được sử dụng và dịch vụ phát sinh do hai bên thống nhất, được ghi nhận khi quyết toán tour.
Bên B tham gia thanh toán cho Bên A thành 02 đợt như sau:
• Đợt 1: Đặt cọc tối thiểu 500.000 đồng/khách (Bằng chữ: Năm trăm nghìn đồng/khách). Tổng tiền cọc tối thiểu bằng 500.000 đồng nhân với số lượng khách đăng ký tại Phụ lục 01.
• Đợt 2: Thanh toán giá dịch vụ còn lại trước ngày khởi hành 07 ngày.
Phương thức thanh toán: Tiền mặt hoặc chuyển khoản qua tài khoản ngân hàng của Bên A.

ĐIỀU 4. TRÁCH NHIỆM CỦA CÁC BÊN
Trách nhiệm của Bên A:
• Cung cấp đầy đủ thông tin về chương trình, dịch vụ, điểm đến;
• Mua bảo hiểm cho khách du lịch trong toàn bộ hành trình theo quy định;
• Sử dụng hướng dẫn viên có chuyên môn để hướng dẫn khách hàng, chịu trách nhiệm về hoạt động hướng dẫn;
• Chấp hành, phổ biến cho khách hàng tuân thủ quy định pháp luật tại điểm đến, tôn trọng bản sắc văn hóa địa phương;
• Áp dụng các biện pháp bảo đảm an toàn tính mạng, sức khỏe, tài sản cho hành khách.
Trách nhiệm của Bên B:
• Thực hiện nghiêm túc nội quy của khu du lịch, cơ sở cung cấp dịch vụ và hướng dẫn viên;
• Thanh toán phí dịch vụ đầy đủ, đúng hạn theo thỏa thuận tại hợp đồng này;
• Đối với khách dưới 18 tuổi: cha, mẹ hoặc người giám hộ hợp pháp ký hợp đồng và các cam kết liên quan thay cho khách, đồng thời chịu trách nhiệm quản lý, chăm sóc khách trong suốt hành trình.

ĐIỀU 5. BẢO LƯU VÀ HỦY TOUR

5.1. Bảo lưu
• Từ 07 ngày trở lên trước ngày khởi hành: hoãn/dời sang ngày khác miễn phí, bảo lưu trong 03 tháng kể từ ngày Bên B thông báo cho Bên A.
• Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành: được dời 01 lần, chịu phí chênh lệch nếu tour mới có giá cao hơn.

5.2. Hủy tour
Trường hợp Bên B hủy tour, phí hủy được tính theo thời điểm Bên A nhận được thông báo hủy so với thời điểm khởi hành như sau:
THỜI ĐIỂM HỦY	PHÍ HỦY	HOÀN LẠI
Từ 07 ngày trở lên trước ngày khởi hành	Mất cọc 500.000 đồng/khách	Hoàn phần còn lại (nếu đã thanh toán)
Từ 05 ngày đến dưới 07 ngày trước ngày khởi hành	30% tổng giá tour	Hoàn 70% còn lại
Từ 03 ngày đến dưới 05 ngày trước ngày khởi hành	50% tổng giá tour	Hoàn 50% còn lại
Dưới 72 giờ trước giờ khởi hành hoặc không báo	100% tổng giá tour	Không hoàn
Yêu cầu hủy hoặc bảo lưu được gửi qua kênh liên hệ chính thức của NEXA và chỉ hoàn tất khi hai bên xác nhận phương án xử lý.

5.3. Trường hợp NEXA hủy tour và hoàn tiền
Trường hợp NEXA hủy tour, Bên B được hoàn 100% khoản đã thanh toán cho tour bị hủy. Khoản hoàn tiền được thực hiện trong 07 ngày làm việc kể từ khi hai bên xác nhận phương án hoàn tiền và thông tin nhận tiền.
Trường hợp có sự kiện bất khả kháng, hai bên thực hiện theo Điều 6 của hợp đồng, đồng thời thống nhất việc bảo lưu hoặc hoàn trả các khoản chi phí liên quan theo quy định pháp luật.

ĐIỀU 6. LOẠI TRỪ TRÁCH NHIỆM TRONG TRƯỜNG HỢP BẤT KHẢ KHÁNG
Sự kiện bất khả kháng là các sự kiện xảy ra khách quan, không thể lường trước được và không thể khắc phục được mặc dù đã áp dụng mọi biện pháp cần thiết trong khả năng cho phép. Sự kiện bất khả kháng bao gồm thiên tai, dịch bệnh, yêu cầu của cơ quan chính quyền, của Ban Quản lý Vườn quốc gia hoặc cơ quan có thẩm quyền, và các sự kiện tương tự.
Nếu vì sự kiện bất khả kháng mà Bên A không thực hiện đúng nghĩa vụ, Bên A sẽ được miễn trách nhiệm.
Khi xảy ra sự kiện bất khả kháng, Bên A có trách nhiệm thông báo kịp thời cho Bên B về sự kiện và phương án khắc phục hậu quả.

ĐIỀU 7. PHẠT VI PHẠM HỢP ĐỒNG
Trừ trường hợp miễn trách nhiệm tại Điều 6, bên nào không thực hiện đúng nghĩa vụ gây thiệt hại cho bên còn lại thì phải chịu trách nhiệm bồi thường thiệt hại theo quy định pháp luật.

ĐIỀU 8. ĐIỀU KHOẢN THI HÀNH
Hợp đồng này có hiệu lực kể từ ngày ký. Phụ lục 01 đính kèm là bộ phận không thể tách rời và được xác nhận cùng hợp đồng.
Hợp đồng tự động thanh lý khi các bên hoàn tất toàn bộ nghĩa vụ.
Hợp đồng được lập dưới dạng văn bản điện tử.

ĐIỀU 9. THỎA THUẬN VỀ PHƯƠNG THỨC KÝ KẾT
Hai bên đồng ý rằng hợp đồng này có thể được giao kết thông qua phương thức điện tử (chữ ký số, chữ ký ảnh, hoặc xác nhận qua hệ thống phần mềm trực tuyến).
Chữ ký điện tử/xác nhận của Bên B được lưu trữ trên hệ thống phần mềm của Bên A có giá trị ràng buộc pháp lý tương đương chữ ký tay trực tiếp theo quy định của Luật Giao dịch điện tử.

ĐẠI DIỆN BÊN A	ĐẠI DIỆN BÊN B
NEXA	KHÁCH HÀNG
(Ký, đóng dấu)	(Ký và xác nhận điện tử)
Trần Thị Anh Thư	{{ho_ten_khach_hang}}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Trekking Lomburr (1 ngày).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Lịch trình tóm tắt
21:00 – Tập trung tại TP.HCM, di chuyển lên Lâm Đồng.
04:00 – Đến Lâm Đồng, vệ sinh cá nhân và chuẩn bị hành trình.
05:00 – Ăn sáng, vào Tuyệt Tình Cốc.
07:30 – Bắt đầu hành trình: khởi động, phổ biến an toàn, theo lối vận chuyển lương thực của người K'Ho xưa.
12:00 – Chạm đồi cỏ Lomburr: ăn trưa dã ngoại, check-in, nhận huy chương NEXA.
13:00 – Tiếp tục hành trình, rời đồi cỏ Lomburr, di chuyển về hướng Đạ Long.
16:00 – Hoàn thành trekking, tắm suối khoáng nóng địa phương.
17:00 – Ăn tối.
18:00 – Trung chuyển về trung tâm, thu dọn hành lý và lên xe.
22:30 – Đoàn di chuyển về TP.HCM.

Dịch vụ bao gồm
- Xe di chuyển.
- 3 bữa ăn: sáng – trưa dã ngoại – tối.
- Vé và chi phí Vườn quốc gia.
- Trưởng đoàn NEXA và người dẫn đường địa phương.
- Bảo hiểm du lịch, túi y tế dã ngoại và thuế VAT.
- Nước uống 1,5 lít, gậy trekking và huy chương NEXA.

Dịch vụ không bao gồm
- Chi phí cá nhân.
- Dịch vụ ngoài chương trình.
- Tip tự nguyện cho hướng dẫn viên và người địa phương.

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
  "chu bluk abseiling": `${multiRouteContractBody}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Chư Bluk Abseiling (1 ngày).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Lịch trình tóm tắt
21:00 – Tập trung tại TP.HCM, kiểm tra hành lý, khởi hành đến Chư Bluk, nghỉ đêm trên xe.
04:00 – Đến homestay, nghỉ ngơi.
06:30 – Vệ sinh cá nhân, ăn sáng, chuẩn bị trang phục, hành lý.
07:30 – Huấn luyện kỹ thuật an toàn: làm quen thiết bị, tư thế đu dây và nguyên tắc an toàn.
09:00 – Di chuyển đến Hố Da, thư giãn, tắm mát.
11:30 – Trở về homestay, ăn trưa, nghỉ ngơi.
13:00 – Trekking khám phá hang C8 qua địa hình đá bazan.
14:30 – Chinh phục hang C9, đu dây abseiling 30 m cùng đội ngũ kỹ thuật.
18:00 – Trở về homestay, vệ sinh cá nhân, ăn tối, nghỉ ngơi.
20:00 – Lên xe về TP.HCM.

Dịch vụ bao gồm
- Xe đưa đón khứ hồi TP.HCM – Chư Bluk.
- Xe trung chuyển, xe máy cày trong chương trình.
- Điểm nghỉ ngơi và vệ sinh cá nhân tại homestay.
- 03 bữa ăn: 01 bữa sáng, 01 bữa trưa và 01 bữa tối.
- Nước uống phục vụ trong suốt hành trình.
- Vé tham quan và các chi phí tại Hố Da, hang C8, hang C9 theo chương trình.
- Trang thiết bị trekking và đu dây abseiling chuyên dụng: dây, đai bảo hộ, nón bảo hộ, khóa an toàn và các thiết bị kỹ thuật cần thiết.
- Hướng dẫn viên NEXA, hướng dẫn viên địa phương và đội ngũ kỹ thuật abseiling.
- Trang thiết bị sơ cứu và bảo hiểm du lịch.
- Cameraman ghi lại những khoảnh khắc trong hành trình.
- Huy chương hoàn thành thử thách.

Dịch vụ không bao gồm
- Đồ uống và các món gọi thêm ngoài thực đơn.
- Trang phục, giày trekking và vật dụng cá nhân.
- Chi phí cá nhân và các dịch vụ không được đề cập trong chương trình.
- Các khoản phát sinh do khách tự thay đổi lịch trình.
- Các chi phí không nêu trong mục bao gồm.

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
  "bidoup - ta giang": `${multiRouteContractBody}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Bidoup – Tà Giang (2 ngày 3 đêm).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Lịch trình tóm tắt
22:00 – Tập trung tại TP.HCM, kiểm tra hành lý, khởi hành đến Lâm Đồng bằng xe giường nằm, nghỉ đêm trên xe.
Ngày 1: Bidoup – Rừng già – Phước Bình
05:30 – Đến Lâm Đồng, ăn sáng, vệ sinh cá nhân và chuẩn bị.
07:00 – Trung chuyển đến điểm trekking, khởi động, kiểm tra trang bị và phổ biến nguyên tắc an toàn.
08:00 – Trekking xuyên rừng già Bidoup, tham quan cây thông hai lá dẹt 1.100 tuổi, hướng về đồi cỏ Phước Bình.
12:00 – Dừng chân, ăn trưa giữa rừng.
12:30 – Tiếp tục trekking qua rừng già, địa hình dốc và lối mòn về Phước Bình.
16:30 – Đến bãi trại, nhận lều, ngắm hoàng hôn.
18:00 – Ăn tối, sinh hoạt và nghỉ ngơi tại bãi trại.
Ngày 2: Phước Bình – Tà Giang
05:30 – Đón bình minh trên đồi cỏ, thưởng thức cà phê nóng.
06:30 – Ăn sáng, thu dọn bãi trại và chuẩn bị hành lý.
07:30 – Trekking qua các triền đồi Phước Bình, thung lũng và rừng thấp.
11:30 – Ăn trưa ven suối, nghỉ ngơi.
12:30 – Men theo dòng suối đá, đường rừng và lối mòn về Tà Giang.
16:00 – Hoàn thành trekking, xe đón đoàn về điểm vệ sinh cá nhân và nghỉ ngơi.
18:00 – Ăn tối, lên xe giường nằm trở về TP.HCM.
Dịch vụ bao gồm
- Xe giường nằm khứ hồi và xe trung chuyển trong chuyến đi.
- 06 bữa ăn: 02 bữa sáng, 02 bữa trưa, 02 bữa tối.
- Nước uống 1,5 lít/khách/ngày.
- Thuế VAT.
- Gậy trekking và áo mưa.
- Hướng dẫn viên NEXA và hướng dẫn viên địa phương.
- Cameraman hỗ trợ quay chụp.
- Dịch vụ tắm.
- Bộ dụng cụ sơ cấp cứu và trang thiết bị cơ bản.
- Bảo hiểm du lịch.
- Porter vận chuyển trang thiết bị chung.
- Lều ngủ, túi ngủ và tấm lót cách nhiệt.
- Huy chương hoàn thành cung Bidoup – Tà Giang của NEXA.
- Phí tham quan, phí tuyến và bãi trại theo quy định.
Dịch vụ không bao gồm
- Chi phí cá nhân ngoài chương trình.
- Porter vận chuyển hành lý cá nhân.
- Đồ uống và thực phẩm gọi thêm.
- Chi phí di chuyển đến điểm tập trung.
- Tiền tip cho hướng dẫn viên và porter (không bắt buộc).

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
  "chu bluk trekking": `${multiRouteContractBody}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Chư Bluk Trekking (1 ngày).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Lịch trình tóm tắt
21:00 – Tập trung tại TP.HCM, kiểm tra hành lý, khởi hành đến Chư Bluk, nghỉ đêm trên xe.
04:00 – Đến homestay, nghỉ ngơi.
06:30 – Vệ sinh cá nhân, ăn sáng, chuẩn bị trang phục, hành lý.
07:30 – Phổ biến lịch trình và hướng dẫn an toàn trekking.
09:00 – Di chuyển đến Hố Da, thư giãn, tắm mát.
11:30 – Trở về homestay, ăn trưa, nghỉ ngơi.
13:00 – Trekking khám phá hang C8 qua địa hình đá bazan.
14:30 – Tiếp tục trekking, tham quan khu vực hang C9 theo tuyến đi bộ được phép.
18:00 – Trở về homestay, vệ sinh cá nhân, ăn tối, nghỉ ngơi.
20:00 – Lên xe về TP.HCM.
Dịch vụ bao gồm
- Xe đưa đón khứ hồi TP.HCM – Chư Bluk.
- Xe trung chuyển, xe máy cày trong chương trình.
- Điểm nghỉ ngơi và vệ sinh cá nhân tại homestay.
- 03 bữa ăn: 01 bữa sáng, 01 bữa trưa và 01 bữa tối.
- Nước uống phục vụ trong suốt hành trình.
- Vé tham quan và các chi phí tại Hố Da, hang C8, khu vực hang C9 theo chương trình.
- Trang thiết bị trekking cần thiết.
- Hướng dẫn viên NEXA và hướng dẫn viên địa phương.
- Trang thiết bị sơ cứu và bảo hiểm du lịch.
- Cameraman ghi lại những khoảnh khắc trong hành trình.
- Huy chương hoàn thành thử thách.
Dịch vụ không bao gồm
- Đồ uống và các món gọi thêm ngoài thực đơn.
- Trang phục, giày trekking và vật dụng cá nhân.
- Chi phí cá nhân và các dịch vụ không được đề cập trong chương trình.
- Các khoản phát sinh do khách tự thay đổi lịch trình.
- Các chi phí không nêu trong mục bao gồm.

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
  "ta nang - phan dung": `${multiRouteContractBody}

PHỤ LỤC 01
CHƯƠNG TRÌNH DU LỊCH
Kèm theo Hợp đồng số {{so_hop_dong}}/{{nam}}/HĐDL-NEXA

1. THÔNG TIN CHƯƠNG TRÌNH
Tên tour / cung đường: Tà Năng – Phan Dũng (2 ngày 2 đêm).
Thời gian: {{ngay_khoi_hanh}} đến {{ngay_ket_thuc}}.
Số lượng khách: {{so_luong_khach}} người.

2. LỊCH TRÌNH VÀ DỊCH VỤ

Tối ngày 0
22:00 – Tập trung tại TP.HCM, khởi hành, nghỉ đêm trên xe.
Ngày 1: Tà Năng
05:30 – Đến Tà Năng, ăn sáng, vệ sinh cá nhân.
06:30 – Trung chuyển đến bìa rừng, khởi động.
07:30 – Bắt đầu trekking qua rừng thông, suối nhỏ và triền đồi.
11:30 – Ăn trưa giữa núi đồi, nghỉ ngơi.
13:00 – Check-in cột mốc Tà Năng – Phan Dũng.
16:30 – Đến bãi trại trên đồi, ngắm hoàng hôn.
18:30 – Ăn tối BBQ, sinh hoạt bên lửa trại.
21:00 – Nghỉ đêm tại bãi trại.
Ngày 2: Phan Dũng
05:30 – Đón bình minh trên đồi, thưởng thức cà phê nóng.
06:30 – Ăn sáng, thu dọn bãi trại.
07:30 – Trekking về Phan Dũng qua Đồi Lính và rừng khộp.
12:30 – Nghỉ chân ven suối, ngâm chân, ăn trưa.
16:00 – Hoàn thành cung đường, xe máy địa phương đưa đoàn về điểm tập kết, ăn tối.
18:00 – Lên xe về TP.HCM.
Khoảng 23:00 – Về đến TP.HCM, kết thúc hành trình.
Dịch vụ bao gồm
- Xe khứ hồi hai chiều và xe trung chuyển trong chuyến đi.
- 06 bữa ăn: 02 bữa sáng, 02 bữa trưa và 02 bữa tối.
- Nước uống 1,5 lít/khách/ngày.
- Phí tham quan và lưu trú tại khu vực Tà Năng – Phan Dũng.
- Gậy trekking và áo mưa.
- Hướng dẫn viên NEXA và hướng dẫn viên địa phương.
- Cameraman đồng hành xuyên suốt hành trình.
- Dịch vụ tắm.
- Bộ dụng cụ sơ cấp cứu.
- Bảo hiểm du lịch.
- Porter hỗ trợ vận chuyển trang thiết bị chung.
- Lều trại (03 người/01 lều), túi ngủ, gối ngủ và tấm lót cách nhiệt.
- Huy chương hoàn thành cung Tà Năng – Phan Dũng của NEXA.
- Thuế VAT.
Dịch vụ không bao gồm
- Ăn uống, mua sắm, di chuyển và các dịch vụ ngoài chương trình.
- Chi phí Grab rừng cho 4 km cuối vào chiều về.
- Porter mang ba lô hoặc hành lý cá nhân.
- Chi phí phát sinh khi khách tách đoàn hoặc thay đổi lịch trình cá nhân.
- Phụ thu lều riêng nếu có nhu cầu.
- Phụ thu hướng dẫn viên tiếng Anh.
- Phụ thu dịp lễ, Tết nếu có.
- Tiền tip cho hướng dẫn viên, porter và đội hậu cần (hoàn toàn tự nguyện).

Lịch trình có thể được điều chỉnh theo thời tiết và điều kiện thực tế nhằm bảo đảm an toàn; việc điều chỉnh được thông báo và xử lý theo hợp đồng.

Phụ lục này được xác nhận cùng hợp đồng, không có phần ký riêng.`,
};

const formatMoney = new Intl.NumberFormat("vi-VN", { useGrouping: true, maximumFractionDigits: 20 });
const money = (value) => formatMoney.format(value || 0) + ' đ';
const routeContractKey = (tour) => String(tour ?? "").trim().toLocaleLowerCase("vi")
  .normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s*[-–—]\s*/g, " - ")
  .replace(/^lang\s+biang$/, "langbiang");
const appendixEndOffsets = new Map([
  ["langbiang", 0],
  ["bu gia map", 0],
  ["lomburr", 0],
  ["chu bluk trekking", 1],
  ["chu bluk abseiling", 1],
  ["bidoup - ta giang", 2],
  ["ta nang - phan dung", 1],
]);
const plainContractText = (text) => String(text ?? "").replace(/\[\/?[biu]\]/g, "");
const isRouteContract = (contract) => /^HỢP ĐỒNG DU LỊCH TRONG NƯỚC$/m.test(plainContractText(contract))
  && /^PHỤ LỤC 01$/m.test(plainContractText(contract));

function routeContractTemplate(tour, overrides = {}) {
  if (Object.hasOwn(overrides, tour) && overrides[tour]) return overrides[tour];
  const key = routeContractKey(tour);
  return Object.hasOwn(routeContractTemplates, key) ? routeContractTemplates[key] : "";
}

function validRouteContracts(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.entries(value).every(([tour, text]) => tour.trim() && tour.length <= 120
      && typeof text === "string" && text.length <= 18000);
}

function validRouteScheduleEnds(value) {
  const date = (text) => typeof text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(text)
    && parseBirthDate(formatBirthDate(text)) === text;
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.entries(value).every(([tour, dates]) => tour.trim() && tour.length <= 120
      && dates && typeof dates === "object" && !Array.isArray(dates)
      && Object.entries(dates).every(([start, end]) => date(start) && date(end) && end >= start));
}

function listedRoutePrice(prices, tour, departure) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departure ?? "")) return undefined;
  const row = (prices ?? []).filter((item) => item.name === tour && item.from <= departure)
    .sort((a, b) => b.from.localeCompare(a.from))[0];
  if (!row) return undefined;
  const amounts = [row.base, row.one, row.round, ...Object.values(row.extra ?? {})]
    .filter((price) => Number.isSafeInteger(price) && price > 0);
  return amounts.length ? Math.max(...amounts) : undefined;
}

function vietnameseMoneyWords(amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) return undefined;
  if (amount === 0) return "Không";
  const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const units = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];
  const groups = [];
  for (let n = amount; n > 0; n = Math.floor(n / 1000)) groups.push(n % 1000);
  const words = [];
  for (let index = groups.length - 1; index >= 0; index--) {
    const group = groups[index];
    if (!group) continue;
    const hundreds = Math.floor(group / 100);
    const tens = Math.floor(group / 10) % 10;
    const ones = group % 10;
    if (hundreds || words.length) words.push(digits[hundreds], "trăm");
    if (tens > 1) words.push(digits[tens], "mươi");
    else if (tens === 1) words.push("mười");
    else if (ones && (hundreds || words.length)) words.push("lẻ");
    if (ones) words.push(ones === 1 && tens > 1 ? "mốt" : ones === 5 && tens > 0 ? "lăm" : digits[ones]);
    if (units[index]) words.push(units[index]);
  }
  const text = words.join(" ");
  return text[0].toLocaleUpperCase("vi") + text.slice(1);
}

function documentIdentity(value, { maskIdentity = false, hideIdentity = false } = {}) {
  const identity = String(value ?? "").trim();
  if (!identity) return "Chưa cung cấp";
  if (hideIdentity) return "Đã ẩn";
  if (maskIdentity) return "••••" + (identity.length > 4 ? identity.slice(-4) : "");
  return identity;
}

function fillRouteContract(template, order, guest, date, { showPayment = true, markFields = false, ...identityOptions } = {}) {
  const profile = guest.profile ?? {};
  const fields = {
    so_hop_dong: guest.contractCode || guest.id,
    nam: date.match(/\d{4}$/)?.[0],
    ngay_ky: date,
    ho_ten_khach_hang: profile.name || guest.name || "Chưa cung cấp",
    so_giay_to: documentIdentity(profile.identity, identityOptions),
    so_dien_thoai: profile.phone || guest.phone || "Chưa cung cấp",
    ngay_khoi_hanh: formatBirthDate(order.date),
    ngay_ket_thuc: order.endDate ? formatBirthDate(order.endDate) : undefined,
    so_luong_khach: "1",
    gia_niem_yet: showPayment && Number.isFinite(guest.listPrice) ? formatMoney.format(guest.listPrice) : undefined,
    tong_gia_tri_niem_yet: showPayment && Number.isFinite(guest.listPrice) ? formatMoney.format(guest.listPrice) : undefined,
    tong_gia_tri_niem_yet_bang_chu: showPayment ? vietnameseMoneyWords(guest.listPrice) : undefined,
  };
  const endOffset = appendixEndOffsets.get(routeContractKey(order.tour));
  const departure = endOffset === undefined ? null : parseBirthDate(fields.ngay_khoi_hanh);
  const appendixDates = departure ? {
    ...fields,
    ngay_khoi_hanh: shiftContractDate(departure, -1),
    ngay_ket_thuc: shiftContractDate(departure, endOffset),
  } : null;
  const fill = (line, values) => line.replace(/\{\{([a-z_]+)\}\}/g, (token, field) => {
    const value = Object.hasOwn(values, field) ? values[field] : undefined;
    if (value == null) return token;
    return markFields ? `{${value}}` : value;
  });
  if (!appendixDates) return fill(template, fields);
  return template.replace(/^.*$/gm, (line) =>
    fill(line, /^\s*Thời gian\s*:/.test(plainContractText(line)) ? appendixDates : fields));
}

function shiftContractDate(iso, offset) {
  const date = new Date(iso);
  date.setUTCDate(date.getUTCDate() + offset);
  return formatBirthDate(date.toISOString().slice(0, 10));
}
function formatBirthDate(value) {
  return String(value ?? "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

function parseBirthDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(formatBirthDate(String(value ?? "").trim()));
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  const date = new Date(iso);
  return match[3] !== "0000" && Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

function formatDocumentBirthDate(source) {
  return source.replace(/^(Ngày sinh(?:\s*·|:) *)(\d{4}-\d{2}-\d{2})$/gm,
    (_, label, date) => label + formatBirthDate(date));
}

function build(o, g, templates, date, { showPayment = true, routeContracts, ...identityOptions } = {}) {
  const routeTemplate = routeContractTemplate(o.tour, routeContracts);
  const profile = g.profile || {};
  const tour = `${o.tour} · Khởi hành ${o.date}`;
  const company = `${nexaLegalName}
Trụ sở · ${nexaRegisteredAddress}
Hotline · 0983 477 598 | Email · info@nextadventure.vn`;
  const guest = `Họ và tên · ${profile.name || g.name}
Điện thoại · ${profile.phone || g.phone || "Chưa cung cấp"}
Địa chỉ · ${profile.address || "Chưa cung cấp"}`;

  return {
    contract: routeTemplate ? fillRouteContract(routeTemplate, o, g, date, identityOptions) : `${company}

CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập – Tự do – Hạnh phúc

HỢP ĐỒNG DỊCH VỤ DU LỊCH NỘI ĐỊA
Số: ${g.contractCode ?? g.id}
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
Số CCCD/CMND/Hộ chiếu: ${documentIdentity(profile.identity, identityOptions)}.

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
    waiver: fillWaiver(waiverTemplate(templates), { profile, name: g.name }, date, identityOptions),
  };
}

const defaultWaiver = `${nexaLegalName}
Địa chỉ: Lầu 3, số 140 Hoa Lan, phường Cầu Kiệu, TP. Hồ Chí Minh
Mã số thuế: 0319637178 Điện thoại: 0902580375

BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA TOUR
“Biên bản cam kết và xác nhận” này được lập và thực hiện vào ngày {{ngay_ky}}, bởi Công ty Cổ phần Thương mại và Dịch vụ Du lịch Next Adventure (sau đây gọi là “NEXA”), và:

Ông/Bà: {{ho_ten_khach_hang}}

Ngày sinh: {{ngay_sinh}}

Số CMND / Hộ chiếu / CCCD: {{so_giay_to}}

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

ĐẠI DIỆN NEXA · XÁC NHẬN CỦA KHÁCH HÀNG
`;

const waiverFields = ["ngay_ky", "ho_ten_khach_hang", "ngay_sinh", "so_giay_to"];
const isCurrentWaiver = (source) => /^BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA TOUR$/m.test(plainContractText(source));

function waiverTemplate(templates = {}) {
  return templates.waiverBody || defaultWaiver + (templates.waiver || "");
}

function validWaiverTemplate(template) {
  if (typeof template !== "string" || template.length > 18000 || !isCurrentWaiver(template)) return false;
  const fields = new Set(Array.from(template.matchAll(/\{\{([^{}]*)\}\}/g), ([, field]) => field));
  return fields.size === waiverFields.length && waiverFields.every((field) => fields.has(field));
}

function fillWaiver(template, guest, date, { markFields = false, ...identityOptions } = {}) {
  const profile = guest.profile ?? {};
  const fields = {
    ngay_ky: date,
    ho_ten_khach_hang: profile.name || guest.name || "Chưa cung cấp",
    ngay_sinh: formatBirthDate(profile.dob) || "Chưa cung cấp",
    so_giay_to: documentIdentity(profile.identity, identityOptions),
  };
  return template.replace(/\{\{([a-z_]+)\}\}/g, (token, field) => {
    if (!Object.hasOwn(fields, field)) return token;
    return markFields ? `{${fields[field]}}` : fields[field];
  });
}

function withCurrentWaiver(signed, order, guest, templates, date, options) {
  if (!signed?.waiver || isCurrentWaiver(signed.waiver)) return signed;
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

const documentDateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });

function documentDate(value = new Date()) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? documentDateFormat.format(date) : "";
}

function signedDocumentView(signed) {
  if (!signed) return signed;
  const date = documentDate(signed.at ?? null);
  const format = (source) => {
    if (typeof source !== "string") return source;
    // Older snapshots may contain all or part of the number.
    const hidden = source.replace(/^(\s*(?:\[b\])?Số\s+(?:CCCD|CMND|Hộ chiếu)(?:\s*\/\s*(?:CCCD|CMND|Hộ chiếu))*\s*(?::|·)\s*(?:\[(?:b|i|u)\])?)(?:Chưa cung cấp|Đã ẩn|[•*]+[\p{L}\d]*|[\p{L}\d]+(?:[ -][\d]+)*)/gimu,
      (match, label) => match.endsWith("Chưa cung cấp") ? match : label + "Đã ẩn");
    if (!date) return hidden;
    const [day, month, year] = date.split("/");
    return hidden
      .replace(/^(Hôm nay, ngày |“Biên bản cam kết và xác nhận” này được lập và thực hiện vào ngày )\d{1,2}\/\d{1,2}\/\d{4}(?=,)/gm, (_, prefix) => prefix + date)
      .replace(/^(TP\. Hồ Chí Minh, ngày )\d{1,2} tháng \d{1,2} năm \d{4}/gm, (_, prefix) => `${prefix}${day} tháng ${month} năm ${year}`);
  };
  return { ...signed, contract: format(signed.contract), waiver: format(signed.waiver) };
}

function withoutWaiverAppendix(source) {
  if (!waiverTitle.test(plainContractText(source))) return source;
  return source.replace(/^PHỤ LỤC 01[^\S\r\n]*\r?\n[\s\S]*?(?=^ĐẠI DIỆN NEXA · XÁC NHẬN|(?![\s\S]))/m, "");
}

function documentGuestName(source, fallback = "") {
  const name = plainContractText(source).match(/^(?:Họ và tên\s*[·:]|Ông\/Bà:)\s*([^\r\n]+)$/m)?.[1]?.trim();
  return name && name !== "Chưa cung cấp" ? name : fallback;
}

function documentTextRuns(text) {
  return String(text).split(/\[(b|i|u)\]([^\r\n]*?)\[\/\1\]/g).reduce((runs, part, index, parts) => {
    if (index % 3 === 0 && part) runs.push({ text: part });
    if (index % 3 === 1) runs.push({ style: part, text: parts[index + 1] });
    return runs;
  }, []);
}

function documentBlocks(source) {
  const text = formatDocumentBirthDate(withoutWaiverAppendix(source)).trim();
  const formatted = isRouteContract(text) ? text
    .replace(/([;.])\s+(?=Căn cứ (?:Luật|Bộ luật))/g, "$1\n")
    .replace(/\n(?=5\.[123]\. )/g, "\n\n")
    .replace(/\n\s*\n(?=(?:Dịch vụ bao gồm|Dịch vụ không bao gồm)\n)/g, "\n") : text;
  return formatted.split(/\n\s*\n/);
}

const buGiaMapSubheading = /^(?:5\.[123]\. |[12]\. (?:THÔNG TIN CHƯƠNG TRÌNH|LỊCH TRÌNH VÀ DỊCH VỤ)$)/;

function cancellationTable(block) {
  if (!block.startsWith("5.2. Hủy tour\n")) return null;
  const [heading, intro, ...lines] = block.split("\n");
  const headers = lines[0]?.split("\t");
  if (headers?.length === 3) {
    const rows = lines.slice(1, 5).map((line) => line.split("\t"));
    if (rows.length !== 4 || rows.some((row) => row.length !== 3)) return null;
    return { heading, intro, headers, rows, closing: lines.slice(5).join("\n") };
  }
  const rows = lines.slice(0, 4).map((line) => line.match(/^• (.+?): (.+), (.+)\.$/)?.slice(1));
  if (rows.length !== 4 || rows.some((row) => !row)) return null;
  return {
    heading,
    intro,
    headers: ["THỜI ĐIỂM HỦY", "PHÍ HỦY", "HOÀN LẠI"],
    rows: rows.map(([time, fee, refund]) => [time, fee[0].toLocaleUpperCase("vi") + fee.slice(1),
      refund[0].toLocaleUpperCase("vi") + refund.slice(1)]),
    closing: lines.slice(4).join("\n"),
  };
}

function contractSignatureColumns(block) {
  if (!block.startsWith("ĐẠI DIỆN BÊN A\tĐẠI DIỆN BÊN B\n")) return null;
  const rows = block.split("\n").map((line) => line.split("\t"));
  if (rows.length !== 4 || rows.some((row) => row.length !== 2)) return null;
  return [0, 1].map((column) => rows.map((row) => row[column]));
}

function itineraryRows(block) {
  const parts = block.split(/^(Lịch trình tóm tắt|Tối ngày \d+|Ngày \d+: [^\n]+|Dịch vụ bao gồm|Dịch vụ không bao gồm)\n/gm);
  if (parts.length < 7 || parts[0] || !/^(Lịch trình tóm tắt|Tối ngày \d+)$/.test(parts[1]) ||
      parts.at(-4) !== "Dịch vụ bao gồm" || parts.at(-2) !== "Dịch vụ không bao gồm") return null;
  return parts.slice(1).flatMap((part, index) => index % 2 === 0 ? [[part, parts[index + 2].trim()]] : []);
}

const waiverTitle = /^BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA(?: TOUR)?$/m;
const waiverPersonalLine = /^(?:Ông\/Bà:|Số CMND \/ Hộ chiếu \/ CCCD:|Ngày sinh[: ·]|Họ và tên ·|Điện thoại ·|Địa chỉ ·)/;

return { build, isRouteContract, routeContractTemplate, fillRouteContract, validRouteContracts, validRouteScheduleEnds, listedRoutePrice, vietnameseMoneyWords, waiverTemplate, validWaiverTemplate, fillWaiver, isCurrentWaiver, withCurrentWaiver, documentDate, signedDocumentView, withoutWaiverAppendix, documentBlocks, documentTextRuns, plainContractText, itineraryRows, cancellationTable, contractSignatureColumns, buGiaMapSubheading, formatBirthDate, parseBirthDate, formatDocumentBirthDate, documentGuestName, waiverTitle, waiverPersonalLine, legalName: nexaLegalName };
})();
if (typeof module === "object") module.exports = travelDocuments;
