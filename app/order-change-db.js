import { createClient } from "@supabase/supabase-js";
import { ownerWorkspaceCookie } from "./owner-workspace";
import { reply } from "./guest-links-db";

export function validOrderChange(input) {
  return typeof input?.orderId === "string" && Number.isSafeInteger(input.version) && input.version >= 0
    && ["itinerary", "reserve", "refund"].includes(input.change)
    && input.fields && typeof input.fields === "object" && !Array.isArray(input.fields);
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
  const { data, error } = input
    ? await viewer.rpc("nexa_save_order_change", {
      p_order: order.data.id, p_version: input.version, p_action: input.change, p_input: input.fields,
    })
    : await viewer.rpc("nexa_order_changes", { p_order: order.data.id });
  if (error?.code === "40001") return reply({ error: "Đơn vừa thay đổi. Hãy mở lại chi tiết." }, 409);
  if (error?.code === "42501" || (!error && !data)) return reply({ error: "Bạn chưa được cấp quyền cho đơn hoặc thao tác này." }, 403);
  if (error?.code === "P0010") return reply({ error: "Kiểm tra bảng giá, số đã thu, số dư bảo lưu hoặc hồ sơ cần đối soát." }, 409);
  if (error?.code?.startsWith("22")) return reply({ error: "Thông tin thay đổi không hợp lệ." }, 400);
  return error ? reply({ error: "Chưa xử lý được thay đổi trên Supabase." }, 503) : reply(data);
}
