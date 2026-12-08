import { createClient } from "@supabase/supabase-js";
import { adminCookie, adminCredentials, validAdminSession } from "../../../admin-session";
import { canOpenOwnerWorkspace, ownerWorkspaceCookie } from "../../../owner-workspace";
import { moduleIds } from "../../../staff/roles";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const userIdPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function validModules(value) {
  return Array.isArray(value) && value.length <= moduleIds.length
    && value.every((id) => moduleIds.includes(id)) && new Set(value).size === value.length;
}

function sameOrigin(request) {
  const origin = URL.parse(request.headers.get("origin") ?? "");
  return origin && ["http:", "https:"].includes(origin.protocol)
    && origin.host === request.headers.get("host")
    && request.headers.get("sec-fetch-site") !== "cross-site";
}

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
  const ownerWorkspace = !token && await canOpenOwnerWorkspace(request.cookies.get(ownerWorkspaceCookie)?.value);
  if (!admin && !token && !ownerWorkspace) return { error: reply({ error: "Cần đăng nhập quản trị." }, 401) };
  const client = serviceClient();
  if (!client) return { error: reply({ error: "Chưa cấu hình quản lý tài khoản Supabase." }, 503) };
  if (!admin && !ownerWorkspace) {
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
  const { data, error } = await access.client.rpc("nexa_list_staff_module_accounts");
  if (error) return reply({ error: "Chưa tải được danh sách tài khoản." }, 503);
  return reply(await Promise.all(data.map(async (account) => {
    const { data: auth } = await access.client.auth.admin.getUserById(account.user_id);
    return { ...account, name: auth?.user?.user_metadata?.full_name ?? null };
  })));
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  }
  const access = await authorizedClient(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const password = input?.password;
  const modules = input?.modules;
  const owner = input?.owner === true;
  if (!name || name.length > 120) return reply({ error: "Nhập tên tài khoản (tối đa 120 ký tự)." }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
      || typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72
      || !validModules(modules) || (!owner && !modules.length)) {
    return reply({ error: "Kiểm tra email, mật khẩu từ 12 ký tự (tối đa 72 byte) và chọn ít nhất một module cho nhân viên." }, 400);
  }

  const { client } = access;
  const created = await client.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: name },
  });
  if (created.error || !created.data.user) {
    const duplicate = ["email_exists", "user_already_exists"].includes(created.error?.code);
    if (duplicate) return reply({ error: "Email này đã tồn tại." }, 409);
    if (created.error?.code === "weak_password") return reply({ error: "Mật khẩu chưa đáp ứng yêu cầu bảo mật của dự án." }, 400);
    return reply({ error: "Dịch vụ xác thực chưa tạo được tài khoản." }, 503);
  }

  const role = owner ? "owner" : modules[0];
  const account = { user_id: created.data.user.id, role, active: true, modules: owner ? null : modules };
  const membership = await client.from("nexa_staff").insert(account);
  if (membership.error) {
    // Resolve an ambiguous write before deleting an account that may have been activated.
    const lookup = await client.from("nexa_staff").select("role, active, modules").eq("user_id", account.user_id).maybeSingle();
    if (!lookup.error && lookup.data?.role === role && lookup.data.active
        && JSON.stringify(lookup.data.modules) === JSON.stringify(account.modules)) return reply({ ...account, email, name }, 201);
    if (!lookup.error && !lookup.data) {
      const cleanup = await client.auth.admin.deleteUser(account.user_id);
      if (!cleanup.error) return reply({ error: "Chưa lưu được quyền. Bạn có thể thử tạo lại." }, 503);
    }
    return reply({ error: "Chưa xác nhận được quyền tài khoản. Kiểm tra danh sách và Supabase trước khi thử lại." }, 503);
  }
  return reply({ ...account, email, name }, 201);
}

export async function PATCH(request) {
  if (!sameOrigin(request)) return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const access = await authorizedClient(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  if (typeof input?.userId === "string" && userIdPattern.test(input.userId)
      && Object.hasOwn(input, "name") && !Object.hasOwn(input, "modules")) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name || name.length > 120) return reply({ error: "Nhập tên tài khoản (tối đa 120 ký tự)." }, 400);
    const membership = await access.client.from("nexa_staff").select("user_id")
      .eq("user_id", input.userId).maybeSingle();
    if (membership.error) return reply({ error: "Chưa kiểm tra được tài khoản." }, 503);
    if (!membership.data) return reply({ error: "Tài khoản không tồn tại." }, 404);
    const { error } = await access.client.auth.admin.updateUserById(input.userId, {
      user_metadata: { full_name: name },
    });
    if (error) return reply({ error: "Chưa lưu được tên tài khoản." }, 503);
    return reply({ user_id: input.userId, name });
  }
  if (typeof input?.userId !== "string"
      || !userIdPattern.test(input.userId)
      || !validModules(input.modules)) {
    return reply({ error: "Kiểm tra tài khoản và các module đã chọn." }, 400);
  }
  const { data, error } = await access.client.from("nexa_staff").update({ modules: input.modules })
    .eq("user_id", input.userId).neq("role", "owner").select("user_id, modules").maybeSingle();
  if (error) return reply({ error: "Chưa lưu được quyền module." }, 503);
  if (!data) return reply({ error: "Tài khoản không tồn tại hoặc là Chủ/Admin." }, 404);
  return reply(data);
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return reply({ error: "Yêu cầu không hợp lệ." }, 403);
  const access = await authorizedClient(request);
  if (access.error) return access.error;
  const input = await request.json().catch(() => null);
  if (typeof input?.userId !== "string" || !userIdPattern.test(input.userId)) {
    return reply({ error: "Tài khoản không hợp lệ." }, 400);
  }

  const { client } = access;
  const account = await client.from("nexa_staff").select("role")
    .eq("user_id", input.userId).maybeSingle();
  if (account.error) return reply({ error: "Chưa kiểm tra được tài khoản." }, 503);
  if (!account.data) return reply({ user_id: input.userId });
  if (account.data.role === "owner") {
    return reply({ error: "Không thể xóa tài khoản Chủ/Admin tại đây." }, 403);
  }
  const deletion = await client.auth.admin.deleteUser(input.userId);
  if (deletion.error && deletion.error.code !== "user_not_found") {
    return reply({ error: "Chưa xóa được tài khoản. Hãy thử lại." }, 503);
  }
  return reply({ user_id: input.userId });
}
