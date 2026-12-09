"use client";

import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AccountManager from "../admin/accounts/account-manager";
import { modules } from "./roles";
import OrderChanges from "./order-changes";

const emptyGuest = { name: "", phone: "", service: "one" };
const tourServices = [["base", "Chân núi"], ["one", "Một chiều"], ["round", "Hai chiều"]];
const normalizePhone = (value) => value.trim().replace(/[\s().-]/g, "");
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const priceFormatter = new Intl.NumberFormat("vi-VN", { useGrouping: true });
const phonePattern = /^\+?[0-9]{8,15}$/;
const sessionStorageKey = "nexa-auth-session";
const orderListColumns = "id, legacy_code, created_by, guest_count, total_vnd, source, nexa_departures(tour, departure_date), nexa_bookings(price_vnd,status)";

function ownerSession(intent, token, scope) {
  return fetch("/api/admin/session", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: new URLSearchParams({ intent, ...(scope && { scope }) }),
  });
}

const sidebarIcons = {
  customer_service: "M3 4h2l2.5 11h11l2-8H6 M9 20h.01 M17 20h.01",
  operations: "M3 17V7h12v10H3 M15 10h4l2 3v4h-6 M7 19h.01 M17 19h.01",
  accounting: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9 M12 6v2m0 8v2",
  settings: "M4 7h16 M4 12h16 M4 17h16 M8 5v4 M16 10v4 M10 15v4",
  collapse: "M7 4v16 M19 12H9m4-4-4 4 4 4",
  expand: "M7 4v16 M9 12h10m-4-4 4 4-4 4",
  logout: "M10 5H5v14h5 M9 12h12m-4-4 4 4-4 4",
};

function SidebarIcon({ name }) {
  return (
    <svg className="staff-sidebar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={sidebarIcons[name]} />
    </svg>
  );
}

export default function StaffWorkspace({ url, publishableKey, demo }) {
  const client = useMemo(() => url && createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: sessionStorageKey },
  }), [url, publishableKey]);
  const [profile, setProfile] = useState(null);
  const [ownerWorkspaceOpen, setOwnerWorkspaceOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [orderEdit, setOrderEdit] = useState(null);
  const [orderActions, setOrderActions] = useState(null);
  const [orderChanges, setOrderChanges] = useState(null);
  const [detailContacts, setDetailContacts] = useState(null);
  const pendingPayment = useRef(null);
  const [guests, setGuests] = useState([emptyGuest]);
  const [tourPrices, setTourPrices] = useState([]);
  const [catalog, setCatalog] = useState({ labels: {}, sources: [] });
  const [finance, setFinance] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const [guestProgress, setGuestProgress] = useState(null);
  const [retiredServices, setRetiredServices] = useState([]);
  const [tour, setTour] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoringSession, setRestoringSession] = useState(Boolean(client));
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selection, setSelection] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const pendingOrder = useRef(null);
  const ownerActive = useRef(false);
  const workspaceScope = useRef(null);
  const ownerFrame = useRef(null);
  const recoveringFrame = useRef(false);
  const refreshedOwnerToken = useRef(null);
  const ownerRefresh = useRef(null);
  const activeModule = selection?.moduleId;
  const activePage = selection?.page;
  const module = modules[activeModule];
  const confirmedPrice = departureDate && tourPrices.find(
    (entry) => entry.tour === tour && entry.effective_from <= departureDate,
  );
  const extraServices = departureDate ? Object.keys(confirmedPrice?.extra ?? {})
    : [...new Set(tourPrices.filter((entry) => entry.tour === tour).flatMap((entry) => Object.keys(entry.extra ?? {})))];
  const retiredForTour = new Set(retiredServices.filter((entry) => entry.tour === tour).map((entry) => entry.service));
  const availableServices = [...tourServices, ...extraServices.map((id) => [id, id.slice(7)])]
    .filter(([id]) => !retiredForTour.has(id))
    .map(([id, label]) => [id, catalog.labels[tour]?.[id] ?? label]);
  const serviceAmount = (id) => {
    if (retiredForTour.has(id)) return undefined;
    return id.startsWith("custom:") ? confirmedPrice?.extra?.[id] : confirmedPrice?.[id];
  };
  const allGuestsPriced = Boolean(confirmedPrice) && guests.every((guest) => serviceAmount(guest.service) != null);
  const getToken = useCallback(async () => {
    const { data } = await client.auth.getSession();
    return data.session?.access_token;
  }, [client]);

  async function sharedData(section, options = {}) {
    const token = await getToken();
    const response = await fetch("/api/staff/shared-data?section=" + section, {
      ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` }, cache: "no-store",
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error(data?.error ?? "Chưa tải được dữ liệu chung.");
    }
    return response.json();
  }

  async function refreshOrders(selectedModule) {
    const data = await readCatalog(() => {
      const query = client.from("nexa_orders")
        .select(orderListColumns)
        .order("created_at", { ascending: false }).order("id");
      return query;
    });
    if (selectedModule === "operations") {
      data.sort((first, second) => (first.nexa_departures?.departure_date ?? "")
        .localeCompare(second.nexa_departures?.departure_date ?? ""));
    }
    setOrders(data);
    if (selectedModule === "accounting") {
      setFinance(null);
      setFinance(await sharedData("finance"));
    }
  }

  async function refreshEditedOrder(orderId) {
    const { data, error: failure } = await client.from("nexa_orders").select(orderListColumns).eq("id", orderId).maybeSingle();
    if (failure || !data) {
      setError("Đã lưu đơn. Chưa tải lại được thông tin trong danh sách.");
      return;
    }
    setOrders((current) => current.map((order) => order.id === orderId ? data : order));
  }

  async function navigate(moduleId, page) {
    if (busy || (activeModule === moduleId && activePage === page && !error)) return;
    setSelection({ moduleId, page });
    setError("");
    setNotice("");
    setOrderEdit(null);
    setOrderActions(null);
    setOrderChanges(null);
    if (page === "workspace") {
      setBusy(true);
      try {
        await startModuleWorkspace(moduleId);
      } catch (failure) {
        setError(failure.message);
        setSelection(null);
      } finally {
        setBusy(false);
      }
      return;
    }
    setAssignment(null);
    setGuestProgress(null);
    if (page !== "orders" && page !== "create") return;
    if (page === "orders") setOrders([]);
    setBusy(true);
    try {
      if (page === "create") await refreshTourPrices();
      else await refreshOrders(moduleId);
    } catch {
      setError(page === "create" ? "Chưa tải được bảng giá. Hãy mở lại Tạo đơn."
        : "Chưa tải được đơn hàng của module này. Hãy thử đăng nhập lại.");
    } finally {
      setBusy(false);
    }
  }

  async function startModuleWorkspace(scope, token) {
    const response = await ownerSession("workspace", token ?? await getToken(), scope);
    if (!response.ok) throw new Error("Chưa mở được module được cấp.");
    workspaceScope.current = scope;
    ownerActive.current = true;
    refreshedOwnerToken.current = null;
  }

  async function openOrderActions(id) {
    const { data, error: failure } = await client.rpc("nexa_read_order_actions", { p_order_id: id });
    if (failure || !data) setError("Chưa mở được thao tác của đơn.");
    else setOrderActions({ ...data, id });
  }

  async function openOrderChanges(id) {
    setError("");
    try {
      const [change, contacts] = await Promise.all([
        client.rpc("nexa_order_changes", { p_order: id }),
        activeModule === "customer_service" ? client.rpc("nexa_order_detail_contacts", { p_order: id }) : null,
        activeModule === "customer_service" ? refreshTourPrices() : null,
      ]);
      if (change.error || !change.data) throw new Error();
      setDetailContacts(contacts?.data ? { id, ...contacts.data } : null);
      setOrderChanges(change.data);
    } catch {
      setError("Chưa tải được chi tiết và lịch sử đơn.");
    }
  }

  async function saveOrderDetail(contact, itinerary, paid) {
    const { data, error: failure } = await client.rpc(paid ? "nexa_save_order_detail_with_payments" : "nexa_save_order_detail", {
      p_order: orderChanges.id, p_version: orderChanges.version, p_contact: contact, p_itinerary: itinerary,
      ...(paid && { p_paid: paid }),
    });
    if (failure) throw new Error(failure.code === "40001" ? "Đơn vừa thay đổi. Hãy mở lại chi tiết."
      : "Chưa lưu được. Kiểm tra thông tin khách, bảng giá hoặc khoản đã thu.");
    setNotice("Đã lưu thay đổi trên Supabase.");
    const [{ data: contacts }] = await Promise.all([
      client.rpc("nexa_order_detail_contacts", { p_order: data.id }),
      refreshEditedOrder(data.id),
    ]);
    setDetailContacts(contacts ? { id: data.id, ...contacts } : null);
    setOrderChanges(data);
  }

  async function saveOrderChange(action, fields) {
    const { data, error: failure } = await client.rpc("nexa_save_order_change", {
      p_order: orderChanges.id, p_version: orderChanges.version, p_action: action, p_input: fields,
    });
    if (failure) throw new Error(failure.code === "42501" ? "Bạn chưa được cấp quyền cho thao tác này."
      : failure.code === "40001" ? "Đơn vừa thay đổi. Hãy mở lại chi tiết."
      : "Chưa lưu được. Kiểm tra bảng giá, khoản đã thu hoặc hồ sơ cần đối soát.");
    setOrderChanges(data);
    await refreshOrders(activeModule).catch(() => setError("Đã lưu đơn. Chưa tải lại được danh sách."));
  }

  async function runOrderAction(event, action) {
    event.preventDefault();
    if (busy || !orderActions) return;
    const { id, version, legacy } = orderActions;
    setError("");
    setNotice("");
    if (action === "cancel" && !window.confirm("Hủy đơn này? Lịch sử đơn vẫn được lưu.")) return;
    const fields = new FormData(event.currentTarget);
    const booking = fields.get("booking");
    const amount = Number(String(fields.get("amount") ?? "").replaceAll(".", ""));
    if (action === "payment" && (!booking || !Number.isSafeInteger(amount) || amount < 1
      || !/^\d+(?:\.\d{3})*$/.test(String(fields.get("amount"))))) {
      setError("Chọn khách và nhập số tiền đã thực nhận.");
      return;
    }
    const previous = pendingPayment.current;
    if (action === "payment" && previous && (previous.booking !== booking || previous.amount !== amount)) {
      setError("Giao dịch trước chưa được xác nhận. Hãy thử lại với cùng khách và số tiền.");
      return;
    }
    const receipt = previous?.receipt ?? crypto.randomUUID();
    if (action === "payment") pendingPayment.current = { booking, amount, receipt };
    setBusy(true);
    try {
      const { error: failure } = action === "cancel"
        ? await client.rpc("nexa_cancel_unpaid_order", { p_order_id: id, p_version: version })
        : legacy
          ? await client.rpc("nexa_record_legacy_booking_payment", { p_order: id, p_booking: booking, p_receipt: receipt, p_amount: amount })
          : await client.rpc("nexa_record_booking_payment", { p_booking: booking, p_receipt: receipt, p_amount: amount, p_note: "" });
      if (failure) {
        if (action === "payment" && ["P0010", "42501", "22023"].includes(failure.code)) pendingPayment.current = null;
        setError(failure.code === "P0010" ? "Đơn cần đối soát hoặc số tiền vượt công nợ."
          : failure.code === "40001" ? "Đơn đã thay đổi. Hãy mở lại thao tác."
          : "Chưa xác nhận được thao tác trên Supabase.");
        return;
      }
      if (action === "payment") pendingPayment.current = null;
      setOrderActions(null);
      setNotice(action === "payment" ? "Đã ghi nhận thu tiền." : "Đã hủy đơn.");
      await refreshOrders(activeModule);
    } catch {
      setError("Chưa xác nhận được kết quả. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function showGuestProgress(id) {
    setError("");
    try {
      const progress = await sharedData("guest-progress&order=" + encodeURIComponent(id));
      setGuestProgress({ id, ...progress });
    } catch (failure) {
      setError(failure.message);
    }
  }

  async function openAssignment(tour, date) {
    setError("");
    setNotice("");
    try {
      const data = await sharedData("operations");
      const trip = tour + " / " + date;
      setAssignment({ tour, date, revision: data.revision, guide: data.guides[trip] ?? {}, logistics: data.logistics[trip] ?? "" });
    } catch (failure) {
      setError(failure.message);
    }
  }

  async function saveAssignment(event) {
    event.preventDefault();
    if (busy || !assignment) return;
    const { tour, date, revision } = assignment;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sharedData("operations", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tour, date, revision, ...fields }),
      });
      setAssignment(null);
      setNotice("Đã lưu phân công trên Supabase.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function openOrderEdit(id) {
    setError("");
    setNotice("");
    const [{ data, error: failure }, sharedCatalog] = await Promise.all([
      client.rpc("nexa_order_edit_details", { p_order_id: id }),
      sharedData("catalog").catch(() => null),
    ]);
    if (sharedCatalog) setCatalog(sharedCatalog);
    if (failure || !data) setError("Chưa mở được thông tin sửa đơn.");
    else setOrderEdit({ ...data, id });
  }

  async function saveOrderEdit(event) {
    event.preventDefault();
    if (busy || !orderEdit) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await client.rpc("nexa_update_order_contact", {
        p_order_id: orderEdit.id, p_version: orderEdit.version, p_name: form.get("name"),
        p_phone: form.get("phone"), p_source: form.get("source"),
      });
      if (failure) {
        setError(failure.code === "40001" ? "Đơn đã được sửa ở nơi khác. Hãy đóng và mở lại."
          : "Chưa lưu được. Kiểm tra số điện thoại và quyền sửa đơn.");
        return;
      }
      setOrderEdit(null);
      setNotice("Đã lưu thông tin đơn trên Supabase.");
      await refreshOrders(activeModule);
    } catch {
      setError("Chưa xác nhận được kết quả lưu. Hãy mở lại đơn.");
    } finally {
      setBusy(false);
    }
  }

  async function readCatalog(query) {
    const rows = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query().range(offset, offset + pageSize - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < pageSize) break;
    }
    return rows;
  }

  async function refreshTourPrices() {
    setTourPrices([]);
    const [prices, retired, sharedCatalog] = await Promise.all([
      readCatalog(() => client.from("nexa_tour_prices").select("tour,effective_from,base,one,round,extra")
        .order("effective_from", { ascending: false }).order("tour")),
      readCatalog(() => client.from("nexa_retired_tour_services").select("tour,service").order("tour").order("service")),
      sharedData("catalog"),
    ]);
    setRetiredServices(retired);
    setTourPrices(prices);
    setCatalog(sharedCatalog);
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
      await openSession(data.session);
    } catch {
      setError("Không tải được dữ liệu. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  async function openSession(session) {
    const user = session.user;
    const response = await ownerSession("open-session", session.access_token);
    if (!response.ok) {
      setError(response.status === 403 ? "Tài khoản chưa được cấp quyền nhân viên." : "Không kiểm tra được quyền nhân viên. Hãy thử lại.");
      return;
    }
    const { role, modules: granted } = await response.json();
    const viewer = { id: user.id, email: user.email, role, modules: granted };
    if (viewer.role === "owner") {
      ownerActive.current = true;
      refreshedOwnerToken.current = session.access_token;
      setOwnerWorkspaceOpen(true);
      return;
    }
    setProfile(viewer);
    if (["customers", "settings"].includes(granted[0])) {
      workspaceScope.current = granted[0];
      ownerActive.current = true;
      refreshedOwnerToken.current = session.access_token;
      setSelection({ moduleId: granted[0], page: "workspace" });
      return;
    }
    setSelection({ moduleId: granted[0], page: "orders" });
    await refreshOrders(granted[0]);
  }

  useEffect(() => {
    if (!client) return;
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" && ownerActive.current && session) {
        window.setTimeout(() => { if (active) void renewOwnerSession(); }, 0);
      }
      if (event === "SIGNED_OUT") {
        ownerActive.current = false;
        workspaceScope.current = null;
        refreshedOwnerToken.current = null;
        setOwnerWorkspaceOpen(false);
        setProfile(null);
        void ownerSession("close-workspace").catch(() => {});
      }
    });

    async function restore() {
      try {
        if (new URLSearchParams(window.location.search).has("signedOut")) {
          const { error: failure } = await client.auth.signOut({ scope: "local" });
          if (failure) {
            window.localStorage.removeItem(sessionStorageKey);
            window.location.replace("/admin");
            return;
          }
          window.history.replaceState(null, "", "/admin");
          return;
        }
        const { data } = await client.auth.getSession();
        if (data.session && active) await openSession(data.session);
      } catch {
        if (active) setError("Chưa khôi phục được phiên. Hãy tải lại trang để thử lại.");
      } finally {
        if (active) setRestoringSession(false);
      }
    }
    void restore();
    const resume = () => {
      if (document.visibilityState === "visible") void renewOwnerSession();
    };
    const renewFromFrame = async (event) => {
      if (event.origin !== window.location.origin || event.source !== ownerFrame.current?.contentWindow
        || event.data?.type !== "nexa:renew-owner-session" || !event.ports[0]) return;
      event.ports[0].postMessage(await renewOwnerSession(true));
      event.ports[0].close();
    };
    const timer = window.setInterval(resume, 30_000);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    window.addEventListener("message", renewFromFrame);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      subscription.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("message", renewFromFrame);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [client]);

  async function renewOwnerSession(force = false) {
    if (!ownerActive.current) return false;
    if (ownerRefresh.current) return ownerRefresh.current;
    ownerRefresh.current = (async () => {
      try {
        const { data } = await client.auth.getSession();
        const token = data.session?.access_token;
        if (!token || !ownerActive.current) return false;
        if (!force && refreshedOwnerToken.current === token) return true;
        const response = await ownerSession("workspace", token, workspaceScope.current);
        if (!response.ok) {
          refreshedOwnerToken.current = null;
          return false;
        }
        if (ownerActive.current) {
          refreshedOwnerToken.current = token;
          return true;
        }
        await ownerSession("close-workspace");
        return false;
      } catch {
        refreshedOwnerToken.current = null;
        return false;
      }
    })();
    try {
      return await ownerRefresh.current;
    } finally {
      ownerRefresh.current = null;
    }
  }

  async function recoverOwnerFrame() {
    const frame = ownerFrame.current;
    if (!frame) return;
    if (frame.contentDocument?.getElementById("main")) {
      recoveringFrame.current = false;
      return;
    }
    if (recoveringFrame.current) return;
    if (await renewOwnerSession(true) && ownerFrame.current === frame) {
      recoveringFrame.current = true;
      frame.contentWindow.location.replace(frame.src);
    }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await client.auth.signOut({ scope: "local" });
      if (failure) throw failure;
      setProfile(null);
      setOrders([]);
      setGuests([emptyGuest]);
      setTourPrices([]);
      setRetiredServices([]);
      setTour("");
      setDepartureDate("");
      setNotice("");
      setSelection(null);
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
    if (busy || activePage !== "create" || !module?.canCreate || !allGuestsPriced) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const details = {
      p_tour: tour,
      p_date: departureDate,
      p_name: fields.get("name").trim(),
      p_phone: normalizePhone(fields.get("phone")),
      p_source: fields.get("source").trim(),
      p_guests: guests.map((guest, index) => ({
        name: guest.name.trim() || (index === 0 ? fields.get("name").trim() : ""),
        phone: normalizePhone(guest.phone) || (index === 0 && !guest.name.trim() ? normalizePhone(fields.get("phone")) : ""),
        service: guest.service,
        price: Number(serviceAmount(guest.service)),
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
      const { data: id, error: failure } = await client.rpc("nexa_book_priced_order", {
        p_order_id: pendingOrder.current.id,
        ...details,
      });
      if (failure) {
        if (failure.code === "P0010") {
          setError("Giá hoặc gói dịch vụ đã thay đổi. Hãy kiểm tra lại trước khi lưu đơn.");
          await refreshTourPrices().catch(() => setError("Chưa tải lại được giá. Hãy mở lại Tạo đơn."));
          return;
        }
        setError(failure.code === "42501" ? "Tài khoản hiện không có quyền tạo đơn." : "Chưa xác nhận lưu được đơn. Hãy thử lại với cùng thông tin.");
        return;
      }
      pendingOrder.current = null;
      form.reset();
      setGuests([emptyGuest]);
      setTour("");
      setDepartureDate("");
      setNotice(`Đã lưu đơn ${id}.`);
      setSelection({ moduleId: activeModule, page: "orders" });
      setOrders([]);
      await refreshOrders(activeModule);
    } catch {
      setError(pendingOrder.current ? "Chưa xác nhận lưu được đơn. Hãy thử lại với cùng thông tin." : "Đơn đã lưu. Chưa tải lại được danh sách.");
    } finally {
      setBusy(false);
    }
  }

  if (ownerWorkspaceOpen) {
    return <iframe ref={ownerFrame} onLoad={recoverOwnerFrame} className="staff-original-workspace" title="Workspace quản trị NEXA"
      src="/workspace.html?v=nexa-original-workspace" />;
  }

  if (!profile) {
    return (
      <main className="staff staff-login-page">
        <header className="staff-header">
          <div><span className="staff-brand">NEXA</span><h1>Đăng nhập Nexa</h1></div>
        </header>
        {demo && <p className="staff-identity">Bản thử local. Chỉ nhập dữ liệu giả.</p>}
        {error && <p className="staff-error" role="alert">{error}</p>}
        <form className="staff-card staff-login" onSubmit={login}>
          {!client && <p>Trang nhân viên đang chờ cấu hình Supabase.</p>}
          <fieldset disabled={busy || restoringSession || !client}>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="staff-primary">{restoringSession ? "Đang kiểm tra phiên…" : busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
          </fieldset>
        </form>
      </main>
    );
  }

  const owner = profile.role === "owner";
  const title = activePage === "accounts" ? "Quản lý tài khoản"
    : activePage === "workspace" ? module?.name : activePage === "create" ? "Tạo đơn" : module?.orderPage;
  const navButton = (moduleId, page, label) => (
    <button type="button" disabled={busy} onClick={() => navigate(moduleId, page)}
      aria-current={activeModule === moduleId && activePage === page ? "page" : undefined}>{label}</button>
  );
  const sidebarSummary = (id, label) => (
    <summary title={sidebarCollapsed ? label : undefined} onClick={(event) => {
      if (!sidebarCollapsed) return;
      event.preventDefault();
      event.currentTarget.parentElement.open = true;
      setSidebarCollapsed(false);
    }}>
      <SidebarIcon name={id} /><span className="staff-sidebar-label">{label}</span>
    </summary>
  );

  return (
    <main className={`staff staff-workspace${sidebarCollapsed ? " staff-workspace-collapsed" : ""}`}>
      <aside className="staff-sidebar">
        <header>
          <span className="staff-sidebar-mark" aria-hidden="true">N</span>
          <div className="staff-sidebar-brand staff-sidebar-label">NEXA</div>
        </header>
        <nav id="staff-sidebar-nav" aria-label="Các module được cấp">
          {profile.modules.map((id) => (
            <details key={id} open={activeModule === id ? true : undefined}
              data-active={activeModule === id ? "true" : undefined}>
              {sidebarSummary(id, modules[id].name)}
              {modules[id].canCreate && navButton(id, "create", "Tạo đơn")}
              {!["customers", "settings"].includes(id) && navButton(id, "orders", modules[id].orderPage)}
              {id !== "customer_service" && navButton(id, "workspace", `Mở ${modules[id].name}`)}
            </details>
          ))}
          {owner && (
            <details open={activePage === "accounts" ? true : undefined}
              data-active={activePage === "accounts" ? "true" : undefined}>
              {sidebarSummary("settings", "Cài đặt")}
              {navButton(null, "accounts", "Quản lý tài khoản")}
            </details>
          )}
        </nav>
        <footer className="staff-sidebar-footer">
          <button type="button" aria-expanded={!sidebarCollapsed} aria-controls="staff-sidebar-nav"
            aria-label={sidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
            title={sidebarCollapsed ? "Mở rộng menu" : undefined}
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            <SidebarIcon name={sidebarCollapsed ? "expand" : "collapse"} />
            <span className="staff-sidebar-label">{sidebarCollapsed ? "Mở rộng" : "Thu gọn"}</span>
          </button>
          <button type="button" onClick={logout} disabled={busy} title={sidebarCollapsed ? "Đăng xuất" : undefined}>
            <SidebarIcon name="logout" /><span className="staff-sidebar-label">Đăng xuất</span>
          </button>
        </footer>
      </aside>
      <section className="staff-content">
        <h1>{title}</h1>
        {error && <p className="staff-error" role="alert">{error}</p>}
        {notice && <p className="staff-notice" role="status">{notice}</p>}
        {owner && activePage === "accounts" && <AccountManager getToken={getToken} embedded />}
        {profile.modules.some((id) => modules[id].canCreate) && (
          <form className="staff-card" onSubmit={createOrder} hidden={activePage !== "create"}>
            <fieldset disabled={busy}>
              <legend>Tạo đơn</legend>
              <div className="staff-grid">
                <label>Người đại diện<input name="name" maxLength={120} required /></label>
                <label>Điện thoại đại diện<input name="phone" type="tel" maxLength={30} required /></label>
                <label>Cung / tour<select name="tour" value={tour} required onChange={(event) => { setTour(event.target.value); setDepartureDate(""); }}>
                  <option value="">Chọn cung</option>
                  {[...new Set([...(catalog.routes ?? []), ...tourPrices.map((entry) => entry.tour)])].sort((a, b) => a.localeCompare(b, "vi"))
                    .map((name) => <option key={name}>{name}</option>)}
                </select></label>
                <label>Ngày khởi hành<select name="date" value={departureDate} onChange={(event) => setDepartureDate(event.target.value)} required>
                  <option value="">{catalog.schedules?.[tour]?.length ? "Chọn ngày khởi hành" : "Chưa có lịch khởi hành"}</option>
                  {catalog.schedules?.[tour]?.map((date) => <option key={date} value={date}>{date.split("-").reverse().join("/")}</option>)}
                </select></label>
                <label>Nguồn khách<select name="source" defaultValue="">
                  <option value="">Chọn nguồn khách</option>
                  {catalog.sources.map((source) => <option key={source}>{source}</option>)}
                </select></label>
              </div>
              {guests.map((guest, index) => (
                <fieldset className="staff-guest" key={index}>
                  <legend>Khách {index + 1}</legend>
                  <div className="staff-grid">
                    <label>Họ tên<input value={guest.name} onChange={(event) => updateGuest(index, "name", event.target.value)} placeholder={index === 0 ? "Mặc định là người đại diện" : undefined} maxLength={120} required={index > 0} /></label>
                    <label>Điện thoại<input value={guest.phone} onChange={(event) => updateGuest(index, "phone", event.target.value)} type="tel" maxLength={30} /></label>
                    <label>Dịch vụ<select value={availableServices.some(([id]) => id === guest.service) ? guest.service : ""}
                      onChange={(event) => updateGuest(index, "service", event.target.value)} required>
                      <option value="" disabled>Chọn dịch vụ</option>
                      {availableServices.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select></label>
                    <label>Giá (VNĐ)<input value={serviceAmount(guest.service) == null ? "" : priceFormatter.format(serviceAmount(guest.service))} readOnly /></label>
                  </div>
                  {index > 0 && <button type="button" onClick={() => setGuests((previous) => previous.filter((_, position) => index !== position))}>Xóa khách {index + 1}</button>}
                </fieldset>
              ))}
              {!tourPrices.length && !busy && <p>Chưa có bảng giá được xác nhận.</p>}
              {tour && departureDate && !confirmedPrice && !busy && <p>Chưa có giá áp dụng cho ngày khởi hành này.</p>}
              {tour && departureDate && confirmedPrice && !availableServices.length && <p>Cung này không còn gói dịch vụ để chọn.</p>}
              <div className="staff-actions">
                <button type="button" disabled={guests.length >= 100} onClick={() => setGuests((previous) => [...previous, emptyGuest])}>Thêm khách</button>
                <button className="staff-primary" disabled={!allGuestsPriced}>{busy ? "Đang xử lý…" : "Lưu đơn"}</button>
              </div>
            </fieldset>
          </form>
        )}
        {activePage === "workspace" && !busy && workspaceScope.current === activeModule &&
          <iframe ref={ownerFrame} onLoad={recoverOwnerFrame} title={`Module ${module.name}`}
            style={{ width: "100%", minHeight: "80vh", border: 0 }}
            src={`/workspace.html?module=${encodeURIComponent(activeModule)}`} />}
        {activePage === "orders" && (
          <section className="staff-card">
            {activeModule === "customer_service" && orderActions && <div className="staff-card">
              <h3>Thao tác đơn hàng</h3>
              {orderActions.cancelled ? <p>Đơn đã hủy</p> : <>
                {orderActions.bookings.some((guest) => guest.status === "confirmed" && guest.balance > 0) &&
                  <form onSubmit={(event) => runOrderAction(event, "payment")}>
                    <label>Khách<select name="booking" required>{orderActions.bookings
                      .filter((guest) => guest.status === "confirmed" && guest.balance > 0)
                      .map((guest) => <option key={guest.id} value={guest.id}>
                        {guest.name} · còn {currency.format(guest.balance)}
                      </option>)}</select></label>
                    <label>Số tiền đã thực nhận<input name="amount" inputMode="numeric" required
                      onBlur={(event) => {
                        const value = event.target.value;
                        if (/^\d+(?:\.\d{3})*$/.test(value)) event.target.value = priceFormatter.format(Number(value.replaceAll(".", "")));
                      }} /></label>
                    <button type="submit" disabled={busy}>Ghi nhận thu tiền</button>
                  </form>}
                <form onSubmit={(event) => runOrderAction(event, "cancel")}>
                  <button type="submit" className="staff-cancel-order" disabled={busy}>Hủy đơn</button>
                </form>
              </>}
              <button type="button" onClick={() => setOrderActions(null)}>Đóng</button>
            </div>}
            {activeModule === "operations" && assignment && <form key={assignment.tour + assignment.date} className="staff-card" onSubmit={saveAssignment}>
              <fieldset disabled={busy}>
                <legend>Phân công · {assignment.tour} · {assignment.date}</legend>
                <label>Guide chính<input name="lead" defaultValue={assignment.guide.lead ?? ""} maxLength={120} /></label>
                <label>Guide hỗ trợ<input name="assistant" defaultValue={assignment.guide.assistant ?? ""} maxLength={120} /></label>
                <label>SĐT liên hệ<input name="phone" type="tel" defaultValue={assignment.guide.phone ?? ""} maxLength={30} /></label>
                <label>Ghi chú phân công<textarea name="notes" defaultValue={assignment.guide.notes ?? ""} maxLength={500} /></label>
                <label>Hậu cần<textarea name="logistics" defaultValue={assignment.logistics} maxLength={2000} /></label>
                <button type="submit">Lưu phân công</button>
                <button type="button" onClick={() => setAssignment(null)}>Đóng</button>
              </fieldset>
            </form>}
            {activeModule === "accounting" && finance && <dl>
              <dt>Đã thu</dt><dd>{currency.format(finance.collected)}</dd>
              <dt>Đã hoàn</dt><dd>{currency.format(finance.refunded)}</dd>
              <dt>Còn phải thu</dt><dd>{currency.format(finance.outstanding)}</dd>
            </dl>}
            {orderEdit && <form key={orderEdit.id} className="staff-card" onSubmit={saveOrderEdit}>
              <fieldset disabled={busy}>
                <legend>Sửa thông tin người đại diện</legend>
                <label>Tên người đại diện<input name="name" defaultValue={orderEdit.name} required maxLength={120} /></label>
                <label>Số điện thoại<input type="tel" name="phone" defaultValue={orderEdit.phone} required maxLength={24} /></label>
                <label>Nguồn khách<select name="source" defaultValue={orderEdit.source ?? ""}>
                  <option value="">Chọn nguồn khách</option>
                  {[...new Set([...catalog.sources, orderEdit.source].filter(Boolean))].map((source) => <option key={source}>{source}</option>)}
                </select></label>
                <button type="submit">Lưu thông tin đơn</button>
                <button type="button" onClick={() => setOrderEdit(null)}>Đóng</button>
              </fieldset>
            </form>}
            {busy ? <p role="status">Đang tải đơn hàng…</p> : orders.length === 0 ? <p>Chưa có đơn hiển thị.</p> : (
              <ul className="staff-orders">
                {orders.map((order) => (
                  <li key={order.id}>
                    <strong>{order.nexa_departures?.tour} · {order.nexa_departures?.departure_date}</strong>
                    {order.nexa_bookings.length > 0 && order.nexa_bookings.every((guest) => guest.status === "cancelled")
                      ? <span>Đơn đã hủy</span>
                      : <span>{order.guest_count ?? order.nexa_bookings.filter((guest) => guest.status === "confirmed").length} khách · {currency.format(order.total_vnd ?? order.nexa_bookings.reduce((sum, guest) => sum + (guest.status === "confirmed" ? Number(guest.price_vnd) : 0), 0))}</span>}
                    <small>{order.legacy_code ?? order.id}</small>
                    <button type="button" onClick={() => openOrderChanges(order.id)}>Thay đổi và lịch sử</button>
                    {orderChanges?.id === order.id && <OrderChanges key={orderChanges.id}
                      context={orderChanges} submit={saveOrderChange}
                      detail={activeModule === "customer_service" && orderChanges.canChange && detailContacts?.id === order.id
                        && detailContacts.representative && orderChanges.guests.some((guest) => guest.active)
                        ? { contacts: detailContacts, prices: tourPrices, retired: retiredServices, sources: catalog.sources, schedules: catalog.schedules, routes: catalog.routes, saveDetail: saveOrderDetail } : null} />}
                    {order.source && <span>Nguồn khách {order.source}</span>}
                    {activeModule !== "accounting" && <button type="button" onClick={() => showGuestProgress(order.id)}>Tình trạng hồ sơ</button>}
                    {guestProgress?.id === order.id && <span role="status">
                      Hồ sơ {guestProgress.filled}/{guestProgress.total} · Ký thử {guestProgress.signed}/{guestProgress.total}
                    </span>}
                    {activeModule === "operations" && order.nexa_departures &&
                      <button type="button" onClick={() => openAssignment(order.nexa_departures.tour, order.nexa_departures.departure_date)}>
                        Phân công chuyến
                      </button>}
                    {activeModule === "customer_service" && <button type="button" onClick={() => openOrderActions(order.id)}>Thao tác đơn hàng</button>}
                    {(activeModule === "operations" || (activeModule === "customer_service" && detailContacts?.id !== order.id
                      && orderChanges?.id === order.id)) &&
                      <button type="button" onClick={() => openOrderEdit(order.id)}>Sửa thông tin đơn</button>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
