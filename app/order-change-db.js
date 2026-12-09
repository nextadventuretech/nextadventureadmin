import { createClient } from "@supabase/supabase-js";
import { ownerWorkspaceCookie } from "./owner-workspace";
import { reply } from "./guest-links-db";

export function validOrderChange(input) {
  return typeof input?.orderId === "string" && Number.isSafeInteger(input.version) && input.version >= 0
    && ["itinerary", "reserve", "refund"].includes(input.change)
    && input.fields && typeof input.fields === "object" && !Array.isArray(input.fields);
}

export function validOrderDetail(input) {
  return typeof input?.orderId === "string" && Number.isSafeInteger(input.version) && input.version >= 0
    && (input.contact || input.itinerary || input.paid || input.options)
    && (input.options === undefined || (input.options && typeof input.options === "object" && !Array.isArray(input.options)))
    && (input.paid === undefined || (input.paid && typeof input.paid === "object" && !Array.isArray(input.paid)
      && Object.values(input.paid).every((entry) => [entry?.before, entry?.amount]
        .every((value) => Number.isSafeInteger(value) && value >= 0 && value < 1e15))))
    && (input.contact == null || (
      typeof input.contact === "object" && !Array.isArray(input.contact)
      && (input.contact.name === undefined || ["name", "phone", "source"].every((key) => typeof input.contact[key] === "string"))
      && (input.contact.guests === undefined || (typeof input.contact.guests === "object" && input.contact.guests !== null && !Array.isArray(input.contact.guests)))
    ))
    && (input.itinerary == null || ["tour", "date"].every((key) => typeof input.itinerary[key] === "string"));
}

export async function orderChange(request, client, orderKey, input) {
  const legacy = /^NX-ORD-[0-9]{1,20}$/.test(orderKey);
  if (!legacy && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(orderKey)) {
    return reply({ error: "Mã đơn không hợp lệ." }, 400);
  }
  let orderId = orderKey;
  // Saves already check the order under the same lock that protects the write.
  if (legacy || input?.action !== "save_detail") {
    const order = await client.from("nexa_orders").select("id").eq(legacy ? "legacy_code" : "id", orderKey).maybeSingle();
    if (order.error) return reply({ error: "Chưa kiểm tra được đơn." }, 503);
    if (!order.data) return reply({ error: "Không tìm thấy đơn." }, 404);
    orderId = order.data.id;
  }
  const token = request.cookies.get(ownerWorkspaceCookie)?.value;
  const viewer = createClient(process.env.NEXA_SUPABASE_URL, process.env.NEXA_SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => token,
  });
  const { data, error } = input?.action === "save_detail"
    ? await viewer.rpc(input.options ? "nexa_save_order_expanded" : input.paid ? "nexa_save_order_detail_with_payments" : "nexa_save_order_detail", {
      p_order: orderId, p_version: input.version, p_contact: input.contact ?? null, p_itinerary: input.itinerary ?? null,
      ...((input.options || input.paid) && { p_paid: input.paid ?? null }),
      ...(input.options && { p_options: input.options }),
    })
    : input
    ? await viewer.rpc("nexa_save_order_change", {
      p_order: orderId, p_version: input.version, p_action: input.change, p_input: input.fields,
    })
    : await viewer.rpc("nexa_order_changes", { p_order: orderId });
  if (error?.code === "40001") return reply({ error: "Đơn vừa thay đổi. Hãy mở lại chi tiết." }, 409);
  if (error?.code === "42501" || (!error && !data)) return reply({ error: "Bạn chưa được cấp quyền cho đơn hoặc thao tác này." }, 403);
  if (error?.code === "P0010") return reply({ error: "Kiểm tra bảng giá, số đã thu, số dư bảo lưu hoặc hồ sơ cần đối soát." }, 409);
  if (error?.code?.startsWith("22")) return reply({ error: "Thông tin thay đổi không hợp lệ." }, 400);
  if (error) return reply({ error: "Chưa xử lý được thay đổi trên Supabase." }, 503);
  if (!input && data.canChange) {
    const [retiredRows, priceRows, expanded] = await Promise.all([
      catalogRows((from, to) => client.from("nexa_retired_tour_services").select("tour,service")
        .order("tour").order("service").range(from, to)),
      catalogRows((from, to) => client.from("nexa_tour_prices").select("tour,effective_from,base,one,round,extra")
        .order("tour").order("effective_from").range(from, to)),
      viewer.rpc("nexa_order_expanded_details", { p_order: orderId }),
    ]);
    if (!retiredRows || !priceRows) return reply({ error: "Chưa tải được bảng giá và danh sách gói theo cung." }, 503);
    const retired = new Map();
    for (const row of retiredRows) {
      if (!retired.has(row.tour)) retired.set(row.tour, new Set());
      retired.get(row.tour).add(row.service);
    }
    const tours = Object.create(null);
    for (const row of priceRows) {
      const keys = ["base", "one", "round", ...Object.keys(row.extra ?? {})]
        .filter((key) => !retired.get(row.tour)?.has(key));
      (tours[row.tour] ??= []).push({
        from: row.effective_from,
        services: keys,
        amounts: Object.fromEntries(keys.map((key) => [key, key.startsWith("custom:") ? row.extra[key] : row[key]])),
      });
    }
    return reply({ ...data, tours, expanded: expanded.data ?? null });
  }
  return reply(data);
}

async function catalogRows(fetchPage) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) return null;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
