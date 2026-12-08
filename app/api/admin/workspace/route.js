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
  }).from("nexa_workspace_state");
}

export async function GET(request) {
  const table = await storage(request);
  if (table instanceof Response) return table;
  const { data, error } = await table.select("revision,state").eq("id", 1).single();
  return error ? reply({ error: "Chưa tải được dữ liệu Supabase." }, 503) : reply(data);
}

export async function PUT(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || !["https:", "http:"].includes(origin.protocol)
    || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const table = await storage(request);
  if (table instanceof Response) return table;
  const { revision, state } = await request.json().catch(() => null) ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !state
    || !Array.isArray(state.orders) || !state.orders.every((order) => Array.isArray(order?.guests))
    || !Number.isSafeInteger(state.seq) || state.seq < 0) {
    return reply({ error: "Dữ liệu quản trị không hợp lệ." }, 400);
  }
  const { data, error } = await table.update({ state, revision: revision + 1 })
    .eq("id", 1).eq("revision", revision).select("revision").maybeSingle();
  if (error) return reply({ error: "Chưa ghi được dữ liệu Supabase." }, 503);
  if (!data) return reply({ error: "Dữ liệu đã thay đổi trên thiết bị khác." }, 409);
  return reply(data);
}
