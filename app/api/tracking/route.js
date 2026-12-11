import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { customerPhone } from "../../customer-directory";
import { reply } from "../../guest-links-db";

export const runtime = "nodejs";
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const limits = {
  name: 120, phone: 24, dob: 10, gender: 50, identity: 40, address: 300, email: 254,
  pickup: 120, dropoff: 120, height: 12, weight: 12, medal: 120, diet: 200, allergy: 250,
  experience: 250, health: 500, notes: 500, emergency: 120, emergencyPhone: 24, relation: 120,
};

function normalize(value) {
  return String(value ?? "").toLocaleLowerCase("vi").normalize("NFD")
    .replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d").trim().replace(/\s+/g, " ");
}

function tokenKey(secret) {
  return createHash("sha256").update("nexa-tracking-v1:").update(secret).digest();
}

function issueToken(secret, order, departure) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(secret), iv);
  const payload = JSON.stringify({ order, departure, expires: Date.now() + 30 * 60 * 1000 });
  const body = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function readToken(secret, token) {
  if (typeof token !== "string" || !/^[\w-]{100,300}$/.test(token)) return null;
  try {
    const body = Buffer.from(token, "base64url");
    const cipher = createDecipheriv("aes-256-gcm", tokenKey(secret), body.subarray(0, 12));
    cipher.setAuthTag(body.subarray(12, 28));
    const value = JSON.parse(Buffer.concat([cipher.update(body.subarray(28)), cipher.final()]).toString());
    return value.expires > Date.now() && uuid.test(value.order) && uuid.test(value.departure) ? value : null;
  } catch {
    return null;
  }
}

function validDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const timestamp = new Date(date);
  return Number.isFinite(timestamp.valueOf()) && timestamp.toISOString().slice(0, 10) === date;
}

function readProfile(input, representative, editing = false) {
  if (input?.accepted !== true || !input.profile || typeof input.profile !== "object") return null;
  const profile = {};
  for (const [key, limit] of Object.entries(limits)) {
    const value = input.profile[key] ?? "";
    if (typeof value !== "string" || value.length > limit) return null;
    profile[key] = value.trim();
  }
  if (representative) {
    if (profile.dob && !validDate(profile.dob)) return null;
    if (profile.emergencyPhone && !customerPhone(profile.emergencyPhone)) return null;
    delete profile.name;
    delete profile.phone;
    return profile;
  }
  profile.phone = customerPhone(profile.phone);
  const emergencyPhone = customerPhone(profile.emergencyPhone);
  if (!profile.name || !profile.phone || (profile.dob && !validDate(profile.dob))
    || (profile.emergencyPhone && !emergencyPhone) || (!editing && (!profile.emergency || !emergencyPhone))) return null;
  profile.emergencyPhone = emergencyPhone;
  return profile;
}

async function lookup(client, key, input) {
  const name = normalize(input.name);
  if (typeof input.tour !== "string" || !input.tour.trim() || input.tour.length > 120
    || !validDate(input.date) || name.length < 5 || name.length > 120 || !name.includes(" ")) {
    return reply({ matches: [] });
  }
  const { data: departure, error: departureError } = await client.from("nexa_departures").select("id")
    .eq("tour", input.tour).eq("departure_date", input.date).maybeSingle();
  if (departureError) return reply({ error: "Chưa tra cứu được chuyến." }, 503);
  if (!departure) return reply({ matches: [] });
  const { data, error } = await client.from("nexa_orders")
    .select("id, legacy_code, guest_count, name:legacy_detail->>rep, phone:legacy_detail->>phone, representative:nexa_customers(full_name,phone), bookings:nexa_bookings(count)")
    .eq("departure_id", departure.id).order("id");
  if (error) return reply({ error: "Chưa tra cứu được đơn." }, 503);
  const matches = data.flatMap((order) => {
    const fullName = order.name || order.representative?.full_name;
    const phone = customerPhone(order.phone || order.representative?.phone);
    if (!phone || !normalize(fullName).includes(name)) return [];
    const singleGuest = (order.legacy_code ? order.guest_count : order.bookings?.[0]?.count) === 1;
    return [{ name: fullName, phone: "*******" + phone.slice(-3), singleGuest,
      token: issueToken(key, order.id, departure.id) }];
  }).slice(0, 5);
  return reply({ matches });
}

async function editSlot(client, ticket, input) {
  const { slot } = input;
  const phone = typeof input.phone === "string" && input.phone.length <= 24 ? customerPhone(input.phone) : "";
  if (!Number.isInteger(slot) || slot < 1 || !phone) {
    return reply({ error: "Chọn một khách và nhập đúng số điện thoại đã lưu." }, 400);
  }
  const parameters = { p_order: ticket.order, p_departure: ticket.departure, p_slot: slot, p_phone: phone };
  if (input.action === "save-edit") {
    const profile = readProfile({ ...input, profile: input.profile && { ...input.profile, phone } }, false, true);
    if (!profile || !uuid.test(input.submission ?? "") || !/^[a-f0-9]{32}$/.test(input.version ?? "")) {
      return reply({ error: "Kiểm tra lại thông tin bắt buộc trước khi lưu." }, 400);
    }
    Object.assign(parameters, { p_version: input.version, p_profile: profile, p_submission: input.submission });
  }
  const { data, error } = await client.rpc("nexa_edit_tracking_slot", parameters);
  if (error || !data) return reply({ error: "Chưa xử lý được hồ sơ. Hãy thử lại." }, 503);
  if (data.error === "limited") return reply({ error: "Đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút." }, 429);
  if (data.error === "mismatch") return reply({ error: "Số điện thoại không khớp với hồ sơ đã chọn." }, 403);
  if (data.error === "locked") return reply({ error: "Hồ sơ đã được xác nhận và chỉ có thể xem lại." }, 409);
  if (data.error === "signed") return reply({ error: "Hồ sơ đã ký văn bản. Liên hệ Nexa để cập nhật." }, 409);
  if (data.error === "changed") return reply({ error: "Hồ sơ vừa thay đổi. Hãy quay lại và xác minh số điện thoại lần nữa." }, 409);
  if (data.error) return reply({ error: "Thông tin hồ sơ không hợp lệ." }, 400);
  if (data.profile) {
    const profile = Object.fromEntries(Object.keys(limits).map((key) => [key, data.profile[key] ?? ""]));
    return reply({ profile, version: data.version, readOnly: data.readOnly !== false });
  }
  return reply({ slot: data.slot });
}

export async function POST(request) {
  const source = request.headers.get("origin") ?? "";
  const origin = URL.canParse(source) ? new URL(source) : null;
  if (!origin || origin.host !== request.headers.get("host") || !["https:", "http:"].includes(origin.protocol)) {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const input = await request.json().catch(() => null);
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  const url = process.env.NEXA_SUPABASE_URL;
  if (!url || !key) return reply({ error: "Chưa kết nối Supabase." }, 503);
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  if (input?.action === "lookup") return lookup(client, key, input);
  if (!["slots", "verify-slot", "save-edit", "submit"].includes(input?.action)) {
    return reply({ error: "Yêu cầu không hợp lệ." }, 400);
  }
  const ticket = readToken(key, input.token);
  if (!ticket) return reply({ error: "Phiên tra cứu đã hết hạn. Vui lòng chọn lại người đại diện." }, 400);
  if (input.action === "slots") {
    const { data, error } = await client.rpc("nexa_list_tracking_slots", { p_order: ticket.order, p_departure: ticket.departure });
    if (error?.code === "PGRST202") {
      return reply({ error: "Tính năng xem và sửa hồ sơ chưa được bật. Bạn vẫn có thể điền thông tin mới." }, 503);
    }
    return error ? reply({ error: "Chưa tải được danh sách khách. Hãy thử lại." }, 503) : reply({ slots: data });
  }
  if (input.action !== "submit") return editSlot(client, ticket, input);
  if (typeof input.submission !== "string" || !uuid.test(input.submission)) return reply({ error: "Yêu cầu không hợp lệ." }, 400);
  const representative = input.representative === true;
  const profile = readProfile(input, representative);
  if (!profile) return reply({ error: "Kiểm tra lại thông tin bắt buộc và số điện thoại." }, 400);
  const rpc = representative ? "nexa_submit_tracking_representative" : "nexa_submit_tracking_guest";
  const { data: slot, error } = await client.rpc(rpc, {
    p_order: ticket.order, p_departure: ticket.departure, p_submission: input.submission, p_profile: profile,
  });
  if (error?.code === "22023" && representative) return reply({ error: "Bổ sung ngày sinh, tên và số điện thoại liên hệ khẩn cấp còn thiếu." }, 400);
  if (error?.code === "22023") return reply({ error: "Bổ sung ngày sinh để hoàn tất hồ sơ." }, 400);
  if (error?.code === "PGRST202") return reply({ error: "Môi trường này chưa chạy migration lưu form Tracking." }, 503);
  if (error) return reply({ error: "Chưa lưu được thông tin chuyến đi. Hãy thử lại." }, 503);
  if (!slot) return reply({ error: representative
    ? "Không thể gửi hồ sơ người đại diện. Nếu đã xác nhận, hãy quay lại danh sách khách để xem."
    : "Đơn này không còn suất trống để điền thông tin." }, 409);
  return reply({ slot });
}
