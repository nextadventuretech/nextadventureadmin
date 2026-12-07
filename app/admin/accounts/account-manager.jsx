"use client";

import { useEffect, useState } from "react";
import { roles } from "../../staff/roles";

async function accountsRequest(options, getToken) {
  const token = getToken && await getToken();
  if (getToken && !token) throw new Error("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.");
  const response = await fetch("/api/admin/accounts", {
    cache: "no-store", ...options,
    ...(token && {
      credentials: "omit",
      headers: { ...options.headers, Authorization: `Bearer ${token}` },
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || (response.status === 401
      ? "Phiên quản trị đã hết hạn. Hãy đăng nhập lại."
      : "Chưa kết nối được danh sách tài khoản."));
  }
  return data;
}

export default function AccountManager({ getToken, close, embedded }) {
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    accountsRequest({ signal: controller.signal }, getToken).then(setAccounts).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [getToken]);

  async function create(event) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const account = await accountsRequest({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fields)),
      }, getToken);
      setAccounts((previous) => [account, ...(previous ?? [])]);
      form.reset();
      setNotice(`Đã tạo ${account.email} với vai trò ${roles[account.role].name}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={close ? undefined : embedded ? "staff staff-embedded" : "staff"}>
      {!embedded && <header className="staff-header">
        <div><span className="staff-brand">NEXA</span><h1>Quản lý tài khoản</h1></div>
        {close ? <button type="button" onClick={close}>Về quản trị đơn hàng</button>
          : <a href="/">Về trang quản trị</a>}
      </header>}
      {error && <p className="staff-error" role="alert">{error}</p>}
      {notice && <p className="staff-notice" role="status">{notice}</p>}
      <form className="staff-card" onSubmit={create}>
        <fieldset disabled={saving || accounts === null}>
          <legend>Tạo tài khoản</legend>
          <div className="staff-grid">
            <label>Email<input name="email" type="email" autoComplete="off" maxLength={254} required /></label>
            <label>Mật khẩu<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
            <label>Vai trò
              <select name="role" defaultValue="customer_service">
                {Object.entries(roles).map(([id, role]) => <option key={id} value={id}>{role.name}</option>)}
              </select>
            </label>
          </div>
          <p>Mật khẩu tối thiểu 12 ký tự. Người dùng đăng nhập tại <a href="/staff">cổng nhân viên</a>.</p>
          <button className="staff-primary">{saving ? "Đang tạo…" : "Tạo tài khoản"}</button>
        </fieldset>
      </form>
      <section className="staff-card">
        <h2>Tài khoản đã cấp quyền</h2>
        {accounts?.length ? (
          <ul className="staff-orders">
            {accounts.map((account) => (
              <li key={account.user_id}>
                <strong>{account.email}</strong>
                <span>{roles[account.role].name} · {account.active ? "Đang hoạt động" : "Đã vô hiệu hóa"}</span>
              </li>
            ))}
          </ul>
        ) : <p>{accounts ? "Chưa có tài khoản." : error ? "Danh sách chưa tải được." : "Đang tải…"}</p>}
      </section>
    </section>
  );
}
