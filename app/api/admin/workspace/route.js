import trackingFormConfig from "../../../../public/tracking-form-config";
import { readInternalGuestNotes, saveInternalGuestNotes, saveInternalGuestProfile, clearInternalGuestProfile } from "../../../order-guest-profile";
import { createClient } from "@supabase/supabase-js";
import { workspaceMembership, ownerWorkspaceCookie } from "../../../owner-workspace";
import { reply } from "../../../guest-links-db";
import { accountModules, workspaceModules } from "../../../staff/roles";
import { orderChange, validOrderChange, validOrderDetail } from "../../../order-change-db";
import { validRoutePhotos } from "../../../route-photos";
import { validOperationRoles, validOperationsPeople, validRouteSchedules, validRouteColors, validRouteContracts, validRouteScheduleEnds, validWaiverTemplate } from "../../../scoped-workspace";
import { readLegacyOrderTimes } from "../../../order-creation-times";
import { readCustomerDirectory, readCustomerProfile, suggestOrderCustomers, updateCustomerDirectory } from "../../../customer-directory";
import { readBusinessCodes } from "../../../business-codes";
import { companyDocumentSeal } from "../../../company-document-seal";

function identity(user) {
  return user ? { id: user.id, name: user.user_metadata?.full_name ?? null, email: user.email ?? null } : null;
}

async function storage(request, required = []) {
  const membership = await workspaceMembership(request.cookies.get(ownerWorkspaceCookie)?.value);
  if (!membership || (membership.role !== "owner" && !accountModules(membership).some((module) => required.includes(module)))) {
    return reply({ error: "Bạn chưa được cấp quyền cho thao tác này." }, 403);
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
  const params = request.nextUrl.searchParams;
  const required = params.has("documentSeal") ? ["accounting", "operations"]
    : params.has("guestNotesOrder") ? ["customer_service", "customers"]
    : params.has("guestNotesTour") ? ["operations"]
    : params.has("customerSuggest") ? ["customer_service"]
    : params.has("customerProfile") ? ["customer_service", "customers"]
    : params.get("operationsState") === "1" ? ["operations"]
    : params.has("editOrder") ? ["customer_service", "operations"]
    : params.has("orderChanges") ? ["customer_service", "operations", "customers", "accounting"]
      : params.has("orderId") ? ["customer_service"] : [];
  const client = await storage(request, required);
  if (client instanceof Response) return client;
  if (params.has("documentSeal")) {
    const bytes = await companyDocumentSeal(client);
    return new Response(bytes, { status: bytes ? 200 : 404, headers: {
      "Content-Type": "image/png", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin",
    } });
  }
  if (params.has("guestNotesOrder") || params.has("guestNotesTour")) return readInternalGuestNotes(client, params);
  if (params.has("customerSuggest")) return suggestOrderCustomers(client, params.get("customerSuggest"));
  if (params.has("customerProfile")) return readCustomerProfile(client, params.get("customerProfile"));
  if (params.get("customerDirectory") === "1") return readCustomerDirectory(client);
  if (request.nextUrl.searchParams.get("roster") === "1") {
    const bookings = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from("nexa_bookings")
        .select("id,service,price_vnd,status,nexa_customers(full_name,phone),nexa_orders!inner(id,legacy_code,nexa_departures(tour,departure_date))")
        .is("nexa_orders.legacy_code", null).order("id").range(offset, offset + pageSize - 1);
      if (error) return reply({ error: "Chưa tải được danh sách khách từ Supabase." }, 503);
      bookings.push(...data);
      if (data.length < pageSize) break;
    }
    return reply(bookings);
  }
  const editOrder = request.nextUrl.searchParams.get("editOrder");
  if (editOrder !== null) return orderContact(request, client, editOrder);
  const orderChanges = request.nextUrl.searchParams.get("orderChanges");
  if (orderChanges !== null) return orderChange(request, client, orderChanges);
  const orderId = request.nextUrl.searchParams.get("orderId");
  if (orderId !== null) {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(orderId)) {
      return reply({ error: "Mã đơn không hợp lệ." }, 400);
    }
    const { data, error } = await client.from("nexa_orders")
      .select("id,representative_id,nexa_bookings(id,customer_id,service,price_vnd,status,nexa_customers(full_name,phone))")
      .eq("id", orderId).is("legacy_code", null).maybeSingle();
    if (error) return reply({ error: "Chưa tải được chi tiết đơn." }, 503);
    if (!data) return reply({ error: "Không tìm thấy đơn." }, 404);
    return reply(data);
  }
  if (params.get("operationsState") === "1") {
    const [{ data, error }, businessCodes] = await Promise.all([
      client.rpc("nexa_read_admin_workspace"), readBusinessCodes(client, ["operations"]),
    ]);
    if (error || !data || !businessCodes) return reply({ error: "Chưa tải được dữ liệu chuyến." }, 503);
    return reply({ revision: data.revision, state: data.state, businessCodes });
  }
  const [{ data, error }, { data: auth }, businessCodes] = await Promise.all([
    client.rpc("nexa_read_admin_workspace"),
    client.auth.getUser(request.cookies.get(ownerWorkspaceCookie)?.value),
    readBusinessCodes(client),
  ]);
  if (error || !data || !auth?.user || !businessCodes) return reply({ error: "Chưa tải được dữ liệu Supabase." }, 503);

  const creators = new Map();
  const ids = data.staffOrders.map((order) => order.id);
  const profiles = new Map([[auth.user.id, identity(auth.user)]]);
  const legacyOrders = (data.state?.orders ?? []).filter((order) => order.creator?.id || order.creator?.email);
  const needsAccountLookup = legacyOrders.some((order) => !order.creator.id && order.creator.email);
  const [createdAt, creatorResults, accountResult] = await Promise.all([
    readLegacyOrderTimes(client, data.state?.orders),
    (async () => {
      for (let offset = 0; offset < ids.length; offset += 100) {
        const { data: rows, error } = await client.from("nexa_orders").select("id,created_by")
          .in("id", ids.slice(offset, offset + 100));
        if (error) return false;
        for (const row of rows) creators.set(row.id, row.created_by);
      }
      return true;
    })(),
    needsAccountLookup ? client.rpc("nexa_list_staff_module_accounts") : null,
  ]);
  if (!createdAt) return reply({ error: "Chưa tải được thời gian tạo đơn." }, 503);
  if (!creatorResults) return reply({ error: "Chưa tải được người tạo đơn." }, 503);
  const accountIdsByEmail = new Map();
  for (const account of accountResult?.data ?? []) accountIdsByEmail.set(account.email.toLowerCase(), account.user_id);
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
  return reply({
    ...data, businessCodes, legacyCreators, legacyOrderCreatedAt: createdAt, viewer: identity(auth.user),
    permissions: { owner: true, pages: Object.values(workspaceModules).flat() },
  });
}

async function orderContact(request, client, orderKey, input) {
  const legacy = /^NX-ORD-[0-9]{1,20}$/.test(orderKey);
  if (!legacy && !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(orderKey)) {
    return reply({ error: "Mã đơn không hợp lệ." }, 400);
  }
  const { data: order, error: lookupError } = await client.from("nexa_orders").select("id")
    .eq(legacy ? "legacy_code" : "id", orderKey).maybeSingle();
  if (lookupError) return reply({ error: "Chưa kiểm tra được đơn." }, 503);
  if (!order) return reply({ error: "Không tìm thấy đơn." }, 404);
  const endpoint = process.env.NEXA_SUPABASE_URL;
  const token = request.cookies.get(ownerWorkspaceCookie)?.value;
  const viewer = createClient(endpoint, process.env.NEXA_SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => token,
  });
  if (input?.action === "payment") {
    const booking = await client.from("nexa_bookings").select("id").eq("order_id", order.id).eq("id", input.booking).maybeSingle();
    if (booking.error) return reply({ error: "Chưa kiểm tra được suất khách." }, 503);
    if (!booking.data) return reply({ error: "Không tìm thấy suất khách trong đơn." }, 404);
    const { data, error } = await viewer.rpc("nexa_record_booking_payment", {
      p_booking: input.booking, p_receipt: input.receipt, p_amount: input.amount, p_note: input.note,
    });
    if (error?.code === "P0010") return reply({ error: "Suất khách không còn hiệu lực hoặc số tiền vượt công nợ." }, 409);
    if (error?.code === "42501") return reply({ error: "Bạn không có quyền ghi nhận thanh toán." }, 403);
    if (error?.code === "22023") return reply({ error: "Giao dịch không hợp lệ." }, 400);
    return error ? reply({ error: "Chưa xác nhận được giao dịch trên Supabase." }, 503) : reply({ revision: data });
  }
  const { data, error } = input?.action === "cancel"
    ? await viewer.rpc("nexa_cancel_unpaid_order", { p_order_id: order.id, p_version: input.version })
    : input
    ? await viewer.rpc("nexa_update_order_contact", { p_order_id: order.id, p_version: input.version,
      p_name: input.name, p_phone: input.phone, p_source: input.source })
    : await viewer.rpc("nexa_order_edit_details", { p_order_id: order.id });
  if (error?.code === "40001") return reply({ error: "Đơn đã được sửa ở nơi khác. Hãy mở lại chi tiết." }, 409);
  if (error?.code === "22023") return reply({ error: "Kiểm tra tên, số điện thoại và nguồn khách." }, 400);
  if (error?.code === "42501") return reply({ error: "Bạn không có quyền sửa đơn này." }, 403);
  if (error?.code === "P0010") return reply({ error: "Thao tác không còn hợp lệ với trạng thái hiện tại của đơn." }, 409);
  if (!error && input?.action === "cancel") return reply({ cancelled: true });
  if (error || !data) return reply({ error: "Chưa xử lý được thông tin đơn trên Supabase." }, 503);
  return reply(data);
}

export async function PATCH(request) {
  const source = request.headers.get("origin") ?? "";
  const origin = URL.canParse(source) ? new URL(source) : null;
  if (!origin || !["http:", "https:"].includes(origin.protocol) || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const input = await request.json().catch(() => null);
  const required = input?.action === "edit_customer" ? ["customers"]
    : ["save_guest_profile", "clear_guest_profile", "save_guest_note", "append_guest_notes"].includes(input?.action) ? ["customer_service", "customers"]
      : input?.action === "save_change" && input.change === "refund" ? ["accounting", "customers"]
    : ["save_detail", "save_change", "cancel", "payment"].includes(input?.action) ? ["customer_service"]
      : ["customer_service", "operations"];
  const client = await storage(request, required);
  if (client instanceof Response) return client;
  if (input?.action === "edit_customer") return updateCustomerDirectory(client, input);
  if (["save_guest_note", "append_guest_notes"].includes(input?.action)) {
    return saveInternalGuestNotes(client, request.cookies.get(ownerWorkspaceCookie)?.value, input);
  }
  if (input?.action === "save_guest_profile") {
    return saveInternalGuestProfile(client, request.cookies.get(ownerWorkspaceCookie)?.value, input);
  }
  if (input?.action === "clear_guest_profile") {
    return clearInternalGuestProfile(client, request.cookies.get(ownerWorkspaceCookie)?.value, input);
  }
  if (input?.action === "save_detail") {
    if (!validOrderDetail(input)) return reply({ error: "Thông tin đơn không hợp lệ." }, 400);
    return orderChange(request, client, input.orderId, input);
  }
  if (input?.action === "save_change") {
    if (!validOrderChange(input)) {
      return reply({ error: "Thông tin thay đổi không hợp lệ." }, 400);
    }
    return orderChange(request, client, input.orderId, input);
  }
  if (input?.action === "payment") {
    const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
    if (![input.orderId, input.booking, input.receipt].every((value) => typeof value === "string" && uuid.test(value))
      || !Number.isSafeInteger(input.amount) || input.amount < 1 || typeof input.note !== "string" || input.note.length > 500) {
      return reply({ error: "Giao dịch không hợp lệ." }, 400);
    }
    return orderContact(request, client, input.orderId, input);
  }
  if (typeof input?.orderId !== "string" || !Number.isSafeInteger(input.version) || input.version < 0
    || (input.action !== "cancel" && !["name", "phone", "source"].every((key) => typeof input[key] === "string"))) {
    return reply({ error: "Thông tin đơn không hợp lệ." }, 400);
  }
  return orderContact(request, client, input.orderId, input);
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
    || !Array.isArray(state.orders) || !state.orders.every((order) =>
      Array.isArray(order?.guests) && /^NX-ORD-[0-9]+$/.test(order.id))
    || (Object.hasOwn(state, "routeSchedules") && !validRouteSchedules(state.routeSchedules))
    || (Object.hasOwn(state, "routeScheduleEnds") && !validRouteScheduleEnds(state.routeScheduleEnds))
    || (Object.hasOwn(state, "operationRoleCatalog") && !validOperationRoles(state.operationRoleCatalog))
    || (Object.hasOwn(state, "operationRoles") && !validOperationRoles(state.operationRoles))
    || (Object.hasOwn(state, "guideAssignments") && !validOperationsPeople(state.guideAssignments))
    || (Object.hasOwn(state, "routeTracking") && !trackingFormConfig.validSettings(state.routeTracking))
    || (Object.hasOwn(state, "routeContracts") && !validRouteContracts(state.routeContracts))
    || (state.templates?.waiverBody !== undefined && !validWaiverTemplate(state.templates.waiverBody))
    || (Object.hasOwn(state, "routePhotos") && !validRoutePhotos(state.routePhotos))
    || (Object.hasOwn(state, "routeColors") && !validRouteColors(state.routeColors))
    || !Number.isSafeInteger(state.seq) || state.seq < 0) {
    return reply({ error: "Dữ liệu quản trị không hợp lệ." }, 400);
  }
  const existingCodes = [...new Set(state.orders.filter((order) => order.captureCreator !== true).map((order) => order.id))];
  for (let offset = 0; offset < existingCodes.length; offset += 100) {
    const codes = existingCodes.slice(offset, offset + 100);
    const { data: existing, error } = await client.from("nexa_orders").select("legacy_code").in("legacy_code", codes);
    if (error) return reply({ error: "Chưa kiểm tra được danh sách đơn." }, 503);
    if (existing.length !== codes.length) {
      return reply({ error: "Có đơn đã bị xóa. Tải lại danh sách trước khi lưu." }, 409);
    }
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
  return reply({ ...data, businessCodes: await readBusinessCodes(client) });
}
