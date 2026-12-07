import { createClient } from "@supabase/supabase-js";
import { adminCookie, adminCredentials, validAdminSession } from "../../../admin-session";
import { roles } from "../../../staff/roles";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
const reply = (data, status = 200) => Response.json(data, { status, headers });

function serviceClient() {
  const endpoint = URL.parse(process.env.NEXA_SUPABASE_URL ?? "");
  const key = process.env.NEXA_SUPABASE_SERVICE_KEY;
  const local = process.env.NODE_ENV === "development"
    && endpoint?.protocol === "http:" && endpoint.hostname === "127.0.0.1";
  if ((endpoint?.protocol !== "https:" && !local)
      || !(key?.startsWith("sb_secret_") || key?.startsWith("eyJ"))) return null;
  return createClient(endpoint.origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function authorizedClient(request) {
  const admin = validAdminSession(request.cookies.get(adminCookie)?.value, adminCredentials());
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!admin && !token) return { error: reply({ error: "Cần đăng nhập quản trị." }, 401) };
  const client = serviceClient();
  if (!client) return { error: reply({ error: "Chưa cấu hình quản lý tài khoản Supabase." }, 503) };
  if (!admin) {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return { error: reply({ error: "Phiên đăng nhập không hợp lệ." }, 401) };
    const membership = await client.from("nexa_staff").select("role")
      .eq("user_id", data.user.id).eq("active", true).maybeSingle();
    if (membership.error) return { error: reply({ error: "Chưa kiểm tra được quyền quản trị." }, 503) };
    if (membership.data?.role !== "owner") {
      return { error: reply({ error: "Chỉ Chủ/Admin được quản lý tài khoản." }, 403) };
    }
  }
  return { client };
}

export async function GET(request) {
  const access = await authorizedClient(request);
  if (access.error) return access.error;
  const { data, error } = await access.client.rpc("nexa_list_staff_accounts");
  return error ? reply({ error: "Chưa tải được danh sách tài khoản." }, 503) : reply(data);
}

export async function POST(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  if (!origin || !["http:", "https:"].includes(origin.protocol)
      || origin.host !== request.headers.get("host")
      || request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const access = await authorizedClient(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = input?.password;
  const role = input?.role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
      || typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72
      || typeof role !== "string" || !Object.hasOwn(roles, role)) {
    return reply({ error: "Kiểm tra email, mật khẩu từ 12 ký tự (tối đa 72 byte) và vai trò." }, 400);
  }

  const { client } = access;
  const created = await client.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) {
    const duplicate = ["email_exists", "user_already_exists"].includes(created.error?.code);
    if (duplicate) return reply({ error: "Email này đã tồn tại." }, 409);
    if (created.error?.code === "weak_password") return reply({ error: "Mật khẩu chưa đáp ứng yêu cầu bảo mật của dự án." }, 400);
    return reply({ error: "Dịch vụ xác thực chưa tạo được tài khoản." }, 503);
  }

  const account = { user_id: created.data.user.id, role, active: true };
  const membership = await client.from("nexa_staff").insert(account);
  if (membership.error) {
    // Resolve an ambiguous write before deleting an account that may have been activated.
    const lookup = await client.from("nexa_staff").select("role, active").eq("user_id", account.user_id).maybeSingle();
    if (!lookup.error && lookup.data?.role === role && lookup.data.active) return reply({ ...account, email }, 201);
    if (!lookup.error && !lookup.data) {
      const cleanup = await client.auth.admin.deleteUser(account.user_id);
      if (!cleanup.error) return reply({ error: "Chưa lưu được quyền. Bạn có thể thử tạo lại." }, 503);
    }
    return reply({ error: "Chưa xác nhận được quyền tài khoản. Kiểm tra danh sách và Supabase trước khi thử lại." }, 503);
  }
  return reply({ ...account, email }, 201);
}
