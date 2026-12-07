import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminCookie, adminCredentials, validAdminSession } from "../../admin-session";
import "../../staff/staff.css";

export const metadata = { title: "Quản trị | NEXA" };

export default async function AdminLogin({ searchParams }) {
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);
  const credentials = adminCredentials();
  if (validAdminSession(cookieStore.get(adminCookie)?.value, credentials)) redirect("/");

  return (
    <main className="staff staff-login-page">
      <header className="staff-header">
        <div><span className="staff-brand">NEXA</span><h1>Đăng nhập quản trị</h1></div>
      </header>
      {params.error === "credentials" && (
        <p className="staff-error" role="alert">Tên đăng nhập hoặc mật khẩu không đúng.</p>
      )}
      <form className="staff-card staff-login" action="/api/admin/session" method="post">
        {!credentials && <p>Trang quản trị đang chờ cấu hình tài khoản.</p>}
        <fieldset disabled={!credentials}>
          <label>Tên đăng nhập<input name="username" autoComplete="username" required /></label>
          <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="staff-primary">Đăng nhập</button>
        </fieldset>
      </form>
    </main>
  );
}
