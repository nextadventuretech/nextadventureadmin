import { createClient } from "@supabase/supabase-js";
import { reply } from "../../../guest-links-db";
import { accountModules } from "../../../staff/roles";

const amount = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;

async function access(request, section) {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return reply({ error: "Cần đăng nhập để xem dữ liệu." }, 401);
  const url = process.env.NEXA_SUPABASE_URL;
  const publishable = process.env.NEXA_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (!url || !publishable || !secret) return reply({ error: "Chưa cấu hình Supabase." }, 503);

  const viewer = createClient(url, publishable, { accessToken: async () => token });
  const { data: profile, error } = await viewer.from("nexa_staff").select("role,modules").maybeSingle();
  if (error?.code === "PGRST303" || error?.code === "PGRST301") return reply({ error: "Phiên không hợp lệ." }, 401);
  if (error) return reply({ error: "Chưa kiểm tra được quyền." }, 503);
  const modules = profile ? accountModules(profile) : [];
  if (section === "operations" ? !modules.includes("operations")
    : section === "finance" ? !modules.includes("accounting")
    : !modules.some((role) => role === "operations" || role === "customer_service")) {
    return reply({ error: "Bạn chưa được cấp quyền xem mục này." }, 403);
  }

  return {
    viewer,
    database: createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
}

export async function GET(request) {
  const section = request.nextUrl.searchParams.get("section");
  if (!["catalog", "finance", "operations", "guest-progress"].includes(section)) return reply({ error: "Mục không hợp lệ." }, 400);
  const session = await access(request, section);
  if (session instanceof Response) return session;
  const { database, viewer } = session;
  if (section === "guest-progress") {
    const id = request.nextUrl.searchParams.get("order");
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id ?? "")) return reply({ error: "Mã đơn không hợp lệ." }, 400);
    const order = await viewer.from("nexa_orders").select("id,legacy_code,nexa_bookings(id)").eq("id", id).maybeSingle();
    if (order.error) return reply({ error: "Chưa tải được tình trạng hồ sơ." }, 503);
    if (!order.data) return reply({ error: "Không tìm thấy đơn." }, 404);
    const { data, error } = await database.rpc("nexa_read_admin_workspace");
    if (error || !data) return reply({ error: "Chưa tải được tình trạng hồ sơ." }, 503);
    const legacy = (data.state?.orders ?? []).find((item) => item.id === order.data.legacy_code);
    const guests = legacy?.guests ?? order.data.nexa_bookings.map((booking) => ({
      id: booking.id, profile: data.state?.bookingForms?.[booking.id]?.profile,
    }));
    return reply({ total: guests.length, filled: guests.filter((guest) => guest.profile).length,
      signed: guests.filter((guest) => data.state?.documents?.[guest.id]).length });
  }
  if (section === "operations") {
    const { data, error } = await database.from("nexa_workspace_state").select("revision,state").eq("id", 1).single();
    if (error) return reply({ error: "Chưa tải được phân công." }, 503);
    return reply({
      revision: data.revision,
      guides: data.state?.guideAssignments ?? {},
      logistics: data.state?.assignments ?? {},
    });
  }
  if (section === "catalog") {
    const { data, error: readError } = await database.from("nexa_workspace_state").select("state").eq("id", 1).single();
    if (readError) return reply({ error: "Chưa đọc được cấu hình bảng giá." }, 503);
    const labels = Object.fromEntries(Object.entries(data.state?.routeServiceLabels ?? {}).flatMap(([tour, values]) => {
      if (!values || typeof values !== "object" || Array.isArray(values)) return [];
      const entries = Object.entries(values).filter(([id, label]) =>
        /^(base|one|round|custom:.{1,80})$/.test(id) && typeof label === "string" && label.length <= 80);
      return [[tour, Object.fromEntries(entries)]];
    }));
    const sources = data.state?.sources;
    return reply({
      labels,
      routes: Array.isArray(data.state?.routes) ? data.state.routes.filter((route) => typeof route === "string") : [],
      schedules: data.state?.routeSchedules ?? {},
      sources: Array.isArray(sources) ? sources.filter((source) => typeof source === "string") : [],
    });
  }

  const { data, error: readError } = await database.rpc("nexa_read_admin_workspace");
  if (readError || !data) return reply({ error: "Chưa đọc được dữ liệu kế toán." }, 503);
  const state = data.state ?? {};
  const orders = state.orders ?? [];
  const cancelledOrders = new Set([...orders, ...data.staffOrders].filter((order) => order.cancelled).map((order) => order.id));
  const cancelledCredits = new Set((state.credits ?? []).filter((credit) => cancelledOrders.has(credit.order)).map((credit) => credit.id));
  const payments = (state.payments ?? []).filter((payment) => !cancelledOrders.has(payment.order));
  const refunds = (state.refunds ?? []).filter((refund) =>
    !cancelledOrders.has(refund.order) && !cancelledCredits.has(refund.credit));
  const confirmed = orders.filter((order) => !order.cancelled)
    .flatMap((order) => order.guests.filter((guest) => guest.status === "Xác nhận"));
  const reserved = new Set((state.credits ?? []).map((credit) => credit.booking));
  const receivedByOrder = new Map();
  for (const payment of payments) {
    const activeAmount = (payment.allocations ?? []).reduce((sum, entry) =>
      sum + (reserved.has(entry.booking) ? 0 : (Number(entry.amount) || 0)), 0);
    receivedByOrder.set(payment.order, (receivedByOrder.get(payment.order) ?? 0) + activeAmount);
  }
  return reply({
    collected: payments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    refunded: refunds.reduce((sum, item) => sum + amount(item.amount), 0),
    outstanding: confirmed.reduce((sum, guest) => sum + Math.max(0, amount(guest.price) - amount(guest.paid)), 0)
      + data.staffOrders.filter((order) => !order.cancelled)
        .reduce((sum, order) => sum + Math.max(0, amount(order.total_vnd) - (receivedByOrder.get(order.id) ?? 0)), 0),
  });
}

export async function PATCH(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || !["http:", "https:"].includes(origin.protocol) || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const session = await access(request, "operations");
  if (session instanceof Response) return session;
  const { database } = session;
  const input = await request.json().catch(() => null);
  if (typeof input?.tour !== "string" || typeof input.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !Number.isSafeInteger(input.revision) || input.revision < 0 ||
      !Object.entries({ lead: 120, assistant: 120, phone: 30, notes: 500, logistics: 2000 })
        .every(([key, limit]) => typeof input[key] === "string" && input[key].length <= limit)) {
    return reply({ error: "Thông tin phân công không hợp lệ." }, 400);
  }
  const departure = await database.from("nexa_departures").select("id").eq("tour", input.tour)
    .eq("departure_date", input.date).maybeSingle();
  if (departure.error || !departure.data) return reply({ error: "Không tìm thấy chuyến." }, 404);
  const trip = input.tour + " / " + input.date;
  const { data, error } = await database.from("nexa_workspace_state").select("revision,state").eq("id", 1).single();
  if (error) return reply({ error: "Chưa đọc được phân công." }, 503);
  if (data.revision !== input.revision) return reply({ error: "Dữ liệu đã đổi. Hãy mở lại phân công." }, 409);
  const guide = Object.fromEntries(["lead", "assistant", "phone", "notes"].map((key) => [key, input[key].trim()]));
  const state = {
    ...data.state,
    guideAssignments: { ...data.state?.guideAssignments, [trip]: guide },
    assignments: { ...data.state?.assignments, [trip]: input.logistics.trim() },
  };
  const update = await database.from("nexa_workspace_state").update({ state, revision: input.revision + 1 })
    .eq("id", 1).eq("revision", input.revision).select("revision").maybeSingle();
  if (update.error) return reply({ error: "Chưa lưu được phân công." }, 503);
  if (!update.data) return reply({ error: "Dữ liệu đã đổi. Hãy mở lại phân công." }, 409);
  return reply({ revision: update.data.revision, guide, logistics: state.assignments[trip] });
}
