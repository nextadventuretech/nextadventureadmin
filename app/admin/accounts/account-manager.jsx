"use client";

import { useEffect, useState } from "react";
import { accountModules, moduleIds, modules } from "../../staff/roles";

function ModuleChoices({ selected }) {
  return (
    <div className="staff-module-choices">
      {moduleIds.map((id) => (
        <label key={id}><input type="checkbox" name="modules" value={id}
          defaultChecked={selected.includes(id)} />{modules[id].name}</label>
      ))}
    </div>
  );
}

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
        body: JSON.stringify({
          name: fields.get("name"), email: fields.get("email"), password: fields.get("password"),
          owner: fields.has("owner"), modules: fields.getAll("modules"),
        }),
      }, getToken);
      setAccounts((previous) => [account, ...(previous ?? [])]);
      form.reset();
      setNotice(`Đã tạo tài khoản ${account.email}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function updateModules(event, account) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await accountsRequest({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.user_id, modules: fields.getAll("modules") }),
      }, getToken);
      setAccounts((previous) => previous.map((item) => item.user_id === updated.user_id ? { ...item, ...updated } : item));
      setNotice(`Đã lưu module của ${account.email}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount(account) {
    if (saving || !window.confirm(`Xóa tài khoản ${account.email}? Các đơn hàng đã tạo vẫn được giữ lại.`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await accountsRequest({
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.user_id }),
      }, getToken);
      setAccounts((previous) => previous.filter((item) => item.user_id !== account.user_id));
      setNotice(`Đã xóa tài khoản ${account.email}.`);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function renameAccount(event, account) {
    event.preventDefault();
    if (saving) return;
    const name = new FormData(event.currentTarget).get("name");
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await accountsRequest({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.user_id, name }),
      }, getToken);
      setAccounts((previous) => previous.map((item) => item.user_id === updated.user_id ? { ...item, ...updated } : item));
      setNotice(`Đã lưu tên tài khoản ${account.email}.`);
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
          : <a href="/admin">Về trang quản trị</a>}
      </header>}
      {error && <p className="staff-error" role="alert">{error}</p>}
      {notice && <p className="staff-notice" role="status">{notice}</p>}
      <form className="staff-card" onSubmit={create}>
        <fieldset disabled={saving || accounts === null}>
          <legend>Tạo tài khoản</legend>
          <div className="staff-grid">
            <label>Tên tài khoản<input name="name" autoComplete="off" maxLength={120} required /></label>
            <label>Email<input name="email" type="email" autoComplete="off" maxLength={254} required /></label>
            <label>Mật khẩu<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></label>
          </div>
          <fieldset className="staff-module-fieldset">
            <legend>Module được cấp</legend>
            <ModuleChoices selected={["customer_service"]} />
          </fieldset>
          <div className="staff-module-choices"><label><input type="checkbox" name="owner" />Chủ/Admin · toàn quyền</label></div>
          <p>Mật khẩu tối thiểu 12 ký tự. Đăng nhập tại <a href="/admin">/admin</a>.</p>
          <button className="staff-primary">Tạo tài khoản</button>
        </fieldset>
      </form>
      <section className="staff-card">
        <h2>Tài khoản đã cấp quyền</h2>
        {accounts?.length ? (
          <ul className="staff-orders">
            {accounts.map((account) => (
              <li key={account.user_id}>
                <strong>{account.name || "Chưa đặt tên"}</strong>
                <small>{account.email}</small>
                <span>{account.active ? "Đang hoạt động" : "Đã vô hiệu hóa"}{account.role === "owner" && " · Chủ/Admin"}</span>
                <form onSubmit={(event) => renameAccount(event, account)}>
                  <fieldset disabled={saving}>
                    <label>Tên tài khoản<input key={account.name} name="name" defaultValue={account.name ?? ""}
                      maxLength={120} required /></label>
                    <button type="submit">Lưu tên</button>
                  </fieldset>
                </form>
                {account.role !== "owner" && (
                  <form onSubmit={(event) => updateModules(event, account)}>
                    <fieldset disabled={saving}>
                      <legend>Module được cấp</legend>
                      <ModuleChoices selected={accountModules(account)} />
                      <button type="submit">Lưu quyền</button>
                      <button type="button" onClick={() => deleteAccount(account)}>Xóa tài khoản</button>
                    </fieldset>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : <p>{accounts ? "Chưa có tài khoản." : error ? "Danh sách chưa tải được." : "Đang tải…"}</p>}
      </section>
    </section>
  );
}
