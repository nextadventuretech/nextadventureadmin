import { guestLinks, hashToken, reply } from "../../guest-links-db";
import { customerPhone } from "../../customer-directory";

export const dynamic = "force-dynamic";
const unavailable = () => reply({ error: "Link đã hết hạn, đã được gửi hoặc đã bị thu hồi." }, 404);

export async function POST(request) {
  const input = await request.json().catch(() => null);
  if (typeof input?.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(input.token)) return unavailable();

  const filters = {
    token_hash: "eq." + hashToken(input.token),
    revoked_at: "is.null",
    submitted_at: "is.null",
    expires_at: "gt." + new Date().toISOString(),
  };

  try {
    if (input.action === "view") {
      const [row] = await guestLinks({ ...filters, select: "tour,departure_date" });
      return row ? reply(row) : unavailable();
    }
    if (input.action !== "submit") return reply({ error: "Yêu cầu không hợp lệ." }, 400);
    const profile = {};
    for (const [key, limit] of Object.entries({ name: 120, phone: 20, dob: 10, emergency: 120, emergencyPhone: 20, notes: 500 })) {
      const value = input.profile?.[key];
      if (typeof value !== "string" || value.trim().length > limit || (!value.trim() && key !== "notes"))
        return reply({ error: "Vui lòng kiểm tra các trường bắt buộc." }, 400);
      profile[key] = value.trim();
    }
    for (const [key, limit] of Object.entries({ medal: 120, height: 300, weight: 500 })) {
      const value = input.profile?.[key];
      if (value === undefined) continue;
      if (typeof value !== "string" || value.length > (key === "medal" ? limit : 12) ||
          (key !== "medal" && value !== "" && (!/^\d+(?:\.\d+)?$/.test(value) || Number(value) < 1 || Number(value) > limit))) {
        return reply({ error: "Vui lòng kiểm tra thông tin huy chương, chiều cao và cân nặng." }, 400);
      }
      profile[key] = value.trim();
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(profile.dob) || !input.accepted)
      return reply({ error: "Cần ngày sinh và xác nhận thông báo dữ liệu." }, 400);
    profile.phone = customerPhone(profile.phone);
    if (!profile.phone) return reply({ error: "Vui lòng nhập số điện thoại hợp lệ." }, 400);
    const [saved] = await guestLinks(
      { ...filters, select: "id" },
      { method: "PATCH", body: JSON.stringify({
        submitted_at: new Date().toISOString(), profile: { ...profile, consent: "staging-v1" },
      }) },
    );
    return saved ? reply({ saved: true }) : unavailable();
  } catch {
    return reply({ error: "Chưa kết nối được kho lưu form Supabase." }, 503);
  }
}
