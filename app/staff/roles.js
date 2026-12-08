export const modules = {
  customer_service: { name: "Quản lý đơn hàng", orderPage: "Đơn hàng", canCreate: true },
  operations: { name: "Cung đường", orderPage: "Lịch khởi hành", canCreate: false },
  accounting: { name: "Tài chính", orderPage: "Tổng hợp đơn hàng", canCreate: false },
  customers: { name: "Khách hàng", orderPage: "Khách hàng", canCreate: false },
  settings: { name: "Cài đặt", orderPage: "Cấu hình", canCreate: false },
};

export const moduleIds = Object.keys(modules);

export const workspaceModules = {
  overview: ["Tổng quan"],
  orders: ["Tạo đơn", "Đơn hàng"],
  customers: ["Khách hàng", "Bảo lưu"],
  tours: ["Danh sách Cung", "Điều hành"],
  finance: ["Kế toán", "Marketing", "Chi phí & P&L", "Hợp đồng", "Hoàn tiền"],
  settings: ["Cài đặt"],
};

export function accountModules(account) {
  return account.role === "owner" ? moduleIds : account.modules ?? [account.role];
}
