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

  function parse(path, query) {
    const page = path === "/" ? "Tổng quan" : pages.get(path);
    if (!page) return null;
    const params = new URLSearchParams(query);
    const orderId = params.get("order_id");
    const validOrder = orderIdPattern.test(orderId ?? "") ? orderId : null;
    if (path === "/operations") {
      const trip = params.get("trip");
      return { page, trip: trip && trip.length <= 160 && / \/ \d{4}-\d{2}-\d{2}$/.test(trip) ? trip : null };
    }
    if (path === "/contracts") {
      const contractId = params.get("contract_id");
      if (validOrder && contractIdPattern.test(contractId ?? "")) return { page, orderId: validOrder, contractId };
    }
    return { page, orderId: path === "/order" ? validOrder : null };
  }

  function href(page, orderId, contractId, trip) {
    if (page === "Điều hành" && trip) return paths[page] + "?" + new URLSearchParams({ trip });
    if (page === "Hợp đồng" && orderId && contractId) {
      return paths[page] + "?" + new URLSearchParams({ order_id: orderId, contract_id: contractId });
    }
    return page === "Đơn hàng" && orderId
      ? paths[page] + "?" + new URLSearchParams({ order_id: orderId })
      : paths[page];
  }

  function destination(value) {
    if (typeof value !== "string") return paths["Tổng quan"];
    const [path, query] = value.split("?");
    const route = parse(path, query);
    return route ? href(route.page, route.orderId, route.contractId, route.trip) : paths["Tổng quan"];
  }

  return { parse, href, destination };
})();

if (typeof module !== "undefined") module.exports = manageRoutes;
