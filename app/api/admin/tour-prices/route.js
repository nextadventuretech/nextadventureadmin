import { createClient } from "@supabase/supabase-js";
import { adminCookie, adminCredentials, validAdminSession } from "../../../admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "../../../owner-workspace";
import { permitsWorkspaceModule } from "../../../scoped-workspace";
import { reply } from "../../../guest-links-db";

async function ownerPricingClient(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (request.method !== "GET" && (!origin || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site")) {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const admin = validAdminSession(request.cookies.get(adminCookie)?.value, adminCredentials());
  const token = request.cookies.get(ownerWorkspaceCookie)?.value;
  if (!admin && !(await canOpenOwnerWorkspace(token)) && !(await permitsWorkspaceModule(token, "operations"))) {
    return reply({ error: "Bạn chưa được cấp quyền quản lý bảng giá." }, 403);
  }
  const url = URL.parse(process.env.NEXA_SUPABASE_URL ?? "");
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (url?.protocol !== "https:" || !key) return reply({ error: "Chưa cấu hình Supabase." }, 503);
  return createClient(url.origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const validTour = (tour) => typeof tour === "string" && tour === tour.trim() && tour.length > 0 && tour.length <= 120;

export async function PATCH(request) {
  const client = await ownerPricingClient(request);
  if (client instanceof Response) return client;
  const { tour, name } = await request.json().catch(() => null) ?? {};
  if (!validTour(tour) || !validTour(name) || tour === name) return reply({ error: "Kiểm tra tên cung." }, 400);
  const { error } = await client.rpc("nexa_rename_tour", { p_old: tour, p_new: name });
  if (error?.code === "23505") return reply({ error: "Tên cung đã tồn tại." }, 409);
  if (error?.code === "P0002") return reply({ error: "Không tìm thấy cung. Hãy tải lại trang." }, 404);
  return error ? reply({ error: "Chưa đổi được tên cung. Hãy thử lại." }, 503) : reply({ name });
}

export async function GET(request) {
  const client = await ownerPricingClient(request);
  if (client instanceof Response) return client;
  const tour = request.nextUrl.searchParams.get("tour");
  if (!validTour(tour)) return reply({ error: "Kiểm tra tên cung." }, 400);
  const { data, error } = await client.from("nexa_retired_tour_services").select("service").eq("tour", tour);
  return error ? reply({ error: "Chưa tải được trạng thái gói." }, 503) : reply(data.map((row) => row.service));
}

export async function DELETE(request) {
  const client = await ownerPricingClient(request);
  if (client instanceof Response) return client;
  const { tour, service } = await request.json().catch(() => null) ?? {};
  if (!validTour(tour) || typeof service !== "string" || (!["base", "one", "round"].includes(service)
    && !(service.startsWith("custom:") && service.slice(7).trim() && service.length <= 87))) {
    return reply({ error: "Kiểm tra tên cung và gói dịch vụ." }, 400);
  }
  const { error } = await client.rpc("nexa_retire_tour_service", { p_tour: tour, p_service: service });
  return error ? reply({ error: "Chưa xóa được gói dịch vụ." }, 503) : reply({ retired: true });
}

export async function POST(request) {
  const client = await ownerPricingClient(request);
  if (client instanceof Response) return client;
  const row = await request.json().catch(() => null);
  const { tour, effective_from, base, one, round, extra = {} } = row ?? {};
  const validAmount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 999999999999;
  if (!validTour(tour)
    || typeof effective_from !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(effective_from)
    || ![base, one, round].every(validAmount) || !extra || typeof extra !== "object" || Array.isArray(extra)
    || Object.keys(extra).length > 30
    || Object.entries(extra).some(([id, value]) => !id.startsWith("custom:")
      || !id.slice(7).trim() || id.length > 87 || !validAmount(value))) {
    return reply({ error: "Kiểm tra tên cung, ngày áp dụng và giá dịch vụ." }, 400);
  }

  if (row.changed !== undefined && (!Array.isArray(row.changed) ||
    row.changed.some((field) => !["base", "one", "round"].includes(field) &&
      (typeof field !== "string" || !field.startsWith("custom:") || !field.slice(7).trim() || field.length > 87)))) {
    return reply({ error: "Danh sách giá thay đổi không hợp lệ." }, 400);
  }

  const proposed = { base, one, round, extra };
  for (let attempt = 0; attempt < 4; attempt++) {
    const query = () => client.from("nexa_tour_prices");
    const { data: current, error: readError } = await query().select("base,one,round,extra")
      .eq("tour", tour).eq("effective_from", effective_from).maybeSingle();
    if (readError) break;
    if (!current) {
      const { data, error } = await query().insert({ tour, effective_from, ...proposed }).select("base,one,round,extra").single();
      if (!error) return reply({ confirmed: true, price: data });
      if (error.code === "23505") continue;
      break;
    }
    const price = row.changed === undefined ? proposed : { ...current, extra: { ...current.extra } };
    for (const field of row.changed ?? []) {
      if (!field.startsWith("custom:")) price[field] = proposed[field];
      else if (Object.hasOwn(extra, field)) price.extra[field] = extra[field];
      else delete price.extra[field];
    }
    if (Object.keys(price.extra).length > 30) return reply({ error: "Bảng giá chỉ hỗ trợ tối đa 30 gói bổ sung." }, 400);
    const { data, error } = await query().update(price).eq("tour", tour).eq("effective_from", effective_from)
      .eq("base", current.base).eq("one", current.one).eq("round", current.round)
      .eq("extra", JSON.stringify(current.extra)).select("base,one,round,extra").maybeSingle();
    if (error) break;
    if (data) return reply({ confirmed: true, price: data });
  }
  return reply({ error: "Bảng giá chưa lưu được. Hãy thử lại." }, 503);
}
