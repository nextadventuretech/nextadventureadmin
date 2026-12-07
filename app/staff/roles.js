export const modules = {
  customer_service: { name: "Bán hàng", orderPage: "Đơn hàng", canCreate: true },
  operations: { name: "Điều hành", orderPage: "Lịch khởi hành", canCreate: true },
  accounting: { name: "Kế toán", orderPage: "Tổng hợp đơn hàng", canCreate: false },
};

export const moduleIds = Object.keys(modules);

export function accountModules(account) {
  return account.role === "owner" ? moduleIds : account.modules ?? [account.role];
}
