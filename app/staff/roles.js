export const modules = {
  customer_service: { name: "Bán hàng", title: "Bán hàng", orders: "Đơn bán hàng của tôi", canCreate: true },
  operations: { name: "Điều hành", title: "Điều hành chuyến", orders: "Đơn theo chuyến khởi hành", canCreate: true },
  accounting: { name: "Kế toán", title: "Kế toán đơn hàng", orders: "Giá trị các đơn gần đây", canCreate: false },
};

export const moduleIds = Object.keys(modules);

export function accountModules(account) {
  return account.role === "owner" ? moduleIds : account.modules ?? [account.role];
}
