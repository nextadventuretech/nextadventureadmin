import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { customerPhone } from "../../customer-directory";
import { reply } from "../../guest-links-db";
import { companyDocumentSealUri } from "../../company-document-seal";
import { trackingPrivacyNotice } from "../../tracking-privacy";

import trackingFormConfig from "../../../public/tracking-form-config";
import travelDocuments from "../../../public/travel-documents";

export const runtime = "nodejs";
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const limits = {
  name: 120, phone: 24, dob: 10, gender: 50, identity: 40, address: 300, email: 254,
  pickup: 120, dropoff: 120, height: 12, weight: 12, medal: 120, diet: 200, dietNotes: 120, healthHistory: 200, allergy: 250,
  experience: 250, health: 500, notes: 500, emergency: 120, emergencyPhone: 24, relation: 120,
};
const multipleFields = new Set(trackingFormConfig.multiValueFields);

function normalize(value) {
  return String(value ?? "").toLocaleLowerCase("vi").normalize("NFD")
    .replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d").trim().replace(/\s+/g, " ");
}

function tokenKey(secret) {
  return createHash("sha256").update("nexa-tracking-v1:").update(secret).digest();
}

function seal(secret, purpose, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", tokenKey(secret), iv);
  cipher.setAAD(Buffer.from(purpose));
  const payload = JSON.stringify(value);
  const body = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function unseal(secret, purpose, token, maxLength) {
  if (typeof token !== "string" || token.length > maxLength || !/^[\w-]{100,}$/.test(token)) return null;
  try {
    const body = Buffer.from(token, "base64url");
    const cipher = createDecipheriv("aes-256-gcm", tokenKey(secret), body.subarray(0, 12));
    cipher.setAAD(Buffer.from(purpose));
    cipher.setAuthTag(body.subarray(12, 28));
    const value = JSON.parse(Buffer.concat([cipher.update(body.subarray(28)), cipher.final()]).toString());
    return value.expires > Date.now() ? value : null;
  } catch {
    return null;
  }
}

function validDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const timestamp = new Date(date);
  return Number.isFinite(timestamp.valueOf()) && timestamp.toISOString().slice(0, 10) === date;
}

function readProfile(input, editing = false) {
  if (!input.profile || typeof input.profile !== "object") return null;
  const profile = {};
  for (const [key, limit] of Object.entries(limits)) {
    const value = input.profile[key] ?? "";
    if (typeof value !== "string") return null;
    const maxLength = multipleFields.has(key) && value.includes("\n") ? trackingFormConfig.maxMultiLength : limit;
    if (value.length > maxLength) return null;
    profile[key] = value.trim();
  }
  profile.phone = customerPhone(profile.phone);
  const emergencyPhone = customerPhone(profile.emergencyPhone);
  if (!profile.name || !profile.phone || (profile.dob && !validDate(profile.dob))
    || (profile.emergencyPhone && !emergencyPhone) || (!editing && Boolean(profile.emergency) !== Boolean(emergencyPhone))) return null;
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
    .eq("departure_id", departure.id).eq("bookings.status", "confirmed").order("id");
  if (error) return reply({ error: "Chưa tra cứu được đơn." }, 503);
  const matches = data.flatMap((order) => {
    const activeCount = order.legacy_code ? order.guest_count : order.bookings?.[0]?.count;
    if (!(Number(activeCount) > 0)) return [];
    const fullName = order.name || order.representative?.full_name;
    const phone = customerPhone(order.phone || order.representative?.phone);
    if (!phone || !normalize(fullName).includes(name)) return [];
    const singleGuest = Number(activeCount) === 1;
    return [{ name: fullName, phone: "*******" + phone.slice(-3), singleGuest,
      token: seal(key, "lookup", { order: order.id, departure: departure.id, date: input.date, expires: Date.now() + 30 * 60 * 1000 }) }];
  }).slice(0, 5);
  return reply({ matches });
}

function slotParameters(ticket, input) {
  const phone = typeof input.phone === "string" && input.phone.length <= 24 ? customerPhone(input.phone) : "";
  if (!Number.isInteger(input.slot) || input.slot < 1 || !phone) return null;
  return { p_order: ticket.order, p_departure: ticket.departure, p_slot: input.slot, p_phone: phone };
}

function trackingError(result, error) {
  if (error?.code === "22023") return reply({ error: "Bổ sung ngày sinh để hoàn tất hồ sơ." }, 400);
  if (error?.code === "PGRST202") return reply({ error: "Tính năng ký văn bản chưa được bật trên môi trường này." }, 503);
  if (result?.error === "changed" || error?.code === "40001") {
    return reply({ error: "Thông tin chuyến hoặc suất khách vừa thay đổi. Vui lòng xem lại văn bản." }, 409);
  }
  if (error || !result) return reply({ error: "Chưa xử lý được hồ sơ. Hãy thử lại." }, 503);
  if (result.error === "limited") return reply({ error: "Đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút." }, 429);
  if (result.error === "mismatch") return reply({ error: "Số điện thoại không khớp với hồ sơ đã chọn." }, 403);
  if (result.error === "locked" || result.error === "signed") {
    return reply({ error: "Hồ sơ đã được xác nhận và chỉ có thể xem lại." }, 409);
  }
  if (result.error) return reply({ error: "Thông tin hồ sơ không hợp lệ." }, 400);
  return null;
}

function noOpenSlot() {
  return reply({ code: "slot-full", error: trackingFormConfig.noOpenSlotMessage }, 409);
}

function signatureImage(strokes) {
  if (!Array.isArray(strokes) || strokes.length < 1 || strokes.length > 64) return null;
  let count = 0;
  let hasInk = false;
  const paths = [];
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length < 1 || (count += stroke.length) > 4096) return null;
    for (const point of stroke) {
      if (!Array.isArray(point) || point.length !== 2 ||
        !point.every((n, axis) => Number.isInteger(n) && n >= 0 && n <= (axis ? 350 : 1000))) return null;
    }
    hasInk ||= stroke.some(([x, y]) => x !== stroke[0][0] || y !== stroke[0][1]);
    paths.push("M" + stroke.map(([x, y]) => x + " " + y).join("L"));
  }
  if (!hasInk) return null;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="350" viewBox="0 0 1000 350"><path fill="none" stroke="#172618" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="' + paths.join(" ") + '"/></svg>';
  return "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
}

async function documentBuilder(client, context, date, verified, contractCode) {
  const { data, error } = await client.from("nexa_workspace_state")
    .select("contracts:state->routeContracts,prices:state->prices,ends:state->routeScheduleEnds")
    .eq("id", 1).single();
  if (error) return null;
  const listPrice = travelDocuments.listedRoutePrice(data.prices, context.tour, context.date);
  return (profile, { hideIdentity = false } = {}) => travelDocuments.build({ id: context.order, tour: context.tour, date: travelDocuments.formatBirthDate(context.date),
    endDate: data.ends?.[context.tour]?.[context.date] },
    { id: context.booking, contractCode, profile, listPrice, price: Number(context.price ?? 0), deposit: context.deposit, paid: Number(context.paid) },
    context.templates, date, { showPayment: verified, hideIdentity, routeContracts: data.contracts ?? {} });
}

function documentDigest(documents) {
  return createHash("sha256").update(JSON.stringify(documents)).digest("hex");
}

const reusableFields = ["name", "dob", "gender", "identity", "address", "email"];

function maskIdentity(value) {
  if (!value) return "";
  const visible = Math.min(4, Math.floor(value.length / 2));
  return "****" + (visible ? value.slice(-visible) : "");
}

async function directoryProfile(client, phone) {
  const { data, error } = await client.rpc("nexa_read_customer_profile", { p_phone: phone });
  if (error) throw error;
  return data ?? {};
}

async function verifiedProfile(client, saved, phone) {
  const canonical = await directoryProfile(client, phone);
  return { ...saved, ...Object.fromEntries(reusableFields.filter((field) => typeof canonical[field] === "string")
    .map((field) => [field, canonical[field]])) };
}

function maskedProfile(profile) {
  return { ...profile, identity: maskIdentity(profile.identity) };
}

async function documentsAction(client, key, ticket, input) {
  const existing = input.slot != null;
  const documentsOnly = existing && input.documentsOnly === true;
  const slot = existing ? slotParameters(ticket, input) : null;
  const profile = readProfile(slot ? { ...input, profile: input.profile && { ...input.profile, phone: slot.p_phone } } : input, existing);
  if (!profile || !uuid.test(input.submission ?? "") || (existing && (!slot || !/^[a-f0-9]{32}$/.test(input.version ?? "")))) {
    return reply({ error: "Kiểm tra lại thông tin và số điện thoại trước khi ký." }, 400);
  }
  const enteredIdentity = profile.identity;
  if (profile.identity.startsWith("****")) {
    try {
      const canonical = await directoryProfile(client, profile.phone);
      let saved = canonical.identity;
      if (!saved && slot) {
        const { data, error } = await client.rpc("nexa_tracking_view_slot", slot);
        const failure = trackingError(data, error);
        if (failure) return failure;
        saved = data.profile?.identity;
      }
      if (!saved || maskIdentity(saved) !== profile.identity) return reply({ error: "Vui lòng kiểm tra lại CCCD hoặc hộ chiếu." }, 409);
      profile.identity = saved;
    } catch {
      return reply({ error: "Chưa kiểm tra được hồ sơ khách." }, 503);
    }
  }
  if (!documentsOnly) {
    const child = trackingFormConfig.isUnder16(profile.dob, ticket.date ?? "");
    const required = ["dob", "gender", "medal", "height", "weight", "healthHistory", "diet",
      ...(child ? [] : ["email", "identity", "emergency", "emergencyPhone"])];
    if (required.some((field) => !profile[field]) || profile.medal.split(/\s+/).length > 2 ||
      ![profile.height, profile.weight].every((value) => Number.isFinite(Number(value)) && Number(value) > 0) ||
      (profile.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email))) {
      return reply({ error: "Kiểm tra các trường bắt buộc. Tên in trên huy chương tối đa 2 từ." }, 400);
    }
  }
  const order = { p_order: ticket.order, p_departure: ticket.departure, p_slot: slot?.p_slot ?? null };
  const binding = createHash("sha256").update(JSON.stringify([ticket.order, ticket.departure, order.p_slot,
    input.version ?? null, input.submission, profile, enteredIdentity, documentsOnly])).digest("hex");
  // A directory match by itself only proves that the phone number was entered.
  const draftProfile = !slot && enteredIdentity.startsWith("****")
    ? { ...profile, identity: enteredIdentity } : profile;

  if (input.action === "preview-documents") {
    if (slot) {
      const { data, error } = await client.rpc("nexa_tracking_view_slot", slot);
      const failure = trackingError(data, error);
      if (failure) return failure;
      if (data.version !== input.version) return trackingError({ error: "changed" });
      if (data.documents) return trackingError({ error: "signed" });
      if (documentsOnly) {
        let saved;
        try { saved = readProfile({ profile: await verifiedProfile(client, data.profile, slot.p_phone) }, true); }
        catch { return reply({ error: "Chưa tải được hồ sơ khách." }, 503); }
        if (!data.readOnly || JSON.stringify(saved) !== JSON.stringify(profile)) {
          return trackingError({ error: "changed" });
        }
      } else if (data.readOnly !== false) {
        return trackingError({ error: "locked" });
      }
    }
    const { data: context, error } = await client.rpc("nexa_tracking_document_context", order);
    if (error) return trackingError(null, error);
    if (!context) return existing ? trackingError({ error: "changed" }) : noOpenSlot();
    const date = travelDocuments.documentDate();
    const { data: contractCode, error: codeError } = await client.rpc("nexa_read_business_code", {
      p_kind: "HD", p_key: context.booking,
    });
    if (codeError) return trackingError(null, codeError);
    const build = await documentBuilder(client, context, date, existing, contractCode);
    if (!build) return reply({ error: "Chưa tải được mẫu hợp đồng." }, 503);
    const documents = build(draftProfile);
    const digest = documentDigest(documents);
    return reply({ documents: { ...documents, companySeal: await companyDocumentSealUri(client) },
      proof: seal(key, "documents", { binding, context, date, digest, contractCode, expires: ticket.expires }) });
  }

  const preview = unseal(key, "documents", input.proof, 64_000);
  if (!preview || preview.binding !== binding) return reply({ error: "Hãy xem lại hai văn bản trước khi ký." }, 409);
  const signedDate = travelDocuments.documentDate();
  if (preview.date !== signedDate) {
    return reply({ code: "document-date-changed", error: "Đã sang ngày mới. Vui lòng mở lại hai văn bản trước khi ký." }, 409);
  }
  const signature = signatureImage(input.signature);
  if (input.privacy !== true) {
    return reply({ error: "Vui lòng xác nhận đồng ý xử lý dữ liệu cá nhân trước khi ký." }, 400);
  }
  if (input.contract !== true || input.waiver !== true || !signature) {
    return reply({ error: "Đồng ý với cả hai văn bản và ký tên trước khi xác nhận." }, 400);
  }
  const build = await documentBuilder(client, preview.context, signedDate, existing, preview.contractCode);
  if (!build) return reply({ error: "Chưa tải được mẫu hợp đồng." }, 503);
  const documents = build(draftProfile);
  if (documentDigest(documents) !== preview.digest) return trackingError({ error: "changed" });
  if (/\{\{[a-z_]+\}\}/.test(documents.contract)) {
    return reply({ error: "Hợp đồng còn thông tin chưa điền. Vui lòng liên hệ Nexa trước khi ký." }, 409);
  }
  const rpc = documentsOnly ? "nexa_tracking_sign_existing_documents" : "nexa_tracking_sign_documents";
  const { data, error } = await client.rpc(rpc, {
    ...order, p_phone: slot?.p_phone ?? null, p_version: existing ? input.version : null,
    p_submission: input.submission, p_context: preview.context,
    ...(!documentsOnly && { p_profile: profile }),
    p_documents: { ...build(profile, { hideIdentity: true }), signature,
      consent: { contract: true, waiver: true, privacy: trackingPrivacyNotice }, photo: false, source: "tracking" },
  });
  if (!existing && (data?.error === "changed" || error?.code === "40001")) {
    const availability = await client.rpc("nexa_tracking_document_context", order);
    if (!availability.error && !availability.data) return noOpenSlot();
  }
  return trackingError(data, error) || reply({ slot: data.slot });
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
  if (!["slots", "verify-slot", "customer-prefill", "preview-documents", "sign-documents"].includes(input?.action)) {
    return reply({ error: "Yêu cầu không hợp lệ." }, 400);
  }
  const ticket = unseal(key, "lookup", input.token, 300);
  if (!ticket || !uuid.test(ticket.order) || !uuid.test(ticket.departure)) return reply({ error: "Phiên tra cứu đã hết hạn. Vui lòng chọn lại người đại diện." }, 400);
  if (input.action === "customer-prefill") {
    const phone = typeof input.phone === "string" && input.phone.length <= 24 ? customerPhone(input.phone) : "";
    if (!phone) return reply(input.matchOnly === true ? { match: null } : { profile: null });
    if (input.selection) {
      const selection = unseal(key, "customer-selection", input.selection, 8192);
      if (selection?.order !== ticket.order || selection.departure !== ticket.departure || selection.phone !== phone) {
        return reply({ error: "Vui lòng tìm lại hồ sơ theo số điện thoại." }, 409);
      }
      return reply({ profile: selection.profile });
    }
    const { data, error } = await client.rpc("nexa_tracking_prefill_customer",
      { p_order: ticket.order, p_departure: ticket.departure, p_phone: phone });
    if (error) return trackingError(null, error);
    if (data?.error) return trackingError(data);
    if (!data?.name) return reply(input.matchOnly === true ? { match: null } : { profile: null });
    const fields = Object.fromEntries(reusableFields.filter((field) => typeof data[field] === "string")
      .map((field) => [field, data[field]]));
    const profile = maskedProfile(fields);
    if (input.matchOnly === true) {
      const selection = seal(key, "customer-selection", {
        order: ticket.order, departure: ticket.departure, phone, profile, expires: ticket.expires,
      });
      return reply({ match: { name: data.name, phone, selection } });
    }
    return reply({ profile });
  }
  if (input.action === "slots") {
    const args = { p_order: ticket.order, p_departure: ticket.departure };
    const { data, error } = await client.rpc("nexa_tracking_slot_state", args);
    if (!error) return reply(data);
    if (error.code === "PGRST202") {
      const [existing, availability] = await Promise.all([
        client.rpc("nexa_list_tracking_slots", args),
        client.rpc("nexa_tracking_document_context", { ...args, p_slot: null }),
      ]);
      if (!existing.error && !availability.error) return reply({ slots: existing.data, canAdd: Boolean(availability.data) });
    }
    return reply({ error: "Chưa tải được danh sách khách. Hãy thử lại." }, 503);
  }
  if (input.action !== "verify-slot") return documentsAction(client, key, ticket, input);
  const parameters = slotParameters(ticket, input);
  if (!parameters) return reply({ error: "Chọn một khách và nhập đúng số điện thoại đã lưu." }, 400);
  const { data, error } = await client.rpc("nexa_tracking_view_slot", parameters);
  const failure = trackingError(data, error);
  if (failure) return failure;
  const profile = Object.fromEntries(Object.keys(limits).map((field) => [field, data.profile[field] ?? ""]));
  try {
    const current = await verifiedProfile(client, profile, parameters.p_phone);
    const safeProfile = maskedProfile(current);
    let documents = data.documents;
    const oldWaiver = documents?.waiver && !travelDocuments.isCurrentWaiver(documents.waiver);
    const signedDate = travelDocuments.documentDate(documents?.at ?? null);
    if (oldWaiver && signedDate) {
      const { data: departure, error: departureError } = await client.from("nexa_departures")
        .select("tour,departure_date").eq("id", ticket.departure).maybeSingle();
      if (departureError || !departure) return reply({ error: "Chưa tải được văn bản của chuyến." }, 503);
      const order = { tour: departure.tour, date: departure.departure_date.split("-").reverse().join("/") };
      documents = travelDocuments.withCurrentWaiver(documents, order, { profile: current }, {}, signedDate, { hideIdentity: true });
    }
    if (documents) {
      safeProfile.identity = current.identity ? "Đã ẩn" : "";
      documents = { ...travelDocuments.signedDocumentView(documents), companySeal: await companyDocumentSealUri(client) };
    }
    return reply({ profile: safeProfile, version: data.version, readOnly: data.readOnly !== false, documents });
  } catch {
    return reply({ error: "Chưa tải được hồ sơ khách." }, 503);
  }
}
