import trackingFormConfig from "../../../../public/tracking-form-config";
import { createClient } from "@supabase/supabase-js";
import { ownerWorkspaceCookie } from "../../../owner-workspace";
import { validRoutePhotos } from "../../../route-photos";
import { workspaceAccess, validOperationRoles, validOperationsPeople, validRouteSchedules, validRouteColors, validRouteContracts, validRouteScheduleEnds, validWaiverTemplate } from "../../../scoped-workspace";
import { reply } from "../../../guest-links-db";
import { orderChange, validOrderChange } from "../../../order-change-db";
import { applyOrderWorkspace } from "../../../staff-order-workspace";
import { readLegacyOrderTimes } from "../../../order-creation-times";
import { readCustomerDirectory, suggestOrderCustomers, updateCustomerDirectory } from "../../../customer-directory";
import { readBusinessCodes } from "../../../business-codes";

async function session(request) {
  const scope = request.nextUrl.searchParams.get("module");
  const token = request.cookies.get(ownerWorkspaceCookie)?.value;
  const access = await workspaceAccess(token, scope);
  if (!access) return reply({ error: "Bạn chưa được cấp module này." }, 403);
  const url = process.env.NEXA_SUPABASE_URL;
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (!url || !key) return reply({ error: "Chưa cấu hình Supabase." }, 503);
  return {
    ...access, token,
    client: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
}

const pick = (input, keys) => Object.fromEntries(keys.filter((key) => Object.hasOwn(input ?? {}, key))
  .map((key) => [key, input[key]]));

export async function GET(request) {
  const access = await session(request);
  if (access instanceof Response) return access;
  const { scopes, policy, client } = access;
  const customerQuery = request.nextUrl.searchParams.get("customerSuggest");
  if (customerQuery !== null) {
    if (!scopes.includes("customer_service")) return reply({ error: "Bạn chưa được cấp quyền Tạo đơn." }, 403);
    return suggestOrderCustomers(client, customerQuery);
  }
  const operationsState = request.nextUrl.searchParams.get("operationsState") === "1";
  if (operationsState && !scopes.includes("operations")) {
    return reply({ error: "Bạn chưa được cấp module Cung đường." }, 403);
  }
  if (request.nextUrl.searchParams.get("customerDirectory") === "1") {
    if (!scopes.includes("customers")) return reply({ error: "Bạn chưa được cấp module Khách hàng." }, 403);
    return readCustomerDirectory(client);
  }
  const ordersAccess = scopes.includes("customer_service");
  const includeOrders = scopes.some((scope) => scope !== "settings");
  const orderKey = request.nextUrl.searchParams.get("orderChanges");
  if (orderKey !== null) {
    if (!scopes.some((scope) => ["accounting", "customers"].includes(scope))) return reply({ error: "Module không có quyền xem hoàn tiền." }, 403);
    return orderChange(request, client, orderKey);
  }
  if (request.nextUrl.searchParams.get("roster") === "1" && includeOrders) {
    const bookings = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await client.from("nexa_bookings")
        .select("id,service,price_vnd,status,nexa_customers(full_name,phone),nexa_orders!inner(id,legacy_code,nexa_departures(tour,departure_date))")
        .is("nexa_orders.legacy_code", null).order("id").range(offset, offset + 499);
      if (error) return reply({ error: "Chưa tải được danh sách khách." }, 503);
      bookings.push(...data);
      if (data.length < 500) return reply(bookings);
    }
  }
  if (!includeOrders) {
    const columns = ["revision", ...policy.read.map((key) => `${key}:state->${key}`)];
    const { data, error } = await client.from("nexa_workspace_state").select(columns.join(",")).eq("id", 1).single();
    if (error || !data) return reply({ error: "Chưa tải được dữ liệu Supabase." }, 503);
    const { revision, ...fields } = data;
    const state = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null));
    return reply({
      revision, state, legacyOrderCreatedAt: {}, businessCodes: {}, staffOrders: [],
      permissions: { owner: false, pages: policy.pages },
    });
  }
  const [{ data, error }, businessCodes] = await Promise.all([
    client.rpc("nexa_read_admin_workspace"), readBusinessCodes(client, scopes),
  ]);
  if (error || !data || !businessCodes) return reply({ error: "Chưa tải được dữ liệu Supabase." }, 503);
  const state = pick(data.state, policy.read);
  if (state.bookingForms) {
    const bookingFields = scopes.includes("customers") ? ["name", "phone", "profile", "guestLink"] : ["name", "phone", "profile"];
    state.bookingForms = Object.fromEntries(Object.entries(state.bookingForms).map(([id, form]) =>
      [id, pick(form, bookingFields)]));
  }
  if (ordersAccess) state.orders = data.state?.orders ?? [];
  else {
    const guestFields = ["id", "name", "phone", "status", "profile",
      ...(scopes.includes("accounting") ? ["service", "price", "paid", "cash"] : operationsState ? ["service"] : []),
      ...(scopes.includes("customers") ? ["price", "guestLink"] : [])];
    state.orders = (data.state?.orders ?? []).map((order) => ({
      ...pick(order, scopes.includes("accounting") ? ["id", "tour", "date", "source", "rep", "phone"] : ["id", "tour", "date"]),
      guests: order.guests.map((guest) => pick(guest, guestFields)),
    }));
  }
  if (operationsState) {
    const keys = trackingFormConfig.manifestFields.map(([key]) => key);
    const bookingForms = Object.fromEntries(Object.entries(data.state?.bookingForms ?? {}).map(([id, form]) =>
      [id, { profile: pick(form?.profile, keys) }]));
    return reply({ revision: data.revision, state: { ...state, documents: data.state?.documents ?? {}, bookingForms }, businessCodes });
  }
  const createdAt = ordersAccess ? await readLegacyOrderTimes(client, state.orders) : {};
  if (!createdAt) return reply({ error: "Chưa tải được thời gian tạo đơn." }, 503);
  return reply({
    revision: data.revision, state, legacyOrderCreatedAt: createdAt, businessCodes,
    staffOrders: data.staffOrders,
    permissions: { owner: false, pages: policy.pages },
  });
}

export async function PATCH(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || !["http:", "https:"].includes(origin.protocol) || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const access = await session(request);
  if (access instanceof Response) return access;
  const input = await request.json().catch(() => null);
  if (input?.action === "edit_customer") {
    if (!access.scopes.includes("customers")) return reply({ error: "Bạn chưa được cấp module Khách hàng." }, 403);
    return updateCustomerDirectory(access.client, input);
  }
  if (!access.scopes.some((scope) => ["accounting", "customers"].includes(scope))) return reply({ error: "Module không có quyền hoàn tiền." }, 403);
  if (input?.action !== "save_change" || input.change !== "refund" || !validOrderChange(input)) {
    return reply({ error: "Thông tin hoàn tiền không hợp lệ." }, 400);
  }
  return orderChange(request, access.client, input.orderId, input);
}

export async function PUT(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || !["http:", "https:"].includes(origin.protocol) || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const access = await session(request);
  if (access instanceof Response) return access;
  const { policy, client, scopes, token } = access;
  const { revision, state } = await request.json().catch(() => null) ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !state || typeof state !== "object" || Array.isArray(state)) {
    return reply({ error: "Dữ liệu module không hợp lệ." }, 400);
  }
  const { data, error } = await client.from("nexa_workspace_state").select("state,revision").eq("id", 1).single();
  if (error) return reply({ error: "Chưa đọc được dữ liệu trước khi lưu." }, 503);
  if (data.revision !== revision) return reply({ error: "Dữ liệu đã thay đổi trên thiết bị khác." }, 409);
  const changes = pick(state, policy.write);
  if (Object.hasOwn(changes, "routeSchedules") && !validRouteSchedules(changes.routeSchedules)) {
    return reply({ error: "Lịch khởi hành không hợp lệ." }, 400);
  }
  if (Object.hasOwn(changes, "routeScheduleEnds") && !validRouteScheduleEnds(changes.routeScheduleEnds)) {
    return reply({ error: "Ngày kết thúc không hợp lệ." }, 400);
  }
  if (Object.hasOwn(changes, "routeTracking") && !trackingFormConfig.validSettings(changes.routeTracking)) {
    return reply({ error: "Danh sách lựa chọn Tracking không hợp lệ." }, 400);
  }
  if (Object.hasOwn(changes, "routeContracts") && !validRouteContracts(changes.routeContracts)) {
    return reply({ error: "Nội dung hợp đồng theo cung không hợp lệ." }, 400);
  }
  if (changes.templates?.waiverBody !== undefined && !validWaiverTemplate(changes.templates.waiverBody)) {
    return reply({ error: "Nội dung bản cam kết không hợp lệ." }, 400);
  }
  if (Object.hasOwn(changes, "routePhotos") && !validRoutePhotos(changes.routePhotos)) {
    return reply({ error: "Ảnh cung không hợp lệ." }, 400);
  }
  if (Object.hasOwn(changes, "routeColors") && !validRouteColors(changes.routeColors)) {
    return reply({ error: "Màu cung không hợp lệ." }, 400);
  }
  if ((Object.hasOwn(changes, "operationRoles") && !validOperationRoles(changes.operationRoles))
    || (Object.hasOwn(changes, "operationRoleCatalog") && !validOperationRoles(changes.operationRoleCatalog))
    || (Object.hasOwn(changes, "guideAssignments") && !validOperationsPeople(changes.guideAssignments))) {
    return reply({ error: "Danh sách nhân sự hoặc chức vụ vận hành chưa hợp lệ." }, 400);
  }
  const current = data.state ?? {};
  if (Object.hasOwn(changes, "routeTracking")) {
    changes.routeTracking = trackingFormConfig.mergeScopedSettings(current.routeTracking ?? {}, changes.routeTracking,
      scopes.includes("operations"), scopes.includes("settings"));
  }
  const ordersAccess = scopes.includes("customer_service");
  for (const key of ["sources", "fields", "prices", "routes", "credits", "refunds", "expenses", "operationRoles", "operationRoleCatalog"]) {
    if (Object.hasOwn(changes, key) && !Array.isArray(changes[key])) return reply({ error: "Dữ liệu danh sách không hợp lệ." }, 400);
  }
  for (const key of Object.keys(changes).filter((key) => !["sources", "fields", "prices", "routes", "credits", "refunds", "expenses", "operationRoles", "operationRoleCatalog", "vatRate", "seq"].includes(key))) {
    if (!changes[key] || typeof changes[key] !== "object" || Array.isArray(changes[key])) return reply({ error: "Dữ liệu cấu hình không hợp lệ." }, 400);
  }
  // Financial histories and signed documents are retained even if a client sends an incomplete snapshot.
  if (scopes.includes("accounting") || scopes.includes("customers")) {
    if (changes.seq !== undefined && (!Number.isSafeInteger(changes.seq) ||
      changes.seq < (current.seq ?? 0) || changes.seq > (current.seq ?? 0) + 1000)) {
      return reply({ error: "Số thứ tự dữ liệu không hợp lệ." }, 400);
    }
    for (const key of ["refunds", "expenses"]) {
      if (!changes[key]) continue;
      if (!Array.isArray(changes[key]) || (current[key] ?? []).some((item) =>
        !changes[key].some((candidate) => candidate.id === item.id && JSON.stringify(candidate) === JSON.stringify(item)))) {
        return reply({ error: "Không thể ghi đè lịch sử tài chính." }, 409);
      }
    }
    if (changes.documents) changes.documents = { ...changes.documents, ...current.documents };
    if (changes.credits) {
      const updates = new Map(changes.credits.map((credit) => [credit.id, credit]));
      changes.credits = (current.credits ?? []).map((credit) => {
        const updated = updates.get(credit.id);
        if (!updated || !Number.isSafeInteger(updated.closed) || updated.closed < credit.closed
          || updated.closed > credit.amount - credit.used) return credit;
        return { ...credit, ...pick(updated, ["closed", "resolution"]) };
      });
    }
    if (changes.refunds) {
      const prior = new Set((current.refunds ?? []).map((item) => item.id));
      const amounts = new Map();
      for (const refund of changes.refunds.filter((item) => !prior.has(item.id))) {
        if (typeof refund.id !== "string" || typeof refund.credit !== "string"
          || !Number.isSafeInteger(refund.amount) || refund.amount <= 0 || !String(refund.note ?? "").trim()) {
          return reply({ error: "Khoản hoàn tiền không hợp lệ." }, 400);
        }
        amounts.set(refund.credit, (amounts.get(refund.credit) ?? 0) + refund.amount);
      }
      for (const [id, amount] of amounts) {
        const previous = (current.credits ?? []).find((credit) => credit.id === id);
        const updated = (changes.credits ?? []).find((credit) => credit.id === id);
        if (!previous || !updated || updated.closed - previous.closed !== amount) {
          return reply({ error: "Khoản hoàn phải khớp số dư bảo lưu." }, 409);
        }
      }
    }
  }
  if (scopes.includes("customers") && Array.isArray(state.orders)) {
    const workspace = await client.rpc("nexa_read_admin_workspace");
    if (workspace.error || workspace.data?.revision !== revision) return reply({ error: "Dữ liệu đơn đã thay đổi." }, 409);
    const orders = new Map(state.orders.map((order) => [order.id, order]));
    changes.orders = (workspace.data.state?.orders ?? []).map((original) => {
      const edited = orders.get(original.id);
      if (!Array.isArray(edited?.guests)) return original;
      const byId = new Map(edited.guests.map((guest) => [guest.id, guest]));
      return { ...original, guests: original.guests.map((guest) => {
        const proposed = byId.get(guest.id);
        if (!proposed) return guest;
        if (Object.hasOwn(current.documents ?? {}, guest.id)) {
          const protectedGuest = { ...guest };
          if (!Object.hasOwn(proposed, "guestLink")) delete protectedGuest.guestLink;
          return protectedGuest;
        }
        const updated = { ...guest, ...pick(proposed, ["name", "phone", "profile", "guestLink"]) };
        if (!Object.hasOwn(proposed, "guestLink")) delete updated.guestLink;
        return updated;
      }) };
    });
    if (changes.bookingForms) {
      changes.bookingForms = Object.fromEntries(Object.entries({ ...current.bookingForms, ...changes.bookingForms })
        .map(([id, form]) => [id, pick(form, ["name", "phone", "profile", "guestLink"])]));
      for (const id of Object.keys(current.documents ?? {})) {
        if (current.bookingForms?.[id]) {
          const proposed = changes.bookingForms[id];
          changes.bookingForms[id] = { ...current.bookingForms[id] };
          if (proposed && !Object.hasOwn(proposed, "guestLink")) delete changes.bookingForms[id].guestLink;
        }
        else delete changes.bookingForms[id];
      }
    }
  }
  if (ordersAccess && Array.isArray(state.orders)) {
    const { data: workspace, error: failure } = await client.rpc("nexa_read_admin_workspace");
    if (failure || workspace?.revision !== revision) return reply({ error: "Dữ liệu đơn đã thay đổi." }, 409);
    const orderResult = await applyOrderWorkspace(client, token, current, workspace.state?.orders ?? [], state, changes);
    if (orderResult) return orderResult;
  }
  const result = await client.from("nexa_workspace_state").update({ state: { ...current, ...changes }, revision: revision + 1 })
    .eq("id", 1).eq("revision", revision).select("revision").maybeSingle();
  if (result.error) return reply({ error: "Chưa lưu được dữ liệu module." }, 503);
  if (!result.data) return reply({ error: "Dữ liệu đã thay đổi trên thiết bị khác." }, 409);
  return reply({ ...result.data, businessCodes: await readBusinessCodes(client, scopes) });
}
