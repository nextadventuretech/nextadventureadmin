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

  function parse(path, query) {
    const page = path === "/" ? "Tổng quan" : pages.get(path);
    if (!page) return null;
    const id = path === "/order" ? new URLSearchParams(query).get("order_id") : null;
    return { page, orderId: orderIdPattern.test(id ?? "") ? id : null };
  }

  function href(page, orderId) {
    return page === "Đơn hàng" && orderId
      ? paths[page] + "?" + new URLSearchParams({ order_id: orderId })
      : paths[page];
  }

  function destination(value) {
    if (typeof value !== "string") return paths["Tổng quan"];
    const [path, query] = value.split("?");
    const route = parse(path, query);
    return route ? href(route.page, route.orderId) : paths["Tổng quan"];
  }

  return { parse, href, destination };
})();

if (typeof module !== "undefined") module.exports = manageRoutes;
