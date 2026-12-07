import { createClient } from "@supabase/supabase-js";
import { adminCookie, adminCredentials, validAdminSession } from "../../../admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "../../../owner-workspace";
import { reply } from "../../../guest-links-db";

export async function POST(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || origin.host !== request.headers.get("host")
    || request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const admin = validAdminSession(request.cookies.get(adminCookie)?.value, adminCredentials());
  if (!admin && !(await canOpenOwnerWorkspace(request.cookies.get(ownerWorkspaceCookie)?.value))) {
    return reply({ error: "Chỉ Chủ/Admin được xác nhận bảng giá." }, 403);
  }

  const row = await request.json().catch(() => null);
  const { tour, effective_from, base, one, round, extra = {} } = row ?? {};
  const validAmount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 999999999999;
  if (typeof tour !== "string" || tour !== tour.trim() || !tour || tour.length > 120
    || typeof effective_from !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(effective_from)
    || ![base, one, round].every(validAmount) || !extra || typeof extra !== "object" || Array.isArray(extra)
    || Object.keys(extra).length > 30
    || Object.entries(extra).some(([id, value]) => !id.startsWith("custom:")
      || !id.slice(7).trim() || id.length > 87 || !validAmount(value))) {
    return reply({ error: "Kiểm tra tên cung, ngày áp dụng và giá dịch vụ." }, 400);
  }

  const url = URL.parse(process.env.NEXA_SUPABASE_URL ?? "");
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  if (url?.protocol !== "https:" || !key) return reply({ error: "Chưa cấu hình Supabase." }, 503);
  const client = createClient(url.origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.from("nexa_tour_prices")
    .upsert({ tour, effective_from, base, one, round, extra }, { onConflict: "tour,effective_from" });
  return error ? reply({ error: "Chưa xác nhận được bảng giá trên Supabase. Hãy thử lại." }, 503) : reply({ confirmed: true });
}
