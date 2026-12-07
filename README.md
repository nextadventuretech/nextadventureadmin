# NEXA V5 — development preview, NOT production

## Chạy tại máy

Dùng Node.js 22. Chạy `npm ci`, rồi `npm run dev`. Mở `http://localhost:3000`. Để kiểm tra bản build, chạy `npm run build`, rồi `npm start`.

Ứng dụng Next.js mở workspace tại `/workspace.html`. Giao diện, CSS và JavaScript nằm trong `public/`. Dữ liệu thử nghiệm sử dụng khóa localStorage `nexa_mvp_v5`, riêng cho từng origin. Sau khi lưu form khách, workspace mở hợp đồng và bản cam kết để ký thử.

## Triển khai dự án mới trên GitHub và Vercel

1. Tạo repo **private** mới, ví dụ `nexa-v5-workspace`. Đưa các tệp ở thư mục gốc này vào repo, gồm cả `package-lock.json`.
2. Trong Vercel, chọn **Add New → Project** và import repo vừa tạo. Chọn framework **Next.js**, Root Directory là thư mục gốc repo và Node.js **22.x**. Build Command mặc định là `npm run build`.
3. Mở URL `.vercel.app` của project mới để thử bằng dữ liệu giả. Dùng chế độ truy cập giới hạn nếu team hỗ trợ. Workspace thử nghiệm chạy được khi chưa cấu hình Supabase.

## Supabase owner-only test sync
Create a test project. In SQL Editor run supabase/001_owner_workspace.sql once. In Authentication > Users create the owner account; insert its UUID into workspace_owners as shown in SQL. In the workspace, choose Đồng bộ, enter project URL and publishable/anon key (never service-role key), email and password. Login, pull revision, then push synthetic data. Pull replaces local state after confirmation. Push uses revision comparison to avoid silent overwrite. Token stays in memory. No automated synchronization, no staff access, no production data. SQL has not been run against a live project.

## Domain after production acceptance
Vercel Settings > Domains: add admin.nextadventure.vn and booking.nextadventure.vn only after separate protected admin and customer routes exist. Add exact DNS CNAME values shown by Vercel at current DNS host; leave existing www, apex and MX records unchanged. Verify HTTPS. Customer portal is not implemented yet.

## Scope / outstanding
V4 booking, payments, credit, marketing, CSV retained. V5 adds local expenses/P&L, assignments, pickup/dropoff lists, extra form questions, draft per-booking documents, signature canvas and print, credit refunds, owner-only cloud snapshot test. Local role switch is not security. Contract text is abbreviated and requires legal review; no OTP, company signature, secure PDF storage, customer link, full template versioning, full CRM merge, cancellation/refund workflow, or normalized transactional database yet. Owner snapshot is deliberately not shared with staff. Production requires normalized tables, transaction RPCs for booking/credits/payment, RLS per role, audit, backup, secure customer tokens and testing. Do not import real records or launch until these are completed.

## Tài khoản quản trị bản thử nghiệm

Đặt `NEXA_ADMIN_USER` và `NEXA_ADMIN_PASSWORD` trong `.env.local` hoặc
trong Environment Variables của project Vercel. Dùng tên đăng nhập ASCII không
có dấu hai chấm và mật khẩu ASCII ngẫu nhiên tối thiểu 20 ký tự. Trên Vercel,
đặt biến cho từng môi trường cần truy cập và triển khai lại qua HTTPS.

Mở trang chính để được chuyển tới `/admin/login`. Đăng nhập thành công tạo
phiên quản trị có thời hạn 8 giờ. Nút **Đăng xuất** nằm ở cuối thanh bên.
Máy chủ kiểm tra phiên trước khi trả trang quản trị, tệp workspace và API.
Đây là tài khoản truy cập workspace quản trị thử nghiệm. Vai trò trong workspace
này là mô phỏng, dữ liệu lưu trong trình duyệt và đồng bộ Supabase cần
tài khoản owner riêng. Nhân viên đăng nhập bằng tài khoản riêng tại `/staff`.

## Cổng nhân viên trên staging

1. Trên project Supabase thử nghiệm, áp dụng theo thứ tự
   `supabase/002_operations.sql`, `supabase/004_staff_create_order.sql` và
   `supabase/005_staff_account_management.sql` và
   `supabase/006_staff_modules.sql`, `supabase/007_confirmed_tour_prices.sql` và
   `supabase/008_custom_tour_services.sql`, rồi `supabase/009_retired_tour_services.sql`.
   Bỏ qua các migration đã áp dụng.
2. Đặt `NEXA_SUPABASE_URL` và `NEXA_SUPABASE_PUBLISHABLE_KEY` (khóa
   `sb_publishable_...`) trong `.env.local` hoặc môi trường staging. Dùng
   `.env.example` làm mẫu. Khởi động lại ứng dụng sau khi đổi cấu hình.
3. Đặt thêm `NEXA_SUPABASE_SERVICE_KEY` phía máy chủ để quản lý tài khoản.
   Đăng nhập trang quản trị và mở **Cài đặt → Quản lý tài khoản**. Nhập email, mật khẩu
   tối thiểu 12 ký tự và tích các module cần cấp. Dùng tài khoản quản trị cũ
   để tạo tài khoản email Chủ/Admin đầu tiên nếu cần.
4. Mở `http://localhost:3000/admin` để đăng nhập bằng email và mật khẩu.
   Chủ/Admin mở workspace quản trị gốc với menu đã nhóm. Các tài khoản nhân viên
   thấy menu theo module được cấp.
   Bán hàng tạo và xem đơn của mình. Điều hành xem đơn chung theo ngày khởi hành
   và có thể tạo đơn. Kế toán xem số khách và giá trị đơn. Chủ/Admin có toàn bộ
   module và có thể thay đổi module được cấp cho từng tài khoản. Thay đổi quyền
   được thực thi trong cơ sở dữ liệu ngay khi lưu, giao diện cập nhật khi đăng nhập lại.

Trong **Cung đường → Danh sách Cung**, Chủ/Admin chọn cung rồi bấm **Xác nhận bảng giá** ở mỗi
dòng cần đưa lên Supabase. Cổng nhân viên hiển thị các cung đã có giá xác nhận.
Trong chi tiết cung, nhập tên để thêm gói dịch vụ. Dùng **Sửa giá** để nhập
giá gói cho bảng giá đã có, lưu lại và xác nhận để nhân viên chọn được gói.
Nút **Xóa** ngừng cho phép đặt gói đó cho riêng cung đã chọn ngay trên
Supabase. Các đơn đã lưu và giá lịch sử được giữ nguyên.
Khi tạo đơn, mỗi khách có thể chọn Chân núi, Một chiều hoặc Hai chiều. Giá lấy
từ bảng giá xác nhận gần nhất có ngày áp dụng không sau ngày khởi hành.

Cổng nhân viên hiển thị tối đa 20 đơn gần đây theo phạm vi của vai trò. Phiên đăng nhập
được giữ trong tab và cần đăng nhập lại sau khi tải lại trang. Mỗi đơn được lưu
cùng ngày khởi hành và các suất khách trong một giao dịch. Cổng dùng giá nhập
theo khách. Bảng giá, đặt cọc, thanh toán, bảo lưu, link khách và ký hợp đồng
thuộc workspace thử nghiệm riêng. Đơn Supabase và dữ liệu localStorage của
workspace là hai nguồn dữ liệu độc lập.

## Link form khách trên staging

Áp dụng `supabase/003_guest_links.sql` trên project staging. Cấu hình
`NEXA_SUPABASE_URL` và `NEXA_SUPABASE_SERVICE_KEY` ở Vercel dưới dạng biến
máy chủ, rồi triển khai lại. Khóa service chỉ dùng phía máy chủ.
Mỗi suất khách có link một lần, hạn 7 ngày, có thể thu hồi. Sau khi khách
gửi, dùng **Nhận hồ sơ** tại đúng suất để đưa thông tin vào đơn thử.
Trang public dùng dữ liệu giả và chỉ thu thông tin cơ bản. Luồng ký thử
vẫn nằm trong form nội bộ.
