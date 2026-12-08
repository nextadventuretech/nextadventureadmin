import { createClient } from "@supabase/supabase-js";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "../../../owner-workspace";
import { reply } from "../../../guest-links-db";

async function storage(request) {
  if (!(await canOpenOwnerWorkspace(request.cookies.get(ownerWorkspaceCookie)?.value))) {
    return reply({ error: "Cần đăng nhập bằng tài khoản Chủ/Admin." }, 403);
  }
  const endpoint = URL.parse(process.env.NEXA_SUPABASE_URL ?? "");
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (endpoint?.protocol !== "https:" || !key) {
    return reply({ error: "Chưa cấu hình kho dữ liệu Supabase." }, 503);
  }
  return createClient(endpoint.origin, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(request) {
  const client = await storage(request);
  if (client instanceof Response) return client;
  const orderId = request.nextUrl.searchParams.get("orderId");
  if (orderId !== null) {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(orderId)) {
      return reply({ error: "Mã đơn không hợp lệ." }, 400);
    }
    const { data, error } = await client.from("nexa_orders")
      .select("id,nexa_bookings(id,service,price_vnd,status,nexa_customers(full_name,phone))")
      .eq("id", orderId).is("legacy_code", null).maybeSingle();
    if (error) return reply({ error: "Chưa tải được chi tiết đơn." }, 503);
    if (!data) return reply({ error: "Không tìm thấy đơn." }, 404);
    return reply(data);
  }
  const { data, error } = await client.rpc("nexa_read_admin_workspace");
  return error ? reply({ error: "Chưa tải được dữ liệu Supabase." }, 503) : reply(data);
}

export async function PUT(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || !["https:", "http:"].includes(origin.protocol)
    || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const client = await storage(request);
  if (client instanceof Response) return client;
  const { revision, state } = await request.json().catch(() => null) ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !state
    || !Array.isArray(state.orders) || !state.orders.every((order) => Array.isArray(order?.guests))
    || !Number.isSafeInteger(state.seq) || state.seq < 0) {
    return reply({ error: "Dữ liệu quản trị không hợp lệ." }, 400);
  }
  const { data, error } = await client.from("nexa_workspace_state").update({ state, revision: revision + 1 })
    .eq("id", 1).eq("revision", revision).select("revision").maybeSingle();
  if (error) return reply({ error: "Chưa ghi được dữ liệu Supabase." }, 503);
  if (!data) return reply({ error: "Dữ liệu đã thay đổi trên thiết bị khác." }, 409);
  return reply(data);
}
