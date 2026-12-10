import { reply } from "../../guest-links-db";

export async function POST() {
  return reply({ error: "Form này đã chuyển sang Tracking. Vui lòng mở trang Tracking để gửi thông tin." }, 410);
}
