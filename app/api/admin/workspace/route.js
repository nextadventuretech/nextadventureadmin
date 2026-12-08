import { createClient } from "@supabase/supabase-js";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "../../../owner-workspace";
import { reply } from "../../../guest-links-db";

function identity(user) {
  return user ? { id: user.id, name: user.user_metadata?.full_name ?? null, email: user.email ?? null } : null;
}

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
  const [{ data, error }, { data: auth }] = await Promise.all([
    client.rpc("nexa_read_admin_workspace"),
    client.auth.getUser(request.cookies.get(ownerWorkspaceCookie)?.value),
  ]);
  if (error || !data || !auth?.user) return reply({ error: "Chưa tải được dữ liệu Supabase." }, 503);

  const creators = new Map();
  const ids = data.staffOrders.map((order) => order.id);
  for (let offset = 0; offset < ids.length; offset += 100) {
    const result = await client.from("nexa_orders").select("id,created_by").in("id", ids.slice(offset, offset + 100));
    if (result.error) return reply({ error: "Chưa tải được người tạo đơn." }, 503);
    for (const row of result.data) creators.set(row.id, row.created_by);
  }
  const profiles = new Map([[auth.user.id, identity(auth.user)]]);
  const legacyOrders = (data.state?.orders ?? []).filter((order) => order.creator?.id || order.creator?.email);
  const accountIdsByEmail = new Map();
  if (legacyOrders.some((order) => !order.creator.id && order.creator.email)) {
    const { data: accounts, error: lookupError } = await client.rpc("nexa_list_staff_module_accounts");
    if (!lookupError) for (const account of accounts) accountIdsByEmail.set(account.email.toLowerCase(), account.user_id);
  }
  const legacyCreatorId = (order) => order.creator.id ?? accountIdsByEmail.get(order.creator.email?.toLowerCase());
  const profileIds = new Set([...creators.values(), ...legacyOrders.map(legacyCreatorId)]);
  await Promise.all([...profileIds].filter((id) => id && !profiles.has(id)).map(async (id) => {
    const { data: account } = await client.auth.admin.getUserById(id);
    profiles.set(id, identity(account?.user));
  }));
  for (const order of data.staffOrders) order.creator = profiles.get(creators.get(order.id)) ?? null;
  const legacyCreators = Object.fromEntries(legacyOrders.map((order) => [
    order.id, profiles.get(legacyCreatorId(order)) ?? order.creator,
  ]));
  return reply({ ...data, legacyCreators, viewer: identity(auth.user) });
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
  if (state.orders.some((order) => order.captureCreator === true)) {
    const { data: auth } = await client.auth.getUser(request.cookies.get(ownerWorkspaceCookie)?.value);
    if (!auth?.user) return reply({ error: "Chưa xác nhận được người tạo đơn." }, 403);
    for (const order of state.orders) {
      if (order.captureCreator !== true) continue;
      order.creator = identity(auth.user);
      delete order.captureCreator;
    }
  }
  const { data, error } = await client.from("nexa_workspace_state").update({ state, revision: revision + 1 })
    .eq("id", 1).eq("revision", revision).select("revision").maybeSingle();
  if (error) return reply({ error: "Chưa ghi được dữ liệu Supabase." }, 503);
  if (!data) return reply({ error: "Dữ liệu đã thay đổi trên thiết bị khác." }, 409);
  return reply(data);
}
