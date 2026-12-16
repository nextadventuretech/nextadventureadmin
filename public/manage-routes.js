const manageRoutes = (() => {
  const paths = {
    "Tổng quan": "/overview",
    "Tạo đơn": "/order/new",
    "Đơn hàng": "/order",
    "Khách hàng": "/customers",
    "Bảo lưu": "/reservations",
    "Danh sách Cung": "/tours",
    "Điều hành": "/operations",
    "Kế toán": "/accounting",
    "Marketing": "/marketing",
    "Chi phí & P&L": "/expenses",
    "Hợp đồng": "/contracts",
    "Hoàn tiền": "/refunds",
    "Cài đặt": "/settings",
  };
  const pages = new Map(Object.entries(paths).map(([page, path]) => [path, page]));
  const orderIdPattern = /^(?:NX-ORD-\d{1,20}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i;

  const contractIdPattern = /^(?:NX-BK-\d{1,20}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i;
  const recordLinks = {
    "Khách hàng": ["KH", "customer_code", "customer_id"],
    "Kế toán": ["PAY", "payment_code", "payment_id"],
    "Bảo lưu": ["BL", "reserve_code", "reserve_id"],
    "Hoàn tiền": ["RF", "refund_code", "refund_id"],
    "Chi phí & P&L": ["EX", "expense_code", "expense_id"],
  };
  const code = (kind, value) => new RegExp(`^NX-${kind}-\\d{1,20}$`, "i").test(value ?? "") ? value.toUpperCase() : null;
  const legacyRecord = (value) => /^(?:(?:NX-PAY|BL|RF|EX)-\d{1,20}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(value ?? "") ? value : null;

  function parse(path, query) {
    const page = path === "/" ? "Tổng quan" : pages.get(path);
    if (!page) return null;
    const params = new URLSearchParams(query);
    const orderId = params.get("order_id");
    const orderCode = code("ORD", params.get("order_code"));
    const validOrder = !params.has("order_code") && orderIdPattern.test(orderId ?? "") ? orderId : null;
    if (path === "/operations") {
      const trip = params.get("trip");
      return { page, trip: trip && trip.length <= 160 && / \/ \d{4}-\d{2}-\d{2}$/.test(trip) ? trip : null };
    }
    if (path === "/contracts") {
      const contractCode = code("HD", params.get("contract_code"));
      const contractId = params.get("contract_id");
      return { page, orderId: validOrder, orderCode, contractCode,
        contractId: !params.has("contract_code") && contractIdPattern.test(contractId ?? "") ? contractId : null };
    }
    if (Object.hasOwn(recordLinks, page)) {
      const [kind, current, legacy] = recordLinks[page];
      return { page, recordCode: code(kind, params.get(current)),
        recordId: !params.has(current) ? legacyRecord(params.get(legacy)) : null };
    }
    return path === "/order" ? { page, orderId: validOrder, orderCode } : { page };
  }

  function href(page, orderId, contractId, trip, { orderCode, contractCode, recordCode, recordId } = {}) {
    if (page === "Điều hành" && trip) return paths[page] + "?" + new URLSearchParams({ trip });
    const params = new URLSearchParams();
    if ((page === "Đơn hàng" || page === "Hợp đồng") && (orderId || orderCode)) {
      params.set(orderCode ? "order_code" : "order_id", orderCode ?? orderId);
      if (page === "Hợp đồng" && (contractCode || contractId)) {
        params.set(contractCode ? "contract_code" : "contract_id", contractCode ?? contractId);
      }
    } else if (Object.hasOwn(recordLinks, page) && (recordCode || recordId)) {
      const [, current, legacy] = recordLinks[page];
      params.set(recordCode ? current : legacy, recordCode ?? recordId);
    }
    return params.size ? paths[page] + "?" + params : paths[page];
  }

  function destination(value) {
    if (typeof value !== "string") return paths["Tổng quan"];
    const [path, query] = value.split("?");
    const route = parse(path, query);
    return route ? href(route.page, route.orderId, route.contractId, route.trip, route) : paths["Tổng quan"];
  }

  return { parse, href, destination, recordLinks };
})();

if (typeof module !== "undefined") module.exports = manageRoutes;
