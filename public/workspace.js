const $ = (id) => document.getElementById(id),
  money = (n) => formatMoney(n || 0) + " đ",
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const seed = [
  {
    name: "Langbiang",
    from: "2026-12-01",
    base: 890000,
    one: 1190000,
    round: 1510000,
  },
  {
    name: "Langbiang",
    from: "2027-01-01",
    base: 970000,
    one: 1290000,
    round: 1610000,
  },
];
const storageKey = "nexa_mvp_v5";
const listFields = [
  "orders",
  "credits",
  "prices",
  "routes",
  "payments",
  "sources",
  "audit",
  "refunds",
  "expenses",
  "fields",
  "settingsEditors",
  "operationRoles",
];
const mapFields = [
  "costs",
  "assignments",
  "guideAssignments",
  "points",
  "routeServices",
  "routeSchedules",
  "routeScheduleEnds",
  "routePhotos",
  "routeColors",
  "routeTracking",
  "routeContracts",
  "routeServiceLabels",
  "retiredRouteServices",
  "documents",
  "templates",
  "customerProfiles",
  "bookingForms",
];

function normalizeWorkspace(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    throw new Error("Dữ liệu workspace không hợp lệ.");
  }
  const defaults = {
    orders: [],
    credits: [],
    prices: seed,
    routes: [],
    payments: [],
    sources: [
      "Facebook Ads",
      "Facebook Organic",
      "TikTok Ads",
      "TikTok Organic",
      "Google Ads",
      "Google Search",
      "Instagram",
      "Zalo OA",
      "Website",
      "Khách hàng cũ",
      "Giới thiệu",
      "KOC/KOL",
      "Đối tác",
      "Khác",
    ],
    audit: [],
    refunds: [],
    expenses: [],
    fields: [],
    settingsEditors: [],
    operationRoles: [],
    costs: {},
    assignments: {},
    guideAssignments: {},
    points: {},
    routeServices: {},
    routeSchedules: {},
    routeScheduleEnds: {},
    routePhotos: {},
    routeColors: {},
    routeTracking: {},
    routeContracts: {},
    routeServiceLabels: {},
    retiredRouteServices: {},
    documents: {},
    templates: { contract: "", waiver: "" },
    customerProfiles: {},
    bookingForms: {},
    seq: 0,
  };
  const workspace = { ...defaults, ...state };
  if (
    listFields.some((key) => !Array.isArray(workspace[key])) ||
    mapFields.some(
      (key) =>
        !workspace[key] ||
        typeof workspace[key] !== "object" ||
        Array.isArray(workspace[key]),
    ) ||
    workspace.orders.some((order) => !order || !Array.isArray(order.guests)) ||
    !Number.isSafeInteger(workspace.seq) ||
    workspace.seq < 0
  ) {
    throw new Error("Cấu trúc dữ liệu workspace không hợp lệ.");
  }
  workspace.routes = [...new Set([
    ...workspace.routes,
    ...workspace.prices.map((entry) => entry?.name),
    ...workspace.orders.map((order) => order.tour),
  ].filter((name) => typeof name === "string" && name.trim()))];
  workspace.guideAssignments = Object.fromEntries(Object.entries(workspace.guideAssignments).map(([trip, guide]) =>
    [trip, Array.isArray(guide?.people)
      ? { ...guide, people: guide.people.map((person, index) => ({ ...person, id: person.id || `legacy-${index}` })) }
      : guide]));
  workspace.templates = { ...defaults.templates, ...workspace.templates };
  return workspace;
}

let db = normalizeWorkspace({});
let staffOrders = [];
let sharedRoster = [];
let sharedCustomerDirectory = [];
let customerDirectoryState = "idle";
let customerOrdersState = "loading";
let operationsReady = false;
let selectedOperationsTrip = null;
let businessCodes = {};
const businessCode = (kind, key) => businessCodes[kind]?.[key] ?? key;
const businessCodeMarkup = (kind, key) => `<span data-business-kind="${kind}" data-business-key="${esc(key)}">${esc(businessCode(kind, key))}</span>`;
const businessKey = (kind, code) => code
  ? Object.keys(businessCodes[kind] ?? {}).find((key) => businessCodes[kind][key] === code) ?? null : null;

function workspaceHref(target, orderId, contractId, trip, record = {}) {
  return manageRoutes.href(target, orderId, contractId, trip, {
    orderCode: businessCodes.ORD?.[orderId], contractCode: businessCodes.HD?.[contractId], ...record,
  });
}

function businessRecordLink(target, kind, key) {
  const display = businessCodes[kind]?.[key];
  return display && allowed().includes(target)
    ? `<a class="document-link" href="${esc(workspaceHref(target, null, null, null, { recordCode: display }))}"
        target="_top" data-record-code="${esc(display)}">${esc(display)}</a>`
    : businessCodeMarkup(kind, key);
}

function updateBusinessCodes(codes) {
  if (!codes) return;
  businessCodes = { ...businessCodes, ...codes };
  for (const element of document.querySelectorAll("[data-business-kind]")) {
    element.textContent = businessCode(element.dataset.businessKind, element.dataset.businessKey);
  }
  for (const link of document.querySelectorAll("a[data-open-order]")) {
    link.href = workspaceHref("Đơn hàng", link.dataset.openOrder);
  }
}
let operationsView = "routes";
let showPastOperationsTrips = false;
let lastOperationsTour = null;
let operationsFailed = false;
let operationsRefresh = null;
let workspaceViewer = null;
let workspacePermissions = null;
const workspaceScope = new URLSearchParams(location.search).get("module");
let legacyCreators = {};
let legacyOrderCreatedAt = {};
let page = "Tổng quan", draft = null;
let workspaceRevision = null;
let workspaceBaseline = null;
let remoteHasState = false;
let pendingWorkspace = null;
let savingWorkspace = false;
let workspaceConflict = false;
const workspaceReads = new Map();
let workspaceStatusTimer;

function workspaceStatus(message, tone = "") {
  clearTimeout(workspaceStatusTimer);
  const status = $("workspace-save-status");
  status.hidePopover?.();
  status.dataset.tone = tone;
  status.hidden = !message;
  status.textContent = message;
  if (message) status.showPopover?.();
  if (message && tone === "success") {
    workspaceStatusTimer = setTimeout(() => workspaceStatus(""), 5000);
  }
}

async function workspaceFetch(path, options) {
  const workspaceSnapshot = path === "/api/admin/workspace" && (!options?.method || options.method === "PUT");
  if (workspaceScope && (workspaceScope !== "staff" || workspaceSnapshot || path.startsWith("/api/admin/workspace?customerSuggest=") || path.includes("?roster=1") || path.includes("?customerDirectory=1"))
      && path.startsWith("/api/admin/workspace")) {
    const url = new URL(path, location.origin);
    url.pathname = "/api/staff/module-workspace";
    url.searchParams.set("module", workspaceScope);
    path = url.toString();
  }
  if (options?.method && options.method !== "GET") {
    workspaceReads.clear();
    try {
      return await fetchWorkspaceResponse(path, options);
    } finally {
      workspaceReads.clear();
    }
  }
  const pending = workspaceReads.get(path);
  if (pending) return (await pending).clone();
  const request = fetchWorkspaceResponse(path, options);
  workspaceReads.set(path, request);
  try {
    return (await request).clone();
  } finally {
    if (workspaceReads.get(path) === request) workspaceReads.delete(path);
  }
}

async function fetchWorkspaceResponse(path, options) {
  const response = await fetch(path, options);
  if (![401, 403].includes(response.status) || window.parent === window) return response;
  const channel = new MessageChannel();
  const renewed = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 10_000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data === true);
    };
    window.parent.postMessage({ type: "nexa:renew-owner-session" }, window.location.origin, [channel.port2]);
  });
  channel.port1.close();
  return renewed ? fetch(path, options) : response;
}

const mergeableWorkspaceFields = new Set([
  "assignments", "guideAssignments", "points", "routeServices", "routeSchedules", "routeScheduleEnds", "routePhotos",
  "routeTracking", "routeContracts", "routeColors", "routeServiceLabels", "retiredRouteServices", "templates", "routes", "sources",
  "operationRoles", "operationRoleCatalog", "vatRate", "prices", "fields",
]);

const sameWorkspaceValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const workspaceObject = (value) => value && typeof value === "object" && !Array.isArray(value);

function mergeWorkspaceValue(before, proposed, current, field) {
  if (sameWorkspaceValue(before, proposed)) return current;
  if (Array.isArray(proposed) && ["options", "pickup", "dropoff"].includes(field)) return proposed;
  if (workspaceObject(proposed) && (workspaceObject(before) || before === undefined)) {
    const result = { ...current };
    for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(proposed)])) {
      if (!Object.hasOwn(proposed, key)) {
        delete result[key];
      } else if (!sameWorkspaceValue(before?.[key], proposed[key])) {
        Object.defineProperty(result, key, { value: mergeWorkspaceValue(before?.[key], proposed[key], current?.[key], key),
          writable: true, enumerable: true, configurable: true });
      }
    }
    return result;
  }
  if ([before ?? [], proposed, current ?? []].every((list) => Array.isArray(list) && list.every((item) =>
    workspaceObject(item) && typeof item.id === "string" && typeof item.role === "string"))) {
    const index = (list) => Object.fromEntries((list ?? []).map((person) => [person.id, person]));
    return Object.values(mergeWorkspaceValue(index(before), index(proposed), index(current)));
  }
  if ([before, proposed, current].every((list) => Array.isArray(list) && list.every((item) => typeof item === "string"))) {
    const removed = new Set(before.filter((item) => !proposed.includes(item)));
    const additions = proposed.filter((item) => !before.includes(item));
    return [...new Set([...current.filter((item) => !removed.has(item)), ...additions])];
  }
  return proposed;
}

function mergeWorkspaceRecords(key, before, proposed, current) {
  const identity = key === "prices" ? (record) => JSON.stringify([record.name, record.from]) : (record) => record.key;
  const index = (list) => Object.fromEntries((list ?? []).map((record) => [identity(record), record]));
  return Object.values(mergeWorkspaceValue(index(before), index(proposed), index(current)));
}

function rebaseWorkspace(before, proposed, current) {
  if (!before) return null;
  const changes = Object.keys(proposed).filter((key) => !sameWorkspaceValue(before[key], proposed[key]));
  if (!changes.every((key) => mergeableWorkspaceFields.has(key))) return null;
  return { ...current, ...Object.fromEntries(changes.map((key) =>
    [key, ["prices", "fields"].includes(key)
      ? mergeWorkspaceRecords(key, before[key], proposed[key], current[key])
      : mergeWorkspaceValue(before[key], proposed[key], current[key])] )) };
}

function save() {
  pendingWorkspace = JSON.stringify(db);
  void flushWorkspace();
}

async function flushWorkspace() {
  if (savingWorkspace || !pendingWorkspace || workspaceRevision === null || workspaceConflict) return;
  savingWorkspace = true;
  workspaceStatus("Đang cập nhật dữ liệu trên Supabase…", "pending");
  try {
    while (pendingWorkspace) {
      const state = pendingWorkspace;
      const proposed = JSON.parse(state);
      let saved = proposed;
      let revision = workspaceRevision;
      let response;
      for (let attempt = 0; attempt < 4; attempt++) {
        response = await workspaceFetch("/api/admin/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision, state: saved }),
        });
        if (response.status !== 409) break;
        if (!rebaseWorkspace(workspaceBaseline, proposed, workspaceBaseline ?? {})) break;
        const path = page === "Điều hành" ? operationsStatePath() : "/api/admin/workspace";
        const latest = await workspaceFetch(path, { cache: "no-store" });
        if (!latest.ok) break;
        const snapshot = await latest.json();
        saved = rebaseWorkspace(workspaceBaseline, proposed, normalizeWorkspace(snapshot.state ?? {}));
        revision = snapshot.revision;
      }
      if (response.status === 409) {
        workspaceConflict = true;
        throw new Error("Dữ liệu đã thay đổi. Tải lại để kiểm tra trước khi lưu thao tác này.");
      }
      if (!response.ok) throw new Error("Chưa lưu lên Supabase. Mở Cài đặt → Đồng bộ để thử lại.");
      const accepted = await response.json();
      workspaceRevision = accepted.revision;
      updateBusinessCodes(accepted.businessCodes);
      workspaceBaseline = JSON.parse(JSON.stringify(saved));
      if (saved !== proposed) {
        if (pendingWorkspace !== state) {
          const queued = rebaseWorkspace(proposed, JSON.parse(pendingWorkspace), saved);
          if (!queued) {
            workspaceConflict = true;
            throw new Error("Đã lưu phần cấu hình. Thao tác tiếp theo cần được kiểm tra lại vì dữ liệu vừa thay đổi.");
          }
          db = normalizeWorkspace(queued);
          pendingWorkspace = JSON.stringify(db);
        } else {
          db = normalizeWorkspace(saved);
        }
      }
      const captured = new Set(JSON.parse(state).orders.filter((order) => order.captureCreator).map((order) => order.id));
      for (const order of db.orders) {
        if (order.captureCreator && captured.has(order.id)) {
          order.creator = workspaceViewer;
          delete order.captureCreator;
          const accepted = workspaceBaseline.orders.find((entry) => entry.id === order.id);
          if (accepted) { accepted.creator = workspaceViewer; delete accepted.captureCreator; }
        }
      }
      remoteHasState = true;
      if (pendingWorkspace === state) pendingWorkspace = null;
    }
    workspaceStatus("Đã lưu trên Supabase.", "success");
    if (page === "Khách hàng") void refreshCustomerDirectory();
  } catch (error) {
    workspaceStatus(error.message, "error");
  } finally {
    savingWorkspace = false;
    if (page === "Cài đặt" && settingsSection === "Đồng bộ") render();
  }
}

async function loadWorkspace({ savedMessage = "" } = {}) {
  try {
    const response = await workspaceFetch("/api/admin/workspace", { cache: "no-store" });
    if (!response.ok) throw new Error("Chưa mở được dữ liệu Supabase. Tải lại trang hoặc đăng nhập lại.");
    const { revision, state, staffOrders: onlineOrders, viewer, legacyCreators: onlineCreators, legacyOrderCreatedAt: onlineCreatedAt, permissions, businessCodes: codes } = await response.json();
    updateBusinessCodes(codes);
    db = normalizeWorkspace(state ?? {});
    workspaceBaseline = JSON.parse(JSON.stringify(db));
    staffOrders = onlineOrders;
    workspaceViewer = viewer ?? null;
    const initialLoad = !workspacePermissions;
    workspacePermissions = permissions;
    const initialPage = allowed().includes(page) ? null : allowed()[0];
    if (initialPage) page = initialPage;
    legacyCreators = onlineCreators ?? {};
    legacyOrderCreatedAt = onlineCreatedAt ?? {};
    workspaceRevision = revision;
    remoteHasState = state !== null;
    workspaceStatus(savedMessage, savedMessage ? "success" : "");
    if (initialLoad && window.parent !== window) {
      restoreWorkspacePage(true);
      return;
    }
    render();
    if (["Khách hàng", "Kế toán", "Hợp đồng"].includes(initialPage)) void refreshSharedRoster(initialPage);
  } catch (error) {
    workspaceStatus(savedMessage ? "Đã lưu trên Supabase. Chưa tải lại được dữ liệu." : error.message, "error");
  }
}

window.addEventListener("beforeunload", (event) => {
  if (!pendingWorkspace) return;
  event.preventDefault();
  event.returnValue = true;
});

const
  id = (p) => p + String(++db.seq).padStart(6, "0"),
  num = (v) => Math.max(0, Number(v) || 0),
  guests = () =>
    db.orders.flatMap((o) => o.guests.map((g) => ({ ...g, order: o }))),
  active = () => guests().filter((g) => !g.order.cancelled && g.status === "Xác nhận"),
  balance = (c) => c.amount - c.used - c.closed,
  vietnamDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }),
  valid = (c) => balance(c) > 0 && (!c.expiry || c.expiry >= vietnamDate.format(new Date()));
const moneyFormatter = new Intl.NumberFormat("vi-VN", { useGrouping: true, maximumFractionDigits: 20 });
const formatMoney = (value) => moneyFormatter.format(value);
function parseMoney(value) {
  const text = String(value ?? "").trim();
  if (!text) return 0;
  if (!/^-?(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)(?:,[0-9]+)?$/.test(text)) return NaN;
  return Number(text.replaceAll(".", "").replace(",", "."));
}

document.addEventListener("focusout", (event) => {
  if (!event.target.matches("input[data-money]") || !event.target.value.trim()) return;
  const value = parseMoney(event.target.value);
  if (Number.isFinite(value)) event.target.value = formatMoney(value);
});

function askMoney(label, initialValue) {
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `<form method="dialog">
    <label>${esc(label)}<input name="amount" type="text" inputmode="numeric" data-money required autofocus></label>
    <p><button class="gold" value="confirm">Xác nhận</button>
      <button class="alt" value="cancel" formnovalidate>Hủy</button></p>
  </form>`;
  const input = dialog.querySelector("input");
  input.value = formatMoney(initialValue);
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "confirm" ? parseMoney(input.value) : null);
      dialog.remove();
    }, { once: true });
    dialog.showModal();
  });
}

const navGroups = {
  "Quản lý đơn hàng": ["Tạo đơn", "Đơn hàng"],
  "Khách hàng": ["Khách hàng", "Bảo lưu"],
  "Cung đường": ["Danh sách Cung", "Điều hành"],
  "Tài chính": ["Kế toán", "Marketing", "Chi phí & P&L", "Hợp đồng", "Hoàn tiền"],
};

const navIcons = {
  "Tổng quan": "M11 3a9 9 0 1 0 10 10H11z M14 3v7h7a9 9 0 0 0-7-7z",
  "Quản lý đơn hàng": "M7 3h10a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M9 8h6m-6 4h6m-6 4h4",
  "Khách hàng": "M5 4h14v16H5z M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M8 17a4 4 0 0 1 8 0",
  "Cung đường": "M3 19 9 7l4 7 2-4 6 9z M16 5h.01",
  "Tài chính": "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9 M12 6v2m0 8v2",
  "Cài đặt": "M4 7h16 M4 12h16 M4 17h16 M8 5v4 M16 10v4 M10 15v4",
};

function toggleSidebar() {
  const compact = document.body.classList.toggle("compact-sidebar");
  const toggle = $("sidebar-toggle");
  toggle.setAttribute("aria-expanded", String(!compact));
  toggle.querySelector(".nav-label").textContent = compact ? "Mở rộng menu" : "Thu gọn";
  toggle.title = toggle.querySelector(".nav-label").textContent;
  toggle.firstElementChild.textContent = compact ? "⇥" : "⇤";
}

function toggleMobileMenu(open = !$("mobile-menu-toggle").closest("aside").classList.contains("mobile-menu-open")) {
  const toggle = $("mobile-menu-toggle");
  toggle.closest("aside").classList.toggle("mobile-menu-open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.querySelector("span").textContent = open ? "Đóng menu" : "Menu";
}

function syncWorkspacePath(mode) {
  if (window.parent === window) return;
  const { location, history } = window.parent;
  const path = workspaceHref(page, selectedContract?.orderId ?? selectedOrderId, selectedContract?.bookingId,
    selectedOperationsTrip, activeRecordLink ?? {});
  if (path && location.pathname + location.search !== path) {
    if (mode === "replace") history.replaceState(null, "", path);
    else history.pushState(null, "", path);
  }
}

function requestedWorkspacePage() {
  const { pathname, search } = window.parent.location;
  const target = pathname === "/login"
    ? new URL(manageRoutes.destination(new URLSearchParams(search).get("next")), location.origin)
    : window.parent.location;
  return manageRoutes.parse(target.pathname, target.search);
}

function restoreWorkspacePage(initial = false) {
  const route = requestedWorkspacePage();
  const permitted = route && allowed().includes(route.page);
  const destination = permitted ? route.page : allowed()[0];
  if (initial && destination === "Tổng quan") {
    page = destination;
    syncWorkspacePath("replace");
    render();
    return;
  }
  const orderId = permitted ? route.orderCode ? businessKey("ORD", route.orderCode) : route.orderId : null;
  const contractId = permitted ? route.contractCode ? businessKey("HD", route.contractCode) : route.contractId : null;
  go(destination, orderId, "replace", initial, contractId, permitted ? route.trip : null, permitted ? route : null);
}

window.addEventListener("message", (event) => {
  if (event.source === window.parent && event.origin === location.origin &&
      event.data?.type === "nexa:restore-page" && workspacePermissions) restoreWorkspacePage();
});

let activeRecordLink = null;

function go(p, orderId = null, historyMode = "push", initial = false, contractId = null, trip = null, record = null) {
  if (!allowed().includes(p)) return;
  if ($("mobile-menu-toggle")) toggleMobileMenu(false);
  if (p === "Danh sách Cung") priceRoute = "";
  if (selectedContract && $("dlg").open) {
    $("dlg").querySelector(".document-reader[open]")?.close();
    $("dlg").close();
  }
  selectedOrderId = p === "Đơn hàng" ? orderId : null;
  selectedContract = p === "Hợp đồng" && orderId && contractId ? { orderId, bookingId: contractId } : null;
  pendingContractOpen = Boolean(selectedContract);
  selectedOperationsTrip = p === "Điều hành" ? trip : null;
  activeRecordLink = record?.recordCode || record?.recordId
    ? { recordCode: record.recordCode, recordId: record.recordId } : null;
  if (p === "Kế toán") {
    if (activeRecordLink) {
      accountingTab = "cash";
      accountingColumnStates.cash = { filters: new Map(), sort: null };
    }
    const paymentId = record?.recordCode ? businessKey("PAY", record.recordCode) : record?.recordId;
    const paymentIndex = paymentId ? operatingFinance().payments.findIndex((payment) => payment.id === paymentId) : -1;
    accountingPaymentPage = Math.max(0, Math.floor(paymentIndex / accountingPaymentsPerPage));
  }
  if (!initial || page !== "Khách hàng" || p !== page) expandedCustomerId = null;
  if (p === "Khách hàng" && activeRecordLink) resolveCustomerLink();
  if (p === "Điều hành") {
    operationsReady = false;
    operationsFailed = false;
  }
  page = p;
  syncWorkspacePath(historyMode);
  render();
  if (p !== "Khách hàng") showLinkedRecord();
  const group = $("nav").querySelector('[aria-current="page"]')?.closest("details");
  if (group) group.open = true;
  if (p === "Điều hành") {
    operationsRefresh ??= Promise.all([
      initial && !workspaceScope ? Promise.resolve(true) : refreshOperationsState(),
      refreshSharedRoster(),
    ]).finally(() => { operationsRefresh = null; });
    void operationsRefresh.then(([state, roster]) => {
      if (page !== p) return;
      operationsReady = Boolean(state && roster);
      operationsFailed = !operationsReady;
      render();
    });
  }
  if (!initial && ["Đơn hàng", "Tổng quan", "Kế toán", "Chi phí & P&L", "Marketing"].includes(p)) void refreshSharedOrders();
  if (["Khách hàng", "Kế toán", "Hợp đồng", "Đơn hàng"].includes(p)) {
    void refreshSharedRoster(p, { refreshDirectory: !initial || customerDirectoryState !== "ready" });
  }
}

function resolveCustomerLink() {
  if (!activeRecordLink) return;
  const { recordCode, recordId } = activeRecordLink;
  const customer = sharedCustomerDirectory.find((entry) => recordCode
    ? entry.customer_code === recordCode : entry.id === recordId);
  if (!customer) return;
  expandedCustomerId = customer.id;
  activeRecordLink = customer.customer_code ? { recordCode: customer.customer_code } : { recordId: customer.id };
}

function showLinkedRecord() {
  if (!activeRecordLink || !Object.hasOwn(manageRoutes.recordLinks, page)) return;
  const [kind] = manageRoutes.recordLinks[page];
  const key = activeRecordLink.recordCode ? businessKey(kind, activeRecordLink.recordCode) : activeRecordLink.recordId;
  if (!key) return;
  const recordCode = businessCodes[kind]?.[key];
  if (recordCode) {
    activeRecordLink = { recordCode };
    syncWorkspacePath("replace");
  }
  if (page === "Chi phí & P&L") {
    const expense = db.expenses.find((item) => item.id === key);
    if (expense && !$("dlg").open) openExpense(expense.trip);
  }
  const root = $("dlg").open ? $("dlg") : $("main");
  const link = root.querySelector(`[data-record-code="${CSS.escape(recordCode ?? "")}"]`);
  const details = link?.closest("details");
  if (details) details.open = true;
  link?.focus();
}

function operationsStatePath() {
  return workspaceScope
    ? "/api/staff/module-workspace?operationsState=1&module=" + encodeURIComponent(workspaceScope)
    : "/api/admin/workspace?operationsState=1";
}

async function refreshOperationsState() {
  try {
    const response = await workspaceFetch(operationsStatePath(), { cache: "no-store" });
    if (!response.ok) return false;
    const { revision, state, businessCodes: codes } = await response.json();
    updateBusinessCodes(codes);
    if (!pendingWorkspace && !savingWorkspace && revision >= workspaceRevision) {
      db = normalizeWorkspace(state ?? {});
      workspaceBaseline = JSON.parse(JSON.stringify(db));
      workspaceRevision = revision;
      remoteHasState = state !== null;
    }
    return true;
  } catch {
    return false;
  }
}

async function refreshSharedRoster(view, { refreshDirectory = true } = {}) {
  if (view === "Khách hàng" && refreshDirectory) void refreshCustomerDirectory();
  try {
    const response = await workspaceFetch("/api/admin/workspace?roster=1");
    if (!response.ok) throw new Error();
    const status = { confirmed: "Xác nhận", reserved: "Bảo lưu", cancelled: "Đã hủy" };
    sharedRoster = (await response.json()).map((booking) => {
      const order = booking.nexa_orders;
      return {
        id: booking.id, name: booking.nexa_customers?.full_name, phone: booking.nexa_customers?.phone,
        status: status[booking.status] ?? booking.status, service: booking.service, price: Number(booking.price_vnd), paid: 0,
        online: true, order: { id: order.id, tour: order.nexa_departures.tour, date: order.nexa_departures.departure_date },
      };
    });
    if (view === "Khách hàng") customerOrdersState = "ready";
    if (page === view && view === "Khách hàng") customers();
    else if (page === view && !$("dlg").open && (pendingContractOpen || !$("main").contains(document.activeElement))) render();
    return true;
  } catch {
    if (view === "Khách hàng") {
      customerOrdersState = "error";
      if (page === view) customers();
    }
    if (page === view) workspaceStatus("Chưa tải được danh sách khách chung từ Supabase.");
  }
}

async function refreshCustomerDirectory() {
  customerDirectoryState = "loading";
  if (page === "Khách hàng" && !sharedCustomerDirectory.length && !$("dlg").open) customers();
  try {
    const response = await workspaceFetch("/api/admin/workspace?customerDirectory=1");
    if (!response.ok) throw new Error();
    const customersFromSupabase = await response.json();
    if (!Array.isArray(customersFromSupabase)) throw new Error();
    sharedCustomerDirectory = customersFromSupabase;
    customerDirectoryState = "ready";
    if (page === "Khách hàng" && activeRecordLink) {
      resolveCustomerLink();
      syncWorkspacePath("replace");
    }
    if (!workspacePermissions && window.parent !== window && requestedWorkspacePage()?.page === "Khách hàng") {
      page = "Khách hàng";
      renderCustomerList();
      return;
    }
  } catch {
    customerDirectoryState = "error";
  }
  if (page === "Khách hàng" && !$("dlg").open) customers();
}

window.addEventListener("focus", () => {
  if (page === "Khách hàng" && allowed().includes("Khách hàng")) void refreshCustomerDirectory();
});

function prefetchCustomerDirectory(event) {
  if (customerDirectoryState === "idle" && allowed().includes("Khách hàng")
      && event.target.closest('button[title="Khách hàng"], summary[title="Khách hàng"]')) {
    void refreshCustomerDirectory();
  }
}

async function refreshSharedOrders() {
  try {
    const response = await workspaceFetch("/api/admin/workspace", { cache: "no-store" });
    if (!response.ok) return;
    const online = await response.json();
    updateBusinessCodes(online.businessCodes);
    workspaceViewer = online.viewer ?? workspaceViewer;
    legacyCreators = online.legacyCreators ?? {};
    legacyOrderCreatedAt = online.legacyOrderCreatedAt ?? {};
    staffOrders = online.staffOrders;
    if (!pendingWorkspace && !savingWorkspace && online.revision > workspaceRevision) {
      db = normalizeWorkspace(online.state ?? {});
      workspaceBaseline = JSON.parse(JSON.stringify(db));
      workspaceRevision = online.revision;
      remoteHasState = online.state !== null;
    }
    const rows = $("order-list-rows");
    if (rows && !rows.contains(document.activeElement)) {
      refreshOrderListFilters();
      rows.innerHTML = orderListRows();
    }
    if (["Tổng quan", "Kế toán", "Chi phí & P&L", "Marketing", "Điều hành"].includes(page) &&
        !$("main").contains(document.activeElement) && !$("dlg").open) render();
    return true;
  } catch {
    // Keep the currently displayed creator information if the refresh fails.
  }
}

function renderNavigation() {
  const nav = $("nav");
  const pages = allowed();
  const label = (name) => navIcons[name]
    ? `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${navIcons[name]}"/></svg><span class="nav-label">${name}</span>`
    : name;
  const openGroups = new Set(Array.from(nav.querySelectorAll("details[open]"), (group) => group.dataset.navGroup));
  const button = (target) => `<button type="button" ${target === page ? 'class="active" aria-current="page"' : ""}
    title="${target}" onclick="go('${target}')">${label(target)}</button>`;
  const groups = Object.entries(navGroups).map(([name, targets]) => {
    const visible = targets.filter((target) => pages.includes(target));
    if (!visible.length) return "";
    return `<details class="nav-group" data-nav-group="${name}" ${openGroups.has(name) ? "open" : ""}>
      <summary title="${name}" onclick="if (matchMedia('(min-width: 701px)').matches && document.body.classList.contains('compact-sidebar')) { event.preventDefault(); toggleSidebar(); this.parentElement.open = true; }"
        ${visible.includes(page) ? 'class="active"' : ""}>${label(name)}</summary>
      <div class="nav-children">${visible.map(button).join("")}</div>
    </details>`;
  });
  $("nav-create-order").hidden = !pages.includes("Tạo đơn");
  nav.innerHTML = [
    pages.includes("Tổng quan") ? button("Tổng quan") : "",
    ...groups,
    pages.includes("Cài đặt") ? button("Cài đặt") : "",
  ].join("");
}

function operatingFinance() {
  const cancelled = new Set([...db.orders, ...staffOrders].filter((order) => order.cancelled).map((order) => order.id));
  const excludedCredits = new Set(db.credits.filter((credit) => cancelled.has(credit.order)).map((credit) => credit.id));
  return {
    cancelled,
    payments: db.payments.filter((payment) => !cancelled.has(payment.order)),
    credits: db.credits.filter((credit) => !excludedCredits.has(credit.id)),
    refunds: db.refunds.filter((refund) => !cancelled.has(refund.order) && !excludedCredits.has(refund.credit)),
  };
}

let overviewDepartureMonth = "";

function renderOverviewDepartures(main) {
  const today = vietnamDate.format(new Date());
  const monthKey = overviewDepartureMonth || today.slice(0, 7);
  const [year, month] = monthKey.split("-").map(Number);
  const first = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const departures = new Map();
  const add = (date, tour, guests) => {
    if (!date?.startsWith(monthKey + "-") || !tour || guests <= 0) return;
    if (!departures.has(date)) departures.set(date, new Map());
    const tours = departures.get(date);
    tours.set(tour, (tours.get(tour) ?? 0) + guests);
  };
  for (const { order } of active()) add(order.date, order.tour, 1);
  for (const order of staffOrders) {
    if (!order.cancelled) add(order.departure_date, order.tour, num(order.guest_count));
  }
  const canOpenTrip = allowed().includes("Điều hành");
  const legend = [...new Set([...departures.values()].flatMap((tours) => [...tours.keys()]))]
    .sort((a, b) => a.localeCompare(b, "vi"));
  const departureColor = (tour) => validTourColor(db.routeColors[tour])
    ? ` style="--departure-color:${db.routeColors[tour]}"` : "";
  const previous = main.querySelector(".overview-departures");
  (previous ?? main).insertAdjacentHTML(previous ? "afterend" : "beforeend", `<section class="panel overview-departures" aria-labelledby="overview-departures-title">
    <header>
      <h3 id="overview-departures-title">Lịch khởi hành</h3>
      <div class="route-month">
        <button type="button" class="alt" data-overview-month="-1" aria-label="Tháng trước">‹</button>
        <strong role="status">Tháng ${month}/${year}</strong>
        <button type="button" class="alt" data-overview-month="1" aria-label="Tháng sau">›</button>
      </div>
    </header>
    ${departures.size ? "" : '<p class="muted">Tháng này chưa có chuyến có khách xác nhận.</p>'}
    <div class="scroll" role="region" tabindex="0" aria-label="Lịch khởi hành theo tháng">
      <div class="overview-departures-grid">
        ${["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => `<strong>${day}</strong>`).join("")}
        ${'<div class="overview-departure-empty" aria-hidden="true"></div>'.repeat(first)}
        ${Array.from({ length: total }, (_, index) => {
          const date = monthKey + "-" + String(index + 1).padStart(2, "0");
          const tours = [...departures.get(date) ?? []].sort(([a], [b]) => a.localeCompare(b, "vi"));
          return `<div class="overview-departure-day${tours.length ? " has-departures" : ""}">
            <time datetime="${date}" aria-label="${calendarDateLabel(date)}" ${date === today ? 'aria-current="date"' : ""}>${index + 1}</time>
            ${tours.length ? `<ul${tours.length > 2 ? ' tabindex="0"' : ""}>${tours.map(([tour, count]) => {
              const label = esc(`${tour} · ${count} khách`);
              return `<li${departureColor(tour)}>${canOpenTrip
                ? `<a href="${esc(workspaceHref("Điều hành", null, null, tour + " / " + date))}" target="_top" aria-label="${label}" title="${label}">${count}</a>`
                : `<span role="img" aria-label="${label}" title="${label}">${count}</span>`}</li>`;
            }).join("")}</ul>` : ""}
          </div>`;
        }).join("")}
      </div>
    </div>
    ${legend.length ? `<ul class="overview-departures-legend" aria-label="Chú giải màu cung">
      ${legend.map((tour) => `<li${departureColor(tour)}><i aria-hidden="true"></i>${esc(tour)}</li>`).join("")}
    </ul>` : ""}
  </section>`);
  previous?.remove();
  for (const button of main.querySelectorAll("[data-overview-month]")) {
    button.onclick = () => {
      const step = button.dataset.overviewMonth;
      overviewDepartureMonth = shiftCalendarMonth(monthKey, Number(step));
      renderOverviewDepartures(main);
      main.querySelector(`[data-overview-month="${step}"]`).focus();
    };
  }
}

function monthlyOverview() {
  const vietnamDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  });
  const month = vietnamDate.format(new Date()).slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);
  const days = Array(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()).fill(0);
  for (const payment of operatingFinance().payments) {
    const date = new Date(payment.at);
    if (!payment.at || Number.isNaN(date.getTime())) continue;
    const day = vietnamDate.format(date);
    if (day.startsWith(month + "-")) days[Number(day.slice(-2)) - 1] += Number(payment.amount) || 0;
  }
  const collected = days.reduce((sum, amount) => sum + amount, 0);
  const receivable = active().reduce((sum, guest) =>
    sum + (guest.order.date?.startsWith(month + "-") ? Math.max(0, num(guest.price) - num(guest.paid)) : 0), 0)
    + staffOrders.reduce((sum, order) =>
      sum + (order.departure_date?.startsWith(month + "-") ? staffOutstanding(order) : 0), 0);
  const max = Math.max(1, ...days.map(Math.abs));
  const monthLabel = month.split("-").reverse().join("/");
  return `<section aria-labelledby="overview-month">
    <h3 id="overview-month">Tổng quan tài chính tháng ${monthLabel}</h3>
    <div class="grid">
      <div class="panel"><small>Doanh thu đã thu</small><div class="metric">${money(collected)}</div>
        <small>Theo ngày ghi nhận thanh toán, chưa trừ hoàn tiền.</small></div>
      <div class="panel"><small>Còn phải thu</small><div class="metric">${money(receivable)}</div>
        <small>Theo ngày khởi hành và các khoản đã ghi nhận.</small></div>
    </div>
    <div class="panel">
      <h3>Doanh thu theo ngày</h3>
      ${days.some((amount) => amount !== 0) ? `<div class="scroll"><ol class="daily-revenue" aria-label="Doanh thu từng ngày tháng ${monthLabel}">
        ${days.map((amount, index) => {
          const label = `Ngày ${index + 1} · ${money(amount)}`;
          return `<li aria-label="${label}" title="${label}">
            <span class="daily-revenue-track"><span ${amount < 0 ? 'class="negative-revenue"' : ""} style="--bar-height:${100 * Math.abs(amount) / max}%"></span></span>
            <span aria-hidden="true">${index + 1}</span></li>`;
        }).join("")}
      </ol></div>` : "<p>Chưa ghi nhận khoản thu nào trong tháng này.</p>"}
    </div>
  </section>`;
}

function render() {
  closeColumnFilter?.();
  renderNavigation();
  if (page === "Khách hàng") {
    renderCustomerList();
    return;
  }
  let m = $("main");
  const expandedRoutes = new Set([...m.querySelectorAll("[data-operations-route][open]")]
    .map((route) => route.dataset.operationsRoute));
  const heading = `<h2>${page}</h2>`;
  m.innerHTML = page === "Đơn hàng" && selectedOrderId ? "" : heading;
  if (page === "Tổng quan") {
    const finance = operatingFinance();
    if (allowed().includes("Tạo đơn")) {
      m.innerHTML = `<header class="overview-heading"><div>${heading}</div>
        <button type="button" class="gold overview-create-order" onclick="go('Tạo đơn')">+ Tạo đơn</button>
      </header>`;
    }
    m.innerHTML += `<div class="grid">${[
      ["Đơn hàng", db.orders.filter((order) => !order.cancelled).length + staffOrders.filter((order) => !order.cancelled).length],
      ["Khách xác nhận", active().length + staffOrders.reduce((sum, order) => sum + num(order.guest_count), 0)],
      ["Giá trị đặt tour", money(active().reduce((s, g) => s + g.price, 0)
        + staffOrders.reduce((sum, order) => sum + num(order.total_vnd), 0))],
      ["Số dư bảo lưu", money(finance.credits.reduce((s, c) => s + balance(c), 0))],
    ]
      .map(
        ([a, b]) =>
          `<div class="panel"><small>${a}</small><div class="metric">${b}</div></div>`,
      )
      .join(
        "",
      )}</div>`;
    renderOverviewDepartures(m);
    m.insertAdjacentHTML("beforeend", monthlyOverview());
  }
  if (page === "Tạo đơn") form();
  if (page === "Kế toán") accounting();
  if (page === "Marketing") marketing();
  if (page === "Chi phí & P&L") expensePage();
  if (page === "Hợp đồng") documentsPage();
  if (page === "Hoàn tiền") refundPage();
  if (page === "Cài đặt") settings();
  if (page === "Đơn hàng") {
    m.insertAdjacentHTML("beforeend", renderOrderList());
    const detail = m.querySelector("[data-staff-order]");
    if (detail) void loadStaffOrderDetail(detail);
    const changePanel = m.querySelector("[data-order-changes]");
    if (changePanel) void loadOrderHistory(changePanel);
    const contactPanel = m.querySelector("[data-order-contact]");
    if (contactPanel) void openOrderContact(contactPanel);
    for (const button of m.querySelectorAll("[data-edit-detail-guest]")) renderDetailGuestDraft(button);
    updateDetailSave();
  }
  if (page === "Bảo lưu")
    m.innerHTML += `<div class="panel scroll"><table><tr><th>Mã</th><th>Khách</th><th>Giá trị</th><th>Số dư</th><th>Hạn</th><th>Trạng thái</th><th></th></tr>${db.credits.map((c) => `<tr><td>${businessRecordLink("Bảo lưu", "BL", c.id)}</td><td>${esc(c.name)}</td><td>${money(c.amount)}</td><td>${money(balance(c))}</td><td>${c.expiry || "Vĩnh viễn"}</td><td>${balance(c) === 0 ? "Đã tất toán" : valid(c) ? "Còn hiệu lực" : "Hết hạn"}</td><td>${balance(c) > 0 ? `<button class="alt" onclick="settle('${c.id}')">Xử lý số dư</button>` : ""}</td></tr>`).join("")}</table></div>`;
  if (page === "Danh sách Cung") {
    if (db.routes.includes(priceRoute)) renderRouteDetail();
    else routeCatalog();
  }
  if (page === "Điều hành") operationsPage(expandedRoutes);
}
let selectedOrderId = null;
let selectedContract = null;
let pendingContractOpen = false;
let orderSearch = "";
let orderTourFilter = "";
let orderDateFilter = "";
let orderFiltersExpanded = false;

function orderListFilterOptions() {
  const tours = [...db.routes].sort((a, b) => a.localeCompare(b, "vi"));
  if (orderTourFilter && !tours.includes(orderTourFilter)) orderTourFilter = "";
  const scheduledTours = orderTourFilter ? [orderTourFilter] : tours;
  const dates = [...new Set(scheduledTours.flatMap((tour) =>
    Object.hasOwn(db.routeSchedules, tour) ? db.routeSchedules[tour] : []))].sort();
  if (orderDateFilter && !dates.includes(orderDateFilter)) orderDateFilter = "";
  return {
    tours: '<option value="">Tất cả cung</option>' + tours.map((tour) =>
      `<option value="${esc(tour)}" ${tour === orderTourFilter ? "selected" : ""}>${esc(tour)}</option>`).join(""),
    dates,
  };
}

function refreshOrderListFilters() {
  const filters = orderListFilterOptions();
  $("order-tour-filter").innerHTML = filters.tours;
  $("order-date-filter").textContent = orderDateFilter ? calendarDateLabel(orderDateFilter) : "Tất cả ngày";
}

function openOrderDateFilter(button) {
  const dialog = $("dlg");
  let month = vietnamDate.format(new Date()).slice(0, 7);
  const draw = () => {
    const scheduled = new Set(orderListFilterOptions().dates);
    dialog.innerHTML = `<h3>Chọn ngày khởi hành</h3>
      ${departureCalendar(month, new Set([orderDateFilter]), scheduled)}
      <p class="order-calendar-actions"><button type="button" class="alt" data-clear-order-date>Tất cả ngày</button>
        <button type="button" class="alt" data-close-order-date>Đóng</button></p>`;
    for (const monthButton of dialog.querySelectorAll("[data-schedule-month]")) {
      monthButton.onclick = () => {
        const step = Number(monthButton.dataset.scheduleMonth);
        month = shiftCalendarMonth(month, step);
        draw();
        dialog.querySelector(`[data-schedule-month="${step}"]`)?.focus();
      };
    }
    const select = (date) => {
      orderDateFilter = date;
      dialog.close();
      refreshOrderListFilters();
      $("order-list-rows").innerHTML = orderListRows();
      button.focus();
    };
    for (const dateButton of dialog.querySelectorAll("[data-schedule-date]:enabled")) {
      dateButton.onclick = () => select(dateButton.dataset.scheduleDate);
    }
    dialog.querySelector("[data-clear-order-date]").onclick = () => select("");
    dialog.querySelector("[data-close-order-date]").onclick = () => dialog.close();
  };
  draw();
  dialog.showModal();
}

function orderListStatus(cancelled, hasReserve, activeCount, total, due) {
  const [order, orderTone] = cancelled ? ["Đã hủy", "cancelled"]
    : hasReserve ? (activeCount ? ["Có khách bảo lưu", "partly-reserved"] : ["Bảo lưu", "reserved"])
      : ["Xác nhận", "confirmed"];
  const [payment, tone] = cancelled || !activeCount ? ["—", ""]
    : !total ? ["Không phải thu", "neutral"] : due <= 0 ? ["Đã thanh toán đủ", "paid"]
      : due >= total ? ["Chưa thanh toán", "unpaid"] : ["Thanh toán một phần", "partial"];
  return { order, orderTone, payment, tone };
}

const orderCreatedFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});

function orderCreatedLabel(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? orderCreatedFormatter.format(time) : "—";
}

function newestOrdersFirst(numberedOrders, onlineOrders) {
  const byCode = new Intl.Collator("vi", { numeric: true });
  const createdTime = (order) => Date.parse(order.createdAt) || 0;
  numberedOrders.sort((a, b) => byCode.compare(b.id, a.id));
  onlineOrders.sort((a, b) => createdTime(b) - createdTime(a) || byCode.compare(b.id, a.id));
  const ordered = [];
  let index = 0;
  for (const order of numberedOrders) {
    while (index < onlineOrders.length && createdTime(onlineOrders[index]) > createdTime(order)
      && !order.creatorPending) {
      ordered.push(onlineOrders[index++]);
    }
    ordered.push(order);
  }
  return ordered.concat(onlineOrders.slice(index));
}

function orderListRows() {
  const query = customerName(orderSearch);
  const reservedOrders = new Set(db.credits.map((credit) => credit.order).filter(Boolean));
  const orders = newestOrdersFirst(
    db.orders.map((order) => {
      const active = order.guests.filter((guest) => guest.status === "Xác nhận");
      const activeTotal = active.reduce((sum, guest) => sum + num(guest.price), 0);
      const due = active.reduce((sum, guest) => sum + Math.max(0, num(guest.price) - num(guest.paid)), 0);
      return {
        id: order.id, name: order.rep, phone: order.phone, tour: order.tour, date: order.date,
        count: order.cancelled ? 0 : order.guests.length,
        total: order.cancelled ? 0 : order.guests.reduce((sum, guest) => sum + num(guest.price), 0),
        status: orderListStatus(order.cancelled, order.guests.some((guest) => guest.status === "Bảo lưu"), active.length, activeTotal, due),
        createdAt: legacyOrderCreatedAt[order.id],
        creatorPending: order.captureCreator === true,
        creator: legacyCreators[order.id] ?? order.creator ?? (order.captureCreator ? workspaceViewer : null),
      };
    }),
    staffOrders.map((order) => ({
      id: order.id, name: order.full_name, phone: order.phone, tour: order.tour,
      date: order.departure_date, count: order.guest_count, total: order.total_vnd, creator: order.creator, createdAt: order.created_at,
      status: orderListStatus(order.cancelled, reservedOrders.has(order.id), num(order.guest_count), num(order.total_vnd), staffOutstanding(order)),
    })),
  );
  orders.sort((a, b) => {
    const first = businessCodes.ORD?.[a.id];
    const second = businessCodes.ORD?.[b.id];
    return first && second ? second.localeCompare(first, "en", { numeric: true }) : 0;
  });
  return orders.filter((order) =>
    (!orderTourFilter || order.tour === orderTourFilter) && (!orderDateFilter || order.date === orderDateFilter)
    && customerName([order.id, businessCode("ORD", order.id), order.name, order.phone, order.tour].join(" ")).includes(query))
    .map((order) => `<tr>
      <th scope="row"><a class="order-code" href="${esc(workspaceHref("Đơn hàng", order.id))}" target="_top"
        data-open-order="${esc(order.id)}">${businessCodeMarkup("ORD", order.id)}</a></th>
      <td class="order-customer"><strong title="${esc(order.name || "—")}">${esc(order.name || "—")}</strong>${order.phone ? `<small>${esc(order.phone)}</small>` : ""}</td>
      <td>${coloredTourName(order.tour)}</td><td>${esc(order.date?.split("-").reverse().join("/") || "—")}</td>
      <td class="order-count">${esc(order.count)}</td><td class="order-total">${money(order.total)}</td>
      <td><span class="order-status-pill order-status-pill-${order.status.orderTone}">${esc(order.status.order)}</span></td><td>${order.status.tone
        ? `<span class="payment-pill payment-pill-${order.status.tone}">${esc(order.status.payment)}</span>`
        : esc(order.status.payment)}</td>
      <td class="order-created-at">${esc(orderCreatedLabel(order.createdAt))}</td>
      <td><strong>${esc(order.creator?.name || (order.creator?.email ? "Chưa đặt tên" : "—"))}</strong>
        ${order.creator?.email ? `<small>${esc(order.creator.email)}</small>` : ""}</td>
    </tr>`).join("") || `<tr><td colspan="10">${query || orderTourFilter || orderDateFilter ? "Không tìm thấy đơn phù hợp." : "Chưa có đơn hàng."}</td></tr>`;
}

function renderOrderList() {
  const o = db.orders.find((item) => item.id === selectedOrderId);
  const order = staffOrders.find((item) => item.id === selectedOrderId);
  if (o || order) {
    const current = o ?? order;
    const total = o ? o.guests.filter((guest) => guest.status === "Xác nhận").reduce((sum, guest) => sum + num(guest.price), 0) : num(order.total_vnd);
    const due = o ? o.guests.filter((guest) => guest.status === "Xác nhận").reduce((sum, guest) =>
      sum + Math.max(0, num(guest.price) - num(guest.paid)), 0) : staffOutstanding(order);
    const count = o ? o.guests.filter((guest) => guest.status === "Xác nhận").length : order.guest_count;
    return `<article class="nexa-order-detail" data-order-id="${esc(selectedOrderId)}" ${order ? "data-staff-order" : ""}>
      <header class="nexa-order-head">
        <div>
          <button type="button" class="order-back" data-back-to-orders>← Danh sách đơn hàng</button>
          <h2>${businessCodeMarkup("ORD", current.id)}</h2>
          <p>${coloredTourName(current.tour)} · ${esc((o?.date ?? order?.departure_date)?.split("-").reverse().join("/"))}</p>
        </div>
        <div class="nexa-order-actions">
          ${!current.cancelled ? '<button type="button" class="gold" data-save-detail disabled>Lưu</button>' : ""}
          ${current.cancelled ? '<span class="order-indicator">Đã hủy</span>' : ""}
          ${!current.cancelled ? `<button type="button" class="alt order-cancel" data-cancel-order="${esc(selectedOrderId)}">Hủy đơn</button>` : ""}
        </div>
      </header>
      <div class="nexa-order-grid">
        <div class="nexa-order-content">
          <section class="panel detail-card" data-order-itinerary><h3>Lịch khởi hành và gói</h3><p>Đang tải…</p></section>
          <section class="panel detail-card">
            <div class="detail-card-head"><div><h3>Khách tham gia</h3>
              <p class="detail-guest-count">Số lượng khách <strong data-order-guest-count data-saved-count="${esc(count)}" aria-live="polite">${esc(count)} khách</strong>
                ${!current.cancelled ? '<button type="button" class="alt" data-edit-guest-count hidden>Sửa số lượng</button>' : ""}</p>
            </div><div class="nexa-order-actions">
              ${o && !o.cancelled ? `<button type="button" class="alt" onclick="bulk('${esc(o.id)}')">Thu tiền nhóm</button>` : ""}
              ${!current.cancelled ? `<button type="button" class="alt" data-guest-form-order="${esc(current.id)}" aria-haspopup="dialog">Form khách hàng</button>` : ""}
            </div></div>
            <div data-expanded-guests></div>
            ${o ? `<div class="scroll"><table class="detail-guests-table"><thead><tr><th>Khách</th><th>Gói</th><th>Giá</th><th>Đã trả</th><th>Còn lại</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${o.guests.map((g) => `<tr><td><span data-guest-name>${esc(g.name)}</span> <small>${businessCodeMarkup("BK", g.id)}</small>${contractNumberLabel(o.id, g.id)}</td><td data-label="Gói" data-guest-service>${esc(serviceLabel(g.service) || "—")}</td><td data-label="Giá" data-guest-price="${num(g.price)}">${money(g.price)}</td><td data-label="Đã trả" data-guest-paid>${money(g.paid)}</td><td data-label="Còn lại" data-guest-due>${money(g.status === "Xác nhận" ? g.price - g.paid : 0)}</td><td data-label="Trạng thái">${g.status}</td><td><div class="guest-row-actions">${g.status === "Xác nhận" ? `<button class="alt" onclick="pay('${o.id}','${g.id}')">Thu tiền</button> <button onclick="reserve('${o.id}','${g.id}')">Bảo lưu</button>` : ""}${!o.cancelled && g.status === "Xác nhận" ? guestPencil(g.id,g.name,g.phone ?? g.profile?.phone,g.service,g.paid) : ""}</div></td></tr>`).join("")}</tbody></table></div>${inlinePayment(o)}` : '<div data-staff-order-detail aria-live="polite"></div>'}
          </section>
        </div>
        <div class="nexa-order-side">
          <section class="panel detail-card" data-order-contact="${esc(current.id)}"><h3>Người đại diện</h3><p>Đang tải…</p></section>
          <section class="panel detail-card detail-finance">
            <h3>Thanh toán</h3>
            <div data-expanded-payments></div>
            <dl><div><dt>Giá trị đơn</dt><dd data-preview-order-total>${money(total)}</dd></div>
              <div><dt>Đã thanh toán</dt><dd data-preview-order-paid>${money(Math.max(0, total - due))}</dd></div>
              <div><dt>Còn phải thu</dt><dd data-preview-order-due>${money(due)}</dd></div></dl>
          </section>
        </div>
      </div>
      <section class="panel detail-card detail-history" data-order-changes="${esc(selectedOrderId)}"></section>
    </article>`;
  }
  if (selectedOrderId) {
    return '<p class="panel" role="status">Không tìm thấy đơn hàng.</p>'
      + '<button type="button" class="order-back" data-back-to-orders>← Danh sách đơn hàng</button>';
  }
  const filters = orderListFilterOptions();
  return `<section class="panel order-list">
    <div class="order-list-toolbar order-search-toolbar">
      <label for="order-search">Tìm đơn hàng</label>
      <input type="search" id="order-search" placeholder="Mã đơn, khách hàng, số điện thoại hoặc cung" value="${esc(orderSearch)}">
      <button type="button" class="gold" onclick="go('Tạo đơn')">+ Tạo đơn</button>
      <button type="button" class="alt order-filters-toggle" aria-expanded="${orderFiltersExpanded}"
        aria-controls="order-list-filters" onclick="orderFiltersExpanded = !orderFiltersExpanded; this.setAttribute('aria-expanded', String(orderFiltersExpanded))">
        Bộ lọc
      </button>
      <div class="order-list-filters" id="order-list-filters">
        <label>Cung<select id="order-tour-filter">${filters.tours}</select></label>
        <div class="order-calendar-filter"><span id="order-date-label">Ngày khởi hành</span>
          <button type="button" class="alt" id="order-date-filter" aria-haspopup="dialog" aria-labelledby="order-date-label order-date-filter"
            >${orderDateFilter ? esc(calendarDateLabel(orderDateFilter)) : "Tất cả ngày"}</button></div>
      </div>
    </div>
    <p class="mobile-table-hint" id="orders-scroll-hint">Vuốt ngang để xem thêm cột</p>
    <div class="scroll" tabindex="0" role="region" aria-label="Bảng đơn hàng" aria-describedby="orders-scroll-hint"><table>
      <thead><tr><th scope="col">Mã đơn</th><th scope="col" class="order-customer">Khách hàng</th><th scope="col">Cung</th>
        <th scope="col">Ngày khởi hành</th><th scope="col">Số khách</th><th scope="col">Giá trị đơn</th>
        <th scope="col">Tình trạng đơn hàng</th><th scope="col">Tình trạng thanh toán</th><th scope="col">Thời gian tạo đơn</th><th scope="col">Người tạo đơn</th></tr></thead>
      <tbody id="order-list-rows">${orderListRows()}</tbody>
    </table></div>
  </section>`;
}

const orderChangeLabels = { tracking_profile: "Khách điền thông tin qua Tracking", internal_guest_profile: "Nhập hồ sơ khách trong Admin", clear_guest_profile: "Xóa thông tin khách khỏi suất", order_detail: "Sửa chi tiết đơn", itinerary: "Đổi cung / ngày / gói", contact: "Sửa thông tin người đại diện", payment_adjustment: "Điều chỉnh số tiền đã trả", reserve: "Bảo lưu", refund: "Ghi nhận hoàn tiền", order_cancelled: "Hủy đơn" };
orderChangeLabels.internal_guest_note = "Cập nhật ghi chú nội bộ";

async function loadOrderHistory(panel) {
  panel.textContent = "Đang tải lịch sử đơn…";
  try {
    const response = await workspaceFetch("/api/admin/workspace?orderChanges=" + encodeURIComponent(panel.dataset.orderChanges));
    const context = await response.json();
    if (!response.ok) throw new Error(context.error);
    renderOrderHistory(panel, context);
  } catch (error) {
    panel.textContent = error.message || "Chưa tải được lịch sử đơn.";
  }
}

function departureOptions(tour, current = "") {
  const dates = Object.hasOwn(db.routeSchedules, tour) ? db.routeSchedules[tour] : [];
  return `<option value="">${dates.length ? "Chọn ngày khởi hành" : "Cung này chưa có lịch khởi hành"}</option>`
    + [...new Set([...dates, ...(current ? [current] : [])])].sort().map((date) =>
      `<option value="${esc(date)}" ${date === current ? "selected" : ""}>${esc(date.split("-").reverse().join("/"))}</option>`).join("");
}

function renderOrderHistory(panel, context) {
  const activeGuests = context.guests.filter((guest) => guest.active);
  const guestOptions = activeGuests.map((guest) => `<option value="${esc(guest.id)}">${esc(guest.name)} · ${esc(serviceLabel(guest.service))}</option>`).join("");
  const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
  const itinerary = $("main").querySelector("[data-order-itinerary]");
  if (itinerary && panel.isConnected) {
    orderDetailCatalog.set(context.code, context);
    itinerary.innerHTML = `<h3>Cung, lịch khởi hành và gói</h3>
      ${context.canChange && activeGuests.length ? `<form data-detail-draft="itinerary" data-version="${esc(context.version)}">
        <div class="detail-itinerary-fields">
          <label>Cung đường<select name="tour">${[...new Set([context.tour, ...db.routes])].filter(Boolean)
            .map((tour) => `<option value="${esc(tour)}" ${tour === context.tour ? "selected" : ""}>${esc(tour)}</option>`).join("")}</select></label>
          <label>Ngày khởi hành<select name="date" required>${departureOptions(context.tour, context.date)}</select></label>
        </div>
      </form>` : `<p>${esc(context.date)}</p>`}`;
    const itineraryForm = itinerary.querySelector("form");
    if (itineraryForm) {
      const draft = orderDetailDrafts.get(context.code + ":itinerary");
      const tour = draft?.get("tour") ?? context.tour;
      itineraryForm.elements.date.innerHTML = departureOptions(tour, tour === context.tour ? context.date : "");
      itineraryForm.dataset.originalTour = context.tour;
      itineraryForm.dataset.originalDate = context.date;
      restoreDetailDraft(itineraryForm, context.code, "itinerary");
      itineraryForm.onsubmit = (event) => { event.preventDefault(); void saveOrderDetail(); };
    }
    renderExpandedOrder(context);
    updateDetailSave();
  }
  panel.innerHTML = `<h3>Lịch sử thay đổi</h3>
    <p data-change-status role="status"></p>
    ${context.history.length ? `<ul>${context.history.map((entry) => `<li>
      <strong>${esc(entry.actor_name || entry.actor_email || "Tài khoản cũ")}</strong> · ${esc(entry.changes?.documentsSigned ? "Khách gửi hồ sơ và ký hai văn bản qua Tracking" : orderChangeLabels[entry.action] ?? entry.action)} · ${time.format(new Date(entry.at))}
      ${entry.changes.date ? `<div>Ngày ${esc(entry.changes.date.join(" → "))}</div>` : ""}
      ${entry.changes.tour ? `<div>Cung ${esc(entry.changes.tour.join(" → "))}</div>` : ""}
      ${entry.changes.fields?.length ? `<div>${esc(entry.changes.fields.map((field) => ({ name: "Tên người đại diện", phone: "Số điện thoại", source: "Nguồn khách" }[field] ?? field)).join(", "))}</div>` : ""}
      ${entry.changes.payments?.map((guest) => `<div>${esc(guest.name)} · ${money(guest.before)} → ${money(guest.after)}</div>`).join("") ?? ""}
      ${entry.changes.campaign?.[0] !== entry.changes.campaign?.[1] ? `<div>Chiến dịch · ${esc(entry.changes.campaign.join(" → "))}</div>` : ""}
      ${entry.changes.groupDiscount?.[0] !== entry.changes.groupDiscount?.[1] ? `<div>Giảm giá nhóm · ${esc(entry.changes.groupDiscount.join("% → "))}%</div>` : ""}
      ${entry.changes.guestDetails?.map((guest) => `<div>${esc(guest.name)} · ${guest.removed ? "Bỏ khách" : guest.added ? "Thêm khách" :
        `Giá ${guest.price.map(money).join(" → ")} · Cọc ${guest.deposit.map(money).join(" → ")} · Giảm cá nhân ${guest.discount.map(money).join(" → ")}
          ${guest.credit[0] !== guest.credit[1] ? ` · Mã bảo lưu ${esc(guest.credit.map((value) => value || "—").join(" → "))}` : ""}`}</div>`).join("") ?? ""}
      ${entry.changes.receiptIds?.length ? `<div>Sửa người thanh toán / ghi chú · ${esc(entry.changes.receiptIds.join(", "))}</div>` : ""}
      ${entry.changes.guestContacts?.map((guest) => `<div>Thông tin khách · ${esc(guest.name)}</div>`).join("") ?? ""}
      ${entry.changes.guests?.map((item) => `<div>${esc(context.guests.find((g) => g.id === item.booking)?.name ?? item.booking)}:
        ${esc(item.service.map(serviceLabel).join(" → "))} · ${item.price.map(money).join(" → ")}</div>`).join("") ?? ""}
      ${entry.changes.amount != null ? `<div>${esc(entry.changes.credit)} · ${money(entry.changes.amount)} · ${esc(entry.changes.note)}</div>` : ""}
    </li>`).join("")}</ul>` : "<p>Chưa có thay đổi được ghi nhận.</p>"}
    ${context.canChange && activeGuests.length && !db.orders.some((order) => order.id === context.code)
      ? `<details hidden data-detail-reservation><summary>Bảo lưu</summary><form data-save-order-change="reserve">
      <label>Khách bảo lưu<select name="booking" required><option value="">Chọn khách</option>${guestOptions}</select></label>
      <label>Hạn bảo lưu<input type="date" name="expiry"></label>
      <label>Lý do<input name="note" required maxlength="500"></label><button type="submit">Lưu</button></form></details>` : ""}
    ${context.canRefund && context.credits.some((credit) => credit.balance > 0) ? `<details><summary>Ghi nhận hoàn tiền</summary>
      <form data-save-order-change="refund"><label>Khoản bảo lưu<select name="credit" required><option value="">Chọn khoản bảo lưu</option>
        ${context.credits.filter((credit) => credit.balance > 0).map((credit) => `<option value="${esc(credit.id)}">${esc(businessCode("BL", credit.id))} · ${esc(credit.name)} · ${money(credit.balance)}</option>`).join("")}</select></label>
      <label>Số tiền đã hoàn<input name="amount" data-money inputmode="numeric" required></label>
      <label>Mã giao dịch hoặc lý do<input name="note" required maxlength="500"></label>
      <button type="submit">Lưu</button></form></details>` : ""}`;
  for (const form of panel.querySelectorAll("[data-save-order-change]")) form.onsubmit = async (event) => {
    event.preventDefault();
    const status = form.querySelector("[data-change-status]") ?? panel.querySelector("[data-change-status]");
    if (pendingWorkspace || savingWorkspace || savingOrderDetail) {
      status.textContent = "Chờ thao tác đang lưu hoàn tất.";
      return;
    }
    const fields = Object.fromEntries(new FormData(form));
    if (fields.amount !== undefined) {
      const amount = parseMoney(fields.amount);
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        status.textContent = "Nhập số tiền hoàn hợp lệ.";
        return;
      }
      fields.amount = String(amount);
    }
    const button = form.querySelector("button");
    savingOrderDetail = true;
    button.disabled = true;
    try {
      const response = await workspaceFetch("/api/admin/workspace", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_change", orderId: context.code, version: context.version,
          change: form.dataset.saveOrderChange, fields }),
      });
      const updated = await response.json();
      if (!response.ok) throw new Error(updated.error);
      await loadWorkspace();
      const current = $("main").querySelector("[data-order-changes]");
      if (current?.dataset.orderChanges === context.code) renderOrderHistory(current, updated);
      workspaceStatus("Đã lưu thay đổi trên Supabase.", "success");
    } catch (error) {
      status.textContent = error.message || "Chưa lưu được thay đổi.";
    } finally {
      savingOrderDetail = false;
      button.disabled = false;
    }
  };
}

function cancelSharedOrder(button) {
  if (button.disabled || $("cancelOrderDialog")) return;
  const orderId = button.dataset.cancelOrder;
  const dialog = document.createElement("dialog");
  dialog.id = "cancelOrderDialog";
  dialog.setAttribute("aria-labelledby", "cancelOrderTitle");
  dialog.innerHTML = `<form>
    <h3 id="cancelOrderTitle">Hủy đơn ${esc(businessCode("ORD", orderId))}?</h3>
    <p>Khách sẽ rời danh sách chuyến. Hồ sơ khách và lịch sử giao dịch vẫn được lưu.</p>
    <p role="status"></p>
    <div class="cancel-order-actions">
      <button type="button" class="alt" autofocus>Quay lại</button>
      <button type="submit" class="confirm-order-cancel">Xác nhận hủy</button>
    </div>
  </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  const status = form.querySelector("[role=status]");
  const back = form.querySelector('button[type="button"]');
  const submit = form.querySelector('button[type="submit"]');
  back.onclick = () => dialog.close();
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.addEventListener("cancel", (event) => {
    if (submit.disabled) event.preventDefault();
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (pendingWorkspace || savingWorkspace || savingOrderDetail) {
      status.textContent = "Chờ thao tác lưu hoàn tất rồi thử lại.";
      return;
    }
    back.disabled = submit.disabled = true;
    status.textContent = "Đang hủy đơn…";
    try {
      const detail = await workspaceFetch("/api/admin/workspace?editOrder=" + encodeURIComponent(orderId));
      const current = await detail.json();
      if (!detail.ok) throw new Error(current.error);
      const result = await workspaceFetch("/api/admin/workspace", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", orderId, version: current.version }),
      });
      if (!result.ok) throw new Error((await result.json()).error);
      dialog.close();
      await loadWorkspace({ savedMessage: "Đã hủy đơn trên Supabase." });
    } catch (error) {
      status.textContent = error.message || "Chưa hủy được đơn.";
    } finally {
      back.disabled = submit.disabled = false;
    }
  };
  dialog.showModal();
}

const orderDetailDrafts = new Map();
const orderGuestDrafts = new Map();
const orderDetailCatalog = new Map();
const orderReceiptDrafts = new Map();
let savingOrderDetail = false;

function updateDetailSave() {
  const guests = orderGuestDrafts.get(selectedOrderId);
  const count = $("main").querySelector("[data-order-guest-count]");
  if (count) {
    const change = [...(guests?.values() ?? [])].reduce((total, guest) =>
      total + (guest.removed ? -1 : guest.added ? 1 : 0), 0);
    count.textContent = `${Number(count.dataset.savedCount) + change} khách${change ? " (chưa lưu)" : ""}`;
  }
  previewOrderPrices(guests);
  const button = $("main").querySelector("[data-save-detail]");
  if (button) button.disabled = savingOrderDetail ||
    !guests?.size && !orderReceiptDrafts.get(selectedOrderId)?.size &&
    !["contact", "itinerary", "options"].some((kind) => orderDetailDrafts.has(selectedOrderId + ":" + kind));
}

function previewOrderPrices(drafts) {
  const main = $("main");
  const group = main.querySelector('[data-detail-draft="options"] [name="groupDiscount"]');
  const context = orderDetailCatalog.get(selectedOrderId);
  const itinerary = main.querySelector('[data-detail-draft="itinerary"]');
  if (!group?.validity.valid || !context?.expanded || !itinerary) return;
  const percent = Number(group.value);
  const changed = percent !== Number(context.expanded.groupDiscount);
  const { tour, date } = itinerary.elements;
  const rates = Object.hasOwn(context.tours ?? {}, tour.value) ? context.tours[tour.value] : [];
  const rate = rates.filter((entry) => entry.from <= date.value).at(-1);
  const pencils = main.querySelectorAll("tr [data-edit-detail-guest]");
  if (!pencils.length) return;
  let total = 0, paidTotal = 0, due = 0;
  for (const pencil of pencils) {
    const id = pencil.dataset.editDetailGuest;
    const row = pencil.closest("tr");
    const priceCell = row.querySelector("[data-guest-price]");
    if (!priceCell) continue;
    const draft = drafts?.get(id);
    const originalPrice = Number(priceCell.dataset.guestPrice);
    const manualPrice = draft?.price;
    const savedDiscount = Number(context.expanded.guests[id]?.discount ?? 0);
    const discount = draft?.discount ?? savedDiscount;
    const service = draft?.service ?? pencil.dataset.service;
    const listed = rate?.amounts?.[service];
    const reprice = changed || discount !== savedDiscount;
    const price = manualPrice !== undefined && manualPrice !== originalPrice ? manualPrice
      : reprice && listed != null ? Math.max(0, Math.round(Number(listed) * (100 - percent) / 100 - discount))
        : originalPrice;
    const paid = draft?.paid ?? Number(pencil.dataset.paid);
    const remaining = Math.max(0, price - paid);
    priceCell.textContent = money(price);
    const dueCell = row.querySelector("[data-guest-due]");
    if (dueCell) dueCell.textContent = money(remaining);
    if (draft?.removed) continue;
    total += price;
    paidTotal += paid;
    due += remaining;
  }
  main.querySelector("[data-preview-order-total]").textContent = money(total);
  main.querySelector("[data-preview-order-paid]").textContent = money(paidTotal);
  main.querySelector("[data-preview-order-due]").textContent = money(due);
}

function guestPencil(id, name, phone, service, paid) {
  return `<button type="button" class="alt guest-pencil" data-edit-detail-guest="${esc(id)}"
    data-name="${esc(name)}" data-phone="${esc(phone)}" data-service="${esc(service)}" data-paid="${num(paid)}" aria-label="Sửa khách ${esc(name)}" title="Sửa khách">
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <path d="m14 6 4 4M5 19l4-.8L19 8.2l-4-4L5 14.2 5 19z"/>
    </svg></button>`;
}

function renderExpandedOrder(context) {
  if (!context.expanded || !context.canChange || $("main").querySelector("[data-save-detail]") === null) return;
  const { campaign, groupDiscount, receipts } = context.expanded;
  const info = $("main").querySelector("[data-expanded-guests]");
  if (!info) return;
  const drafts = orderGuestDrafts.get(context.code) ?? new Map();
  const editCount = $("main").querySelector("[data-edit-guest-count]");
  if (editCount) editCount.hidden = false;
  const itineraryPanel = $("main").querySelector("[data-order-itinerary]");
  if (!itineraryPanel.querySelector('[data-detail-draft="options"]')) itineraryPanel.insertAdjacentHTML("beforeend", `<form data-detail-draft="options" data-version="${esc(context.version)}" class="detail-itinerary-fields">
    <label>Chiến dịch<input name="campaign" maxlength="250" value="${esc(campaign)}"></label>
    <label>Giảm giá nhóm (%)<input type="number" name="groupDiscount" min="0" max="100" step="any" value="${esc(groupDiscount)}" required></label>
  </form>`);
  info.innerHTML = `<p><button type="button" class="alt" data-add-detail-guest>+ Thêm khách</button></p>
  ${[...drafts].filter(([, guest]) => guest.added || guest.removed).map(([id, guest]) => guest.added
    ? `<p>${esc(guest.name)} · Chờ thêm ${guestPencil(id, guest.name, guest.phone, guest.service, guest.paid)}</p>`
    : `<p>${esc(guest.original.name)} · Chờ bỏ <button type="button" class="alt" data-undo-detail-guest="${esc(id)}">Hoàn tác</button></p>`).join("")}`;
  const form = itineraryPanel.querySelector('[data-detail-draft="options"]');
  form.onsubmit = (event) => { event.preventDefault(); void saveOrderDetail(); };
  restoreDetailDraft(form, context.code, "options");
  const payments = $("main").querySelector("[data-expanded-payments]");
  payments.innerHTML = receipts.length ? `<details><summary>Người thanh toán và ghi chú</summary>
    ${receipts.map((receipt) => `<p>${businessRecordLink("Kế toán", "PAY", receipt.id)} · ${esc(receipt.payer || "Người thanh toán")} · ${money(receipt.amount)}
      <button type="button" class="alt" data-edit-detail-receipt="${esc(receipt.id)}">Sửa giao dịch</button></p>`).join("")}</details>` : "";
}

function openGuestCount() {
  const orderId = selectedOrderId;
  const context = orderDetailCatalog.get(orderId);
  if (savingOrderDetail || !context?.expanded || !context.canChange) return;
  const drafts = orderGuestDrafts.get(orderId) ?? new Map();
  const existing = context.guests.filter((guest) => guest.active && !drafts.get(guest.id)?.removed);
  const added = [...drafts].filter(([, guest]) => guest.added);
  const count = existing.length + added.length;
  const itinerary = $("main").querySelector('[data-detail-draft="itinerary"]');
  const tour = itinerary?.elements.tour.value ?? context.tour;
  const date = itinerary?.elements.date.value ?? context.date;
  const rates = context.tours?.[tour];
  const services = rates?.filter((rate) => rate.from <= date).at(-1)?.services ?? (rates ? [] : context.services);
  const dialog = $("dlg");
  dialog.innerHTML = `<h3>Sửa số lượng khách</h3><form id="guestCountForm">
    <label>Số lượng khách<input type="number" name="quantity" value="${count}" min="1" max="100" step="1" required></label>
    <div data-quantity-fields></div>
    <p class="muted" data-quantity-status role="status">Sau khi xác nhận, bấm Lưu ở đầu trang chi tiết đơn.</p>
    <button type="submit">Xác nhận</button> <button type="button" class="alt" data-close-guest-edit>Đóng</button>
  </form>`;
  const form = $("guestCountForm");
  const fields = form.querySelector("[data-quantity-fields]");
  const status = form.querySelector("[data-quantity-status]");
  const quantity = form.elements.quantity;
  const updateFields = () => {
    if (!quantity.validity.valid) { fields.replaceChildren(); return; }
    const difference = Number(quantity.value) - count;
    if (difference > 0) {
      fields.innerHTML = services.length ? Array.from({ length: difference }, (_, index) => `<fieldset data-new-quantity-guest>
        <legend>Khách thêm ${index + 1}</legend>
        <label>Họ tên<input name="name" maxlength="120" required></label>
        <label>Số điện thoại<input name="phone" type="tel" maxlength="24"></label>
        <label>Gói dịch vụ<select name="service" required>${services.map((service) =>
          `<option value="${esc(service)}">${esc(serviceLabel(service))}</option>`).join("")}</select></label></fieldset>`).join("")
        : '<p>Chọn cung và ngày có bảng giá để thêm khách.</p>';
    } else if (difference < 0) {
      const removable = [...existing.map((guest) => [guest.id, drafts.get(guest.id)?.name ?? guest.name]), ...added.map(([id, guest]) => [id, guest.name])];
      fields.innerHTML = `<p>Chọn ${-difference} khách cần bỏ khỏi đơn.</p>${removable.map(([id, name]) =>
        `<label><input type="checkbox" name="remove" value="${esc(id)}"> ${esc(name)}</label>`).join("")}`;
    } else fields.replaceChildren();
  };
  quantity.oninput = updateFields;
  form.querySelector("[data-close-guest-edit]").onclick = () => dialog.close();
  form.onsubmit = (event) => {
    event.preventDefault();
    const difference = Number(quantity.value) - count;
    if (difference > 0) {
      const guests = [...form.querySelectorAll("[data-new-quantity-guest]")];
      if (guests.length !== difference) { status.textContent = "Chọn cung và ngày có bảng giá để thêm khách."; return; }
      if (guests.some((guest) => !guest.querySelector('[name="name"]').value.trim())) {
        status.textContent = "Nhập họ tên của từng khách thêm.";
        return;
      }
      for (const guest of guests) drafts.set(crypto.randomUUID(), {
        name: guest.querySelector('[name="name"]').value.trim(),
        phone: guest.querySelector('[name="phone"]').value.trim(),
        service: guest.querySelector('[name="service"]').value,
        paid: 0, deposit: 0, discount: 0, credit: "", added: true, version: context.version,
      });
    } else if (difference < 0) {
      const removal = new FormData(form).getAll("remove");
      if (removal.length !== -difference) { status.textContent = `Chọn đúng ${-difference} khách cần bỏ.`; return; }
      for (const id of removal) {
        if (drafts.get(id)?.added) drafts.delete(id);
        else drafts.set(id, { removed: true, original: existing.find((guest) => guest.id === id), version: context.version });
      }
    }
    if (drafts.size) orderGuestDrafts.set(orderId, drafts);
    else orderGuestDrafts.delete(orderId);
    renderExpandedOrder(context);
    for (const pencil of $("main").querySelectorAll("[data-edit-detail-guest]")) renderDetailGuestDraft(pencil);
    updateDetailSave();
    dialog.close();
  };
  dialog.showModal();
}

function openDetailReceipt(id) {
  const orderId = selectedOrderId;
  const context = orderDetailCatalog.get(orderId);
  const original = context?.expanded?.receipts.find((receipt) => receipt.id === id);
  if (!original || savingOrderDetail) return;
  const drafts = orderReceiptDrafts.get(orderId) ?? new Map();
  const receipt = drafts.get(id) ?? original;
  const dialog = $("dlg");
  dialog.innerHTML = `<h3>Sửa thông tin giao dịch</h3><form id="detailReceiptForm">
    <label>Người thanh toán<input name="payer" value="${esc(receipt.payer)}" required maxlength="250"></label>
    <label>Mã giao dịch / ghi chú<input name="ref" value="${esc(receipt.ref)}" maxlength="500"></label>
    <button type="submit">Xác nhận</button> <button type="button" class="alt" data-close-guest-edit>Đóng</button>
  </form>`;
  dialog.querySelector("[data-close-guest-edit]").onclick = () => dialog.close();
  $("detailReceiptForm").onsubmit = (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (!fields.payer.trim()) return;
    drafts.set(id, { ...fields, version: context.version });
    orderReceiptDrafts.set(orderId, drafts);
    updateDetailSave();
    dialog.close();
  };
  dialog.showModal();
}

function openDetailGuest(button, adding = false) {
  if (savingOrderDetail) return;
  const orderId = selectedOrderId;
  const context = orderDetailCatalog.get(orderId);
  if (!context) return workspaceStatus("Chờ tải xong chi tiết đơn.");
  const itinerary = $("main").querySelector('[data-detail-draft="itinerary"]');
  const id = adding ? crypto.randomUUID() : button.dataset.editDetailGuest;
  const options = context.expanded?.guests[id] ?? {};
  const original = { name: button.dataset.name ?? "", phone: button.dataset.phone ?? "",
    service: button.dataset.service ?? "", paid: Number(button.dataset.paid ?? 0),
    price: options.price, deposit: options.deposit ?? 0, discount: options.discount ?? 0, credit: options.credit ?? "" };
  const staged = orderGuestDrafts.get(orderId)?.get(id);
  const draft = staged && !staged.removed ? staged : original;
  const isNew = adding || draft.added;
  const tour = itinerary?.elements.tour.value ?? context.tour;
  const date = itinerary?.elements.date.value ?? context.date;
  const rates = context.tours?.[tour];
  const eligible = rates?.filter((rate) => rate.from <= date).at(-1)?.services ?? (rates ? [] : context.services);
  const available = tour === context.tour ? eligible.filter((key) => context.services.includes(key)) : eligible;
  const services = [...new Set([draft.service, ...available])].filter(Boolean);
  const dialog = $("dlg");
  dialog.innerHTML = `<h3>${isNew ? "Thêm khách tham gia" : "Sửa khách tham gia"}</h3><form id="detailGuestForm">
    <label>Họ tên<input name="name" value="${esc(draft.name)}" required maxlength="120"></label>
    <label>Số điện thoại<input name="phone" type="tel" value="${esc(draft.phone)}" maxlength="24"></label>
    <label>Số tiền đã trả<input name="paid" inputmode="numeric" data-money value="${formatMoney(draft.paid)}" required></label>
    <label>Gói dịch vụ<select name="service" ${itinerary ? "" : "disabled"} required>${services.map((service) =>
      `<option value="${esc(service)}" ${service === draft.service ? "selected" : ""}>${esc(serviceLabel(service))}</option>`).join("")}</select></label>
    ${context.expanded ? `<div class="detail-itinerary-fields">${[
      ["price", "Giá khách", draft.price], ["deposit", "Cọc yêu cầu", draft.deposit], ["discount", "Giảm cá nhân", draft.discount],
    ].map(([key, label, value]) => `<label>${label}<input name="${key}" inputmode="numeric" data-money
        value="${value == null ? "" : formatMoney(value)}" ${key === "price" ? 'placeholder="Theo bảng giá"' : "required"}></label>`).join("")}
    <label>Mã bảo lưu<select name="credit"></select></label></div>` : ""}
    <p class="muted">Sau khi xác nhận, bấm Lưu ở đầu trang chi tiết đơn.</p>
    <button class="gold" type="submit">Xác nhận</button>
    <button type="button" class="alt" data-close-guest-edit>Đóng</button>
    ${context.expanded ? '<button type="button" class="alt" data-remove-detail-guest>Bỏ khách</button>' : ""}
  </form>`;
  dialog.querySelector("[data-close-guest-edit]").onclick = () => dialog.close();
  const editForm = $("detailGuestForm");
  const creditSelect = editForm.elements.credit;
  if (creditSelect) {
    const fillCredits = (current) => {
      const phone = normalize(editForm.elements.phone.value);
      creditSelect.innerHTML = '<option value="">Không áp dụng</option>' + db.credits
        .filter((credit) => credit.id === current || (phone && valid(credit) && normalize(credit.phone) === phone))
        .map((credit) => `<option value="${esc(credit.id)}">${esc(businessCode("BL", credit.id))} · ${money(balance(credit))}</option>`).join("");
      if (current && ![...creditSelect.options].some((option) => option.value === current)) creditSelect.add(new Option(current, current));
      creditSelect.value = current;
    };
    fillCredits(draft.credit);
    editForm.elements.phone.addEventListener("change", () => fillCredits(creditSelect.value));
  }
  const guests = orderGuestDrafts.get(orderId) ?? new Map();
  function finish() {
    if (guests.size) orderGuestDrafts.set(orderId, guests);
    else orderGuestDrafts.delete(orderId);
    if (!isNew) renderDetailGuestDraft(button);
    renderExpandedOrder(context);
    updateDetailSave();
    dialog.close();
  }
  const remove = editForm.querySelector("[data-remove-detail-guest]");
  if (remove) remove.onclick = () => {
    if (isNew) guests.delete(id);
    else guests.set(id, { removed: true, original, version: context.version });
    finish();
  };
  for (const input of editForm.querySelectorAll("[data-money]")) {
    input.oninput = () => input.setCustomValidity("");
  }
  editForm.onsubmit = (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(editForm));
    fields.service ??= draft.service;
    fields.name = fields.name.trim();
    fields.phone = fields.phone.trim();
    if (!fields.name) return;
    for (const key of ["paid", "price", "deposit", "discount"]) {
      if (!Object.hasOwn(fields, key)) continue;
      if (key === "price" && !fields[key].trim()) { delete fields[key]; continue; }
      fields[key] = parseMoney(fields[key]);
      if (!Number.isSafeInteger(fields[key]) || fields[key] < 0 || fields[key] >= 1e15) {
        const input = editForm.elements[key];
        input.setCustomValidity("Nhập số tiền hợp lệ.");
        input.reportValidity();
        return;
      }
    }
    const baseline = draft.original ?? original;
    if (isNew || Object.entries(fields).some(([key, value]) => value !== baseline[key])) {
      guests.set(id, { ...fields, added: isNew, original: baseline, version: context.version });
    } else guests.delete(id);
    finish();
  };
  dialog.showModal();
}

function renderDetailGuestDraft(button) {
  const value = orderGuestDrafts.get(selectedOrderId)?.get(button.dataset.editDetailGuest);
  const row = button.closest("tr");
  if (!row) return;
  row.classList.toggle("guest-pending-removal", Boolean(value?.removed));
  row.querySelector("[data-guest-name]").textContent = value?.name ?? button.dataset.name;
  const service = row.querySelector("[data-guest-service]");
  if (service) service.textContent = serviceLabel(value?.service ?? button.dataset.service) || "—";
  const paid = row.querySelector("[data-guest-paid]");
  if (paid) paid.textContent = money(value?.paid ?? Number(button.dataset.paid));
  const phone = row.querySelector("[data-guest-phone]");
  if (phone) phone.textContent = (value?.phone ?? button.dataset.phone) || "—";
  button.classList.toggle("guest-edit-pending", Boolean(value));
}

async function saveOrderDetail() {
  if (savingOrderDetail || !selectedOrderId) return;
  if (pendingWorkspace || savingWorkspace) {
    workspaceStatus("Chờ thao tác đang lưu hoàn tất.");
    return;
  }
  const orderId = selectedOrderId;
  const body = { action: "save_detail", mergeFields: true, orderId: orderDetailCatalog.get(orderId)?.id ?? orderId };
  const versions = new Set();
  for (const kind of ["contact", "itinerary", "options"]) {
    if (!orderDetailDrafts.has(orderId + ":" + kind)) continue;
    const form = $("main").querySelector(`form[data-detail-draft="${kind}"]`);
    if (!form) return;
    if (!form.reportValidity()) return;
    body[kind] = Object.fromEntries(orderDetailDrafts.get(orderId + ":" + kind));
    versions.add(Number(form.dataset.version));
  }
  const guests = orderGuestDrafts.get(orderId);
  if (guests?.size) {
    const contacts = {};
    const services = {};
    const paid = {};
    const extraGuests = {};
    const add = [];
    const remove = [];
    for (const [id, guest] of guests) {
      versions.add(guest.version);
      if (guest.removed) { remove.push(id); continue; }
      if (guest.added) {
        const { original, version, added, ...fields } = guest;
        add.push(fields);
        continue;
      }
      const extra = Object.fromEntries(["price", "deposit", "discount", "credit"]
        .filter((key) => guest[key] !== undefined && guest[key] !== guest.original[key]).map((key) => [key, guest[key]]));
      if (Object.keys(extra).length) extraGuests[id] = extra;
      if (guest.name !== guest.original.name || guest.phone !== guest.original.phone) {
        contacts[id] = Object.fromEntries(["name", "phone"].filter((key) => guest[key] !== guest.original[key]).map((key) => [key, guest[key]]));
      }
      if (guest.service !== guest.original.service) services[id] = guest.service;
      if (guest.paid !== guest.original.paid) paid[id] = { before: guest.original.paid, amount: guest.paid };
    }
    if (Object.keys(extraGuests).length || add.length || remove.length) {
      body.options = { ...body.options, guests: extraGuests, add, remove };
    }
    if (Object.keys(paid).length) body.paid = paid;
    if (Object.keys(contacts).length) body.contact = { ...body.contact, guests: contacts };
    if (Object.keys(services).length) {
      const form = $("main").querySelector('[data-detail-draft="itinerary"]');
      if (!form || !form.reportValidity()) return;
      body.itinerary = { ...body.itinerary, services };
      versions.add(Number(form.dataset.version));
    }
  }
  const receipts = orderReceiptDrafts.get(orderId);
  if (receipts?.size) {
    body.options = { ...body.options, receipts: Object.fromEntries([...receipts].map(([id, { version, ...fields }]) => {
      versions.add(version);
      return [id, fields];
    })) };
  }
  if (body.itinerary && orderDetailCatalog.get(orderId)?.expanded) body.options ??= {};
  if (versions.size === 0) return;
  const protectedChange = body.paid || body.options?.receipts || body.options?.add?.length || body.options?.remove?.length ||
    Object.values(body.options?.guests ?? {}).some((guest) => Object.hasOwn(guest, "credit"));
  if (versions.size !== 1 && protectedChange) {
    workspaceStatus("Đơn vừa thay đổi ở thiết bị khác. Mở lại chi tiết trước khi lưu.", "error");
    return;
  }
  body.version = Math.min(...versions);
  const inputs = $("main").querySelectorAll("[data-detail-draft] input, [data-detail-draft] select");
  savingOrderDetail = true;
  for (const input of inputs) input.disabled = true;
  updateDetailSave();
  workspaceStatus("Đang cập nhật đơn trên Supabase…", "pending");
  try {
    const response = await workspaceFetch("/api/admin/workspace", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error((await response.json()).error);
    for (const kind of ["contact", "itinerary", "options"]) orderDetailDrafts.delete(orderId + ":" + kind);
    orderGuestDrafts.delete(orderId);
    orderReceiptDrafts.delete(orderId);
    await loadWorkspace({ savedMessage: "Đã lưu thay đổi trên Supabase." });
  } catch (error) {
    workspaceStatus(error.message || "Chưa lưu được thay đổi.", "error");
  } finally {
    savingOrderDetail = false;
    for (const input of inputs) input.disabled = false;
    updateDetailSave();
  }
}

function restoreDetailDraft(form, orderId, kind) {
  const fields = orderDetailDrafts.get(orderId + ":" + kind);
  for (const [name, value] of fields ?? []) {
    const field = form.elements.namedItem(name);
    if (field) field.value = value;
  }
}

async function openOrderContact(panel) {
  const orderId = panel.dataset.orderContact;
  try {
    const response = await workspaceFetch("/api/admin/workspace?editOrder=" + encodeURIComponent(orderId));
    const contact = await response.json();
    if (!response.ok) throw new Error(contact.error);
    if (!panel.isConnected || selectedOrderId !== orderId) return;
    const canSuggest = allowed().includes("Tạo đơn");
    panel.innerHTML = `<h3>Người đại diện</h3><form id="orderContactForm" data-detail-draft="contact" data-version="${esc(contact.version)}">
      ${orderCustomerField("detail-rep", "Tên người đại diện", "text", { name: "name", value: contact.name, canSuggest })}
      ${orderCustomerField("detail-phone", "Số điện thoại", "tel", { name: "phone", value: contact.phone, canSuggest })}
      <label>Nguồn khách<select name="source"><option value="">Chọn nguồn khách</option>
        ${[...new Set([...db.sources, ...(contact.source ? [contact.source] : [])])].map((source) =>
          `<option value="${esc(source)}" ${source === contact.source ? "selected" : ""}>${esc(source)}</option>`).join("")}</select></label>
    </form>`;
    const form = $("orderContactForm");
    restoreDetailDraft(form, orderId, "contact");
    if (canSuggest) bindOrderCustomerFields($("detail-rep"), $("detail-phone"), () => {
      for (const field of [form.elements.name, form.elements.phone]) field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    form.onsubmit = (event) => { event.preventDefault(); void saveOrderDetail(); };
  } catch (error) {
    panel.innerHTML = "<h3>Người đại diện</h3><p role='status'></p>";
    panel.querySelector("p").textContent = error.message || "Chưa tải được thông tin đơn.";
  }
}

async function loadStaffOrderDetail(panel) {
  const content = panel.querySelector("[data-staff-order-detail]");
  if (content.dataset.state) return;
  content.dataset.state = "loading";
  content.textContent = "Đang tải danh sách khách…";
  try {
    const response = await workspaceFetch("/api/admin/workspace?orderId=" + encodeURIComponent(panel.dataset.orderId));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    const statusLabels = { confirmed: "Xác nhận", reserved: "Bảo lưu", cancelled: "Đã hủy" };
    const guests = data.nexa_bookings.sort((a, b) =>
      Number(b.customer_id === data.representative_id) - Number(a.customer_id === data.representative_id)
      || a.id.localeCompare(b.id)).map((booking) => {
      const contact = rosterGuest({ id: booking.id, name: booking.nexa_customers?.full_name, phone: booking.nexa_customers?.phone });
      return { ...booking, name: contact.name, phone: contact.phone };
    });
    content.innerHTML = guests.length ? `<div class="scroll"><table class="detail-guests-table">
      <caption>Danh sách khách</caption>
      <thead><tr><th>Khách</th><th>Điện thoại</th><th>Gói dịch vụ</th><th>Giá</th><th>Đã thu</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>${guests.map((guest) => `<tr>
        <td><span data-guest-name>${esc(guest.name)}</span> <small>${businessCodeMarkup("BK", guest.id)}</small>${contractNumberLabel(data.id, guest.id)}</td>
        <td data-label="Điện thoại" data-guest-phone>${esc(guest.phone || "—")}</td>
        <td data-label="Gói" data-guest-service>${esc(guest.service ? serviceLabel(guest.service) : "—")}</td>
        <td data-label="Giá" data-guest-price="${num(guest.price_vnd)}">${money(guest.price_vnd)}</td>
        <td data-label="Đã thu" data-guest-paid>${money(bookingPaid(data.id, guest.id))}</td>
        <td data-label="Trạng thái">${esc(statusLabels[guest.status] ?? guest.status)}</td>
        <td><div class="guest-row-actions">${guest.status === "confirmed" && Number(guest.price_vnd) > bookingPaid(data.id, guest.id)
          ? `<button type="button" class="alt" data-record-payment="${esc(guest.id)}">Ghi nhận thu tiền</button>` : ""}
          ${guest.status === "confirmed" ? `<button type="button" data-detail-reserve-guest="${esc(guest.id)}">Bảo lưu</button>` : ""}
          ${guest.status === "confirmed" ? guestPencil(guest.id, guest.name, guest.phone, guest.service, bookingPaid(data.id, guest.id)) : ""}
        </div></td>
      </tr>`).join("")}</tbody>
    </table></div>` : "<p>Đơn chưa có khách.</p>";
    for (const button of content.querySelectorAll("[data-edit-detail-guest]")) renderDetailGuestDraft(button);
    content.dataset.state = "loaded";
    updateDetailSave();
  } catch {
    delete content.dataset.state;
    content.textContent = "Chưa tải được danh sách khách. ";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Thử lại";
    retry.onclick = () => loadStaffOrderDetail(panel);
    content.append(retry);
  }
}

function bookingPaid(orderId, bookingId) {
  return db.payments.filter((payment) => payment.order === orderId).reduce((sum, payment) =>
    sum + (payment.allocations ?? []).reduce((total, entry) => total + (entry.booking === bookingId ? (Number(entry.amount) || 0) : 0), 0), 0);
}

function staffOutstanding(order) {
  if (order.cancelled) return 0;
  const reserved = new Set(db.credits.filter((credit) => credit.order === order.id).map((credit) => credit.booking));
  const paid = db.payments.filter((payment) => payment.order === order.id).reduce((sum, payment) =>
    sum + (payment.allocations ?? []).reduce((total, entry) =>
      total + (reserved.has(entry.booking) ? 0 : (Number(entry.amount) || 0)), 0), 0);
  return Math.max(0, num(order.total_vnd) - paid);
}

const pendingReceipts = new Map();
async function recordSharedPayment(button) {
  if (button.disabled || pendingWorkspace || savingWorkspace) return;
  button.disabled = true;
  const orderId = button.closest("[data-order-id]").dataset.orderId;
  const booking = button.dataset.recordPayment;
  try {
    const amount = await askMoney("Nhập số tiền đã thực nhận (VNĐ)", 0);
    if (amount === null) return;
    if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("Nhập số tiền hợp lệ.");
    const previous = pendingReceipts.get(booking);
    if (previous && previous.amount !== amount) {
      throw new Error("Giao dịch trước đang chờ xác nhận. Hãy thử lại với cùng số tiền.");
    }
    const receipt = previous?.id ?? crypto.randomUUID();
    pendingReceipts.set(booking, { id: receipt, amount });
    const response = await workspaceFetch("/api/admin/workspace", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment", orderId, booking, receipt, amount, note: "" }),
    });
    if (!response.ok) {
      if (response.status < 500) pendingReceipts.delete(booking);
      throw new Error((await response.json()).error);
    }
    pendingReceipts.delete(booking);
    await loadWorkspace();
    workspaceStatus("Đã ghi nhận thanh toán trên Supabase.", "success");
  } catch (error) {
    workspaceStatus(error.message || "Chưa xác nhận được giao dịch.");
  } finally {
    button.disabled = false;
  }
}

function customerName(value) {
  return String(value ?? "").trim().replace(/\s+/g, " ").normalize("NFC").toLocaleLowerCase("vi");
}

function customerPhone(value) {
  const text = String(value ?? "").trim();
  if (!/^[+]?\d[\d\s().-]*$/.test(text)) return "";
  const digits = text.replace(/\D/g, "").replace(/^(?:00)?84(\d{9})$/, "0$1");
  return /^\d{8,15}$/.test(digits) && !/^0+$/.test(digits) ? digits : "";
}

function customerDetails(fields, profile, { showEmpty = false } = {}) {
  const visible = showEmpty ? fields : fields.filter(([key]) => String(profile?.[key] ?? "").trim());
  return visible.length ? `<dl class="guest-roster-fields">${visible.map(([key, label]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(String(profile?.[key] ?? "").trim() || "—")}</dd></div>`).join("")}</dl>` :
    '<p class="muted">Chưa có thông tin bổ sung.</p>';
}

function rosterGuest(guest) {
  const saved = db.bookingForms[guest.id];
  return { ...guest, ...(saved ?? {}) };
}

function orderWithGuests(id) {
  const legacy = db.orders.find((order) => order.id === id);
  if (legacy) return legacy;
  const order = staffOrders.find((item) => item.id === id);
  if (!order) return;
  return {
    id, tour: order.tour, date: order.departure_date, rep: order.full_name, phone: order.phone,
    guests: sharedRoster.filter((guest) => guest.order.id === id).map(rosterGuest),
    online: true,
  };
}

let expandedCustomerId = null;

function renderCustomerList() {
  const main = $("main");
  if (!main.querySelector(".customer-list")) {
    main.innerHTML = `<h2>Khách hàng</h2><section class="panel order-list customer-list"><div class="order-list-toolbar">
      <label for="search">Tìm khách hàng</label>
      <input id="search" type="search" placeholder="Tìm tên hoặc số điện thoại" oninput="customers()"></div>
      <p class="mobile-table-hint" id="customers-scroll-hint">Vuốt ngang để xem thêm cột</p>
      <div class="scroll" tabindex="0" role="region" aria-label="Bảng khách hàng" aria-describedby="customers-scroll-hint"><table><thead><tr><th scope="col">Mã khách hàng</th><th scope="col">Khách hàng</th><th scope="col">Số điện thoại</th>
        <th scope="col">Số đơn</th><th scope="col">Cung gần nhất</th><th scope="col">Ngày khởi hành</th></tr></thead><tbody id="results"></tbody></table></div></section>`;
  }
  customers();
}

function customers() {
  const results = $("results");
  if (!results) return;
  if (!sharedCustomerDirectory.length && customerDirectoryState !== "ready") {
    const message = customerDirectoryState === "error"
      ? "Chưa tải được danh sách khách hàng. Hãy mở lại mục Khách hàng."
      : "Đang tải danh sách khách hàng…";
    results.innerHTML = `<tr><td colspan="6"><span role="status">${message}</span></td></tr>`;
    return;
  }
  const focusedName = document.activeElement?.dataset.customerDetail;
  const query = $("search").value.trim();
  const phoneQuery = /^[+\d().\s-]+$/.test(query) ? customerPhone(query) || normalize(query) : "";
  const directoryByPhone = new Map(sharedCustomerDirectory.map((customer) => [customer.phone, customer.id]));
  const ordersByCustomer = new Map();
  for (const guest of [...guests(), ...sharedRoster.map(rosterGuest)]) {
    const customerId = directoryByPhone.get(customerPhone(guest.online ? guest.phone ?? guest.profile?.phone : guest.phone || guest.profile?.phone));
    if (!customerId) continue;
    if (!ordersByCustomer.has(customerId)) ordersByCustomer.set(customerId, new Map());
    const orders = ordersByCustomer.get(customerId);
    if (!orders.has(guest.order.id)) orders.set(guest.order.id, { order: guest.order, bookings: [] });
    orders.get(guest.order.id).bookings.push(guest);
  }
  const profileFields = [
    ["full_name", "Họ và tên"], ["phone", "Số điện thoại"],
    ["dob", "Ngày sinh"], ["gender", "Giới tính"], ["identity", "CCCD / Hộ chiếu"],
    ["email", "Email"], ["address", "Địa chỉ"],
  ];
  const tripFields = [
    ...guestFormFields.filter(([key]) => !reusableGuestFields.has(key) && !["identity", "medal"].includes(key)),
    ...db.fields.map(({key, label}) => [key, label]),
  ];
  const canOpenOrder = allowed().includes("Đơn hàng");
  const ordersReady = Boolean(workspacePermissions) && customerOrdersState === "ready";
  const cancelledOrders = new Set([...db.orders, ...staffOrders].filter((order) => order.cancelled).map((order) => order.id));
  const ordersStatus = customerOrdersState === "error" ? "Chưa tải được đơn hàng liên kết."
    : "Đang tải đơn hàng liên kết…";
  const sortedCustomers = [...sharedCustomerDirectory].sort((a, b) =>
    (b.customer_code ?? "").localeCompare(a.customer_code ?? "", "en", { numeric: true }));
  results.innerHTML = sortedCustomers.map((customer) => {
    const orders = [...(ordersByCustomer.get(customer.id)?.values() ?? [])]
      .sort((a, b) => (b.order.date ?? "").localeCompare(a.order.date ?? "") || a.order.id.localeCompare(b.order.id));
    const activeOrderCount = orders.filter(({ order }) => !cancelledOrders.has(order.id)).length;
    const bookings = orders.flatMap((entry) => entry.bookings);
    if (query && !(phoneQuery && customer.phone.includes(phoneQuery)) &&
      ![customer.full_name, ...bookings.map((booking) => booking.name)].some((name) => customerName(name).includes(customerName(query)))) return "";
    const recent = orders[0]?.order;
    const guestName = customer.full_name || bookings[0]?.name || "Khách chưa có tên";
    const detailsId = "customer-detail-" + customer.id;
    const expanded = expandedCustomerId === customer.id;
    const profile = { ...customer.profile };
    for (const [key] of profileFields.slice(2)) {
      profile[key] ??= bookings.find((booking) => booking.profile?.[key])?.profile[key];
    }
    return `<tr data-customer-id="${esc(customer.id)}">
      <td class="customer-code"><code>${esc(customer.customer_code || "—")}</code></td>
      <th scope="row"><a class="order-code" data-customer-detail="${esc(customer.id)}"
        href="${esc(workspaceHref("Khách hàng", null, null, null, { recordCode: customer.customer_code, recordId: customer.id }))}" target="_top"
        aria-controls="${esc(detailsId)}" aria-expanded="${expanded}">${esc(guestName)}</a></th>
      <td>${esc(customer.phone)}</td><td class="order-count">${ordersReady ? activeOrderCount : "—"}</td>
      <td>${esc(recent?.tour || "—")}</td><td>${recent?.date ? esc(calendarDateLabel(recent.date)) : "—"}</td>
    </tr><tr id="${esc(detailsId)}" class="customer-detail-row" ${expanded ? "" : "hidden"}><td colspan="6">
      ${expanded ? `<div class="detail-card-head"><h3>Hồ sơ khách</h3>
      <button type="button" class="alt" data-edit-customer-profile="${esc(customer.id)}" data-current-profile="${esc(JSON.stringify(profile))}" ${workspacePermissions ? "" : "disabled"}>Sửa thông tin khách</button></div>
      ${customerDetails(profileFields, { ...profile, dob: travelDocuments.formatBirthDate(profile.dob), full_name: guestName, phone: customer.phone }, { showEmpty: true })}
      ${!ordersReady ? `<p class="muted" role="status">${ordersStatus}</p>` : `<h3>Đơn hàng đã liên kết (${orders.length})</h3>
      ${orders.map(({ order, bookings }) => `<article class="customer-linked-order">
        <p>${canOpenOrder
          ? `<a class="order-code" href="${esc(workspaceHref("Đơn hàng", order.id))}" target="_top"
              data-open-order="${esc(order.id)}">${businessCodeMarkup("ORD", order.id)}</a>`
          : `<strong>${businessCodeMarkup("ORD", order.id)}</strong>`}
          · ${esc(order.tour || "—")} · ${order.date ? esc(calendarDateLabel(order.date)) : "—"}${cancelledOrders.has(order.id) ? " · Đã hủy" : ""}</p>
        ${bookings.map((booking) => `<details class="guest-roster-trip">
          <summary>${esc(booking.name || guestName)} · ${esc(booking.status || "—")}
            ${booking.profile?.medal ? `<span class="customer-trip-medal">Tên in trên huy chương: <strong>${esc(booking.profile.medal)}</strong></span>` : ""}</summary>
          ${customerDetails(tripFields, booking.profile)}
          ${booking.online
            ? `<button type="button" class="alt" data-guest-form-order="${esc(order.id)}">Form khách hàng</button>`
            : `<button type="button" class="alt" data-edit-customer-order="${esc(order.id)}" data-edit-customer-booking="${esc(booking.id)}">Sửa thông tin</button>`}
        </details>`).join("")}
      </article>`).join("") || '<p class="muted">Khách này chưa có đơn hàng liên kết.</p>'}`}` : ""}
    </td></tr>`;
  }).join("") || '<tr><td colspan="6">Không tìm thấy khách hàng.</td></tr>';
  if (focusedName) results.querySelector(`[data-customer-detail="${CSS.escape(focusedName)}"]`)?.focus();
}


function normalizeBirthDateForSave(profile, form, status) {
  if (!profile.dob?.trim()) {
    profile.dob = "";
    return true;
  }
  const iso = travelDocuments.parseBirthDate(profile.dob);
  if (!iso) {
    status.textContent = "Chọn ngày sinh hợp lệ.";
    form.elements.dob.focus();
    return false;
  }
  profile.dob = iso;
  return true;
}

function editCustomerProfile(id, displayedProfile) {
  const customer = sharedCustomerDirectory.find((profile) => profile.id === id);
  if (page !== "Khách hàng" || !customer) return;
  const dialog = $("dlg");
  dialog.innerHTML = `<h3>Sửa thông tin khách</h3><form id="customerProfileForm">
    <label>Họ và tên<input name="name" value="${esc(customer.full_name ?? "")}" required maxlength="120"></label>
    <label>Số điện thoại<input name="phone" type="tel" value="${esc(customer.phone)}" required maxlength="24"></label>
    <label>Ngày sinh<input name="dob" type="date" autocomplete="bday" value="${esc(travelDocuments.parseBirthDate(displayedProfile.dob) ?? "")}"></label>
    <label>Giới tính<input name="gender" maxlength="50" value="${esc(displayedProfile.gender ?? "")}"></label>
    <label>CCCD / Hộ chiếu<input name="identity" maxlength="40" value="${esc(displayedProfile.identity ?? "")}"></label>
    <label>Email<input name="email" type="email" maxlength="254" value="${esc(displayedProfile.email ?? "")}"></label>
    <label>Địa chỉ<input name="address" maxlength="300" value="${esc(displayedProfile.address ?? "")}"></label>
    <p role="status"></p>
    <button type="submit" class="gold">Lưu</button>
    <button type="button" class="alt" data-close-customer-profile>Đóng</button></form>`;
  const form = $("customerProfileForm");
  const initial = Object.fromEntries(new FormData(form));
  const close = dialog.querySelector("[data-close-customer-profile]");
  const submit = form.querySelector('[type="submit"]');
  const status = form.querySelector("[role=status]");
  close.onclick = () => dialog.close();
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (savingWorkspace || pendingWorkspace) {
      status.textContent = "Chờ dữ liệu đang lưu rồi thử lại.";
      return;
    }
    const profile = Object.fromEntries(new FormData(form));
    if (!normalizeBirthDateForSave(profile, form, status)) return;
    const changes = Object.fromEntries(Object.entries(profile).filter(([key, value]) => initial[key] !== value));
    if (!Object.keys(changes).length) {
      dialog.close();
      return;
    }
    submit.disabled = close.disabled = true;
    status.textContent = "Đang lưu…";
    try {
      const path = "/api/admin/workspace?customerDirectory=1";
      let current = customer;
      let updated;
      for (let attempt = 0; attempt < 4; attempt++) {
        const currentProfile = current.profile ?? {};
        const fields = Object.fromEntries(Object.keys(profile).map((key) => [key, currentProfile[key] ?? ""]));
        const response = await workspaceFetch(path, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "edit_customer", id, expectedName: current.full_name ?? null,
            expectedPhone: current.phone, expectedProfile: currentProfile, ...fields,
            name: current.full_name ?? "", phone: current.phone, ...changes }),
        });
        updated = await response.json();
        if (response.ok) break;
        if (updated.code !== "customer_profile_conflict" || attempt === 3) throw new Error(updated.error);
        const latest = await workspaceFetch(path, { cache: "no-store" });
        if (!latest.ok) throw new Error(updated.error);
        current = (await latest.json()).find((entry) => entry.id === id);
        if (!current) throw new Error("Không tìm thấy hồ sơ khách.");
      }
      sharedCustomerDirectory = sharedCustomerDirectory.map((entry) => entry.id === id ? { ...entry, ...updated } : entry);
      dialog.close();
      await refreshSharedOrders();
      if (page === "Khách hàng") {
        await refreshSharedRoster("Khách hàng");
        $("search").value = updated.phone;
        customers();
        $("results").querySelector(`[data-customer-detail="${CSS.escape(id)}"]`)?.focus();
      }
      workspaceStatus("Đã lưu thông tin khách.", "success");
    } catch (error) {
      status.textContent = error.message || "Chưa lưu được hồ sơ khách.";
    } finally {
      submit.disabled = close.disabled = false;
    }
  };
  dialog.showModal();
}

let priceRoute = "";
let routeDetailTab = "prices";
let scheduleMonth = "";
const scheduleDrafts = new Map();
const scheduleEndDrafts = new Map();
let editPriceDate = "";
let savingTourPrice = false;
const servicePrices = [["base", "Chân núi", "pb"], ["one", "Một chiều", "po"], ["round", "Hai chiều", "pr"]];
const serviceLabel = (key) => servicePrices.find(([id]) => id === key)?.[1]
  ?? (key?.startsWith("custom:") ? key.slice(7) : key);
const customServices = (route) => Object.hasOwn(db.routeServices, route) ? db.routeServices[route] : [];
const routeServiceLabel = (route, key) => db.routeServiceLabels[route]?.[key] ?? serviceLabel(key);
const retiredServices = (route) => Object.hasOwn(db.retiredRouteServices, route) ? db.retiredRouteServices[route] : [];
const activeServices = (route, entries) => entries.filter(([id]) => !retiredServices(route).includes(id));

async function loadRetiredServices(route) {
  const response = await fetch("/api/admin/tour-prices?tour=" + encodeURIComponent(route));
  if (!response.ok) throw new Error("Could not load services");
  const retired = await response.json();
  const changed = JSON.stringify(retired) !== JSON.stringify(retiredServices(route));
  if (changed) {
    db.retiredRouteServices = { ...db.retiredRouteServices, [route]: retired };
    save();
  }
  return changed;
}

const validTourColor = (color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);

function coloredTourName(tour) {
  const color = db.routeColors[tour];
  return validTourColor(color)
    ? `<span class="tour-colored-name"><i style="--tour-color:${color}" aria-hidden="true"></i>${esc(tour)}</span>`
    : esc(tour || "—");
}

function routeCatalog() {
  $("main").insertAdjacentHTML("beforeend", `<form class="panel" id="newRoute">
    <h3>Tạo cung mới</h3>
    <label for="routeName">Tên cung</label>
    <input id="routeName" name="name" maxlength="120" required>
    <p><button type="submit">Tạo cung</button></p>
  </form><div class="panel scroll"><table>
    <tr><th>Cung</th><th>Số bảng giá</th><th>Màu</th></tr>
    ${db.routes.map((name) => `<tr><td><button type="button" class="alt" data-price-route="${esc(name)}">${coloredTourName(name)}</button> ${tourRenameButton(name)}</td>
      <td>${db.prices.filter((entry) => entry.name === name).length}</td>
      <td><button type="button" class="alt" data-tour-palette="${esc(name)}" aria-label="Chọn màu cung ${esc(name)}">Chọn màu</button></td></tr>`).join("")}
  </table></div>`);

  $("newRoute").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("routeName").value.trim();
    if (!name) return alert("Nhập tên cung.");
    if (db.routes.some((route) => route.toLocaleLowerCase("vi-VN") === name.toLocaleLowerCase("vi-VN"))) {
      return alert("Tên cung đã tồn tại.");
    }
    db.routes.push(name);
    save();
    render();
    $("routeName")?.focus();
  });
  for (const button of $("main").querySelectorAll("[data-tour-palette]")) {
    button.onclick = () => openTourPalette(button.dataset.tourPalette);
  }
}

function openTourPalette(tour) {
  if (!db.routes.includes(tour)) return;
  const dialog = $("dlg");
  const color = validTourColor(db.routeColors[tour]) ? db.routeColors[tour] : "";
  dialog.innerHTML = `<form id="tourPaletteForm">
    <h3>Chọn màu · ${esc(tour)}</h3>
    <label class="tour-color-control">Màu cung <input type="color" name="color" value="${color || "#2563eb"}"></label>
    <div class="tour-palette-actions"><button type="button" class="alt" data-cancel-color>Quay lại</button>
      <button type="submit" class="alt" data-reset-color>Màu mặc định</button>
      <button type="submit">Lưu màu</button></div>
  </form>`;
  const form = $("tourPaletteForm");
  form.querySelector("[data-cancel-color]").onclick = () => dialog.close();
  form.onsubmit = (event) => {
    event.preventDefault();
    const value = event.submitter?.hasAttribute("data-reset-color") ? "" : form.elements.color.value;
    if (value && !validTourColor(value)) return;
    const updated = { ...db.routeColors, [tour]: value };
    if (!value) delete updated[tour];
    db.routeColors = updated;
    dialog.close();
    save();
    render();
    $("main").querySelector(`[data-tour-palette="${CSS.escape(tour)}"]`)?.focus();
  };
  dialog.showModal();
}

function tourRenameButton(tour) {
  return `<button type="button" class="alt guest-pencil" data-rename-tour="${esc(tour)}"
    aria-label="Đổi tên cung ${esc(tour)}" title="Đổi tên cung">
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <path d="m14 6 4 4M5 19l4-.8L19 8.2l-4-4L5 14.2 5 19z"/>
    </svg></button>`;
}

function openTourRename(tour) {
  if (!db.routes.includes(tour)) return;
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `<form><h3>Đổi tên cung</h3>
    <label for="renameTourName">Tên cung</label>
    <input id="renameTourName" name="name" maxlength="120" required value="${esc(tour)}">
    <p role="status"></p>
    <button type="button" class="alt">Quay lại</button> <button type="submit">Lưu</button>
  </form>`;
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  const form = dialog.querySelector("form");
  const cancel = form.querySelector('button[type="button"]');
  const submit = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[role="status"]');
  cancel.onclick = () => dialog.close();
  dialog.addEventListener("cancel", (event) => { if (submit.disabled) event.preventDefault(); });
  form.onsubmit = async (event) => {
    event.preventDefault();
    const name = form.elements.name.value.trim();
    if (name === tour) return dialog.close();
    if (!name) { status.textContent = "Nhập tên cung."; return; }
    if (pendingWorkspace || savingWorkspace) { status.textContent = "Chờ dữ liệu đang lưu rồi thử lại."; return; }
    cancel.disabled = submit.disabled = true;
    status.textContent = "Đang lưu…";
    try {
      const response = await workspaceFetch("/api/admin/tour-prices", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tour, name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (selectedOperationsTrip?.startsWith(tour + " / ")) {
        selectedOperationsTrip = name + selectedOperationsTrip.slice(tour.length);
        syncWorkspacePath("replace");
      }
      dialog.close();
      window.location.reload();
    } catch (error) {
      status.textContent = error.message || "Chưa đổi được tên cung.";
      cancel.disabled = submit.disabled = false;
    }
  };
  dialog.showModal();
}

function openRoutePricing(name) {
  if (page !== "Danh sách Cung" || !allowed().includes(page) || !db.routes.includes(name)) return;
  priceRoute = name;
  routeDetailTab = "prices";
  scheduleMonth = vietnamDate.format(new Date()).slice(0, 7);
  editPriceDate = "";
  render();
  $("routePricingTitle")?.focus();
  loadRetiredServices(name).then((changed) => {
    if (changed && page === "Danh sách Cung" && priceRoute === name) render();
  }).catch(() => {});
}

function renderRouteDetail() {
  const tabs = [["prices", "Bảng giá"], ["schedule", "Lịch trình"], ["photo", "Ảnh cung"], ["tracking", "Tracking"], ["contracts", "Hợp đồng"]];
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `<div class="route-detail-tabs" role="tablist" aria-label="Chi tiết cung">
    ${tabs.map(([key, label]) => `<button type="button" id="route-tab-${key}" role="tab"
      aria-selected="${key === routeDetailTab}" aria-controls="route-detail-panel"
      tabindex="${key === routeDetailTab ? 0 : -1}" data-route-tab="${key}">${label}</button>`).join("")}
  </div>`);
  const tabList = main.querySelector(".route-detail-tabs");
  const selectTab = (key) => {
    if (key === routeDetailTab) return;
    routeDetailTab = key;
    render();
    $("route-tab-" + key).focus();
  };
  tabList.onclick = (event) => {
    const tab = event.target.closest("[data-route-tab]");
    if (tab) selectTab(tab.dataset.routeTab);
  };
  tabList.onkeydown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = tabs.findIndex(([key]) => key === routeDetailTab);
    const offset = event.key === "ArrowLeft" ? -1 : 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (index + offset + tabs.length) % tabs.length;
    selectTab(tabs[next][0]);
  };
  if (routeDetailTab === "prices") priceList();
  else if (routeDetailTab === "schedule") renderRouteSchedule();
  else if (routeDetailTab === "tracking") renderRouteTracking();
  else if (routeDetailTab === "contracts") renderRouteContract();
  else renderRoutePhoto();
  main.lastElementChild.id = "route-detail-panel";
  main.lastElementChild.setAttribute("role", "tabpanel");
  main.lastElementChild.setAttribute("aria-labelledby", "route-tab-" + routeDetailTab);
}

function renderRouteContract() {
  const tour = priceRoute;
  const template = travelDocuments.routeContractTemplate(tour, db.routeContracts)
    || "HỢP ĐỒNG DU LỊCH TRONG NƯỚC\nSố: {{so_hop_dong}}\n\nHọ và tên: {{ho_ten_khach_hang}}";
  const localToday = vietnamDate.format(new Date());
  const today = calendarDateLabel(localToday);
  const sampleDate = db.routeSchedules[tour]?.find((day) => day >= localToday) || localToday;
  const order = { tour, date: sampleDate, endDate: db.routeScheduleEnds[tour]?.[sampleDate] };
  const sample = { contractCode: "NX-HD-MẪU", name: "Khách mẫu" };
  renderDocumentEditor({
    id: "routeContractForm", label: "hợp đồng", template, sampleName: sample.name,
    previewFields: `<div class="grid">
      <label>Ngày khởi hành xem trước<select name="previewDate">${departureOptions(tour, sampleDate)}</select></label>
    </div>`,
    preview(blocks, form, markFields) {
      order.date = form.elements.previewDate.value || sampleDate;
      order.endDate = (scheduleEndDrafts.get(tour) ?? db.routeScheduleEnds[tour])?.[order.date];
      sample.listPrice = travelDocuments.listedRoutePrice(db.prices, tour, order.date);
      return blocks.map((block) => travelDocuments.fillRouteContract(block, order, sample, today, { markFields }));
    },
    store(value) {
      const next = { ...db.routeContracts, [tour]: value };
      if (!value) delete next[tour];
      if (!travelDocuments.validRouteContracts(next)) return "Kiểm tra nội dung hợp đồng.";
      db.routeContracts = next;
    },
  });
}

function renderDocumentEditor({ id, label, template, sampleName, previewFields = "", preview, store }) {
  const blocks = travelDocuments.documentBlocks(template);
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `<section class="panel">
    <form id="${id}" class="route-contract-editor">
      <div class="route-contract-toolbar">
        <p class="muted">Bản xem trước dùng dữ liệu mẫu. Bấm Sửa đoạn để chỉnh nội dung ${label}.</p>
        <button type="button" class="alt" data-add-contract-block>+ Thêm đoạn</button>
        <button type="submit">Lưu ${label}</button>
      </div>
      ${previewFields}
      <label class="route-contract-field-toggle"><input name="markFields" type="checkbox"> Đánh dấu dữ liệu tự điền bằng {…}</label>
      <p role="status"></p>
      <div data-contract-canvas></div>
    </form>
  </section>`);
  const form = $(id);
  const status = form.querySelector('[role="status"]');
  const canvas = form.querySelector("[data-contract-canvas]");
  let editing = -1;
  const syncBlock = () => {
    if (editing !== -1) blocks[editing] = $("routeContractText").value.trim();
  };
  const renderPaper = () => {
    const rendered = preview(blocks, form, form.elements.markFields.checked);
    canvas.innerHTML = documentLayout(rendered.join("\n\n"), "", sampleName, rendered);
    if (editing === -1) return;
    const section = canvas.querySelector(`[data-contract-block="${editing}"]`);
    section.classList.add("is-editing");
    section.insertAdjacentHTML("beforeend", `<div class="route-contract-controls">
      <div class="route-contract-format" role="group" aria-label="Định dạng chữ">
        <button type="button" class="alt" data-contract-format="b" aria-label="In đậm"><strong>B</strong></button>
        <button type="button" class="alt" data-contract-format="i" aria-label="In nghiêng"><em>I</em></button>
        <button type="button" class="alt" data-contract-format="u" aria-label="Gạch chân"><u>U</u></button>
        <button type="button" class="alt" data-finish-contract-block>Xong</button>
      </div>
      <label for="routeContractText">Nội dung đoạn</label>
      <textarea id="routeContractText" rows="8" maxlength="18000">${esc(blocks[editing])}</textarea>
      <small>Giữ các ô {{...}} để văn bản tự điền thông tin.</small>
    </div>`);
    $("routeContractText").focus();
  };
  for (const field of form.querySelectorAll("select, input[name=markFields]")) {
    field.onchange = () => {
      syncBlock();
      renderPaper();
    };
  }
  canvas.onclick = (event) => {
    const format = event.target.closest("[data-contract-format]");
    if (format) {
      const input = $("routeContractText");
      const { selectionStart: start, selectionEnd: end } = input;
      const selected = input.value.slice(start, end);
      const style = format.dataset.contractFormat;
      const marker = "[" + style + "]";
      const decorated = selected.replace(/[^\n]+/g, (line) => marker + line + "[/" + style + "]");
      input.setRangeText(decorated || marker + "[/" + style + "]", start, end, "end");
      if (!selected) input.setSelectionRange(start + marker.length, start + marker.length);
      input.focus();
      return;
    }
    const trigger = event.target.closest("[data-edit-contract-block]");
    const done = event.target.closest("[data-finish-contract-block]");
    if (!trigger && !done) return;
    syncBlock();
    const last = editing;
    editing = done ? -1 : Number(trigger.closest("[data-contract-block]").dataset.contractBlock);
    renderPaper();
    if (done) canvas.querySelector(`[data-contract-block="${last}"] button`).focus();
  };
  form.querySelector("[data-add-contract-block]").onclick = () => {
    syncBlock();
    editing = blocks.length;
    blocks.push("");
    renderPaper();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    syncBlock();
    const value = blocks.filter(Boolean).join("\n\n");
    const error = store(value);
    status.textContent = error || "";
    if (error) return;
    save();
    editing = -1;
    renderPaper();
  };
  renderPaper();
}

function renderRouteTracking() {
  const route = priceRoute;
  const { configurable, formats, maxOptions, maxOptionLength, optionsForRoute, validSettings } = trackingFormConfig;
  const defaults = optionsForRoute(db.points, route);
  const options = { ...defaults, ...optionsForRoute(db.routeTracking, route) };
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `<form class="panel" data-route-tracking-form>
    <h3>Thông tin khách điền trên Tracking</h3>
    <p class="muted">Với dropdown, nhập mỗi lựa chọn một dòng.</p>
    <div class="scroll"><table class="route-tracking-fields">
      <thead><tr><th scope="col">Trường thông tin</th><th scope="col">Định dạng</th><th scope="col">Nội dung</th><th scope="col">Hiển thị trên Tracking</th></tr></thead>
      <tbody>${configurable.map(([key, label]) => {
        const config = options[key];
        return `<tr><th scope="row">${esc(label)}</th>
          <td><select name="format-${key}" aria-label="Định dạng ${esc(label)}">
            ${Object.entries(formats).map(([format, title]) => `<option value="${format}" ${format === (config?.format ?? "text") ? "selected" : ""}>${title}</option>`).join("")}
          </select></td>
          <td><textarea name="options-${key}" rows="3" aria-label="Lựa chọn ${esc(label)}" ${config?.options ? "required" : "disabled hidden"}>${esc((config?.options ?? []).join("\n"))}</textarea></td>
          <td><input type="checkbox" name="visible-${key}" aria-label="Hiển thị ${esc(label)} trên Tracking"
            ${config?.visible === false ? "" : "checked"}></td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>
    <p data-tracking-config-status role="status"></p>
    <button type="submit">Lưu cấu hình Tracking</button>
  </form>`);
  const form = main.lastElementChild;
  for (const [key] of configurable) {
    const format = form.elements.namedItem("format-" + key);
    const choices = form.elements.namedItem("options-" + key);
    format.onchange = () => {
      const enabled = format.value !== "text";
      choices.hidden = choices.disabled = !enabled;
      choices.required = enabled;
    };
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    const fields = new FormData(form);
    const values = Object.fromEntries(configurable.flatMap(([key]) => {
      const format = fields.get("format-" + key);
      const visible = fields.has("visible-" + key);
      const visibility = visible ? {} : { visible: false };
      if (format === "text") return defaults[key] || !visible ? [[key, { format, ...visibility }]] : [];
      const choices = [...new Set(String(fields.get("options-" + key) ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
      return [[key, { format, options: choices, ...visibility }]];
    }));
    const catalog = Object.hasOwn(db.routeTracking, route) ? db.routeTracking[route]?.catalog : undefined;
    if (catalog) values.catalog = catalog;
    const updated = { ...db.routeTracking, [route]: values };
    if (!Object.keys(values).length) delete updated[route];
    const status = form.querySelector("[data-tracking-config-status]");
    if (!validSettings(updated)) {
      status.textContent = `Nhập từ 1 đến ${maxOptions} lựa chọn cho mỗi dropdown, tối đa ${maxOptionLength} ký tự mỗi dòng.`;
      return;
    }
    db.routeTracking = updated;
    status.textContent = "";
    save();
  };
}

async function prepareRoutePhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error("Chọn ảnh JPG, PNG hoặc WebP tối đa 12 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    for (const maxSide of [640, 480, 320]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL("image/webp", .78);
      if (photo.startsWith("data:image/webp;base64,") && photo.length <= 64000) return photo;
    }
    throw new Error("Ảnh quá lớn sau khi thu nhỏ. Hãy thử ảnh khác.");
  } finally {
    bitmap.close();
  }
}

function renderRoutePhoto() {
  const route = priceRoute;
  const saved = Object.hasOwn(db.routePhotos, route) ? db.routePhotos[route] : "";
  let draft = saved;
  $("main").insertAdjacentHTML("beforeend", `<section class="panel">
    <h3>Ảnh cung · ${esc(route)}</h3>
    <p class="muted">Ảnh này hiển thị trên thẻ cung ở trang Tracking.</p>
    <form id="routePhotoForm">
      <label for="routePhotoFile">Chọn ảnh</label>
      <input id="routePhotoFile" type="file" accept="image/jpeg,image/png,image/webp">
      <img class="route-photo-preview" alt="Ảnh xem trước của cung" hidden>
      <p role="status" class="muted"></p>
      <button type="submit" disabled>Lưu ảnh</button>
      <button type="button" class="alt" data-remove-route-photo hidden>Bỏ ảnh</button>
    </form>
  </section>`);
  const form = $("routePhotoForm");
  const fileInput = $("routePhotoFile");
  const preview = form.querySelector("img");
  const status = form.querySelector("[role=status]");
  const submit = form.querySelector('[type="submit"]');
  const remove = form.querySelector("[data-remove-route-photo]");
  const showPreview = () => {
    preview.hidden = remove.hidden = !draft;
    if (draft) preview.src = draft;
    else preview.removeAttribute("src");
    submit.disabled = draft === saved;
  };
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    if (!file) return;
    fileInput.disabled = submit.disabled = remove.disabled = true;
    status.textContent = "Đang chuẩn bị ảnh…";
    try {
      draft = await prepareRoutePhoto(file);
      status.textContent = "";
    } catch (error) {
      status.textContent = error.message || "Chưa đọc được ảnh.";
    } finally {
      fileInput.disabled = remove.disabled = false;
      fileInput.value = "";
      showPreview();
    }
  };
  remove.onclick = () => { draft = ""; showPreview(); };
  form.onsubmit = (event) => {
    event.preventDefault();
    const photos = { ...db.routePhotos };
    if (draft) Object.defineProperty(photos, route, { value: draft, enumerable: true, configurable: true });
    else delete photos[route];
    if (Object.values(photos).reduce((size, photo) => size + photo.length, 0) > 1000000) {
      status.textContent = "Ảnh cung đã đạt dung lượng tối đa. Hãy bỏ bớt ảnh hoặc chọn ảnh nhẹ hơn.";
      return;
    }
    db.routePhotos = photos;
    save();
    render();
  };
  showPreview();
}

const calendarDateLabel = (iso) => iso.split("-").reverse().join("/");

function shiftCalendarMonth(monthKey, step) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 7);
}

function departureCalendar(monthKey, selected, selectable) {
  const [year, month] = monthKey.split("-").map(Number);
  const first = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `<div class="route-month">
    <button type="button" data-schedule-month="-1" aria-label="Tháng trước">‹</button>
    <strong role="status">Tháng ${month}/${year}</strong>
    <button type="button" data-schedule-month="1" aria-label="Tháng sau">›</button>
  </div><div class="route-calendar-grid">
    ${["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => `<span>${day}</span>`).join("")}
    ${"<span aria-hidden='true'></span>".repeat(first)}
    ${Array.from({ length: total }, (_, index) => {
      const date = monthKey + "-" + String(index + 1).padStart(2, "0");
      return `<button type="button" data-schedule-date="${date}" aria-label="Ngày ${calendarDateLabel(date)}"
        aria-pressed="${selected.has(date)}" ${selectable && !selectable.has(date) ? "disabled" : ""}>${index + 1}</button>`;
    }).join("")}
  </div>`;
}

function renderRouteSchedule() {
  const route = priceRoute;
  const saved = Object.hasOwn(db.routeSchedules, route) ? db.routeSchedules[route] : [];
  const dates = scheduleDrafts.get(route) ?? new Set(saved);
  const ends = scheduleEndDrafts.get(route) ?? { ...db.routeScheduleEnds[route] };
  const dirty = dates.size !== saved.length || saved.some((date) => !dates.has(date)) || scheduleEndDrafts.has(route);
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `<div class="route-schedule">
    <section class="panel route-calendar">
      <header><div><h3>Chọn ngày khởi hành</h3><p>${esc(route)}</p></div>
        <button type="button" data-schedule-save ${dirty ? "" : "disabled"}>Lưu lịch</button></header>
      ${departureCalendar(scheduleMonth, dates)}
      <p class="muted">Đã chọn ${dates.size} ngày</p>
    </section>
    <section class="panel route-schedule-dates">
      <h3>Ngày khởi hành đã thêm</h3>
      ${dates.size ? `<ul>${[...dates].sort().map((date) => `<li><time datetime="${esc(date)}">${esc(calendarDateLabel(date))}</time>
        <label>Ngày kết thúc<input type="date" min="${esc(date)}" data-schedule-end="${esc(date)}" value="${esc(ends[date] ?? "")}"></label>
        <button type="button" class="alt" data-schedule-date="${esc(date)}" aria-label="Bỏ ngày ${esc(calendarDateLabel(date))}">×</button></li>`).join("")}</ul>`
        : '<p class="muted">Cung này chưa có ngày khởi hành.</p>'}
      <p role="status" data-schedule-status></p>
    </section>
  </div>`);
  const panel = main.lastElementChild;
  panel.oninput = (event) => {
    const { scheduleEnd } = event.target.dataset;
    if (!scheduleEnd) return;
    if (event.target.value) ends[scheduleEnd] = event.target.value;
    else delete ends[scheduleEnd];
    scheduleEndDrafts.set(route, ends);
    panel.querySelector("[data-schedule-save]").disabled = false;
  };
  panel.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-schedule-save")) {
      const next = { ...db.routeScheduleEnds, [route]: ends };
      if (!travelDocuments.validRouteScheduleEnds(next)) {
        panel.querySelector("[data-schedule-status]").textContent = "Ngày kết thúc phải bằng hoặc sau ngày khởi hành.";
        return;
      }
      db.routeSchedules = { ...db.routeSchedules, [route]: [...dates].sort() };
      db.routeScheduleEnds = next;
      scheduleDrafts.delete(route);
      scheduleEndDrafts.delete(route);
      save();
    } else if (button.dataset.scheduleMonth) {
      scheduleMonth = shiftCalendarMonth(scheduleMonth, Number(button.dataset.scheduleMonth));
    } else if (button.dataset.scheduleDate) {
      const date = button.dataset.scheduleDate;
      if (dates.has(date)) dates.delete(date);
      else dates.add(date);
      scheduleDrafts.set(route, dates);
    }
    render();
    const selector = button.dataset.scheduleMonth ? `[data-schedule-month="${button.dataset.scheduleMonth}"]`
      : button.dataset.scheduleDate ? `.route-calendar [data-schedule-date="${button.dataset.scheduleDate}"]` : "";
    if (selector) main.querySelector(selector)?.focus();
  };
}

function priceList() {
  const extra = customServices(priceRoute);
  const packages = activeServices(priceRoute, [...servicePrices, ...extra.map((name, index) => [`custom:${name}`, name, `extra-price-${index}`])]);
  const existing = db.prices.find((entry) => entry.name === priceRoute && entry.from === editPriceDate);
  $("main").insertAdjacentHTML("beforeend", `<div class="panel">
    <h3 id="routePricingTitle" tabindex="-1">Bảng giá · ${coloredTourName(priceRoute)}</h3>
    ${canManageTourPricing() ? '<button type="button" class="alt" data-manage-services>Thêm gói dịch vụ</button>' : ""}
    <form id="priceForm">
      <div class="grid">
        <div><label for="pf">Áp dụng từ</label><input id="pf" type="date" value="${esc(existing?.from)}" ${existing ? "readonly" : ""} required></div>
        ${packages.map(([key, , id]) => {
          const amount = key.startsWith("custom:") ? existing?.extra?.[key] : existing?.[key];
          return `<div><label for="${id}">${esc(routeServiceLabel(priceRoute, key))}</label>
            <input id="${id}" type="text" inputmode="numeric" data-money ${key.startsWith("custom:") ? "" : "required"}
              value="${amount == null ? "" : formatMoney(amount)}"></div>`;
        }).join("")}
      </div>
      <p><button type="submit" ${savingTourPrice ? "disabled" : ""}>Lưu bảng giá</button>
        ${existing ? '<button type="button" class="alt" data-edit-price="">Thêm bảng giá mới</button>' : ""}</p>
      <p id="priceSaveStatus" role="status"></p>
    </form>
    <div class="scroll"><table><tr><th>Cung</th><th>Từ ngày</th>${packages.map(([key]) => `<th>${esc(routeServiceLabel(priceRoute, key))}</th>`).join("")}<th>Thao tác</th></tr>
      ${db.prices.map((entry) => entry.name === priceRoute ? `<tr><td>${esc(entry.name)}</td><td>${esc(entry.from)}</td>
        ${packages.map(([key]) => {
          const amount = key.startsWith("custom:") ? entry.extra?.[key] : entry[key];
          return `<td>${amount == null ? "—" : money(amount)}</td>`;
        }).join("")}
        <td><button type="button" class="alt" data-edit-price="${esc(entry.from)}">Sửa giá</button></td></tr>` : "").join("")}
    </table></div>
  </div>`);
  $("priceForm").addEventListener("submit", addPrice);
}

function refreshServicePricing() {
  const fields = new Map([...($("priceForm")?.querySelectorAll("input") ?? [])].map((input) => [input.id, input.value]));
  render();
  for (const [id, value] of fields) if ($(id)) $(id).value = value;
}

function canManageTourPricing() {
  return allowed().includes("Danh sách Cung");
}

function openServiceDialog(message = "") {
  if (!canManageTourPricing() || page !== "Danh sách Cung" || !priceRoute) return;
  const tour = priceRoute;
  const extra = customServices(tour);
  const keys = [...servicePrices.map(([key]) => key), ...extra.map((name) => `custom:${name}`)];
  const dialog = $("serviceDialog");
  dialog.innerHTML = `<h3 id="serviceDialogTitle">Gói dịch vụ · ${esc(tour)}</h3>
    <p id="serviceDialogStatus" role="status">${esc(message)}</p>
    <form data-service-name="">
      <label>Tên gói mới <input name="name" maxlength="80" required></label>
      <button type="submit">Thêm gói</button>
    </form>
    ${keys.filter((key) => !retiredServices(tour).includes(key)).map((key) => `
      <form data-service-name="${esc(key)}">
        <label>Tên gói <input name="name" maxlength="80" value="${esc(routeServiceLabel(tour, key))}" required></label>
        <button type="submit" class="alt">Lưu tên</button>
        <button type="button" class="alt" data-remove-service="${esc(key)}">Xóa</button>
      </form>`).join("")}
    <button type="button" class="alt" id="closeServiceDialog">Đóng</button>`;
  dialog.querySelector("#closeServiceDialog").onclick = () => dialog.close();
  for (const form of dialog.querySelectorAll("form[data-service-name]")) {
    form.onsubmit = (event) => {
      event.preventDefault();
      const key = form.dataset.serviceName;
      const name = new FormData(form).get("name").trim();
      const duplicate = keys.some((other) => other !== key &&
        (customerName(routeServiceLabel(tour, other)) === customerName(name)
          || (!key && customerName(serviceLabel(other)) === customerName(name))));
      if (!name || duplicate || (!key && extra.length >= 30)) {
        $("serviceDialogStatus").textContent = !key && extra.length >= 30
          ? "Mỗi cung hỗ trợ tối đa 30 gói bổ sung." : "Nhập tên khác với các gói hiện có.";
        return;
      }
      if (key) db.routeServiceLabels = { ...db.routeServiceLabels, [tour]: { ...db.routeServiceLabels[tour], [key]: name } };
      else db.routeServices = { ...db.routeServices, [tour]: [...extra, name] };
      save();
      refreshServicePricing();
      openServiceDialog(key ? "Đã lưu tên gói." : "Đã thêm gói.");
    };
  }
  for (const button of dialog.querySelectorAll("[data-remove-service]")) button.onclick = () => removeRouteService(button);
  if (!dialog.open) dialog.showModal();
}

async function removeRouteService(button) {
  if (!canManageTourPricing() || page !== "Danh sách Cung" || button.disabled) return;
  const tour = priceRoute;
  const service = button.dataset.removeService;
  if (!servicePrices.some(([id]) => id === service) && !customServices(tour).some((name) => `custom:${name}` === service)) return;
  const label = routeServiceLabel(tour, service);
  if (!confirm(`Xóa gói “${label}” khỏi cung “${tour}”? Các đơn đã lưu vẫn giữ nguyên.`)) return;
  button.disabled = true;
  try {
    const response = await fetch("/api/admin/tour-prices", {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tour, service }),
    });
    if (!response.ok) throw new Error("Retirement failed");
    db.retiredRouteServices = { ...db.retiredRouteServices, [tour]: [...new Set([...retiredServices(tour), service])] };
    save();
    if (page === "Danh sách Cung" && priceRoute === tour) {
      refreshServicePricing();
      if ($("serviceDialog").open) openServiceDialog(`Đã xóa gói ${label} khỏi lựa chọn tạo đơn mới.`);
    }
  } catch {
    alert("Chưa xóa được gói dịch vụ trên Supabase. Hãy thử lại.");
  } finally {
    button.disabled = false;
  }
}

async function addPrice(event) {
  event.preventDefault();
  if (!canManageTourPricing() || savingTourPrice) return;
  const form = event.currentTarget;
  const name = priceRoute;
  const from = $("pf").value;
  if (!db.routes.includes(name) || !from) return alert("Chọn cung và ngày áp dụng.");
  const index = db.prices.findIndex((entry) => entry.name === name && entry.from === from);
  if (index !== -1 && from !== editPriceDate) {
    return alert("Cung này đã có bảng giá cho ngày áp dụng đó.");
  }
  const previous = index === -1 ? undefined : db.prices[index];
  const amounts = servicePrices.map(([key, , id]) => $(id) ? parseMoney($(id).value) : previous?.[key] ?? 0);
  if (amounts.some((amount, index) => ($(servicePrices[index][2]) && !$(servicePrices[index][2]).value.trim())
    || !Number.isSafeInteger(amount) || amount < 0 || amount > 999999999999)) return alert("Nhập giá hợp lệ cho các dịch vụ.");
  const [base, one, round] = amounts;
  const extra = { ...previous?.extra };
  for (const [i, label] of customServices(name).entries()) {
    const field = $(`extra-price-${i}`);
    if (!field) continue;
    const value = field.value.trim();
    if (!value) {
      delete extra[`custom:${label}`];
      continue;
    }
    const amount = parseMoney(value);
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > 999999999999) return alert("Kiểm tra giá gói " + label);
    extra[`custom:${label}`] = amount;
  }
  const entry = { name, from, base, one, round, extra };
  const changed = previous ? [
    ...["base", "one", "round"].filter((key) => (previous[key] ?? 0) !== entry[key]),
    ...[...new Set([...Object.keys(previous.extra ?? {}), ...Object.keys(extra)])]
      .filter((key) => previous.extra?.[key] !== extra[key]),
  ] : undefined;
  const button = form.querySelector('button[type="submit"]');
  savingTourPrice = true;
  button.disabled = true;
  $("priceSaveStatus").textContent = "Đang cập nhật bảng giá lên Supabase…";
  let errorMessage = "";
  try {
    const response = await fetch("/api/admin/tour-prices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tour: name, effective_from: from, base, one, round, extra, changed }),
    });
    if (!response.ok) throw new Error("Publication failed");
    const { price } = await response.json();
    if (price) Object.assign(entry, price);
    const currentIndex = db.prices.findIndex((row) => row.name === name && row.from === from);
    if (currentIndex === -1) db.prices.push(entry);
    else db.prices[currentIndex] = entry;
    save();
  } catch {
    errorMessage = "Chưa xác nhận được bảng giá đã lưu. Hãy thử lưu lại.";
  } finally {
    savingTourPrice = false;
    if (!errorMessage && form.isConnected) {
      editPriceDate = "";
      render();
    }
    const currentForm = $("priceForm");
    if (currentForm) currentForm.querySelector('button[type="submit"]').disabled = false;
    if (priceRoute === name && $("priceSaveStatus")) {
      $("priceSaveStatus").textContent = errorMessage;
    }
  }
}
function orderCustomerField(id, label, type, { name, value, canSuggest = true, required = true } = {}) {
  const attributes = name ? `name="${name}" value="${esc(value)}" maxlength="${type === "tel" ? 24 : 120}" ${required ? "required" : ""}` : "";
  const input = `id="${id}" type="${type}" ${attributes}`;
  if (!canSuggest) return `<label>${label}<input ${input}></label>`;
  return `<div class="order-customer-picker"><label for="${id}">${label}</label>
    <input ${input} autocomplete="off" role="combobox" aria-autocomplete="list"
      aria-controls="${id}-suggestions" aria-expanded="false" ${id === "phone" ? 'oninput="calc()"' : ""}>
    <div id="${id}-suggestions" class="order-customer-suggestions" role="listbox" aria-label="Khách hàng gợi ý" hidden></div></div>`;
}

function bindOrderCustomerFields(name, phone, onSelection) {
  const select = (customer) => {
    name.value = customer.full_name;
    phone.value = customer.phone;
    onSelection();
  };
  bindOrderCustomerSuggestions(name, select);
  bindOrderCustomerSuggestions(phone, select);
}

function bindOrderCustomerSuggestions(input, onSelection) {
  const list = $(input.id + "-suggestions");
  let matches = [];
  let selected = -1;
  let timer;
  let searchVersion = 0;
  const close = () => {
    clearTimeout(timer);
    searchVersion++;
    matches = [];
    selected = -1;
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };

  function choose(index) {
    const customer = matches[index];
    if (!customer) return;
    onSelection(customer);
    close();
  }

  input.addEventListener("input", () => {
    close();
    const query = input.value.trim();
    if (document.activeElement !== input || (input.type === "tel" ? query.replace(/\D/g, "").length < 3 : query.length < 2)) return;
    const version = searchVersion;
    timer = setTimeout(async () => {
      try {
        const response = await workspaceFetch("/api/admin/workspace?customerSuggest=" + encodeURIComponent(query), { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json();
        if (version !== searchVersion || !input.isConnected || document.activeElement !== input || !result.length) return;
        matches = result;
        list.innerHTML = matches.map((customer, index) => `<button type="button" role="option" tabindex="-1"
          id="${input.id}-suggestion-${index}" data-suggestion="${index}" aria-selected="false">
          <strong>${esc(customer.full_name)}</strong><span>${esc(customer.phone)}</span></button>`).join("");
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
      } catch { /* Manual entry remains available. */ }
    }, 220);
  });
  input.addEventListener("blur", () => close());
  list.addEventListener("mousedown", (event) => event.preventDefault());
  list.addEventListener("click", (event) => {
    const option = event.target.closest("[data-suggestion]");
    if (option) choose(Number(option.dataset.suggestion));
  });
  input.addEventListener("keydown", (event) => {
    if (list.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && selected >= 0) {
      event.preventDefault();
      choose(selected);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      selected = selected < 0 ? (delta === 1 ? 0 : matches.length - 1)
        : (selected + delta + matches.length) % matches.length;
      [...list.children].forEach((option, index) => option.setAttribute("aria-selected", String(index === selected)));
      const option = list.children[selected];
      input.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({ block: "nearest" });
    }
  });
}

function form() {
  draft = { rows: [] };
  $("main").innerHTML +=
    `<div class="panel"><h3>Thông tin đơn hàng</h3><div class="grid">${orderCustomerField("rep", "Người đại diện", "text")}${orderCustomerField("phone", "Điện thoại", "tel")}<div><label>Nguồn khách</label><select id="source">${db.sources.map((x) => `<option>${esc(x)}</option>`).join("")}</select></div><div><label>Chiến dịch</label><input id="campaign"></div><div><label>Cung</label><select id="tour" onchange="refreshOrderDates()">${db.routes.map((n) => `<option>${esc(n)}</option>`).join("")}</select></div><div><label>Ngày khởi hành</label><select id="date" required onchange="reprice()">${departureOptions(db.routes[0])}</select></div><div><label>Số khách</label><input id="qty" type="number" min="1" max="100" value="1" onchange="rows()"></div><div><label>Giảm giá nhóm (%)</label><input id="disc" type="number" min="0" max="100" value="0" oninput="calc()"></div></div></div><div class="panel"><h3>Chi tiết từng khách</h3><div id="rows"></div><div id="totals"></div></div><div class="panel"><h3>Thanh toán nhóm — phân bổ từng khách</h3><label>Người thanh toán (để trống = đại diện)</label><input id="draftPayer"><label>Tổng tiền thực nhận (VNĐ)</label><input id="draftAmount" type="text" inputmode="numeric" data-money min="0" value="0" oninput="calc()"><label>Mã giao dịch / ghi chú</label><input id="draftRef"><p><button class="alt" onclick="draftAllocate(500000)">Cọc 500.000 đ/khách</button> <button class="alt" onclick="draftAllocate(1000000)">Cọc 1.000.000 đ/khách</button> <button class="alt" onclick="draftAllocate('equal')">Chia đều</button> <button class="alt" onclick="draftAllocate('full')">Thanh toán đủ</button></p><div id="draftAlloc" class="scroll"></div><p id="draftSummary"></p><button class="gold" onclick="create()">Lưu đơn hàng</button></div>`;
  rows();
  bindOrderCustomerFields($("rep"), $("phone"), calc);
}
function rows() {
  let n = Math.min(100, Math.max(1, Math.floor(num($("qty").value))));
  let old = draft.rows;
  draft.rows = Array.from(
    { length: n },
    (_, i) =>
      old[i] || {
        name: "",
        phone: "",
        service: "one",
        discount: 0,
        deposit: 500000,
        paid: 0,
        credit: "",
      },
  );
  drawRows();
}
function drawRows() {
  $("rows").innerHTML = draft.rows
    .map(
      (g, i) =>
        `<div class="panel"><b>Khách ${i + 1}</b><div class="grid">
          ${orderCustomerField("draft-guest-name-" + i, "Họ tên", "text", { name: "name", value: g.name, required: false })}
          ${orderCustomerField("draft-guest-phone-" + i, "Điện thoại", "tel", { name: "phone", value: g.phone, required: false })}
          ${[
          ["discount", "Giảm cá nhân (đ)", "money"],
          ["deposit", "Cọc yêu cầu", "money"],
        ]
          .map(
            ([k, l, t]) =>
              `<div><label>${l}</label><input type="text" ${t === "money" ? 'inputmode="numeric" data-money' : ""} value="${esc(t === "money" ? formatMoney(g[k]) : g[k])}" oninput="change(${i},'${k}',this.value)"></div>`,
          )
          .join(
            "",
          )}<div><label>Gói</label><select id="service${i}" onchange="change(${i},'service',this.value)"></select></div><div><label>Mã bảo lưu (nếu có)</label><select id="credit${i}" onchange="change(${i},'credit',this.value)"></select></div></div><p id="line${i}"></p></div>`,
    )
    .join("");
  draft.rows.forEach((guest, index) => {
    const name = $("draft-guest-name-" + index);
    const phone = $("draft-guest-phone-" + index);
    name.addEventListener("input", () => change(index, "name", name.value));
    phone.addEventListener("input", () => change(index, "phone", phone.value));
    bindOrderCustomerFields(name, phone, () => {
      guest.name = name.value;
      change(index, "phone", phone.value);
    });
  });
  drawDraftAlloc();
  reprice();
}
function change(i, k, v) {
  if (["discount", "deposit", "paid"].includes(k)) v = parseMoney(v);
  draft.rows[i][k] = v;
  if (k === "credit") draft.rows[i].manualCredit = true;
  if (k === "phone") draft.rows[i].manualCredit = false;
  calc();
}
function refreshOrderDates() {
  $("date").innerHTML = departureOptions($("tour").value);
  reprice();
}
function reprice() {
  const tour = $("tour").value;
  const entries = activeServices(tour, [...servicePrices, ...customServices(tour).map((name) => [`custom:${name}`, name])])
    .map(([key]) => [key, routeServiceLabel(tour, key)]);
  draft.rows.forEach((guest, index) => {
    if (!entries.some(([key]) => key === guest.service)) guest.service = entries[0]?.[0] ?? "";
    $("service" + index).innerHTML = entries.map(([key, label]) =>
      `<option value="${esc(key)}" ${guest.service === key ? "selected" : ""}>${esc(label)}</option>`).join("");
  });
  calc();
}
function price(g) {
  if (!g.service || retiredServices($("tour").value).includes(g.service)) return null;
  let p = db.prices
    .filter((p) => p.name === $("tour").value && p.from <= $("date").value)
    .sort((a, b) => b.from.localeCompare(a.from))[0];
  const amount = g.service.startsWith("custom:") ? p?.extra?.[g.service] : p?.[g.service];
  return Number.isFinite(amount)
    ? Math.max(
        0,
        Math.round(
          amount * (1 - Math.min(100, num($("disc").value)) / 100) -
            num(g.discount),
        ),
      )
    : null;
}
function calc() {
  syncCredits();
  let t = 0,
    a = 0,
    used = 0;
  let taken = {};
  draft.rows.forEach((g, i) => {
    let p = price(g);
    t += p || 0;
    a += num(g.paid);
    let c = db.credits.find((c) => c.id === g.credit),
      u = c
        ? Math.max(
            0,
            Math.min((p || 0) - num(g.paid), balance(c) - (taken[c.id] || 0)),
          )
        : 0;
    if (c) taken[c.id] = (taken[c.id] || 0) + u;
    used += u;
    g.preview = u;
    $("line" + i).textContent =
      p === null ? "Chưa có bảng giá" : "Giá sau ưu đãi: " + money(p);
  });
  $("totals").innerHTML =
    `<p><b>Tổng giá: ${money(t)}</b> · Tiền phân bổ: ${money(a)}</p>`;
  if ($("draftSummary")) {
    let received = parseMoney($("draftAmount").value);
    $("draftSummary").textContent =
      "Đã phân bổ: " +
      money(a) +
      " · Chưa phân bổ: " +
      money(received - a) +
      " · Còn thiếu sau bảo lưu: " +
      money(t - a - used) +
      " · Bảo lưu: " +
      money(used);
    $("draftSummary").style.color = received === a ? "#083463" : "#b91c1c";
    draft.rows.forEach((g, i) => {
      $("dp" + i).textContent = money(price(g));
      $("dc" + i).textContent = money(g.preview);
      $("dr" + i).textContent = money(
        (price(g) || 0) - num(g.paid) - g.preview,
      );
    });
  }
}
function create() {
  if (!allowed().includes("Tạo đơn")) return;
  syncCredits();
  let received = parseMoney($("draftAmount").value);
  if (
    !Number.isSafeInteger(received) ||
    received < 0 ||
    draft.rows.some(
      (g) => !Number.isSafeInteger(Number(g.paid)) || Number(g.paid) < 0,
    ) ||
    draft.rows.reduce((a, g) => a + Number(g.paid), 0) !== received
  )
    return workspaceStatus(
      "Tổng phân bổ phải bằng tiền thực nhận; kiểm tra số tiền từng khách.",
      "error",
    );
  if (!$("rep").value || !$("phone").value || !$("date").value)
    return workspaceStatus("Thiếu thông tin đơn.", "error");
  let uses = {};
  for (let g of draft.rows) {
    let p = price(g);
    if (p === null || !Number.isFinite(Number(g.discount)) || !Number.isFinite(Number(g.deposit))
        || num(g.paid) > p || num(g.deposit) > p)
      return workspaceStatus("Kiểm tra giá, cọc và tiền nhận.", "error");
    if (g.credit) {
      let c = db.credits.find((c) => c.id === g.credit.trim());
      if (
        !c ||
        !valid(c) ||
        normalize(c.phone) !==
          normalize(g.phone || (g === draft.rows[0] ? $("phone").value : ""))
      )
        return workspaceStatus("Mã bảo lưu không hợp lệ hoặc không đúng số điện thoại.", "error");
      let u = Math.min(p - num(g.paid), balance(c) - (uses[c.id] || 0));
      if (u < 0) return workspaceStatus("Không còn số dư áp dụng.", "error");
      uses[c.id] = (uses[c.id] || 0) + u;
      g.applied = u;
    } else g.applied = 0;
  }
  let o = {
    captureCreator: true,
    source: $("source").value,
    campaign: $("campaign").value,
    groupDiscount: num($("disc").value),
    id: id("NX-ORD-"),
    rep: $("rep").value,
    phone: $("phone").value,
    tour: $("tour").value,
    date: $("date").value,
    guests: draft.rows.map((g, i) => ({
      id: id("NX-BK-"),
      name: g.name || (i === 0 ? $("rep").value : "Khách " + (i + 1)),
      phone: g.phone || (i === 0 ? $("phone").value : ""),
      service: g.service,
      price: price(g),
      deposit: num(g.deposit),
      discount: num(g.discount),
      paid: num(g.paid) + g.applied,
      cash: num(g.paid),
      credit: g.credit,
      applied: g.applied,
      status: "Xác nhận",
    })),
  };
  Object.entries(uses).forEach(
    ([k, v]) => (db.credits.find((c) => c.id === k).used += v),
  );
  db.orders.push(o);
  if (received > 0)
    db.payments.push({
      id: id("NX-PAY-"),
      order: o.id,
      payer: $("draftPayer").value.trim() || o.rep,
      amount: received,
      ref: $("draftRef").value,
      at: new Date().toISOString(),
      allocations: o.guests
        .filter((g) => g.cash > 0)
        .map((g) => ({ booking: g.id, amount: g.cash })),
    });
  save();
  go("Đơn hàng");
  openGuestForms(o.id);
  const status = $("workspace-save-status");
  workspaceStatus(status.textContent, status.dataset.tone);
}
function find(o, g) {
  return db.orders.find((x) => x.id === o).guests.find((x) => x.id === g);
}
async function pay(o, g) {
  const x = find(o, g);
  const n = await askMoney("Số tiền thực nhận thêm (VNĐ)", 0);
  if (n === null) return;
  if (
    x.status !== "Xác nhận" ||
    !Number.isSafeInteger(n) ||
    n <= 0 ||
    n > x.price - x.paid
  )
    return alert("Số tiền không hợp lệ");
  x.paid += n;
  x.cash = (x.cash || 0) + n;
  db.payments.push({
    id: id("NX-PAY-"),
    order: o,
    payer: db.orders.find((z) => z.id === o).rep,
    amount: n,
    at: new Date().toISOString(),
    allocations: [{ booking: g, amount: n }],
  });
  save();
  render();
}
function reserve(o, g) {
  let x = find(o, g);
  $("dlg").innerHTML =
    `<h3>Bảo lưu · ${esc(x.name)}</h3><p>Đã thanh toán: ${money(x.paid)}</p><label>Nguyên nhân</label><select id="rt"><option value="010">010 · Khách hàng · 3 tháng</option><option value="020">020 · Công ty · Vĩnh viễn</option><option value="030">030 · Bất khả kháng · 12 tháng</option><option value="040">040 · Đặc biệt</option></select><label>Hạn riêng (chỉ loại 040, bỏ trống = vĩnh viễn)</label><input type="date" id="re"><label>Số tiền bảo lưu được duyệt</label><input type="text" inputmode="numeric" data-money id="ra" value="${formatMoney(x.paid)}"><label>Lý do / xác nhận điều kiện</label><textarea id="rn"></textarea><p id="reserve-status" class="reserve-status" role="alert"></p><p><button id="reserve-confirm" aria-describedby="reserve-status" onclick="confirmReserve('${o}','${g}')">Xác nhận</button> <button class="alt" onclick="$('dlg').close()">Đóng</button></p>`;
  $("dlg").showModal();
}
async function saveOrderDirect(orderId, change, fields) {
  if (pendingWorkspace || savingWorkspace) throw new Error("Chờ thao tác đang lưu hoàn tất.");
  const read = await workspaceFetch("/api/admin/workspace?orderChanges=" + encodeURIComponent(orderId));
  const context = await read.json();
  if (!read.ok) throw new Error(context.error);
  const response = await workspaceFetch("/api/admin/workspace", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "save_change", orderId, version: context.version, change, fields }),
  });
  if (!response.ok) throw new Error((await response.json()).error);
  await loadWorkspace();
  workspaceStatus("Đã lưu thay đổi trên Supabase.", "success");
}

function creditOrder(credit) {
  return credit.order ?? db.orders.find((order) => order.guests.some((guest) => guest.id === credit.booking))?.id;
}

async function confirmReserve(o, g) {
  const status = $("reserve-status");
  const confirmButton = $("reserve-confirm");
  if (confirmButton.disabled) return;
  const x = find(o, g);
  const order = db.orders.find((entry) => entry.id === o);
  const t = $("rt").value;
  const amount = parseMoney($("ra").value);
  const note = $("rn").value.trim();
  const issues = [];
  if (x.status !== "Xác nhận") issues.push("Chỉ bảo lưu được suất đang ở trạng thái Xác nhận.");
  if (!String(x.phone ?? "").trim()) issues.push("Thêm số điện thoại cho suất khách này.");
  if (!note) issues.push("Nhập lý do bảo lưu.");
  if (x.paid <= 0) issues.push("Suất khách chưa có tiền đã trả để bảo lưu.");
  else if (amount !== x.paid) issues.push("Số tiền bảo lưu phải bằng toàn bộ số tiền đã trả (" + money(x.paid) + ").");
  status.textContent = issues.join(" ");
  if (issues.length) return;
  let d = new Date(order.date + "T12:00:00Z"),
    day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + (t === "010" ? 3 : 12));
  d.setUTCDate(
    Math.min(
      day,
      new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ),
  );
  confirmButton.disabled = true;
  try {
    await saveOrderDirect(o, "reserve", { booking: g, note,
      expiry:
      t === "020"
        ? ""
        : t === "040"
          ? $("re").value
          : d.toISOString().slice(0, 10),
    });
    $("dlg").close();
  } catch (error) {
    status.textContent = error.message || "Chưa lưu được bảo lưu. Hãy thử lại.";
  } finally {
    confirmButton.disabled = false;
  }
}
async function settle(k) {
  const credit = db.credits.find((item) => item.id === k);
  if (!credit || balance(credit) <= 0) return;
  const method = prompt("Nhập HOAN hoặc TATTOAN theo thỏa thuận với khách.");
  if (!["HOAN", "TATTOAN"].includes(method)) return;
  const note = prompt("Lý do và xác nhận của khách")?.trim();
  if (!note) return;

  const amount = balance(credit);
  if (method === "HOAN" && creditOrder(credit)) {
    try { await saveOrderDirect(creditOrder(credit), "refund", { credit: k, amount: String(amount), note }); }
    catch (error) { alert(error.message); }
    return;
  }
  const date = new Date().toISOString();
  credit.resolution = { method, note, amount, date };
  credit.closed += amount;
  if (method === "HOAN") {
    db.refunds.push({ id: id("RF-"), credit: k, amount, note, at: date });
  }
  save();
  render();
}
async function openGuestForms(orderId) {
  let order = orderWithGuests(orderId);
  if (order?.online && !order.guests.length) {
    await refreshSharedRoster(page);
    order = orderWithGuests(orderId);
  }
  if (!order) return;

  const dialog = $("dlg");
  const completed = order.guests.filter((guest) => guest.profile).length;
  dialog.innerHTML = `<h3>Form thông tin khách · ${businessCodeMarkup("ORD", order.id)}</h3>
    <p><strong>Đã điền ${completed}/${order.guests.length} hồ sơ.</strong></p>
    <p class="muted">Chọn khách để nhập hoặc cập nhật hồ sơ trên đơn. Khách tự điền qua trang Tracking.</p>
    <p><button type="button" data-guest-booking="">Chọn suất chưa điền</button>
      <button type="button" class="alt" data-bulk-guest-notes>Nhập ghi chú hàng loạt</button></p>
    ${order.guests.filter((guest) => guest.status !== "Đã hủy").map((guest, index) => `<p>
      ${esc(guest.name || "Khách " + (index + 1))} · ${money(guest.price)} · ${guest.profile ? "Đã điền" : "Chưa điền"}
      <button type="button" class="alt" data-guest-booking="${esc(guest.id)}" aria-label="Form riêng khách ${index + 1}">Form riêng</button>
      ${guest.status === "Xác nhận" && (!guest.trackingClearedAt || guest.profile || guest.phone)
        ? `<button type="button" class="alt" data-clear-guest-profile="${esc(guest.id)}">Xóa thông tin khách</button>` : ""}
    </p>`).join("")}
    <button type="button" class="alt" onclick="$('dlg').close()">Đóng</button>`;
  for (const button of dialog.querySelectorAll("[data-guest-booking]")) {
    button.addEventListener("click", () => openForm(order.id, button.dataset.guestBooking));
  }
  for (const button of dialog.querySelectorAll("[data-clear-guest-profile]")) {
    button.addEventListener("click", () => confirmClearGuestProfile(order,
      order.guests.find((guest) => guest.id === button.dataset.clearGuestProfile)));
  }
  dialog.querySelector("[data-bulk-guest-notes]").onclick = () => openBulkGuestNotes(order);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function confirmClearGuestProfile(order, guest) {
  const dialog = $("dlg");
  const revision = workspaceRevision;
  dialog.innerHTML = `<h3>Xóa thông tin khách</h3>
    <p>Xóa thông tin của <strong>${esc(guest.name || "khách này")}</strong> khỏi suất đã đặt?</p>
    <p>Sau khi xác nhận, suất này sẽ trống trên Tracking để người khác điền. Văn bản đã ký chuyển vào lưu trữ nội bộ.</p>
    <p role="status" aria-live="polite"></p>
    <button type="button" class="alt" data-clear-back>Quay lại</button>
    <button type="button" class="confirm-order-cancel" data-clear-confirm>Xác nhận xóa</button>`;
  const back = dialog.querySelector("[data-clear-back]");
  const submit = dialog.querySelector("[data-clear-confirm]");
  const status = dialog.querySelector("[role=status]");
  back.onclick = () => openGuestForms(order.id);
  submit.onclick = async () => {
    submit.disabled = back.disabled = true;
    status.textContent = "Đang xóa thông tin khách…";
    try {
      const response = await workspaceFetch("/api/admin/workspace", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_guest_profile", orderId: order.id, booking: guest.id, revision }),
      });
      if (!response.ok) {
        const result = await response.json();
        if (response.status === 409) await loadWorkspace();
        throw new Error(result.error);
      }
      await loadWorkspace({ savedMessage: "Đã xóa thông tin khách khỏi suất." });
      if (order.online) await refreshSharedRoster(page);
      if (dialog.open) await openGuestForms(order.id);
    } catch (error) {
      status.textContent = error.message || "Chưa xóa được thông tin khách.";
    } finally {
      back.disabled = false;
      submit.disabled = revision !== workspaceRevision;
    }
  };
}

function openBulkGuestNotes(order) {
  const dialog = $("dlg");
  const guests = order.guests.filter((guest) => guest.status !== "Đã hủy");
  dialog.innerHTML = `<form id="bulkGuestNotes">
    <h3>Nhập ghi chú hàng loạt</h3>
    <label>Nội dung ghi chú<textarea name="note" rows="4" maxlength="1000" required></textarea></label>
    <fieldset class="bulk-guest-notes-list"><legend>Chọn khách</legend>
      ${guests.map((guest, index) => `<label><input type="checkbox" name="booking" value="${esc(guest.id)}">
        ${esc(guest.name || "Khách " + (index + 1))}</label>`).join("")}
    </fieldset>
    <p role="status"></p>
    <button type="button" class="alt" data-notes-back>Quay lại</button>
    <button type="submit" class="gold">Thêm ghi chú</button>
  </form>`;
  const form = $("bulkGuestNotes");
  const status = form.querySelector("[role=status]");
  const back = form.querySelector("[data-notes-back]");
  const submit = form.querySelector('[type="submit"]');
  let previousPayload;
  let requestId;
  back.onclick = () => openGuestForms(order.id);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const bookings = new FormData(form).getAll("booking");
    const internalNote = form.elements.note.value.trim();
    if (!internalNote || !bookings.length) {
      status.textContent = "Nhập ghi chú và chọn ít nhất một khách.";
      return;
    }
    const payload = JSON.stringify([bookings, internalNote]);
    if (payload !== previousPayload) requestId = crypto.randomUUID();
    previousPayload = payload;
    submit.disabled = back.disabled = true;
    status.textContent = "Đang lưu ghi chú…";
    try {
      await saveGuestNotes({ action: "append_guest_notes", orderId: order.id, bookings, internalNote, noteRequest: requestId });
      if (form.isConnected && dialog.open) {
        await openGuestForms(order.id);
        workspaceStatus("Đã thêm ghi chú trên Supabase.", "success");
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = back.disabled = false;
    }
  };
  dialog.scrollTop = 0;
  form.elements.note.focus();
}

async function saveGuestNotes(input) {
  const response = await workspaceFetch("/api/admin/workspace", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error((await response.json()).error || "Chưa lưu được ghi chú.");
}

async function loadGuestNotes(params) {
  const response = await workspaceFetch("/api/admin/workspace?" + new URLSearchParams(params), { cache: "no-store" });
  if (!response.ok) throw new Error("Chưa tải được ghi chú nội bộ.");
  return response.json();
}

const guestFormFields = [
  ["name", "Họ tên", "text"],
  ["phone", "Điện thoại", "tel"],
  ["dob", "Ngày sinh", "date"],
  ["gender", "Giới tính", "text"],
  ["height", "Chiều cao (cm)", "number"],
  ["weight", "Cân nặng (kg)", "number"],
  ["identity", "CCCD / Hộ chiếu", "text"],
  ["address", "Địa chỉ", "text"],
  ["email", "Email", "email"],
  ["pickup", "Điểm đón", "text"],
  ["dropoff", "Điểm trả", "text"],
  ["medal", "Tên in trên huy chương", "text"],
  ["diet", "Chế độ ăn", "text"],
  ["dietNotes", "Lưu ý ăn uống", "text"],
  ["healthHistory", "Tiền sử bệnh lý", "text"],
  ["allergy", "Dị ứng", "text"],
  ["experience", "Kinh nghiệm trekking", "text"],
  ["health", "Thông tin sức khỏe", "text"],
  ["emergency", "Người liên hệ khẩn cấp", "text"],
  ["emergencyPhone", "SĐT khẩn cấp", "tel"],
  ["relation", "Mối quan hệ", "text"],
  ["notes", "Ghi chú", "text"],
];
const reusableGuestFields = new Set(["name", "phone", "dob", "gender", "address", "email"]);

function guestChoiceInput(key, label, config, value) {
  const saved = config.multiple ? value.split("\n").filter(Boolean) : value ? [value] : [];
  const choices = [...new Set([...config.options, ...saved])];
  const name = esc(key);
  const title = esc(label);
  const allowOther = config.format === "other";
  const choicesHtml = choices.map((choice, index) => config.multiple
    ? `<label><input type="checkbox" data-choice-item ${saved.includes(choice) ? "checked" : ""} data-value="${esc(choice)}"> ${esc(choice)}</label>`
    : `<option value="${index}" data-value="${esc(choice)}" ${saved.includes(choice) ? "selected" : ""}>${esc(choice)}</option>`).join("");
  const checkboxes = choicesHtml + (allowOther ? '<label><input type="checkbox" data-choice-other> Khác</label>' : "");
  const control = config.multiple
    ? ["healthHistory", "diet"].includes(key) ? `<div class="guest-inline-choices">${checkboxes}</div>`
      : `<details><summary>${saved.length ? `Đã chọn ${saved.length} mục` : "Chọn một hoặc nhiều mục"}</summary>${checkboxes}</details>`
    : `<select data-choice-select aria-label="${title}"><option value="">Chọn ${title}</option>${choicesHtml}
        ${allowOther ? '<option value="other">Khác</option>' : ""}</select>`;
  return `<div data-guest-choice><span>${title}</span>${control}
    ${allowOther ? `<input type="text" data-choice-custom aria-label="${title} khác" placeholder="Nhập nội dung khác" maxlength="${trackingFormConfig.maxOptionLength}" hidden disabled>` : ""}
    <input type="hidden" name="${name}" value="${esc(value)}"></div>`;
}

function updateGuestChoice(group) {
  const select = group.querySelector("[data-choice-select]");
  const custom = group.querySelector("[data-choice-custom]");
  const values = select ? [select.selectedOptions[0]?.dataset.value].filter(Boolean)
    : [...group.querySelectorAll("[data-choice-item]:checked")].map((item) => item.dataset.value);
  const other = select?.value === "other" || group.querySelector("[data-choice-other]")?.checked;
  if (custom) {
    custom.hidden = custom.disabled = !other;
    custom.required = Boolean(other);
    if (other && custom.value.trim()) values.push(custom.value.trim());
  }
  const selected = [...new Set(values)];
  group.querySelector('input[type="hidden"]').value = selected.join("\n");
  const summary = group.querySelector("summary");
  if (summary) summary.textContent = selected.length ? `Đã chọn ${selected.length} mục` : "Chọn một hoặc nhiều mục";
}

function openForm(k, b) {
  const o = orderWithGuests(k);
  if (!o) return;
  const g = o.guests.find((x) => x.id === b);
  if (!g) {
    $("dlg").innerHTML = `<h3>Chọn suất đăng ký</h3>${o.guests
      .filter((x) => !x.profile && x.status === "Xác nhận")
      .map(
        (x) =>
          `<p><button onclick="openForm('${k}','${x.id}')">${esc(x.name)} · ${money(x.price)}</button></p>`,
      )
      .join("")}<button onclick="openGuestForms('${k}')">Quay lại</button>`;
    return;
  }
  const saved = db.customerProfiles[normalize(g.phone)];
  const sameName = saved?.name && g.name &&
    saved.name.trim().toLocaleLowerCase("vi") === g.name.trim().toLocaleLowerCase("vi");
  const reusable = sameName ? saved : {};
  const { personalFields, emergencyFields, tripInformationFields, healthFields, sheetOptions, optionsForRoute } = trackingFormConfig;
  const fieldOptions = { ...optionsForRoute(db.points, o.tour), ...sheetOptions, ...optionsForRoute(db.routeTracking, o.tour) };
  const sections = [personalFields.concat(emergencyFields), tripInformationFields, healthFields];
  const inlineHealthFields = new Set(["healthHistory", "diet"]);
  const fieldInput = ([key, label, type]) => {
    const defaultValue = key === "phone" ? g.phone :
      key === "name" && !/^Khách \d+$/.test(g.name) ? g.name : "";
    const value = g.profile?.[key] ?? (reusableGuestFields.has(key) ? reusable[key] : undefined) ?? defaultValue;
    if (key === "gender") {
      const savedGender = String(value ?? "").trim();
      const normalizedGender = savedGender.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "");
      const selectedGender = normalizedGender === "nam" ? "Nam" : normalizedGender === "nu" ? "Nữ" : savedGender;
      const legacyOption = selectedGender && !["Nam", "Nữ"].includes(selectedGender)
        ? `<option value="${esc(selectedGender)}" selected>${esc(selectedGender)}</option>` : "";
      return `<div><label>Giới tính<select name="gender"><option value="">Chọn giới tính</option>
        ${["Nam", "Nữ"].map((option) => `<option ${selectedGender === option ? "selected" : ""}>${option}</option>`).join("")}
        ${legacyOption}</select></label></div>`;
    }
    if (fieldOptions[key]?.options?.length) return guestChoiceInput(key, label, fieldOptions[key], String(value ?? ""));
    if (type === "textarea" || (type === "text" && value?.includes("\n") && trackingFormConfig.multiValueFields.includes(key))) {
      return `<div><label>${label}<textarea name="${key}" rows="3" maxlength="${type === "textarea" ? 500 : trackingFormConfig.maxMultiLength}">${esc(value)}</textarea></label></div>`;
    }
    return `<div><label>${label}<input name="${key}" type="${type}" ${type === "number" ? 'step="any"' : ""}
      ${["name", "phone", "dob", "emergency", "emergencyPhone"].includes(key) ? "required" : ""}
      ${key === "dob" ? 'autocomplete="bday"' : ""}
      value="${esc(key === "dob" ? travelDocuments.parseBirthDate(value) ?? "" : value)}"></label></div>`;
  };
  const dialog = $("dlg");
  dialog.innerHTML = `<form id="guestForm" aria-labelledby="guestFormTitle" novalidate>
    <header class="guest-form-header">
      <div><h3 id="guestFormTitle" tabindex="-1">Thông tin tham gia · ${esc(g.name)}</h3>
        <p>${businessCodeMarkup("ORD", o.id)} · ${esc(o.tour)} · ${esc(o.date)} · ${money(g.price)}</p></div>
      <button type="button" class="alt" data-close-guest-form>Đóng</button>
    </header>
    <div class="guest-form-content">
      ${["Thông tin cá nhân", "Thông tin chuyến đi"].map((title, index) =>
        `<section class="guest-form-section">
          <h4>${title}</h4><div class="guest-form-grid">${sections[index].map(fieldInput).join("")}</div>
        </section>`).join("")}
      <section class="guest-form-section">
        <h4>Thông tin sức khỏe</h4>
        <div class="guest-form-grid guest-form-health">${healthFields.slice(0, 2).map(fieldInput).join("")}</div>
        <div class="guest-form-grid guest-form-health">${healthFields.filter(([key]) => inlineHealthFields.has(key)).map(fieldInput).join("")}</div>
        <label>Ghi chú nội bộ<textarea id="internalGuestNote" rows="3" maxlength="10000" disabled></textarea></label>
        <small id="internalGuestNoteStatus" role="status">Đang tải ghi chú…</small>
        <div class="guest-form-grid guest-form-health">${healthFields.slice(4).map(fieldInput).join("")}</div>
      </section>
    </div>
    <footer class="guest-form-footer">
      <p role="status" class="muted"></p>
      <button type="button" class="alt" onclick="openGuestForms('${k}')">Quay lại</button>
      <button class="gold" type="submit">Lưu hồ sơ</button>
    </footer>
  </form>`;
  dialog.scrollTop = 0;
  $("guestFormTitle").focus();
  const form = $("guestForm");
  form.querySelector("[data-close-guest-form]").onclick = () => dialog.close();
  for (const type of ["change", "input"]) form.addEventListener(type, (event) => {
    const group = event.target.closest("[data-guest-choice]");
    if (group) updateGuestChoice(group);
  });
  const originalFields = Object.fromEntries(new FormData(form));
  const revision = workspaceRevision;
  const status = form.querySelector(".guest-form-footer [role=status]");
  const submit = form.querySelector('[type="submit"]');
  const note = $("internalGuestNote");
  const noteStatus = $("internalGuestNoteStatus");
  let initialNote;
  let noteRequest;
  let previousNote;
  void loadGuestNotes({ guestNotesOrder: k }).then((notes) => {
    note.value = initialNote = notes[b] ?? "";
    note.disabled = false;
    noteStatus.textContent = "";
  }).catch((error) => { noteStatus.textContent = error.message; });

  let lookupRevision = 0;
  const prefilled = new Map();
  async function fillCustomerProfile() {
    const lookup = ++lookupRevision;
    const phone = customerPhone(form.elements.phone.value);
    for (const [key, value] of prefilled) {
      if (form.elements[key].value === value) form.elements[key].value = "";
    }
    prefilled.clear();
    if (!phone || submit.disabled) return;
    try {
      const response = await workspaceFetch("/api/admin/workspace?customerProfile=" + encodeURIComponent(phone));
      if (!response.ok) return;
      const { profile } = await response.json();
      if (!form.isConnected || lookup !== lookupRevision || submit.disabled || !profile) return;
      for (const key of reusableGuestFields) {
        if (key === "phone" || !profile[key] || !form.elements[key] || form.elements[key].value.trim()) continue;
        form.elements[key].value = key === "dob" ? travelDocuments.parseBirthDate(profile[key]) ?? "" : profile[key];
        prefilled.set(key, form.elements[key].value);
      }
    } catch {
      // The employee can still complete the form manually.
    }
  }
  form.elements.phone.addEventListener("change", () => void fillCustomerProfile());
  void fillCustomerProfile();

  if (!g.profile && g.guestLink?.id) {
    void fetch("/api/guest-links?id=" + encodeURIComponent(g.guestLink.id))
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        if (!form.isConnected || !result?.submitted_at || !result.profile) return;
        for (const [key] of guestFormFields) {
          const field = form.elements[key];
          if (!field || (field.value !== field.defaultValue && field.value !== prefilled.get(key)) || typeof result.profile[key] !== "string") continue;
          const group = field.closest("[data-guest-choice]");
          if (group) {
            group.outerHTML = guestChoiceInput(key, sections.flat().find(([id]) => id === key)[1], fieldOptions[key], result.profile[key]);
          } else {
            field.value = key === "dob" ? travelDocuments.parseBirthDate(result.profile[key]) ?? "" : result.profile[key];
          }
          prefilled.delete(key);
        }
        status.textContent = "Đã điền thông tin từ hồ sơ khách gửi trước đây.";
      }).catch(() => {});
  }

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled || savingWorkspace || pendingWorkspace) return;
    const profile = Object.fromEntries(new FormData(form));
    const noteChanged = !note.disabled && note.value.trim() !== initialNote;
    const profileChanged = !sameWorkspaceValue(profile, originalFields);
    const noteFields = noteChanged ? { internalNote: note.value.trim() } : {};
    if (noteChanged) {
      if (noteFields.internalNote !== previousNote) noteRequest = crypto.randomUUID();
      previousNote = noteFields.internalNote;
      noteFields.noteRequest = noteRequest;
    }
    if (!profileChanged && !noteChanged) { dialog.close(); return; }
    if (profileChanged && (!normalizeBirthDateForSave(profile, form, status) || !form.reportValidity())) return;
    if (profileChanged && normalize(profile.phone) !== normalize(g.phone) && db.credits.some((credit) =>
      credit.booking === b || (normalize(credit.phone) === normalize(g.phone) && balance(credit) > 0))) {
      status.textContent = "Có bảo lưu liên quan. Đối soát danh tính trước khi đổi SĐT.";
      return;
    }
    submit.disabled = true;
    status.textContent = "Đang lưu hồ sơ…";
    try {
      const path = "/api/admin/workspace";
      const changes = Object.fromEntries(Object.entries(profile).filter(([key, value]) => originalFields[key] !== value));
      let saveRevision = revision;
      let nextProfile = profile;
      if (!profileChanged) {
        await saveGuestNotes({ action: "save_guest_note", orderId: k, booking: b, ...noteFields });
      }
      for (let attempt = 0; profileChanged && attempt < 4; attempt++) {
        const response = await workspaceFetch(path, {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save_guest_profile", orderId: k, booking: b,
            revision: saveRevision, profile: nextProfile, ...noteFields }),
        });
        const result = await response.json();
        if (response.ok) break;
        if (result.code !== "guest_profile_conflict" || attempt === 3) throw new Error(result.error);
        const latest = await workspaceFetch(path, { cache: "no-store" });
        if (!latest.ok) throw new Error(result.error);
        const snapshot = await latest.json();
        const state = snapshot.state ?? {};
        if (Object.hasOwn(state.documents ?? {}, b)) throw new Error("Suất khách đã ký văn bản.");
        const latestGuest = state.orders?.find((order) => order.id === k)?.guests.find((guest) => guest.id === b);
        const currentProfile = latestGuest?.profile ?? state.bookingForms?.[b]?.profile ?? {};
        nextProfile = Object.fromEntries(Object.entries(profile).map(([key, value]) =>
          [key, changes[key] ?? currentProfile[key] ?? latestGuest?.[key] ?? value]));
        saveRevision = snapshot.revision;
      }
      $("dlg").close();
      await loadWorkspace({ savedMessage: "Đã lưu hồ sơ khách trên Supabase." });
      if (o.online) await refreshSharedRoster(page);
    } catch (error) {
      status.textContent = error.message || "Chưa lưu được hồ sơ khách.";
    } finally {
      submit.disabled = false;
    }
  };
}
function bulk(k) {
  let o = db.orders.find((x) => x.id === k),
    gs = o.guests.filter((g) => g.status === "Xác nhận");
  $("dlg").innerHTML =
    `<h3>Thu tiền nhóm · ${k}</h3><label>Người thanh toán</label><input id="payer" value="${esc(o.rep)}"><label>Số tiền thực nhận</label><input id="bulkAmount" type="text" inputmode="numeric" data-money min="1" oninput="bulkTotal()"><label>Mã giao dịch / ghi chú</label><input id="bulkRef"><p><button class="alt" onclick="allocate('${k}','deposit')">Theo cọc còn thiếu</button> <button class="alt" onclick="allocate('${k}','equal')">Chia đều</button> <button class="alt" onclick="allocate('${k}','full')">Thanh toán đủ</button></p><table><tr><th>Khách</th><th>Còn thiếu</th><th>Phân bổ</th></tr>${gs.map((g) => `<tr><td>${esc(g.name)}</td><td>${money(g.price - g.paid)}</td><td><input class="alloc" data-id="${g.id}" type="text" inputmode="numeric" data-money data-max="${g.price - g.paid}" value="0" oninput="bulkTotal()"></td></tr>`).join("")}</table><p id="bulkTotal"></p><button class="gold" onclick="commitBulk('${k}')">Lưu giao dịch</button> <button class="alt" onclick="$('dlg').close()">Đóng</button>`;
  $("dlg").showModal();
  bulkTotal();
}
function allocations() {
  return [...document.querySelectorAll(".alloc")];
}
function bulkTotal() {
  let n = parseMoney($("bulkAmount").value) || 0,
    a = allocations().reduce((s, x) => s + parseMoney(x.value), 0);
  $("bulkTotal").textContent =
    "Đã phân bổ: " + money(a) + " · Chênh lệch: " + money(n - a);
}
function allocate(k, mode) {
  let xs = allocations(),
    o = db.orders.find((x) => x.id === k);
  if (mode === "deposit" || mode === "full") {
    xs.forEach((x) => {
      let g = o.guests.find((g) => g.id === x.dataset.id);
      x.value = Math.max(
        0,
        Math.min(
          g.price - g.paid,
          mode === "full" ? g.price - g.paid : g.deposit - g.paid,
        ),
      );
    });
    $("bulkAmount").value = formatMoney(xs.reduce((s, x) => s + Number(x.value), 0));
  } else {
    let left = Math.floor(num(parseMoney($("bulkAmount").value)));
    xs.forEach((x) => (x.value = 0));
    while (left > 0) {
      let eligible = xs.filter((x) => Number(x.value) < Number(x.dataset.max));
      if (!eligible.length) break;
      let share = Math.max(1, Math.floor(left / eligible.length));
      for (let x of eligible) {
        let v = Math.min(left, share, Number(x.dataset.max) - Number(x.value));
        x.value = Number(x.value) + v;
        left -= v;
        if (!left) break;
      }
    }
  }
  xs.forEach((x) => { x.value = formatMoney(x.value); });
  bulkTotal();
}
function commitBulk(k) {
  let o = db.orders.find((x) => x.id === k),
    n = parseMoney($("bulkAmount").value),
    payer = $("payer").value.trim(),
    xs = allocations().map((x) => ({
      booking: x.dataset.id,
      amount: parseMoney(x.value),
    }));
  if (
    !payer ||
    !Number.isSafeInteger(n) ||
    n <= 0 ||
    xs.some(
      (x) =>
        !Number.isSafeInteger(x.amount) ||
        x.amount < 0 ||
        x.amount > find(k, x.booking).price - find(k, x.booking).paid,
    ) ||
    xs.reduce((s, x) => s + x.amount, 0) !== n
  )
    return alert(
      "Kiểm tra người trả, số tiền và phân bổ. Tổng phân bổ phải bằng thực nhận.",
    );
  let tx = {
    id: id("NX-PAY-"),
    order: k,
    payer,
    amount: n,
    ref: $("bulkRef").value,
    at: new Date().toISOString(),
    allocations: xs.filter((x) => x.amount),
  };
  tx.allocations.forEach((x) => {
    let g = find(k, x.booking);
    g.paid += x.amount;
    g.cash += x.amount;
  });
  db.payments.push(tx);
  save();
  $("dlg").close();
  render();
  alert("Đã lưu " + tx.id + " · " + money(n));
}

function drawDraftAlloc() {
  $("draftAlloc").innerHTML =
    `<table><tr><th>Khách</th><th>Giá tour</th><th>Tiền phân bổ</th><th>Bảo lưu</th><th>Còn thiếu</th></tr>${draft.rows.map((g, i) => `<tr><td>Khách ${i + 1}${i === 0 ? " (Đại diện)" : ""}</td><td id="dp${i}"></td><td><input id="da${i}" type="text" inputmode="numeric" data-money value="${formatMoney(g.paid)}" oninput="change(${i},'paid',this.value)"></td><td id="dc${i}"></td><td id="dr${i}"></td></tr>`).join("")}</table>`;
}
function draftAllocate(mode) {
  let gs = draft.rows;
  if (mode === "equal") {
    let left = Math.floor(num(parseMoney($("draftAmount").value)));
    gs.forEach((g) => (g.paid = 0));
    while (left > 0) {
      let eligible = gs.filter(
        (g) => g.paid < Math.max(0, (price(g) || 0) - creditAvailable(g)),
      );
      if (!eligible.length) break;
      let share = Math.max(1, Math.floor(left / eligible.length));
      for (let g of eligible) {
        let v = Math.min(
          left,
          share,
          Math.max(0, price(g) - creditAvailable(g) - g.paid),
        );
        g.paid += v;
        left -= v;
        if (!left) break;
      }
    }
  } else {
    gs.forEach(
      (g) =>
        (g.paid = Math.min(
          Math.max(0, (price(g) || 0) - creditAvailable(g)),
          mode === "full" ? Infinity : Math.max(0, mode - creditAvailable(g)),
        )),
    );
    $("draftAmount").value = formatMoney(gs.reduce((a, g) => a + g.paid, 0));
  }
  drawDraftAlloc();
  calc();
}
function inlinePayment(o) {
  let tx = db.payments.filter((t) => t.order === o.id);
  return `<h4>Lịch sử thu tiền và phân bổ</h4>${tx.map((t) => `<p><b>${esc(t.id)} · ${esc(t.payer)} · ${money(t.amount)}</b><br>${t.allocations.map((a) => esc(o.guests.find((g) => g.id === a.booking)?.name || a.booking) + " : " + money(a.amount)).join(" · ")}</p>`).join("") || '<p class="muted">Chưa có giao dịch nhóm được ghi nhận.</p>'}`;
}

let settingsSection = "Nguồn khách";
const isOwner = () => workspacePermissions?.owner === true;
const canEditSettings = () => allowed().includes("Cài đặt");

function allowed() {
  return workspacePermissions?.pages ?? [];
}

function normalize(v) {
  return String(v || "")
    .replace(/[^0-9]/g, "")
    .replace(/^84(?=\d{9}$)/, "0");
}
function syncCredits() {
  if (!draft || !$("phone")) return;
  const creditsByPhone = new Map();
  for (const credit of db.credits) {
    const phone = normalize(credit.phone);
    if (!phone || !valid(credit)) continue;
    const matches = creditsByPhone.get(phone) ?? [];
    matches.push(credit);
    creditsByPhone.set(phone, matches);
  }
  draft.rows.forEach((g, i) => {
    const phone = normalize(g.phone || (i === 0 ? $("phone").value : ""));
    const matches = creditsByPhone.get(phone) ?? [];
    let el = $("credit" + i);
    if (!el) return;
    if (!matches.some((c) => c.id === g.credit)) g.credit = "";
    if (!g.manualCredit && !g.credit && matches.length)
      g.credit = matches[0].id;
    el.innerHTML =
      '<option value="">Không áp dụng</option>' +
      matches
        .map(
          (c) =>
            `<option value="${esc(c.id)}">${esc(businessCode("BL", c.id))} · ${money(balance(c))}</option>`,
        )
        .join("");
    el.value = g.credit;
  });
}
function creditAvailable(g) {
  let c = db.credits.find((c) => c.id === g.credit);
  return c && valid(c) ? balance(c) : 0;
}
const accountingFilters = { tour: "", date: "", month: "" };

function matchesAccountingTrip(tour, date) {
  return (!accountingFilters.tour || tour === accountingFilters.tour) &&
    (!accountingFilters.date || date === accountingFilters.date) &&
    (!accountingFilters.month || date.startsWith(accountingFilters.month + "-"));
}

function changeAccountingFilter(field, value) {
  accountingFilters[field] = value;
  if (field === "month") accountingFilters.date = "";
  if (field === "date" && value && !value.startsWith(accountingFilters.month + "-"))
    accountingFilters.month = "";
  render();
}

function accountingTripControls(rate) {
  const tours = [...new Set(db.routes)];
  return `<div class="grid">
    <label>Cung<select onchange="changeAccountingFilter('tour',this.value)">
      <option value="">Tất cả cung</option>
      ${tours.map(tour => `<option value="${esc(tour)}" ${tour === accountingFilters.tour ? "selected" : ""}>${esc(tour)}</option>`).join("")}
    </select></label>
    <label>Tháng báo cáo<input type="month" value="${esc(accountingFilters.month)}" onchange="changeAccountingFilter('month',this.value)"></label>
    <label>Ngày khởi hành<input type="date" value="${esc(accountingFilters.date)}" onchange="changeAccountingFilter('date',this.value)"></label>
    ${rate === undefined ? "" : `<label>VAT ước tính (%)<input type="number" min="0" max="100" value="${rate}"
      onchange="db.vatRate=Math.max(0,Math.min(100,num(this.value)));save();render()"></label>`}
  </div>`;
}

function renderProfitReport(container, filters = null) {
  const trips = new Map();
  const orderTrips = [
    ...db.orders,
    ...staffOrders.map((order) => ({ ...order, date: order.departure_date })),
  ].filter((order) => !order.cancelled);
  for (const { tour, date } of orderTrips) {
    const key = tour + " / " + date;
    if (matchesAccountingTrip(tour, date) && !trips.has(key))
      trips.set(key, { tour, date, guests: 0, gross: 0, plan: 0, actual: 0 });
  }
  for (const guest of active()) {
    const trip = trips.get(guest.order.tour + " / " + guest.order.date);
    if (trip) {
      trip.guests++;
      trip.gross += guest.price;
    }
  }
  for (const order of staffOrders) {
    if (order.cancelled) continue;
    const trip = trips.get(order.tour + " / " + order.departure_date);
    if (trip) {
      trip.guests += num(order.guest_count);
      trip.gross += num(order.total_vnd);
    }
  }
  for (const expense of db.expenses) {
    const trip = trips.get(expense.trip);
    if (trip) {
      trip.plan += num(expense.plan);
      trip.actual += num(expense.actual);
    }
  }
  const rate = db.vatRate ?? 10;
  const rows = [...trips.values()]
    .sort((a, b) => a.date.localeCompare(b.date) || a.tour.localeCompare(b.tour, "vi"))
    .map(trip => {
      const net = Math.round(trip.gross / (1 + rate / 100));
      return { ...trip, net, profit: net - trip.actual };
    });
  const reportTitle = accountingFilters.date ? "P&L theo ngày khởi hành" :
    accountingFilters.month ? "Báo cáo P&L tháng " + accountingFilters.month.split("-").reverse().join("/") :
    "P&L theo chuyến";
  container.insertAdjacentHTML("beforeend", `<section class="panel"><h3>${esc(reportTitle)}</h3>
    <button type="button" onclick="openExpense()">Nhập chi phí theo chuyến</button>
    ${accountingTripControls(rate)}
    <p class="mobile-table-hint">Vuốt ngang để xem thêm cột</p>
    <div data-finance-table></div>
    <p class="muted">Ước tính lãi/lỗ gộp theo ngày khởi hành bằng giá trị đặt tour chưa VAT trừ chi phí đã ghi. Nhập đủ chi phí trước khi chốt chuyến.</p>
  </section>`);
  const columns = [["Cung", "tour"], ["Ngày khởi hành", "date"], ["Khách", "guests"],
    ["Booking gồm VAT", "gross", money], ["Booking chưa VAT", "net", money],
    ["Dự toán chi", "plan", money], ["Chi thực tế", "actual", money], ["Lãi/lỗ gộp", "profit", money]];
  renderAccountingTable(container.lastElementChild.querySelector("[data-finance-table]"), {
    label: "Bảng lãi lỗ theo chuyến", columns, rows, filters,
    action: (row) => `<button type="button" class="alt" data-expense-trip="${esc(row.tour + " / " + row.date)}" onclick="openExpense(this.dataset.expenseTrip)">Nhập chi phí</button>`,
    footer: (filtered) => {
      const totals = columns.slice(2).map(([, key, format]) => {
        const sum = filtered.reduce((total, row) => total + row[key], 0);
        return format ? format(sum) : sum;
      });
      return `<tr><th colspan="2" scope="row">Tổng · ${filtered.length} chuyến</th>
        ${totals.map((value) => `<td>${esc(value)}</td>`).join("")}<td></td></tr>`;
    },
  });
}

const accountingTabs = {
  profit: "P/L Theo Chuyến",
  bookings: "Giá trị booking theo cung / ngày / giá thực tế",
  cash: "Dòng tiền",
};
const accountingColumnStates = Object.fromEntries(Object.keys(accountingTabs)
  .map((tab) => [tab, { filters: new Map(), sort: null }]));
const accountingPaymentsPerPage = 30;
let accountingTab = "profit";
let accountingPaymentPage = 0;

function accountingOrderLink(orderId) {
  if (!orderId) return "—";
  const code = businessCodeMarkup("ORD", orderId);
  if (!allowed().includes("Đơn hàng")) return code;
  return `<a class="document-link" href="${esc(workspaceHref("Đơn hàng", orderId))}"
    target="_top" data-open-order="${esc(orderId)}">${code}</a>`;
}

function renderAccountingTable(container, { label, columns, rows, filters, action, footer, paginated, onRows }) {
  const text = (row, index) => {
    const [, key, format] = columns[index];
    const value = row[key];
    return value == null || value === "" ? "" : String(format ? format(value) : value);
  };
  const key = (row, index) => row[columns[index][1]] ?? "";
  container.innerHTML = `<div class="scroll${filters ? " accounting-table-scroll" : ""}${paginated ? " accounting-table-expanded" : ""}" tabindex="0" role="region" aria-label="${esc(label)}">
    <table><thead><tr>${columns.map(([name]) => filters ? columnFilterHeader(name) : `<th scope="col">${esc(name)}</th>`).join("")}
      ${action ? '<th scope="col">Thao tác</th>' : ""}</tr></thead><tbody></tbody><tfoot></tfoot></table>
  </div>${paginated ? '<div class="accounting-payment-pagination"></div>' : ""}`;
  const table = container.querySelector("table");
  const pager = container.querySelector(".accounting-payment-pagination");
  let selected = rows;
  function paint() {
    const pageCount = Math.max(1, Math.ceil(selected.length / accountingPaymentsPerPage));
    if (paginated) accountingPaymentPage = Math.min(accountingPaymentPage, pageCount - 1);
    const start = paginated ? accountingPaymentPage * accountingPaymentsPerPage : 0;
    const end = paginated ? Math.min(start + accountingPaymentsPerPage, selected.length) : selected.length;
    table.tBodies[0].innerHTML = selected.slice(start, end).map((row) => `<tr>${columns.map(([, , , markup], index) =>
      `<td>${markup ? markup(row) : esc(text(row, index) || "—")}</td>`).join("")}${action ? `<td>${action(row)}</td>` : ""}</tr>`).join("") ||
      `<tr><td colspan="${columns.length + Number(Boolean(action))}">Không có dữ liệu phù hợp.</td></tr>`;
    if (footer) table.tFoot.innerHTML = footer(selected);
    if (pager) {
      pager.innerHTML = pageCount < 2 ? "" : `
        <button type="button" class="alt" data-payment-page="-1" ${accountingPaymentPage === 0 ? "disabled" : ""}>Trang trước</button>
        <span role="status">Trang ${accountingPaymentPage + 1}/${pageCount} · ${start + 1}–${end} / ${selected.length} giao dịch</span>
        <button type="button" class="alt" data-payment-page="1" ${accountingPaymentPage === pageCount - 1 ? "disabled" : ""}>Trang sau</button>`;
    }
  }
  function update() {
    selected = filters ? filterColumnRows(rows, filters, text, key) : rows;
    onRows?.(selected);
    paint();
  }
  if (filters) bindColumnFilterMenus(table, columns.map(([name]) => name), filters,
    (index) => rows.map((row) => text(row, index)), () => {
      if (paginated) accountingPaymentPage = 0;
      update();
    });
  if (pager) {
    pager.setAttribute("role", "navigation");
    pager.setAttribute("aria-label", "Phân trang dòng tiền");
    pager.onclick = (event) => {
      const button = event.target.closest("[data-payment-page]");
      if (!button || button.disabled) return;
      const direction = button.dataset.paymentPage;
      accountingPaymentPage += Number(direction);
      paint();
      (pager.querySelector(`[data-payment-page="${direction}"]:enabled`) ??
        pager.querySelector("[data-payment-page]:enabled"))?.focus();
    };
  }
  update();
}

function renderAccountingBookings(container) {
  const groups = new Map();
  for (const guest of [...active(), ...sharedRoster.filter((guest) => guest.status === "Xác nhận")
    .map((guest) => ({ ...guest, paid: bookingPaid(guest.order.id, guest.id) }))]) {
    const { tour, date } = guest.order;
    if (!matchesAccountingTrip(tour, date)) continue;
    const price = num(guest.price);
    const groupKey = JSON.stringify([tour, date, guest.service, price]);
    if (!groups.has(groupKey)) groups.set(groupKey, {
      tour, date, service: guest.service, price, n: 0, total: 0, paid: 0, outstanding: 0,
    });
    const group = groups.get(groupKey);
    group.n++;
    group.total += price;
    group.paid += num(guest.paid);
    group.outstanding = group.total - group.paid;
  }
  container.innerHTML = `<section class="panel"><h3>${accountingTabs.bookings}</h3>
    ${accountingTripControls()}
    <div data-finance-table></div><button type="button" onclick="exportAccounting()">Xuất CSV</button></section>`;
  const columns = [["Cung", "tour"], ["Ngày", "date"], ["Gói", "service", serviceLabel], ["Giá", "price", money],
    ["Pax", "n"], ["Tổng", "total", money], ["Đã trả (gồm BL)", "paid", money], ["Công nợ", "outstanding", money]];
  renderAccountingTable(container.querySelector("[data-finance-table]"), {
    label: "Giá trị booking", columns, rows: [...groups.values()], filters: accountingColumnStates.bookings,
    onRows: (filtered) => { window.accountRows = filtered; },
  });
}

function renderAccountingCash(container) {
  const finance = operatingFinance();
  const cancelledReceipts = db.payments.filter((payment) => finance.cancelled.has(payment.order));
  const outstanding = active().reduce((sum, guest) => sum + Math.max(0, num(guest.price) - num(guest.paid)), 0)
    + staffOrders.reduce((sum, order) => sum + staffOutstanding(order), 0);
  container.innerHTML = `<section class="panel">
    <h3>Tổng hợp đơn hàng</h3>
    <div class="grid">
      <div>Đã thu <strong>${money(finance.payments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0))}</strong></div>
      <div>Đã hoàn <strong>${money(finance.refunds.reduce((sum, item) => sum + num(item.amount), 0))}</strong></div>
      <div>Còn phải thu <strong>${money(outstanding)}</strong></div>
    </div>
  </section>
  <section class="accounting-cash" aria-labelledby="accounting-cash-title">
    <h3 id="accounting-cash-title">Dòng tiền của đơn đang hoạt động</h3>
    <p data-accounting-payment-summary></p>
    <div id="accounting-active-payments"></div>
    <p>Số dư bảo lưu: ${money(finance.credits.reduce((s, c) => s + balance(c), 0))}</p>
    ${cancelledReceipts.length ? '<details><summary>Lịch sử giao dịch của đơn đã hủy</summary><div data-cancelled-payments></div></details>' : ""}
    <small>Giá trị booking không phải doanh thu đã thực hiện. Dòng tiền thu chưa trừ hoàn tiền.</small>
  </section>`;
  const columns = [["Mã giao dịch", "code", null, (row) => businessRecordLink("Kế toán", "PAY", row.id)],
    ["Mã đơn", "orderCode", null, (row) => accountingOrderLink(row.order)],
    ["Ngày giao dịch", "date"], ["Người thanh toán", "payer"], ["Số tiền", "amount", money]];
  const paymentRow = (payment) => ({
    ...payment, code: businessCode("PAY", payment.id), orderCode: payment.order ? businessCode("ORD", payment.order) : "",
    date: payment.at?.slice(0, 10), amount: Number(payment.amount) || 0,
  });
  renderAccountingTable($("accounting-active-payments"), {
    label: "Dòng tiền của đơn đang hoạt động", columns, rows: finance.payments.map(paymentRow),
    filters: accountingColumnStates.cash, paginated: true,
    onRows: (filtered) => {
      container.querySelector("[data-accounting-payment-summary]").textContent =
        `${money(filtered.reduce((sum, payment) => sum + payment.amount, 0))} · ${filtered.length} giao dịch`;
    },
  });
  if (cancelledReceipts.length) renderAccountingTable(container.querySelector("[data-cancelled-payments]"), {
    label: "Lịch sử giao dịch của đơn đã hủy", columns, rows: cancelledReceipts.map(paymentRow),
  });
}

function accounting() {
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `<div class="route-detail-tabs" role="group" aria-label="Báo cáo kế toán">
    ${Object.entries(accountingTabs).map(([id, label]) => `<button type="button" class="alt" data-accounting-tab="${id}"
      aria-pressed="${accountingTab === id}">${esc(label)}</button>`).join("")}
    </div><div id="accounting-report"></div>`);
  const report = $("accounting-report");
  const tabs = [...main.querySelectorAll("[data-accounting-tab]")];
  const show = () => {
    closeColumnFilter?.();
    report.replaceChildren();
    for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.accountingTab === accountingTab));
    if (accountingTab === "profit") renderProfitReport(report, accountingColumnStates.profit);
    if (accountingTab === "bookings") renderAccountingBookings(report);
    if (accountingTab === "cash") renderAccountingCash(report);
  };
  for (const tab of tabs) tab.onclick = () => {
    accountingTab = tab.dataset.accountingTab;
    show();
  };
  show();
}
function exportAccounting() {
  let rows = [
    ["Cung", "Ngày", "Gói", "Giá", "Pax", "Tổng", "Đã trả", "Công nợ"],
    ...window.accountRows.map((x) => [
      x.tour,
      x.date,
      x.service,
      x.price,
      x.n,
      x.price * x.n,
      x.paid,
      x.price * x.n - x.paid,
    ]),
  ];
  let blob = new Blob(
    [
      "\ufeff" +
        rows
          .map((r) =>
            r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(","),
          )
          .join("\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "NEXA-ke-toan.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}
function marketing() {
  let a = Object.create(null);
  db.orders.filter((order) => !order.cancelled).forEach((o) => {
    let x = (a[o.source || "Chưa xác định"] ??= {
      orders: 0,
      pax: 0,
      value: 0,
    });
    x.orders++;
    o.guests
      .filter((g) => g.status === "Xác nhận")
      .forEach((g) => {
        x.pax++;
        x.value += g.price;
      });
  });
  for (const order of staffOrders.filter((entry) => !entry.cancelled)) {
    const source = order.source || "Chưa xác định";
    const row = (a[source] ??= { orders: 0, pax: 0, value: 0 });
    row.orders++;
    row.pax += num(order.guest_count);
    row.value += num(order.total_vnd);
  }
  $("main").innerHTML +=
    `<div class="panel"><table><tr><th>Nguồn</th><th>Đơn</th><th>Pax</th><th>Giá trị</th></tr>${Object.entries(
      a,
    )
      .map(
        ([k, x]) =>
          `<tr><td>${esc(k)}</td><td>${x.orders}</td><td>${x.pax}</td><td>${money(x.value)}</td></tr>`,
      )
      .join("")}</table></div>`;
}
function settings() {
  if (!canEditSettings()) return;
  const sections = {
    "Nguồn khách": sourceSettings,
    "Bản cam kết": waiverSettings,
    "Quản trị Tracking": trackingCatalogSettings,
    "Chức vụ vận hành tour": operationRoleSettings,
    ...(isOwner() ? {
      "Quản lý tài khoản": accountSettings,
      "Nhật ký": auditSettings,
      "Đồng bộ": cloudPage,
    } : {}),
  };
  if (!Object.hasOwn(sections, settingsSection)) settingsSection = "Nguồn khách";
  $("main").insertAdjacentHTML("beforeend", `<nav class="settings-nav" aria-label="Mục cài đặt">
    ${Object.keys(sections).map((section) => `<button class="alt" type="button" data-settings-section="${section}"
      aria-pressed="${section === settingsSection}">${section}</button>`).join("")}
  </nav>`);
  sections[settingsSection]();
}

function trackingCatalogSettings() {
  const routes = trackingFormConfig.routeCatalog(db.routes, db.routeTracking);
  $("main").insertAdjacentHTML("beforeend", `<form class="panel" id="tracking-catalog-settings">
    <h3>Quản trị Tracking</h3>
    <div class="scroll"><table class="tracking-catalog-table">
      <thead><tr><th scope="col">Thứ tự</th><th scope="col">Cung đường</th>
        <th scope="col">Hiển thị trên Tracking</th><th scope="col">Sắp xếp</th></tr></thead>
      <tbody></tbody>
    </table></div>
    <p><button type="submit" disabled>Lưu</button></p>
  </form>`);
  const form = $("tracking-catalog-settings");
  const body = form.querySelector("tbody");
  const submit = form.querySelector('[type="submit"]');
  let previousRoutes = routes.map((route) => ({ ...route }));
  const markChanges = () => {
    submit.disabled = routes.every(({ name, visible }, index) =>
      previousRoutes[index].name === name && previousRoutes[index].visible === visible);
  };
  const paint = () => {
    body.innerHTML = routes.map(({ name, visible }, index) => `<tr data-tracking-index="${index}">
      <td>${index + 1}</td><th scope="row">${esc(name)}</th>
      <td><input type="checkbox" aria-label="Hiển thị ${esc(name)} trên Tracking" ${visible ? "checked" : ""}></td>
      <td><div class="tracking-catalog-actions">
        <button type="button" class="alt" data-tracking-move="-1" aria-label="Đưa ${esc(name)} lên" ${index === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="alt" data-tracking-move="1" aria-label="Đưa ${esc(name)} xuống" ${index === routes.length - 1 ? "disabled" : ""}>↓</button>
      </div></td>
    </tr>`).join("") || '<tr><td colspan="4">Chưa có cung đường.</td></tr>';
  };
  body.onchange = (event) => {
    if (!event.target.matches('input[type="checkbox"]')) return;
    const index = Number(event.target.closest("tr").dataset.trackingIndex);
    routes[index].visible = event.target.checked;
    markChanges();
  };
  body.onclick = (event) => {
    const button = event.target.closest("[data-tracking-move]");
    if (!button || button.disabled) return;
    const index = Number(button.closest("tr").dataset.trackingIndex);
    const direction = button.dataset.trackingMove;
    const target = index + Number(direction);
    [routes[index], routes[target]] = [routes[target], routes[index]];
    paint();
    const row = body.rows[target];
    (row.querySelector(`[data-tracking-move="${direction}"]:enabled`) ?? row.querySelector("[data-tracking-move]:enabled"))?.focus();
    markChanges();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!canEditSettings() || submit.disabled) return;
    const reordered = routes.some(({ name }, index) => previousRoutes[index].name !== name);
    const previousVisibility = new Map(previousRoutes.map(({ name, visible }) => [name, visible]));
    const changes = routes.flatMap(({ name, visible }, position) => {
      const visibilityChanged = previousVisibility.get(name) !== visible;
      if (!reordered && !visibilityChanged) return [];
      const settings = Object.hasOwn(db.routeTracking, name) ? db.routeTracking[name] : {};
      return [[name, { ...settings, catalog: { ...settings?.catalog,
        ...(reordered && { position }), ...(visibilityChanged && { visible }),
      } }]];
    });
    db.routeTracking = { ...db.routeTracking, ...Object.fromEntries(changes) };
    previousRoutes = routes.map((route) => ({ ...route }));
    markChanges();
    save();
  };
  paint();
}

const defaultOperationRoles = ["Guide chính", "Guide hỗ trợ", "Porter"];

function operationRoleLabels() {
  return db.operationRoleCatalog ?? [...new Set([...defaultOperationRoles, ...db.operationRoles])];
}

function operationRoleSettings() {
  $("main").insertAdjacentHTML("beforeend", `<section class="panel">
    <h3>Chức vụ vận hành tour</h3>
    <ul class="settings-sources operations-role-list">${operationRoleLabels().map((role) => `<li>${esc(role)}
      <button type="button" class="operation-role-remove" data-remove-operation-role="${esc(role)}"
        aria-label="Xóa chức vụ ${esc(role)}" title="Xóa chức vụ">×</button>
    </li>`).join("")}</ul>
    <form id="operationRoleForm">
      <label for="operationRoleName">Tên chức vụ</label>
      <input id="operationRoleName" name="role" maxlength="80" required>
      <p role="status"></p>
      <button type="submit">Thêm chức vụ</button>
    </form>
  </section>`);
  const form = $("operationRoleForm");
  for (const button of $("main").querySelectorAll("[data-remove-operation-role]")) {
    button.onclick = () => {
      if (!canEditSettings()) return;
      const roles = operationRoleLabels();
      const role = button.dataset.removeOperationRole;
      const index = roles.indexOf(role);
      db.operationRoleCatalog = roles.filter((entry) => entry !== role);
      save();
      render();
      const remaining = $("main").querySelectorAll("[data-remove-operation-role]");
      (remaining[Math.min(index, remaining.length - 1)] ?? $("operationRoleName"))?.focus();
    };
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    const role = form.elements.role.value.trim().replace(/\s+/g, " ");
    const status = form.querySelector("[role=status]");
    if (!role || !canEditSettings()) return;
    if (operationRoleLabels().some((entry) => customerName(entry) === customerName(role))) {
      status.textContent = "Chức vụ này đã có trong danh sách.";
      return;
    }
    if (operationRoleLabels().length >= 83) {
      status.textContent = "Danh sách đã đạt số chức vụ tối đa.";
      return;
    }
    db.operationRoleCatalog = [...operationRoleLabels(), role];
    save();
    render();
    $("operationRoleName")?.focus();
  };
}

function accountSettings() {
  $("main").insertAdjacentHTML("beforeend", `<iframe class="settings-accounts"
    title="Quản lý tài khoản" src="/accounts?embedded=1"></iframe>`);
}

function sourceSettings() {
  const initial = [...db.sources];
  let draft = [...initial];
  $("main").insertAdjacentHTML("beforeend", `<section class="panel"><h3>Nguồn khách hàng</h3>
    <ul class="settings-sources operations-role-list" id="sourceList"></ul>
    <form id="addSourceForm">
      <label for="newSource">Nguồn mới</label>
      <input id="newSource" maxlength="100" required>
      <p role="status"></p>
      <button type="submit" class="alt">Thêm nguồn</button>
      <button type="button" id="saveSources" disabled>Lưu</button>
    </form>
  </section>`);
  const form = $("addSourceForm");
  const list = $("sourceList");
  const input = $("newSource");
  const saveButton = $("saveSources");
  const status = form.querySelector("[role=status]");
  const renderSources = () => {
    list.innerHTML = draft.map((source, index) => `<li>${esc(source)}
      <button type="button" class="operation-role-remove" data-source-index="${index}"
        aria-label="Xóa nguồn ${esc(source)}" title="Xóa nguồn">×</button></li>`).join("");
    saveButton.disabled = sameWorkspaceValue(initial, draft);
  };
  list.onclick = (event) => {
    const button = event.target.closest("[data-source-index]");
    if (!button || !canEditSettings()) return;
    const index = Number(button.dataset.sourceIndex);
    draft.splice(index, 1);
    status.textContent = "";
    renderSources();
    (list.querySelectorAll("button")[Math.min(index, draft.length - 1)] ?? input).focus();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value || !canEditSettings()) return;
    if (draft.includes(value)) {
      status.textContent = "Nguồn này đã có trong danh sách.";
      return;
    }
    draft.push(value);
    input.value = "";
    status.textContent = "";
    renderSources();
    input.focus();
  };
  saveButton.onclick = () => {
    if (!canEditSettings()) return;
    db.sources = draft;
    save();
    render();
    $("newSource")?.focus();
  };
  renderSources();
}

function auditSettings() {
  $("main").insertAdjacentHTML("beforeend", `<section class="panel"><h3>Nhật ký chỉnh sửa khách</h3>
    ${[...db.audit].reverse().map((entry) => `<p>${esc(entry.at)} · ${esc(entry.role)} · ${esc(entry.booking)}</p>`).join("") ||
      '<p class="muted">Chưa có chỉnh sửa.</p>'}
  </section>`);
}

function expensePage() {
  renderProfitReport($("main"));
}

const options = (values) => values.map((value) => `<option>${esc(value)}</option>`).join("");

function openExpense(selectedTrip) {
  if (!allowed().includes("Chi phí & P&L")) return;
  const keys = [...new Set([
    ...db.orders.map((order) => order.tour + " / " + order.date),
    ...staffOrders.map((order) => order.tour + " / " + order.departure_date),
  ])].sort((a, b) => a.localeCompare(b, "vi"));
  const dialog = $("dlg");
  dialog.innerHTML = `<h3>Chi phí theo chuyến</h3>${keys.length ? `
    <form id="expenseForm">
      <label>Chuyến (cung và ngày khởi hành)<select name="trip" required>
        <option value="">Chọn chuyến</option>${options(keys)}
      </select></label>
      <label>Hạng mục<select name="category">${options(["Xe", "Guide", "Ăn uống", "Local", "Bảo hiểm", "Thiết bị", "Khác"])}</select></label>
      <div class="grid">
        <label>Dự toán (đồng)<input name="plan" type="text" inputmode="numeric" data-money></label>
        <label>Chi thực tế (đồng)<input name="actual" type="text" inputmode="numeric" data-money></label>
      </div>
      <p class="muted">Nhập số tiền sau khi loại phần VAT được khấu trừ, nếu có.</p>
      <label>Ghi chú<input name="note"></label>
      <p><button type="submit">Lưu chi phí</button></p>
    </form>
    <h4>Chi phí đã ghi cho chuyến</h4><div id="recordedExpenses"></div>` : '<p>Cần tạo đơn hàng có cung và ngày khởi hành trước khi nhập chi phí.</p>'}
    <button type="button" class="alt" onclick="$('dlg').close()">Đóng</button>`;
  dialog.showModal();
  if (!keys.length) return;

  const form = $("expenseForm");
  const trip = form.elements.trip;
  trip.value = selectedTrip || (keys.length === 1 ? keys[0] : "");
  function showRecordedExpenses() {
    $("recordedExpenses").innerHTML = db.expenses
      .filter(expense => expense.trip === trip.value)
      .map(expense => `<p>${businessRecordLink("Chi phí & P&L", "EX", expense.id)} · <strong>${esc(expense.cat)}</strong> · Dự toán ${money(expense.plan)} · Thực tế ${money(expense.actual)} ${esc(expense.note)}</p>`)
      .join("") || '<p class="muted">Chưa có khoản chi cho chuyến đã chọn.</p>';
  }
  trip.addEventListener("change", showRecordedExpenses);
  showRecordedExpenses();
  form.addEventListener("submit", event => {
    event.preventDefault();
    const { plan, actual } = form.elements;
    if (!keys.includes(trip.value)) return;
    if (!plan.value && !actual.value) return alert("Nhập dự toán hoặc số tiền chi thực tế.");
    const planned = parseMoney(plan.value);
    const spent = parseMoney(actual.value);
    if (![planned, spent].every(Number.isFinite)) return alert("Kiểm tra số tiền dự toán và chi thực tế.");
    db.expenses.push({
      id: id("EX-"),
      trip: trip.value,
      cat: form.elements.category.value,
      plan: num(planned),
      actual: num(spent),
      note: form.elements.note.value.trim(),
    });
    save();
    dialog.close();
    render();
  });
}
function operationsPage(expandedRoutes) {
  if (!operationsReady) {
    const message = operationsFailed
      ? "Chưa tải được dữ liệu chuyến. Hãy mở lại Điều hành."
      : "Đang cập nhật danh sách khách…";
    $("main").insertAdjacentHTML("beforeend", `<p id="operationsLoading" role="status">${message}</p>`);
  }
  const trips = new Map();
  const routeGroups = new Map(db.routes.map((tour) => [tour, []]));
  const getTrip = (tour, date) => {
    const key = tour + " / " + date;
    if (!trips.has(key)) {
      const trip = { key, tour, date, guests: [] };
      trips.set(key, trip);
      if (!routeGroups.has(tour)) routeGroups.set(tour, []);
      routeGroups.get(tour).push(trip);
    }
    return trips.get(key);
  };
  for (const tour of db.routes) {
    const dates = Object.hasOwn(db.routeSchedules, tour) ? db.routeSchedules[tour] : [];
    for (const date of dates) getTrip(tour, date);
  }
  for (const order of db.orders) {
    if (order.cancelled) continue;
    const trip = getTrip(order.tour, order.date);
    for (const guest of order.guests) {
      if (guest.status === "Xác nhận") trip.guests.push({ ...rosterGuest(guest), order });
    }
  }
  for (const guest of operationsReady ? sharedRoster : []) {
    if (guest.status !== "Xác nhận") continue;
    const { tour, date } = guest.order;
    getTrip(tour, date).guests.push(rosterGuest(guest));
  }
  if (selectedOperationsTrip) {
    if (!operationsReady) return;
    const trip = trips.get(selectedOperationsTrip);
    if (trip) openOperationsTrip(trip);
    else {
      $("main").insertAdjacentHTML("beforeend", '<p>Không tìm thấy chuyến.</p><button type="button" data-operations-back>Về danh sách chuyến</button>');
      $("main").querySelector("[data-operations-back]").onclick = returnToOperationsList;
    }
    return;
  }
  const main = $("main");
  main.insertAdjacentHTML("beforeend", `<div class="route-detail-tabs" role="group" aria-label="Chế độ xem Điều hành">
    <button type="button" data-operations-view="routes" aria-pressed="${operationsView === "routes"}">Danh sách cung</button>
    <button type="button" data-operations-view="dates" aria-pressed="${operationsView === "dates"}">Lịch trình theo ngày</button>
  </div>`);
  for (const button of main.querySelectorAll("[data-operations-view]")) {
    button.onclick = () => {
      operationsView = button.dataset.operationsView;
      render();
      main.querySelector(`[data-operations-view="${operationsView}"]`)?.focus();
    };
  }
  if (operationsView === "dates") {
    renderOperationsCalendar(main, trips.values());
  } else {
    if (lastOperationsTour) expandedRoutes.add(lastOperationsTour);
    const sortedRoutes = [...routeGroups].map(([tour, dates]) => [tour, dates.sort((a, b) => a.date.localeCompare(b.date))]);
    main.insertAdjacentHTML("beforeend", sortedRoutes.map(([tour, dates]) => `
    <details class="panel order-panel operations-route" data-operations-route="${esc(tour)}" ${expandedRoutes.has(tour) ? "open" : ""}>
      <summary><strong>${coloredTourName(tour)}</strong> <span class="muted">· ${dates.length} ngày chạy</span></summary>
      ${dates.length ? `<div class="operations-dates">${dates.map((trip) => `
        <button type="button" class="operations-date" data-operations-trip="${esc(trip.key)}" ${operationsReady ? "" : "disabled"}>
          <time datetime="${esc(trip.date)}">${esc(calendarDateLabel(trip.date))}</time>
          ${operationsReady ? `<span>${trip.guests.length} khách</span>` : ""}
        </button>`).join("")}</div>` : '<p class="muted operations-empty">Cung này chưa có lịch khởi hành.</p>'}
    </details>`).join("") || '<p class="panel">Chưa có cung đường.</p>');
  }

  for (const button of main.querySelectorAll("[data-operations-trip]")) {
    button.onclick = () => {
      const trip = trips.get(button.dataset.operationsTrip);
      lastOperationsTour = trip.tour;
      selectedOperationsTrip = trip.key;
      syncWorkspacePath();
      render();
      $("operations-trip-title").focus();
    };
  }
}

function renderOperationsCalendar(main, trips) {
  const today = vietnamDate.format(new Date());
  const rows = [...trips].filter((trip) => trip.guests.length && trip.date && (showPastOperationsTrips || trip.date >= today))
    .sort((a, b) => a.date.localeCompare(b.date) || a.tour.localeCompare(b.tour, "vi"));
  main.insertAdjacentHTML("beforeend", `<section class="panel operations-calendar">
    <label class="operations-calendar-filter">
      <input type="checkbox" id="showPastOperationsTrips" ${showPastOperationsTrips ? "checked" : ""}>
      Hiện các cung cũ
    </label>
    ${operationsReady ? rows.length ? `<div class="scroll"><table aria-label="Lịch trình theo ngày">
      <thead><tr>${["Cung", "Thời gian khởi hành", "Số lượng khách", "Điểm đón", "Điểm trả", "Tên guide", "Ghi chú vận hành", "Sửa"]
        .map((label) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((trip) => {
        const assignment = db.guideAssignments[trip.key] ?? {};
        const guides = operationsPeople(assignment).filter(isCalendarGuide).map((person) => person.name);
        return `<tr>
          <td><button type="button" class="alt" data-operations-trip="${esc(trip.key)}">${coloredTourName(trip.tour)}</button></td>
          <td><time datetime="${esc(trip.date)}">${esc(calendarDateLabel(trip.date))}</time></td>
          <td>${trip.guests.length}</td>
          ${["pickup", "dropoff"].map((field) => `<td><ul class="operations-calendar-points">
            ${operationsPointCounts(trip.guests, field, "Chưa điền").map(({ point, count }) =>
              `<li><span>${esc(point)}</span><strong>${count}</strong></li>`).join("")}
          </ul></td>`).join("")}
          <td>${esc(guides.join(", ") || "—")}</td>
          <td>${esc(db.assignments[trip.key] || "—")}</td>
          <td><button type="button" class="alt" data-calendar-edit="${esc(trip.key)}" aria-label="Sửa lịch trình ${esc(trip.tour + " " + calendarDateLabel(trip.date))}" title="Sửa lịch trình"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15z"/></svg></button></td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>` : '<p class="muted">Không có chuyến nào đã có khách xác nhận trong khoảng ngày này.</p>' : ""}
  </section>`);
  const tripsByKey = new Map(rows.map((trip) => [trip.key, trip]));
  for (const button of main.querySelectorAll("[data-calendar-edit]")) {
    button.onclick = () => editOperationsCalendarTrip(tripsByKey.get(button.dataset.calendarEdit));
  }
  $("showPastOperationsTrips").onchange = (event) => {
    showPastOperationsTrips = event.target.checked;
    render();
    $("showPastOperationsTrips")?.focus();
  };
}

function isCalendarGuide(person) {
  return person.name && (!person.role || /guide/i.test(person.role));
}

function editOperationsCalendarTrip(trip) {
  const assignment = db.guideAssignments[trip.key] ?? {};
  const originalPeople = operationsPeople(assignment);
  const originalGuides = originalPeople.filter(isCalendarGuide);
  const dialog = document.createElement("dialog");
  dialog.className = "operations-calendar-editor";
  dialog.setAttribute("aria-labelledby", "operations-calendar-editor-title");
  dialog.innerHTML = `<form>
    <h3 id="operations-calendar-editor-title">Sửa lịch trình</h3>
    <p>${esc(trip.tour)} · ${esc(calendarDateLabel(trip.date))}</p>
    <label>Ghi chú<textarea name="notes">${esc(assignment.notes)}</textarea></label>
    <label>Tên guide<input name="guides" value="${esc(originalGuides.map((person) => person.name).join(", "))}" placeholder="Mỗi tên cách nhau bằng dấu phẩy"></label>
    <label>Ghi chú vận hành<textarea name="logistics">${esc(db.assignments[trip.key])}</textarea></label>
    <p role="status"></p>
    <div><button type="button" class="alt" data-close>Quay lại</button> <button type="submit">Lưu</button></div>
  </form>`;
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  const form = dialog.querySelector("form");
  const initialLogistics = form.elements.logistics.value;
  form.onsubmit = (event) => {
    event.preventDefault();
    const names = [...new Set(form.elements.guides.value.split(",").map((name) => name.trim()).filter(Boolean))];
    const current = db.guideAssignments[trip.key] ?? {};
    const people = operationsPeople(current);
    const otherPeople = people.filter((person) => !isCalendarGuide(person));
    if (names.length + otherPeople.length > 100 || names.some((name) => name.length > 120)) {
      form.querySelector("[role=status]").textContent = "Tối đa 100 người. Mỗi tên dài tối đa 120 ký tự.";
      return;
    }
    if (form.elements.guides.value !== originalGuides.map((person) => person.name).join(", ")) {
      const guides = names.map((name) => people.find((person) => isCalendarGuide(person) && person.name === name)
        ?? { id: crypto.randomUUID(), name, phone: "", role: "" });
      db.guideAssignments[trip.key] = { ...current, people: [...guides, ...otherPeople] };
    }
    if (form.elements.notes.value !== (assignment.notes ?? "")) {
      db.guideAssignments[trip.key] = { ...(db.guideAssignments[trip.key] ?? current), notes: form.elements.notes.value };
    }
    if (form.elements.logistics.value !== initialLogistics) db.assignments[trip.key] = form.elements.logistics.value;
    save();
    dialog.close();
    render();
  };
  dialog.showModal();
}

function operationsPeople(guide) {
  if (Array.isArray(guide.people)) return guide.people;
  const people = [];
  if (guide.lead || (guide.phone && !guide.assistant)) people.push({ id: "legacy-lead", name: guide.lead, phone: guide.phone, role: defaultOperationRoles[0] });
  if (guide.assistant) people.push({ id: "legacy-assistant", name: guide.assistant, phone: guide.lead ? "" : guide.phone, role: defaultOperationRoles[1] });
  return people;
}

function operationsPersonRow(person = {}) {
  const roles = [...new Set([...operationRoleLabels(), ...(person.role ? [person.role] : [])])];
  return `<div class="operations-person-row" data-operation-person data-person-id="${esc(person.id || crypto.randomUUID())}">
    <label>Tên<input name="personName" maxlength="120" value="${esc(person.name)}"></label>
    <label>SĐT<input name="personPhone" type="tel" maxlength="30" value="${esc(person.phone)}"></label>
    <label>Chức vụ<select name="personRole">
      <option value="">Chọn chức vụ</option>
      ${roles.map((role) => `<option ${role === person.role ? "selected" : ""}>${esc(role)}</option>`).join("")}
    </select></label>
    <button type="button" class="alt" data-remove-operation-person>Xóa dòng</button>
  </div>`;
}

function returnToOperationsList() {
  selectedOperationsTrip = null;
  syncWorkspacePath();
  render();
}

const operationsDocuments = { contract: "Hợp đồng", waiver: "Bản cam kết" };

function operationsDocumentCell(guest, key, index) {
  const title = operationsDocuments[key];
  const signed = db.documents[guest.id];
  if (!signed?.signature || !signed[key]) return '<span class="operations-unsigned" role="img" aria-label="Chưa ký">×</span>';
  return `<button type="button" class="alt operations-document" data-operation-document="${key}" data-guest-index="${index}"
    aria-label="${esc(title + " đã ký của " + guest.name)}" title="${esc(title + " đã ký")}">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6m-6 4h6"/>
    </svg></button>`;
}

function operationsPointCounts(guests, field, unassignedLabel = "Chưa chọn") {
  const counts = new Map();
  let unassigned = 0;
  for (const guest of guests) {
    const point = String(guest.profile?.[field] ?? guest[field] ?? "").trim();
    if (!point) {
      unassigned++;
      continue;
    }
    const key = point.normalize("NFC").toLocaleLowerCase("vi").replace(/\s+/g, " ");
    const entry = counts.get(key) ?? { point, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  return [
    ...[...counts.values()].sort((a, b) => b.count - a.count || a.point.localeCompare(b.point, "vi")),
    ...(unassigned ? [{ point: unassignedLabel, count: unassigned }] : []),
  ];
}

let closeColumnFilter = null;
const columnCollator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });

function columnFilterHeader(label) {
  return `<th scope="col"><button class="operations-filter" type="button" aria-expanded="false"
    aria-label="Lọc theo ${esc(label)}" title="${esc(label)}"><span class="operations-column-label">${esc(label)}</span>
    <span class="operations-filter-arrow" aria-hidden="true"></span></button></th>`;
}

function filterColumnRows(rows, state, text, key = text) {
  const filtered = rows.filter((row) => [...state.filters].every(([index, selected]) => selected.has(text(row, index))));
  if (!state.sort) return filtered;
  const { index, direction } = state.sort;
  return filtered.sort((a, b) => {
    const first = key(a, index), second = key(b, index);
    if (first === "" || second === "") return Number(first === "") - Number(second === "");
    const order = typeof first === "number" && typeof second === "number"
      ? first - second : columnCollator.compare(first, second);
    return direction === "descending" ? -order : order;
  });
}

function bindColumnFilterMenus(table, labels, state, options, update) {
  const headers = [...table.tHead.rows[0].cells].slice(0, labels.length);
  const refreshHeaders = () => headers.forEach((header, index) => {
    const button = header.querySelector(".operations-filter");
    const filtered = state.filters.has(index);
    button.classList.toggle("is-filtered", filtered);
    button.title = labels[index] + (filtered ? " · Đang lọc" : "");
    if (state.sort?.index === index) header.setAttribute("aria-sort", state.sort.direction);
    else header.removeAttribute("aria-sort");
  });
  refreshHeaders();
  headers.forEach((header, index) => {
    const button = header.querySelector(".operations-filter");
    button.onclick = () => {
      const wasOpen = button.getAttribute("aria-expanded") === "true";
      closeColumnFilter?.();
      if (wasOpen) return;
      const values = [...new Set(options(index))].sort((a, b) => a && b ? columnCollator.compare(a, b) : Number(!a) - Number(!b));
      const selected = state.filters.get(index);
      const form = document.createElement("form");
      form.className = "operations-filter-inline";
      form.setAttribute("aria-label", "Lọc theo " + labels[index]);
      form.innerHTML = `
        <div class="operations-filter-sort">
          <button type="button" class="alt" data-sort-direction="ascending" aria-label="Sắp xếp A đến Z">A → Z</button>
          <button type="button" class="alt" data-sort-direction="descending" aria-label="Sắp xếp Z đến A">Z → A</button>
        </div>
        <label><input type="checkbox" data-select-all> Chọn tất cả</label>
        <div class="operations-filter-values">${values.map((value, i) =>
          `<label><input type="checkbox" name="filterValue" value="${i}" ${!selected || selected.has(value) ? "checked" : ""}> ${esc(value || "(Trống)")}</label>`).join("")}</div>
        <div class="operations-filter-actions"><button type="button" class="alt" data-close>Hủy</button> <button type="submit">Áp dụng</button></div>`;
      header.append(form);
      button.setAttribute("aria-expanded", "true");
      const canPopover = typeof form.showPopover === "function";
      const place = () => {
        const anchor = button.getBoundingClientRect();
        form.style.left = Math.max(8, Math.min(anchor.left, window.innerWidth - form.offsetWidth - 8)) + "px";
        const below = anchor.bottom + 4;
        form.style.top = Math.max(8, below + form.offsetHeight <= window.innerHeight - 8
          ? below : anchor.top - form.offsetHeight - 4) + "px";
      };
      if (canPopover) {
        form.setAttribute("popover", "manual");
        form.showPopover();
        place();
      } else {
        form.style.insetBlockStart = `${button.offsetTop + button.offsetHeight + 4}px`;
      }
      const dismissOutside = (event) => { if (!header.contains(event.target)) close(); };
      const onScroll = (event) => {
        if (event.target instanceof Node && form.contains(event.target)) return;
        if (canPopover) place();
        else close();
      };
      const close = () => {
        form.remove();
        button.setAttribute("aria-expanded", "false");
        document.removeEventListener("click", dismissOutside);
        window.removeEventListener("scroll", onScroll, true);
        window.removeEventListener("resize", close);
        closeColumnFilter = null;
      };
      closeColumnFilter = close;
      document.addEventListener("click", dismissOutside);
      window.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", close);
      const selectAll = form.querySelector("[data-select-all]");
      const checkboxes = [...form.querySelectorAll('[name="filterValue"]')];
      const sortButtons = [...form.querySelectorAll("[data-sort-direction]")];
      const updateDirection = () => sortButtons.forEach((sort) => sort.setAttribute("aria-pressed",
        String(state.sort?.index === index && state.sort.direction === sort.dataset.sortDirection)));
      const updateAll = () => {
        const checked = checkboxes.filter((checkbox) => checkbox.checked).length;
        selectAll.checked = checked === values.length;
        selectAll.indeterminate = checked > 0 && checked < values.length;
      };
      for (const sort of sortButtons) sort.onclick = () => {
        state.sort = { index, direction: sort.dataset.sortDirection };
        refreshHeaders();
        updateDirection();
        update();
      };
      form.onchange = (event) => {
        if (event.target === selectAll) for (const checkbox of checkboxes) checkbox.checked = selectAll.checked;
        updateAll();
      };
      form.onsubmit = (event) => {
        event.preventDefault();
        const checked = checkboxes.filter((checkbox) => checkbox.checked);
        if (checked.length === values.length) state.filters.delete(index);
        else state.filters.set(index, new Set(checked.map((checkbox) => values[Number(checkbox.value)])));
        close();
        refreshHeaders();
        button.focus();
        update();
      };
      form.querySelector("[data-close]").onclick = () => { close(); button.focus(); };
      form.onkeydown = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          form.querySelector("[data-close]").click();
        }
      };
      updateAll();
      updateDirection();
    };
  });
}

function bindOperationsManifestSort(table, columns) {
  const rows = [...table.tBodies[0].rows];
  const state = { filters: new Map(), sort: null };
  function text(row, index) {
    const cell = row.cells[index];
    if (cell.querySelector("[data-operation-document]")) return "Đã ký";
    if (cell.querySelector(".operations-unsigned")) return "Chưa ký";
    const note = cell.querySelector("[data-operation-guest-note]");
    if (note) return note.dataset.filterValue ?? "";
    const value = cell.textContent.trim();
    return value === "—" ? "" : value;
  }
  function key(row, index) {
    const value = text(row, index);
    const [label] = columns[index];
    if (!value) return "";
    if (label === "Ngày sinh") return travelDocuments.parseBirthDate(value) ?? value;
    if (/^(Chiều cao|Cân nặng)/.test(label)) {
      const number = Number(value.replace(",", "."));
      if (Number.isFinite(number)) return number;
    }
    return value;
  }
  function update() {
    const visible = filterColumnRows(rows, state, text, key);
    const included = new Set(visible);
    for (const row of rows) row.hidden = !included.has(row);
    table.tBodies[1].hidden = visible.length > 0;
    table.tBodies[0].append(...visible);
  }
  bindColumnFilterMenus(table, columns.map(([label]) => label), state, (index) => rows.map((row) => text(row, index)), update);
  return update;
}

function openOperationsTrip(trip) {
  const manifestFields = [
    ["Mã đơn", (guest) => businessCode("ORD", guest.order.id)],
    ["Gói dịch vụ", (guest) => guest.service ? routeServiceLabel(trip.tour, guest.service) : ""],
    ...trackingFormConfig.manifestFields
      .map(([key, label]) => [label, (guest) => {
        const value = guest.profile?.[key] ?? guest[key];
        return key === "dob" ? travelDocuments.formatBirthDate(value) : value;
      }]),
  ];
  const guide = db.guideAssignments[trip.key] || {};
  const documentPosition = manifestFields.findIndex(([label]) => label === "Giới tính") + 1;
  const canOpenOrder = allowed().includes("Đơn hàng");
  const columns = [
    ...manifestFields.slice(0, documentPosition).map(([label, value]) => [label, (guest) => {
      const text = label === "Mã đơn" ? businessCodeMarkup("ORD", guest.order.id) : esc(value(guest) || "—");
      if (label !== "Mã đơn" || !canOpenOrder) return text;
      const href = workspaceHref("Đơn hàng", guest.order.id);
      return `<a href="${esc(href)}" target="_top" data-open-order="${esc(guest.order.id)}">${text}</a>`;
    }]),
    ...Object.entries(operationsDocuments).map(([key, title]) => [title, (guest, index) => operationsDocumentCell(guest, key, index)]),
    ...manifestFields.slice(documentPosition).map(([label, value]) => [label, (guest) => esc(value(guest) || "—")]),
    ["Ghi chú nội bộ", (guest) => `<span data-operation-guest-note="${esc(guest.id)}">…</span>`],
  ];
  const detail = $("main");
  detail.insertAdjacentHTML("beforeend", `<section class="panel operations-trip-page">
    <header class="operations-trip-header">
      <div><h2 id="operations-trip-title" tabindex="-1">${coloredTourName(trip.tour)} ${db.routes.includes(trip.tour) && allowed().includes("Danh sách Cung") ? tourRenameButton(trip.tour) : ""}</h2>
        <p><time datetime="${esc(trip.date)}">${esc(calendarDateLabel(trip.date))}</time> · ${trip.guests.length} khách xác nhận</p></div>
      <button type="button" class="alt" data-close-operations>Về danh sách chuyến</button>
    </header>
    <div class="operations-trip-body">
      <section class="operations-trip-totals" aria-label="Tổng hợp khách theo chuyến">
        <div><h3>Tổng khách xác nhận</h3><strong class="operations-trip-total">${trip.guests.length}</strong></div>
        ${[["pickup", "Điểm đón"], ["dropoff", "Điểm trả"]].map(([field, label]) => {
          const counts = operationsPointCounts(trip.guests, field);
          return `<div><h3>${label}</h3>${counts.length
            ? `<ul>${counts.map(({ point, count }) => `<li><span>${esc(point)}</span><strong>${count} khách</strong></li>`).join("")}</ul>`
            : '<p class="muted">Chưa có khách</p>'}</div>`;
        }).join("")}
      </section>
      <section aria-labelledby="operations-manifest-title">
        <div class="operations-section-heading">
          <h3 id="operations-manifest-title">Danh sách khách</h3>
          ${trip.guests.length ? '<button type="button" class="alt" data-export-manifest>Tải Excel</button>' : ""}
        </div>
        <span data-export-status role="status"></span>
        ${trip.guests.length ? `<div class="scroll operations-manifest-scroll" tabindex="0" role="region" aria-label="Bảng thông tin khách">
          <table>
            <thead><tr>${columns.map(([label]) => columnFilterHeader(label)).join("")}</tr></thead>
            <tbody>${trip.guests.map((guest, index) => `<tr>${columns.map(([, renderCell]) => `<td>${renderCell(guest, index)}</td>`).join("")}</tr>`).join("")}</tbody>
            <tbody hidden><tr><td colspan="${columns.length}">Không có khách phù hợp với bộ lọc.</td></tr></tbody>
          </table>
        </div>` : '<p class="muted">Chưa có khách xác nhận.</p>'}
      </section>
      <form data-guide-form>
        <h3>Phân công guide và ghi chú vận hành</h3>
        <div class="operations-people" data-operations-people>${operationsPeople(guide).map(operationsPersonRow).join("")}</div>
        <p><button type="button" class="alt" data-add-operation-person>+ Thêm nhân sự</button></p>
        <label>Ghi chú phân công<textarea name="notes" maxlength="500">${esc(guide.notes)}</textarea></label>
        <label>Ghi chú vận hành<textarea name="logistics">${esc(db.assignments[trip.key])}</textarea></label>
        <p><button type="submit">Lưu phân công</button> <span data-guide-status role="status"></span></p>
      </form>
    </div>
  </section>`);
  detail.querySelector("[data-close-operations]").onclick = returnToOperationsList;
  const table = detail.querySelector(".operations-manifest-scroll table");
  const refreshSort = table ? bindOperationsManifestSort(table, columns) : null;
  const guestNoteCells = detail.querySelectorAll("[data-operation-guest-note]");
  if (guestNoteCells.length) {
    void loadGuestNotes({ guestNotesTour: trip.tour, guestNotesDate: trip.date }).then((notes) => {
      for (const cell of guestNoteCells) {
        cell.dataset.filterValue = (notes[cell.dataset.operationGuestNote] || "").trim();
        cell.textContent = cell.dataset.filterValue || "—";
      }
      refreshSort?.();
    }).catch(() => {
      for (const cell of guestNoteCells) cell.textContent = "Chưa tải được";
      refreshSort?.();
    });
  }
  for (const button of detail.querySelectorAll("[data-operation-document]")) {
    button.onclick = () => {
      const key = button.dataset.operationDocument;
      const guest = rosterGuest(trip.guests[Number(button.dataset.guestIndex)]);
      const signed = currentSignedDocuments(db.documents[guest.id], guest.order, guest);
      const dialog = $("dlg");
      dialog.innerHTML = `<div class="operations-section-heading"><h2>${esc(operationsDocuments[key])}</h2>
        <button type="button" class="alt" data-close-document>Đóng</button></div><div class="operations-document-paper">${documentLayout(signed[key], signed.signature, guest.name)}</div>`;
      dialog.querySelector("[data-close-document]").onclick = () => dialog.close();
      dialog.showModal();
      dialog.scrollTop = 0;
    };
  }
  const form = detail.querySelector("[data-guide-form]");
  const list = form.querySelector("[data-operations-people]");
  const status = form.querySelector("[data-guide-status]");
  form.querySelector("[data-add-operation-person]").onclick = () => {
    if (list.children.length >= 100) return;
    list.insertAdjacentHTML("beforeend", operationsPersonRow());
    list.lastElementChild.querySelector("input").focus();
  };
  list.onclick = (event) => {
    const remove = event.target.closest("[data-remove-operation-person]");
    if (remove) remove.closest("[data-operation-person]").remove();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const people = [...list.children].map((row) => ({
      id: row.dataset.personId,
      name: row.querySelector('[name="personName"]').value.trim(),
      phone: row.querySelector('[name="personPhone"]').value.trim(),
      role: row.querySelector('[name="personRole"]').value,
    })).filter((person) => person.name || person.phone || person.role);
    if (people.some((person) => !(person.name || person.phone))) {
      status.textContent = "Nhập tên hoặc SĐT cho từng người.";
      return;
    }
    const lead = people.find((person) => person.role === defaultOperationRoles[0]);
    const assistant = people.find((person) => person.role === defaultOperationRoles[1]);
    db.guideAssignments[trip.key] = {
      ...guide, people, notes: form.elements.notes.value,
      lead: lead?.name ?? "", assistant: assistant?.name ?? "", phone: lead?.phone || assistant?.phone || "",
    };
    db.assignments[trip.key] = form.elements.logistics.value;
    status.textContent = "";
    save();
  };
  const exportButton = detail.querySelector("[data-export-manifest]");
  if (exportButton) exportButton.onclick = () => exportManifest(trip, manifestFields, exportButton, detail.querySelector("[data-export-status]"));
}

async function exportManifest(trip, manifestFields, button, status) {
  button.disabled = true;
  status.textContent = "Đang tạo Excel…";
  try {
    const rows = [
      ["Cung", "Ngày khởi hành", ...manifestFields.map(([label]) => label)],
      ...trip.guests.map((guest) => [
        trip.tour, trip.date, ...manifestFields.map(([, getValue]) => String(getValue(guest) ?? "")),
      ]),
    ];
    const filename = trip.tour.replace(/[^\p{L}\p{N}-]+/gu, "-");
    await writeXlsxFile(rows).toFile(`NEXA-${filename}-${trip.date}.xlsx`);
    status.textContent = "Đã tạo file Excel.";
  } catch {
    status.textContent = "Không tạo được file Excel. Vui lòng thử lại.";
  } finally {
    button.disabled = false;
  }
}

function waiverSettings() {
  const sample = { profile: { name: "Khách mẫu", dob: "1995-04-12", identity: "000000000001" } };
  const today = calendarDateLabel(vietnamDate.format(new Date()));
  renderDocumentEditor({
    id: "waiverTemplateForm", label: "bản cam kết", template: travelDocuments.waiverTemplate(db.templates),
    sampleName: sample.profile.name,
    preview: (blocks, form, markFields) => blocks.map((block) =>
      travelDocuments.fillWaiver(block, sample, today, { markFields })),
    store(value) {
      if (!canEditSettings()) return "Bạn chưa được cấp quyền chỉnh Cài đặt.";
      if (!travelDocuments.validWaiverTemplate(value)) {
        return "Giữ tiêu đề chính, các ô tự điền ngày ký, họ tên, ngày sinh, số giấy tờ và giới hạn 18.000 ký tự.";
      }
      db.templates = { ...db.templates, waiverBody: value };
    },
  });
}

function contractNumberLabel(orderId, bookingId) {
  const number = businessCodeMarkup("HD", bookingId);
  const code = allowed().includes("Hợp đồng")
    ? `<a class="document-link" href="${esc(workspaceHref("Hợp đồng", orderId, bookingId))}" target="_top"
        data-open-contract data-order-id="${esc(orderId)}" data-booking-id="${esc(bookingId)}">${number}</a>`
    : `<strong>${number}</strong>`;
  return `<small class="guest-contract-number">Mã hợp đồng ${code}</small>`;
}

function documentsPage() {
  const orders = [...db.orders, ...staffOrders.map((order) => orderWithGuests(order.id))].filter((order) => order?.guests.length);
  $("main").insertAdjacentHTML("beforeend", orders.map((order) => {
    const signed = order.guests.filter((guest) => db.documents[guest.id]).length;
    return `<details class="panel order-panel">
      <summary><strong>${esc(order.tour)}</strong> · ${esc(order.date)} · ${businessCodeMarkup("ORD", order.id)} · ${signed}/${order.guests.length} đã ký thử</summary>
      <div class="order-details">${order.guests.map((guest) => `<p>
        ${esc(guest.name)} · ${db.documents[guest.id] ? "Đã ký thử" : "Chưa ký"}
        ${contractNumberLabel(order.id, guest.id)}
      </p>`).join("")}</div>
    </details>`;
  }).join("") || '<p class="panel">Chưa có văn bản theo khách.</p>');
  if (pendingContractOpen && selectedContract &&
    orders.some((order) => order.id === selectedContract.orderId &&
      order.guests.some((guest) => guest.id === selectedContract.bookingId))) {
    pendingContractOpen = false;
    docView(selectedContract.orderId, selectedContract.bookingId);
    $("read-contract")?.click();
  }
}

const nexaLegalName = travelDocuments.legalName;
function docText(o, g, { date = travelDocuments.documentDate(), hideIdentity = false } = {}) {
  const order = { ...o, endDate: db.routeScheduleEnds[o.tour]?.[o.date] };
  const listPrice = travelDocuments.listedRoutePrice(db.prices, o.tour, o.date);
  return travelDocuments.build(order, { ...g, listPrice, contractCode: businessCode("HD", g.id) }, db.templates,
    date, { routeContracts: db.routeContracts, hideIdentity });
}
function documentCard(title, key, consentId, signed) {
  return `<div class="confirmation-card">
    ${signed ? "" : `<label class="confirmation-consent">
      <input id="${consentId}" type="checkbox" disabled aria-describedby="read-${key}">
      <span>Tôi đã đọc, hiểu và đồng ý với</span>
    </label>`}
    <button class="document-link" id="read-${key}" type="button" data-document-reader="${key}" aria-haspopup="dialog">
      <span class="document-icon" aria-hidden="true"></span> ${title}
    </button>
  </div>`;
}

function documentLayout(source, signature = "", guestName = "", editableBlocks) {
  const name = travelDocuments.documentGuestName(source, guestName);
  const signatureImage = signature ? `<img src="${esc(signature)}" alt="Chữ ký khách hàng">` : "";
  const companySeal = `<img src="${location.origin}/api/admin/workspace?documentSeal=1"
    alt="Chữ ký và con dấu Next Adventure" onerror="this.hidden=true">`;
  const nameLabel = name ? `<span class="legal-signature-name">${esc(name)}</span>` : "";
  const isWaiver = travelDocuments.waiverTitle.test(travelDocuments.plainContractText(source));
  const blocks = editableBlocks ?? travelDocuments.documentBlocks(source);
  const styled = (value) => travelDocuments.documentTextRuns(value).map(({ style, text }) =>
    style ? `<${style}>${esc(text)}</${style}>` : esc(text)).join("");
  let hasSignatureBlock = false;
  const sections = blocks.map((block, index) => {
    const signatureColumns = travelDocuments.contractSignatureColumns(block);
    if (signatureColumns) {
      hasSignatureBlock = true;
      return `<footer class="legal-signatures">${signatureColumns.map(([title, party, instruction, signer], i) =>
        `<div${i === 0 ? ' class="legal-company-signature"' : ""}><strong>${styled(title)}</strong>
          <p>${styled(party)}</p><p><i>${styled(instruction)}</i></p>
          ${i === 0 ? companySeal : signatureImage}<span class="legal-signature-name">${styled(signer)}</span></div>`
      ).join("")}</footer>`;
    }
    const cancellation = travelDocuments.cancellationTable(block);
    if (cancellation) return `<section class="legal-cancellation"><h5>${esc(cancellation.heading)}</h5>
      <p>${esc(cancellation.intro)}</p>
      <table class="legal-itinerary" aria-label="Phí hủy tour"><thead><tr>
        ${cancellation.headers.map((label) => `<th scope="col">${esc(label)}</th>`).join("")}
      </tr></thead><tbody>${cancellation.rows.map((row) => `<tr>${row.map((cell) => `<td>${styled(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <p>${esc(cancellation.closing)}</p></section>`;
    const itinerary = travelDocuments.itineraryRows(block);
    if (itinerary) return `<table class="legal-itinerary" aria-label="Lịch trình và dịch vụ"><tbody>
      ${itinerary.map(([label, content]) => `<tr><th scope="row">${esc(label)}</th><td>${styled(content)}</td></tr>`).join("")}
    </tbody></table>`;
    const [titleText, ...lines] = block.split("\n");
    const heading = travelDocuments.plainContractText(titleText);
    const body = styled(lines.join("\n"));
    if (index === 0 && heading === nexaLegalName && lines.length) {
      return `<header class="legal-letterhead"><strong>${styled(titleText)}</strong><p>${body}</p></header>`;
    }
    if (/^(HỢP ĐỒNG (?:DU LỊCH TRONG NƯỚC|DỊCH VỤ DU LỊCH NỘI ĐỊA)|PHỤ LỤC 01|BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA(?: TOUR)?)$/.test(heading)) {
      return `<div class="legal-title"><h4>${styled(titleText)}</h4><p>${body}</p></div>`;
    }
    if (/^(BÊN [AB](?: ·|:)|THÔNG TIN KHÁCH HÀNG$)/.test(heading)) {
      return `<section class="legal-party"><h5>${styled(titleText)}</h5><p>${body}</p></section>`;
    }
    if (/^ĐIỀU \d+\./.test(heading)) {
      return `<section class="legal-clause"><h5>${styled(titleText)}</h5><p>${body}</p></section>`;
    }
    if (travelDocuments.buGiaMapSubheading.test(heading)) {
      return `<section><h5>${styled(titleText)}</h5>${body ? `<p>${body}</p>` : ""}</section>`;
    }
    if (/^ĐẠI DIỆN (BÊN A|NEXA) · XÁC NHẬN/.test(heading)) {
      hasSignatureBlock = true;
      const [company, customer] = heading.split(" · ");
      return `${body ? `<p>${body}</p>` : ""}<footer class="legal-signatures">
        <div class="legal-company-signature"><strong>${esc(company)}</strong>${companySeal}</div>
        <div><strong>${esc(customer)}</strong>${signatureImage}${nameLabel}</div>
      </footer>`;
    }
    if (isWaiver && travelDocuments.waiverPersonalLine.test(heading)) {
      return `<p><strong>${styled(block)}</strong></p>`;
    }
    const tone = heading.startsWith("Căn cứ ") ? "legal-basis" :
      heading.startsWith("CỘNG HÒA XÃ HỘI") ? "legal-motto" : "";
    return `<p class="${tone}">${styled(block)}</p>`;
  });
  const archivedSignature = !hasSignatureBlock ?
    `<footer class="legal-signatures"><div class="legal-company-signature"><strong>Đại diện Nexa</strong>${companySeal}</div>
      <div><strong>Khách hàng</strong>${signatureImage}${nameLabel}</div></footer>` : "";
  const content = editableBlocks ? sections.map((section, index) =>
    `<section class="route-contract-block" data-contract-block="${index}">
      <button type="button" class="alt" data-edit-contract-block aria-label="Sửa đoạn ${index + 1}">Sửa đoạn</button>
      <div class="route-contract-block-copy">${section}</div>
    </section>`).join("") : sections.join("");
  return `<article class="legal-sheet${isWaiver ? " legal-waiver" : ""}">${content}${archivedSignature}</article>`;
}

function bindDocumentReader(container, documents, signed, guestName) {
  const reader = container.querySelector(".document-reader");
  const title = reader.querySelector("h3");
  const content = reader.querySelector(".document-text");
  const finish = reader.querySelector("[data-document-done]");
  let consent;
  let trigger;
  reader.querySelector("[data-document-print]").onclick = () => {
    const current = documents[trigger.dataset.documentReader];
    printDocuments(documentLayout(current.content, signed?.signature, guestName));
  };
  const atEnd = () => content.scrollHeight - content.clientHeight - content.scrollTop <= 4;

  container.querySelectorAll("[data-document-reader]").forEach((button) => {
    button.addEventListener("click", () => {
      trigger = button;
      const document = documents[button.dataset.documentReader];
      consent = $(document.consentId);
      title.textContent = document.title;
      content.innerHTML = documentLayout(document.content, signed?.signature, guestName);
      reader.showModal();
      content.scrollTop = 0;
      finish.disabled = !atEnd();
      content.focus();
    });
  });
  content.addEventListener("scroll", () => {
    if (atEnd()) finish.disabled = false;
  });
  reader.querySelector("[data-document-close]").addEventListener("click", () => reader.close());
  finish.addEventListener("click", () => {
    if (!signed && consent) consent.disabled = false;
    reader.close();
  });
  reader.addEventListener("close", () => trigger?.focus());
}

const demoPrivacyNotice =
  "Đây là luồng ký thử. Hồ sơ và bản ký thử được lưu trên Supabase của Nexa.";

function docView(k, b) {
  const order = orderWithGuests(k);
  const guest = order?.guests.find((item) => item.id === b);
  if (!guest) return;
  const signed = db.documents[b];
  const text = signed ? currentSignedDocuments(signed, order, guest) : docText(order, guest);
  const dialog = $("dlg");

  const documents = {
    waiver: { title: "Biên bản cam kết và xác nhận", content: text.waiver, consentId: "acceptWaiver" },
    contract: { title: "Hợp đồng dịch vụ du lịch", content: text.contract, consentId: "acceptContract" },
  };

  dialog.innerHTML = `<section class="participation-confirmation" aria-labelledby="confirmation-title">
    <header class="confirmation-header">
      <div class="confirmation-brand">NEXA</div>
      <h2 id="confirmation-title">XÁC NHẬN THAM GIA HÀNH TRÌNH</h2>
      <p>Vui lòng kiểm tra thông tin và đọc kỹ các văn bản trước khi ký xác nhận.</p>
    </header>
    <h3>Điều khoản và chữ ký</h3>
    ${documentCard(documents.waiver.title, "waiver", "acceptWaiver", signed)}
    ${documentCard(documents.contract.title, "contract", "acceptContract", signed)}
    <dialog class="document-reader" aria-labelledby="document-reader-title">
      <h3 id="document-reader-title"></h3>
      <p class="muted">Cuộn đến cuối văn bản để xác nhận đã đọc.</p>
      <div class="document-text" tabindex="0" role="region" aria-label="Nội dung văn bản"></div>
      <div class="document-reader-actions">
        <button class="alt" type="button" data-document-close>Quay lại</button>
        <button class="alt" type="button" data-document-print>In / lưu PDF văn bản này</button>
        <button type="button" data-document-done>Đã đọc xong</button>
      </div>
    </dialog>
    ${signed ? `<p>Đã ký thử ${esc(signed.at)}</p>
      <img class="signed-preview" src="${esc(signed.signature)}" alt="Chữ ký đã lưu">
      <p><button onclick="printDoc('${k}', '${b}')">In / lưu PDF</button></p>` : guest.status !== "Xác nhận" ? "" : `
      <div class="confirmation-privacy">
        <label class="confirmation-consent">
          <input id="acceptPrivacy" type="checkbox">
          <span>Tôi đã đọc chính sách bảo vệ dữ liệu cá nhân và đồng ý với các hoạt động xử lý dữ liệu cần sự đồng ý của tôi được nêu trong chính sách.</span>
        </label>
        <details><summary>Đọc thông báo bảo vệ dữ liệu của bản thử nghiệm</summary>
          <p>${esc(demoPrivacyNotice)}</p>
        </details>
      </div>
      <div class="confirmation-signature">
        <h3>Chữ ký xác nhận</h3>
        <label class="confirmation-consent"><input id="photoConsent" type="checkbox">
          <span>Đồng ý sử dụng hình ảnh cho truyền thông NEXA (tùy chọn)</span>
        </label>
        <canvas id="sig" width="500" height="150" aria-label="Vùng vẽ chữ ký"></canvas>
        <p><button class="alt" onclick="clearSig()">Ký lại</button>
          <button class="gold" id="signDocButton">Ký thử</button></p>
      </div>`}
    <button class="alt" onclick="$('dlg').close()">Đóng</button>
  </section>`;
  bindDocumentReader(dialog, documents, signed, guest.name);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  if (!signed && guest.status === "Xác nhận") {
    $("signDocButton").onclick = () => signDoc(k, b, text);
    let c = $("sig"),
      ctx = c.getContext("2d");
    c.dataset.ink = "0";
    let down = false;
    function pos(e) {
      let r = c.getBoundingClientRect();
      return [
        ((e.clientX - r.left) * c.width) / r.width,
        ((e.clientY - r.top) * c.height) / r.height,
      ];
    }
    c.onpointerdown = (e) => {
      down = true;
      c.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.moveTo(...pos(e));
    };
    c.onpointermove = (e) => {
      if (down) {
        ctx.lineWidth = 2;
        ctx.lineTo(...pos(e));
        ctx.stroke();
        c.dataset.ink = "1";
      }
    };
    c.onpointerup = c.onpointercancel = () => (down = false);
  }
}
function clearSig() {
  let c = $("sig");
  c.getContext("2d").clearRect(0, 0, c.width, c.height);
  c.dataset.ink = "0";
}
function signDoc(k, b, text) {
  if (/\{\{[a-z_]+\}\}/.test(text.contract))
    return alert("Hợp đồng còn thông tin chưa điền. Kiểm tra mẫu trước khi ký.");
  if (db.documents[b]) return;
  const order = orderWithGuests(k);
  const guest = order?.guests.find((entry) => entry.id === b);
  if (guest?.status !== "Xác nhận")
    return alert("Chỉ suất đã xác nhận mới có thể ký văn bản.");
  if (["acceptContract", "acceptWaiver"].some((key) => $(key).disabled || !$(key).checked))
    return alert("Vui lòng xác nhận đã đọc và đồng ý với từng văn bản.");
  if (!$("acceptPrivacy").checked)
    return alert("Vui lòng xác nhận thông báo bảo vệ dữ liệu cá nhân.");
  if ($("sig").dataset.ink !== "1")
    return alert("Vui lòng ký vào ô chữ ký.");
  const signedAt = new Date();
  const date = travelDocuments.documentDate(signedAt);
  const current = docText(order, guest, { date });
  if (current.contract !== text.contract || current.waiver !== text.waiver)
    return alert("Thông tin văn bản đã thay đổi. Vui lòng mở lại và kiểm tra trước khi ký.");
  db.documents[b] = {
    ...docText(order, guest, { date, hideIdentity: true }),
    signature: $("sig").toDataURL(),
    consent: { contract: true, waiver: true, privacy: demoPrivacyNotice },
    photo: $("photoConsent").checked,
    at: signedAt.toISOString(),
  };
  save();
  docView(k, b);
}
function currentSignedDocuments(signed, order, guest) {
  const date = travelDocuments.documentDate(signed?.at ?? null);
  return travelDocuments.signedDocumentView(date
    ? travelDocuments.withCurrentWaiver(signed, order, guest, {}, date, { hideIdentity: true })
    : signed);
}
function printDoc(k, b) {
  const order = orderWithGuests(k);
  const guest = order?.guests.find((item) => item.id === b);
  if (!guest || !db.documents[b]) return;
  const signed = currentSignedDocuments(db.documents[b], order, guest);
  printDocuments(documentLayout(signed.contract, signed.signature, guest.name) +
    documentLayout(signed.waiver, signed.signature, guest.name));
}

function printDocuments(markup) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  const stylesheets = [document.querySelector('link[rel="stylesheet"]').href, $("legal-document-styles").href];
  printWindow.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8">
    <title>Văn bản NEXA</title>${stylesheets.map((href) => `<link rel="stylesheet" href="${esc(href)}">`).join("")}
    </head><body class="legal-print">${markup}</body></html>`);
  printWindow.document.close();
  void Promise.allSettled([...printWindow.document.images].map((image) => image.decode())).then(() => {
    if (!printWindow.closed) printWindow.print();
  });
}
function refundPage() {
  $("main").innerHTML +=
    `<div class="panel"><h3>Hoàn tiền bảo lưu</h3>${db.credits
      .filter((c) => balance(c) > 0)
      .map(
        (c) =>
          `<p>${businessRecordLink("Bảo lưu", "BL", c.id)} · ${esc(c.name)} · ${money(balance(c))} <button onclick="refundCredit('${c.id}')">Ghi hoàn tiền</button></p>`,
      )
      .join(
        "",
      ) || '<p class="muted">Chưa có khoản cần hoàn.</p>'}<details><summary>Lịch sử hoàn tiền (${db.refunds.length})</summary>${db.refunds.map((r) => `<p>${businessRecordLink("Hoàn tiền", "RF", r.id)} · ${businessRecordLink("Bảo lưu", "BL", r.credit)} · ${money(r.amount)} · ${esc(r.note)}</p>`).join("") || '<p class="muted">Chưa có giao dịch.</p>'}</details></div>`;
}
async function refundCredit(k) {
  if (!allowed().includes("Hoàn tiền")) return;
  const c = db.credits.find((x) => x.id === k);
  const n = await askMoney("Số tiền đã thực hoàn (VNĐ)", 0);
  if (!Number.isSafeInteger(n) || n <= 0 || n > balance(c)) return;
  const note = prompt("Mã giao dịch và lý do");
  if (!Number.isSafeInteger(n) || n <= 0 || n > balance(c) || !note) return;
  if (creditOrder(c)) {
    try { await saveOrderDirect(creditOrder(c), "refund", { credit: k, amount: String(n), note }); }
    catch (error) { alert(error.message); }
    return;
  }
  c.closed += n;
  db.refunds.push({
    id: id("RF-"),
    credit: k,
    amount: n,
    note,
    at: new Date().toISOString(),
  });
  save();
  render();
}
function downloadWorkspaceBackup(workspace) {
  const exportedAt = new Date().toISOString();
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt, workspace })], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `nexa-workspace-${exportedAt.replaceAll(":", "-")}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function cloudPage() {
  let legacy = null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) legacy = normalizeWorkspace(JSON.parse(raw));
  } catch {
    // Leave unreadable local data untouched.
  }
  $("main").insertAdjacentHTML("beforeend", `<section class="panel">
    <h3>Dữ liệu Supabase</h3>
    <button type="button" id="downloadWorkspaceBackup">Tải bản sao của phiên này</button>
    ${legacy ? '<button type="button" id="downloadLocalBackup">Tải bản sao dữ liệu cũ trên máy này</button>' : ""}
    ${legacy && !remoteHasState && !pendingWorkspace
      ? '<button type="button" id="uploadLegacyWorkspace">Chuyển dữ liệu cũ trên máy này lên Supabase</button>' : ""}
    ${pendingWorkspace && !workspaceConflict ? '<button type="button" id="retryWorkspaceSave">Thử lưu lại</button>' : ""}
  </section>`);
  $("downloadWorkspaceBackup").onclick = () => downloadWorkspaceBackup(db);
  if ($("downloadLocalBackup")) $("downloadLocalBackup").onclick = () => downloadWorkspaceBackup(legacy);
  if ($("retryWorkspaceSave")) $("retryWorkspaceSave").onclick = flushWorkspace;
  if ($("uploadLegacyWorkspace")) $("uploadLegacyWorkspace").onclick = () => {
    if (pendingWorkspace || remoteHasState) return;
    if (!confirm("Chuyển dữ liệu cũ từ trình duyệt này lên Supabase?")) return;
    db = legacy;
    save();
  };
}

$("main").addEventListener("change", (event) => {
  if (event.target.id === "order-tour-filter") {
    orderTourFilter = event.target.value;
    refreshOrderListFilters();
  } else return;
  $("order-list-rows").innerHTML = orderListRows();
});

$("main").addEventListener("input", (event) => {
  const detailForm = event.target.closest("[data-detail-draft]");
  if (detailForm && event.target.name && selectedOrderId) {
    const key = selectedOrderId + ":" + detailForm.dataset.detailDraft;
    if (!orderDetailDrafts.has(key)) orderDetailDrafts.set(key, new Map());
    const fields = orderDetailDrafts.get(key);
    fields.set(event.target.name, event.target.value);
    if (detailForm.dataset.detailDraft === "itinerary" && event.target.name === "tour") {
      detailForm.elements.date.innerHTML = departureOptions(event.target.value,
        event.target.value === detailForm.dataset.originalTour ? detailForm.dataset.originalDate : "");
      fields.set("date", detailForm.elements.date.value);
    }
    updateDetailSave();
  }
  if (event.target.id !== "order-search") return;
  orderSearch = event.target.value;
  $("order-list-rows").innerHTML = orderListRows();
});

$("main").addEventListener("click", (event) => {
  const rename = event.target.closest("[data-rename-tour]");
  if (rename) { openTourRename(rename.dataset.renameTour); return; }
  const guestReservation = event.target.closest("[data-detail-reserve-guest]");
  if (guestReservation) {
    const details = $("main").querySelector("[data-detail-reservation]");
    if (details) {
      details.hidden = false;
      details.open = true;
      const form = details.querySelector("form");
      form.elements.booking.value = guestReservation.dataset.detailReserveGuest;
      form.elements.note.focus();
    }
    return;
  }
  if (event.target.closest("[data-edit-guest-count]")) { openGuestCount(); return; }
  const departureFilter = event.target.closest("#order-date-filter");
  if (departureFilter) { openOrderDateFilter(departureFilter); return; }
  const addition = event.target.closest("[data-add-detail-guest]");
  if (addition) { openDetailGuest(addition, true); return; }
  const undo = event.target.closest("[data-undo-detail-guest]");
  if (undo) {
    orderGuestDrafts.get(selectedOrderId)?.delete(undo.dataset.undoDetailGuest);
    const context = orderDetailCatalog.get(selectedOrderId);
    if (context) renderExpandedOrder(context);
    for (const pencil of $("main").querySelectorAll("[data-edit-detail-guest]")) renderDetailGuestDraft(pencil);
    updateDetailSave();
    return;
  }
  const receipt = event.target.closest("[data-edit-detail-receipt]");
  if (receipt) { openDetailReceipt(receipt.dataset.editDetailReceipt); return; }
  const guestEdit = event.target.closest("[data-edit-detail-guest]");
  if (guestEdit) {
    openDetailGuest(guestEdit);
    return;
  }
  if (event.target.closest("[data-save-detail]")) {
    void saveOrderDetail();
    return;
  }
  const payment = event.target.closest("[data-record-payment]");
  if (payment) void recordSharedPayment(payment);
  const cancel = event.target.closest("[data-cancel-order]");
  if (cancel) void cancelSharedOrder(cancel);
  const openOrder = event.target.closest("[data-open-order]");
  if (openOrder) {
    if (!allowed().includes("Đơn hàng")) return;
    if (openOrder.matches("a")) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
    }
    if (page !== "Đơn hàng") go("Đơn hàng", openOrder.dataset.openOrder);
    else {
      selectedOrderId = openOrder.dataset.openOrder;
      syncWorkspacePath("push");
      render();
    }
    const back = $("main").querySelector("[data-back-to-orders]");
    if (matchMedia("(max-width: 700px)").matches) {
      back?.closest(".nexa-order-detail")?.scrollIntoView({ block: "start" });
      back?.focus({ preventScroll: true });
    } else {
      back?.focus();
    }
    return;
  }
  if (event.target.closest("[data-back-to-orders]")) {
    const previousId = selectedOrderId;
    selectedOrderId = null;
    syncWorkspacePath("push");
    render();
    $("main").querySelector(`[data-open-order="${CSS.escape(previousId)}"]`)?.focus();
    return;
  }
  if (event.target.closest("[data-manage-services]")) openServiceDialog();
  const editPrice = event.target.closest("[data-edit-price]");
  if (editPrice && canManageTourPricing() && page === "Danh sách Cung") {
    editPriceDate = editPrice.dataset.editPrice;
    render();
    $("pf")?.focus();
  }
  const route = event.target.closest("[data-price-route]");
  if (route) openRoutePricing(route.dataset.priceRoute);
  const button = event.target.closest("button[data-guest-form-order]");
  if (button) openGuestForms(button.dataset.guestFormOrder);
  const settingsTab = event.target.closest("button[data-settings-section]");
  if (settingsTab && canEditSettings()) {
    settingsSection = settingsTab.dataset.settingsSection;
    render();
    $("main").querySelector('button[data-settings-section][aria-pressed="true"]')?.focus();
  }
  const contractLink = event.target.closest("a[data-open-contract]");
  if (contractLink && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    go("Hợp đồng", contractLink.dataset.orderId, "push", false, contractLink.dataset.bookingId);
    return;
  }
  const documentButton = event.target.closest("button[data-document-order]");
  if (documentButton && allowed().includes("Hợp đồng")) {
    docView(documentButton.dataset.documentOrder, documentButton.dataset.documentGuest);
    $("read-contract").click();
  }
  const edit = event.target.closest("button[data-edit-customer-booking]");
  if (edit) {
    openForm(edit.dataset.editCustomerOrder, edit.dataset.editCustomerBooking);
    if (!$("dlg").open) $("dlg").showModal();
  }
  const editProfile = event.target.closest("[data-edit-customer-profile]");
  if (editProfile) editCustomerProfile(editProfile.dataset.editCustomerProfile, JSON.parse(editProfile.dataset.currentProfile));
  const customer = event.target.closest("[data-customer-detail]");
  if (customer) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const customerId = customer.dataset.customerDetail;
    expandedCustomerId = expandedCustomerId === customerId ? null : customerId;
    const code = sharedCustomerDirectory.find((entry) => entry.id === expandedCustomerId)?.customer_code;
    activeRecordLink = expandedCustomerId ? { recordCode: code, recordId: expandedCustomerId } : null;
    syncWorkspacePath("push");
    customers();
  }
});

workspaceStatus("Đang tải dữ liệu Nexa…");
$("nav").addEventListener("pointerover", prefetchCustomerDirectory);
$("nav").addEventListener("focusin", prefetchCustomerDirectory);
if (window.parent !== window && requestedWorkspacePage()?.page === "Khách hàng") {
  void refreshCustomerDirectory();
}
void loadWorkspace();
