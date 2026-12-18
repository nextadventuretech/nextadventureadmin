import trackingFormConfig from "../public/tracking-form-config";
import { reply } from "./guest-links-db";
import { customerPhone } from "./customer-directory";

const orderKey = /^(?:NX-ORD-[0-9]{1,20}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i;
const fields = new Set(["name","phone","dob","gender","height","weight","identity","address","email",
  "pickup","dropoff","medal","diet","dietNotes","healthHistory","allergy","experience","health","emergency","emergencyPhone","relation","notes"]);

const multipleFields = new Set(trackingFormConfig.multiValueFields);
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const validBooking = (booking) => typeof booking === "string" && booking.trim() && booking.length <= 80;

export async function clearInternalGuestProfile(client, token, input) {
  if (typeof input.orderId !== "string" || !orderKey.test(input.orderId) || !validBooking(input.booking)
    || !Number.isSafeInteger(input.revision) || input.revision < 0) {
    return reply({ error: "Suất khách không hợp lệ." }, 400);
  }
  const { data: auth } = await client.auth.getUser(token);
  if (!auth?.user) return reply({ error: "Phiên đăng nhập đã hết hạn." }, 403);
  const { data, error } = await client.rpc("nexa_clear_internal_guest_profile", {
    p_order: input.orderId, p_booking: input.booking, p_revision: input.revision,
    p_actor: auth.user.id, p_actor_name: auth.user.user_metadata?.full_name ?? null, p_actor_email: auth.user.email ?? null,
  });
  if (error?.code === "40001") return reply({ error: "Dữ liệu vừa thay đổi. Tải lại hồ sơ và kiểm tra trước khi xóa." }, 409);
  if (error) return reply({ error: "Chưa xóa được thông tin khách. Hãy thử lại." }, 503);
  return data ? reply({ cleared: true }) : reply({ error: "Suất khách không còn hiệu lực." }, 409);
}

export async function readInternalGuestNotes(client, params) {
  const order = params.get("guestNotesOrder");
  const date = params.get("guestNotesDate");
  const tour = params.get("guestNotesTour");
  let query = client.from("nexa_internal_guest_notes");
  if (order !== null) {
    if (!orderKey.test(order)) return reply({ error: "Mã đơn không hợp lệ." }, 400);
    query = query.select("booking,note,nexa_orders!inner(id)")
      .eq(uuid.test(order) ? "nexa_orders.id" : "nexa_orders.legacy_code", order);
  } else {
    if (!tour?.trim() || tour.length > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) {
      return reply({ error: "Chuyến không hợp lệ." }, 400);
    }
    query = query.select("booking,note,nexa_orders!inner(nexa_departures!inner(id))")
      .eq("nexa_orders.nexa_departures.tour", tour).eq("nexa_orders.nexa_departures.departure_date", date);
  }
  const notes = [];
  query = query.order("order_id").order("booking");
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await query.range(offset, offset + 499);
    if (error) return reply({ error: "Chưa tải được ghi chú nội bộ." }, 503);
    notes.push(...data);
    if (data.length < 500) break;
  }
  return reply(Object.fromEntries(notes.map(({ booking, note }) => [booking, note])));
}

async function writeNotes(client, auth, input, bookings, append, profile) {
  const { data, error } = await client.rpc("nexa_write_internal_guest_notes", {
    p_order: input.orderId, p_bookings: bookings, p_note: input.internalNote.trim(), p_append: append,
    p_request: input.noteRequest, p_actor: auth.id, p_actor_name: auth.user_metadata?.full_name ?? null,
    p_actor_email: auth.email ?? null, p_revision: profile ? input.revision : null, p_profile: profile ?? null,
  });
  if (error?.code === "40001") return reply({ code: "guest_profile_conflict", error: "Hồ sơ vừa thay đổi. Hãy thử lưu lại." }, 409);
  if (error?.code === "22001") return reply({ error: "Tổng ghi chú vượt quá 10.000 ký tự." }, 400);
  if (error) return reply({ error: "Chưa lưu được ghi chú nội bộ. Hãy thử lại." }, 503);
  return data ? reply({ saved: true }) : reply({ error: "Có suất khách không còn phù hợp để lưu." }, 409);
}

const validNote = (input, limit) => typeof input.internalNote === "string" && input.internalNote.length <= limit
  && typeof input.noteRequest === "string" && uuid.test(input.noteRequest);

export async function saveInternalGuestNotes(client, token, input) {
  const append = input.action === "append_guest_notes";
  const bookings = append ? input.bookings : [input.booking];
  if (typeof input.orderId !== "string" || !orderKey.test(input.orderId) || !validNote(input, append ? 1000 : 10000)
    || !Array.isArray(bookings) || !bookings.length || bookings.length > 100
    || !bookings.every(validBooking) || (append && !input.internalNote.trim())) {
    return reply({ error: "Kiểm tra nội dung ghi chú và danh sách khách." }, 400);
  }
  const { data: auth } = await client.auth.getUser(token);
  if (!auth?.user) return reply({ error: "Phiên đăng nhập đã hết hạn." }, 403);
  return writeNotes(client, auth.user, input, bookings, append);
}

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
  if (input.internalNote !== undefined) {
    if (!validNote(input, 10000)) return reply({ error: "Ghi chú nội bộ không hợp lệ." }, 400);
    return writeNotes(client, auth.user, input, [input.booking], false, profile);
  }
  const { data, error } = await client.rpc("nexa_save_internal_guest_profile", {
    p_order: input.orderId, p_booking: input.booking, p_revision: input.revision, p_profile: profile,
    p_actor: auth.user.id, p_actor_name: auth.user.user_metadata?.full_name ?? null, p_actor_email: auth.user.email ?? null,
  });
  if (error?.code === "40001") return reply({ code: "guest_profile_conflict", error: "Hồ sơ vừa thay đổi. Hãy thử lưu lại." }, 409);
  if (error) return reply({ error: "Chưa lưu được hồ sơ khách. Hãy thử lại." }, 503);
  if (!data) return reply({ error: "Suất khách đã ký văn bản hoặc không còn hiệu lực." }, 409);
  return reply({ saved: true });
}
