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
    && (input.contact || input.itinerary)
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
  const order = await client.from("nexa_orders").select("id").eq(legacy ? "legacy_code" : "id", orderKey).maybeSingle();
  if (order.error) return reply({ error: "Chưa kiểm tra được đơn." }, 503);
  if (!order.data) return reply({ error: "Không tìm thấy đơn." }, 404);
  const token = request.cookies.get(ownerWorkspaceCookie)?.value;
  const viewer = createClient(process.env.NEXA_SUPABASE_URL, process.env.NEXA_SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => token,
  });
  const { data, error } = input?.action === "save_detail"
    ? await viewer.rpc("nexa_save_order_detail", {
      p_order: order.data.id, p_version: input.version, p_contact: input.contact ?? null, p_itinerary: input.itinerary ?? null,
    })
    : input
    ? await viewer.rpc("nexa_save_order_change", {
      p_order: order.data.id, p_version: input.version, p_action: input.change, p_input: input.fields,
    })
    : await viewer.rpc("nexa_order_changes", { p_order: order.data.id });
  if (error?.code === "40001") return reply({ error: "Đơn vừa thay đổi. Hãy mở lại chi tiết." }, 409);
  if (error?.code === "42501" || (!error && !data)) return reply({ error: "Bạn chưa được cấp quyền cho đơn hoặc thao tác này." }, 403);
  if (error?.code === "P0010") return reply({ error: "Kiểm tra bảng giá, số đã thu, số dư bảo lưu hoặc hồ sơ cần đối soát." }, 409);
  if (error?.code?.startsWith("22")) return reply({ error: "Thông tin thay đổi không hợp lệ." }, 400);
  if (error) return reply({ error: "Chưa xử lý được thay đổi trên Supabase." }, 503);
  if (!input && data.canChange) {
    const retired = new Map();
    for (let offset = 0; ; offset += 500) {
      const result = await client.from("nexa_retired_tour_services").select("tour,service")
        .order("tour").order("service").range(offset, offset + 499);
      if (result.error) return reply({ error: "Chưa tải được danh sách gói đang sử dụng." }, 503);
      for (const row of result.data) {
        if (!retired.has(row.tour)) retired.set(row.tour, new Set());
        retired.get(row.tour).add(row.service);
      }
      if (result.data.length < 500) break;
    }
    const tours = Object.create(null);
    for (let offset = 0; ; offset += 500) {
      const prices = await client.from("nexa_tour_prices").select("tour,effective_from,extra")
        .order("tour").order("effective_from").range(offset, offset + 499);
      if (prices.error) return reply({ error: "Chưa tải được bảng giá theo cung." }, 503);
      for (const row of prices.data) {
        const keys = ["base", "one", "round", ...Object.keys(row.extra ?? {})]
          .filter((key) => !retired.get(row.tour)?.has(key));
        (tours[row.tour] ??= []).push({ from: row.effective_from, services: keys });
      }
      if (prices.data.length < 500) break;
    }
    return reply({ ...data, tours });
  }
  return reply(data);
}
