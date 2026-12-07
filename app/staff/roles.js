export const roles = {
  owner: { name: "Chủ/Admin", title: "Quản trị đơn hàng", orders: "Đơn hàng toàn hệ thống", canCreate: true },
  operations: { name: "Điều hành", title: "Điều hành chuyến", orders: "Đơn theo chuyến khởi hành", canCreate: true },
  customer_service: { name: "CSKH", title: "Chăm sóc khách hàng", orders: "Đơn hàng của tôi", canCreate: true },
  accounting: { name: "Kế toán", title: "Kế toán đơn hàng", orders: "Giá trị các đơn gần đây", canCreate: false },
};
