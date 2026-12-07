"use client";

import { createClient } from "@supabase/supabase-js";
import { useCallback, useMemo, useRef, useState } from "react";
import AccountManager from "../admin/accounts/account-manager";
import { accountModules, modules } from "./roles";

const emptyGuest = { name: "", phone: "", price: "" };
const normalizePhone = (value) => value.trim().replace(/[\s().-]/g, "");
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const phonePattern = /^\+?[0-9]{8,15}$/;

export default function StaffWorkspace({ url, publishableKey, demo }) {
  const client = useMemo(() => url && createClient(url, publishableKey, {
    auth: { persistSession: false, detectSessionInUrl: false },
  }), [url, publishableKey]);
  const [profile, setProfile] = useState(null);
  const [orders, setOrders] = useState([]);
  const [guests, setGuests] = useState([emptyGuest]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [manageAccounts, setManageAccounts] = useState(false);
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [activeModule, setActiveModule] = useState(null);
  const pendingOrder = useRef(null);
  const module = modules[activeModule];
  const canCreate = module?.canCreate;
  const getToken = useCallback(async () => {
    const { data } = await client.auth.getSession();
    return data.session?.access_token;
  }, [client]);

  async function openWorkspace(token) {
    setError("");
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: new URLSearchParams({ intent: "workspace" }),
      });
      if (!response.ok) throw new Error("Workspace access denied");
      setShowWorkspace(true);
    } catch {
      setError("Chưa mở được menu quản trị. Hãy thử lại.");
    }
  }

  async function refreshOrders(viewer, selectedModule) {
    const query = client.from("nexa_orders")
      .select("id, source, nexa_departures(tour, departure_date), nexa_bookings(price_vnd)")
      .order("created_at", { ascending: false })
      .limit(20);
    if (selectedModule === "customer_service" && viewer.role !== "owner") query.eq("created_by", viewer.id);
    const { data, error: failure } = await query;
    if (failure) throw failure;
    if (selectedModule === "operations") {
      data.sort((first, second) => (first.nexa_departures?.departure_date ?? "")
        .localeCompare(second.nexa_departures?.departure_date ?? ""));
    }
    setOrders(data);
  }

  async function openModule(nextModule) {
    if (busy || activeModule === nextModule || !profile.modules.includes(nextModule)) return;
    setActiveModule(nextModule);
    setOrders([]);
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await refreshOrders(profile, nextModule);
    } catch {
      setError("Chưa tải được đơn hàng của module này. Hãy thử đăng nhập lại.");
    } finally {
      setBusy(false);
    }
  }

  async function login(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const { data, error: failure } = await client.auth.signInWithPassword({
        email: fields.get("email").trim(),
        password: fields.get("password"),
      });
      if (failure) {
        setError("Đăng nhập thất bại. Kiểm tra email và mật khẩu rồi thử lại.");
        return;
      }
      form.reset();
      const { data: membership, error: membershipError } = await client.from("nexa_staff")
        .select("role, modules").eq("user_id", data.user.id).maybeSingle();
      const granted = membership ? accountModules(membership) : [];
      if (membershipError || !granted.length) {
        await client.auth.signOut({ scope: "local" });
        setError(membershipError ? "Không kiểm tra được quyền nhân viên. Hãy thử lại." : "Tài khoản chưa được cấp quyền nhân viên.");
        return;
      }
      const viewer = { id: data.user.id, email: data.user.email, role: membership.role, modules: granted };
      setProfile(viewer);
      setActiveModule(granted[0]);
      if (viewer.role === "owner") await openWorkspace(data.session.access_token);
      await refreshOrders(viewer, granted[0]);
    } catch {
      setError("Không tải được dữ liệu. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      if (profile.role === "owner") {
        const response = await fetch("/api/admin/session", {
          method: "POST", body: new URLSearchParams({ intent: "close-workspace" }),
        });
        if (!response.ok) throw new Error("Workspace logout failed");
      }
      const { error: failure } = await client.auth.signOut({ scope: "local" });
      if (failure) throw failure;
      setProfile(null);
      setOrders([]);
      setGuests([emptyGuest]);
      setNotice("");
      setManageAccounts(false);
      setShowWorkspace(false);
      setActiveModule(null);
      pendingOrder.current = null;
    } catch {
      setError("Chưa đăng xuất được. Hãy thử lại hoặc đóng tab.");
    } finally {
      setBusy(false);
    }
  }

  function updateGuest(index, field, value) {
    setGuests((previous) => previous.map((guest, position) =>
      position === index ? { ...guest, [field]: value } : guest));
  }

  async function createOrder(event) {
    event.preventDefault();
    if (busy || !canCreate) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const details = {
      p_tour: fields.get("tour").trim(),
      p_date: fields.get("date"),
      p_name: fields.get("name").trim(),
      p_phone: normalizePhone(fields.get("phone")),
      p_source: fields.get("source").trim(),
      p_guests: guests.map((guest, index) => ({
        name: guest.name.trim() || (index === 0 ? fields.get("name").trim() : ""),
        phone: normalizePhone(guest.phone) || (index === 0 && !guest.name.trim() ? normalizePhone(fields.get("phone")) : ""),
        price: Number(guest.price),
      })),
    };
    if (!details.p_tour || !details.p_name || !phonePattern.test(details.p_phone)
        || details.p_guests.some((guest) => !guest.name || (guest.phone && !phonePattern.test(guest.phone)))) {
      setError("Kiểm tra tên cung, tên khách và số điện thoại. Số điện thoại cần từ 8 đến 15 chữ số.");
      return;
    }
    const fingerprint = JSON.stringify(details);
    if (pendingOrder.current?.fingerprint !== fingerprint) {
      pendingOrder.current = { fingerprint, id: crypto.randomUUID() };
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data: id, error: failure } = await client.rpc("nexa_create_order", {
        p_order_id: pendingOrder.current.id,
        ...details,
      });
      if (failure) {
        setError(failure.code === "42501" ? "Tài khoản hiện không có quyền tạo đơn." : "Chưa xác nhận lưu được đơn. Hãy thử lại với cùng thông tin.");
        return;
      }
      pendingOrder.current = null;
      form.reset();
      setGuests([emptyGuest]);
      setNotice(`Đã lưu đơn ${id}.`);
      await refreshOrders(profile, activeModule);
    } catch {
      setError(pendingOrder.current ? "Chưa xác nhận lưu được đơn. Hãy thử lại với cùng thông tin." : "Đơn đã lưu. Chưa tải lại được danh sách.");
    } finally {
      setBusy(false);
    }
  }

  if (showWorkspace) {
    return (
      <main className="owner-workspace">
        <div className="owner-workspace-toolbar">
          <button type="button" onClick={() => setShowWorkspace(false)}>Đơn Supabase</button>
        </div>
        <iframe title="Workspace quản trị NEXA" src="/workspace.html?v=nexa-sidebar-logout" />
      </main>
    );
  }

  return (
    <main className={profile ? "staff" : "staff staff-login-page"}>
      {profile?.role === "owner" && manageAccounts ? (
        <AccountManager getToken={getToken} close={() => setManageAccounts(false)} />
      ) : <>
      <header className="staff-header">
        <div><span className="staff-brand">NEXA</span><h1>{module?.title ?? "Đăng nhập Nexa"}</h1></div>
        {profile && <div className="staff-actions">
          {profile.role === "owner" && <>
            <button type="button" onClick={async () => openWorkspace(await getToken())} disabled={busy}>Menu quản trị</button>
            <button type="button" onClick={() => setManageAccounts(true)} disabled={busy}>Quản lý tài khoản</button>
          </>}
          <button type="button" onClick={logout} disabled={busy}>Đăng xuất</button>
        </div>}
      </header>
      {demo && <p className="staff-identity">Bản thử local. Chỉ nhập dữ liệu giả.</p>}
      {profile && <>
        <p className="staff-identity">{profile.email}{profile.role === "owner" && " · Chủ/Admin"}</p>
        <nav className="staff-modules" aria-label="Module được cấp">
          {profile.modules.map((id) => (
            <button key={id} type="button" aria-pressed={activeModule === id} disabled={busy}
              onClick={() => openModule(id)}>{modules[id].name}</button>
          ))}
        </nav>
      </>}
      {error && <p className="staff-error" role="alert">{error}</p>}
      {notice && <p className="staff-notice" role="status">{notice}</p>}
      {!profile && (
        <form className="staff-card staff-login" onSubmit={login}>
          {!client && <p>Trang nhân viên đang chờ cấu hình Supabase.</p>}
          <fieldset disabled={busy || !client}>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="staff-primary">{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
          </fieldset>
        </form>
      )}
      {canCreate && (
        <form className="staff-card" onSubmit={createOrder}>
          <fieldset disabled={busy}>
            <legend>Tạo đơn</legend>
            <div className="staff-grid">
              <label>Người đại diện<input name="name" maxLength={120} required /></label>
              <label>Điện thoại đại diện<input name="phone" type="tel" maxLength={30} required /></label>
              <label>Cung / tour<input name="tour" maxLength={120} required /></label>
              <label>Ngày khởi hành<input name="date" type="date" required /></label>
              <label>Nguồn khách<input name="source" maxLength={120} /></label>
            </div>
            {guests.map((guest, index) => (
              <fieldset className="staff-guest" key={index}>
                <legend>Khách {index + 1}</legend>
                <div className="staff-grid">
                  <label>Họ tên<input value={guest.name} onChange={(event) => updateGuest(index, "name", event.target.value)} placeholder={index === 0 ? "Mặc định là người đại diện" : undefined} maxLength={120} required={index > 0} /></label>
                  <label>Điện thoại<input value={guest.phone} onChange={(event) => updateGuest(index, "phone", event.target.value)} type="tel" maxLength={30} /></label>
                  <label>Giá (VNĐ)<input value={guest.price} onChange={(event) => updateGuest(index, "price", event.target.value)} type="number" min="0" max="999999999999" step="1" required /></label>
                </div>
                {index > 0 && <button type="button" onClick={() => setGuests((previous) => previous.filter((_, position) => index !== position))}>Xóa khách {index + 1}</button>}
              </fieldset>
            ))}
            <div className="staff-actions">
              <button type="button" disabled={guests.length >= 100} onClick={() => setGuests((previous) => [...previous, emptyGuest])}>Thêm khách</button>
              <button className="staff-primary">{busy ? "Đang lưu…" : "Lưu đơn"}</button>
            </div>
          </fieldset>
        </form>
      )}
      {profile && (
        <section className="staff-card">
          <h2>{profile.role === "owner" && activeModule === "customer_service" ? "Đơn hàng toàn hệ thống" : module?.orders}</h2>
          {orders.length === 0 ? <p>Chưa có đơn hiển thị.</p> : (
            <ul className="staff-orders">
              {orders.map((order) => (
                <li key={order.id}>
                  <strong>{order.nexa_departures?.tour} · {order.nexa_departures?.departure_date}</strong>
                  <span>{order.nexa_bookings.length} khách · {currency.format(order.nexa_bookings.reduce((sum, guest) => sum + Number(guest.price_vnd), 0))}</span>
                  <small>{order.id}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      </>}
    </main>
  );
}
