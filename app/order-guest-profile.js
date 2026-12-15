import trackingFormConfig from "../public/tracking-form-config";
import { reply } from "./guest-links-db";
import { customerPhone } from "./customer-directory";

const orderKey = /^(?:NX-ORD-[0-9]{1,20}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i;
const fields = new Set(["name","phone","dob","gender","height","weight","identity","address","email",
  "pickup","dropoff","medal","diet","dietNotes","healthHistory","allergy","experience","health","emergency","emergencyPhone","relation","notes"]);

const multipleFields = new Set(trackingFormConfig.multiValueFields);

export async function saveInternalGuestProfile(client, token, input) {
  if (typeof input.orderId !== "string" || !orderKey.test(input.orderId)
    || typeof input.booking !== "string" || !input.booking.trim() || input.booking.length > 80
    || !Number.isSafeInteger(input.revision) || input.revision < 0
    || !input.profile || typeof input.profile !== "object" || Array.isArray(input.profile)) {
    return reply({ error: "Hồ sơ khách không hợp lệ." }, 400);
  }
  const profile = {};
  for (const [key, value] of Object.entries(input.profile)) {
    const limit = multipleFields.has(key) ? trackingFormConfig.maxMultiLength : 500;
    if (!fields.has(key) || typeof value !== "string" || value.length > limit) {
      return reply({ error: "Hồ sơ khách không hợp lệ." }, 400);
    }
    profile[key] = value.trim();
  }
  profile.phone = customerPhone(profile.phone);
  profile.emergencyPhone = customerPhone(profile.emergencyPhone);
  if (!profile.name || profile.name.length > 120 || !profile.phone || !profile.emergency
    || !profile.emergencyPhone || !/^\d{4}-\d{2}-\d{2}$/.test(profile.dob)) {
    return reply({ error: "Kiểm tra họ tên, ngày sinh và số điện thoại liên hệ." }, 400);
  }
  const { data: auth } = await client.auth.getUser(token);
  if (!auth?.user) return reply({ error: "Phiên đăng nhập đã hết hạn." }, 403);
  const { data, error } = await client.rpc("nexa_save_internal_guest_profile", {
    p_order: input.orderId, p_booking: input.booking, p_revision: input.revision, p_profile: profile,
    p_actor: auth.user.id, p_actor_name: auth.user.user_metadata?.full_name ?? null, p_actor_email: auth.user.email ?? null,
  });
  if (error?.code === "40001") return reply({ error: "Đơn vừa thay đổi. Tải lại trang để xem hồ sơ mới nhất trước khi lưu." }, 409);
  if (error) return reply({ error: "Chưa lưu được hồ sơ khách. Hãy thử lại." }, 503);
  if (!data) return reply({ error: "Suất khách đã ký văn bản hoặc không còn hiệu lực." }, 409);
  return reply({ saved: true });
}
