import { reply } from "./guest-links-db";

export function customerPhone(value) {
  const text = String(value ?? "").trim();
  if (!/^[+]?\d[\d\s().-]*$/.test(text)) return "";
  const digits = text.replace(/\D/g, "").replace(/^(?:00)?84(\d{9})$/, "0$1");
  return /^\d{8,15}$/.test(digits) && !/^0+$/.test(digits) ? digits : "";
}

export async function readCustomerDirectory(client) {
  const customers = [];
  let after = null;
  for (;;) {
    const { data, error } = await client.rpc("nexa_read_customer_directory", { p_after: after });
    if (error || !Array.isArray(data)) return reply({ error: "Chưa tải được danh sách khách từ Supabase." }, 503);
    customers.push(...data);
    if (data.length < 500) return reply(customers);
    after = data.at(-1).id;
  }
}

export async function suggestOrderCustomers(client, query) {
  const term = query.trim().replace(/\s+/g, " ");
  if (term.length < 2 || term.length > 120) return reply([]);
  const { data, error } = await client.rpc("nexa_suggest_order_customers", { p_query: term });
  if (error || !Array.isArray(data)) return reply({ error: "Chưa tìm được khách hàng." }, 503);
  return reply(data);
}

export async function readCustomerProfile(client, value) {
  const phone = customerPhone(value);
  if (!phone) return reply({ profile: null });
  const { data, error } = await client.rpc("nexa_read_customer_profile", { p_phone: phone });
  if (error) return reply({ error: "Chưa tải được hồ sơ khách hàng." }, 503);
  return reply({ profile: data });
}

export async function updateCustomerDirectory(client, input) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const phone = typeof input.phone === "string" ? customerPhone(input.phone) : "";
  if (typeof input.id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.id)
    || !name || name.length > 120 || !phone
    || (input.expectedName !== null && typeof input.expectedName !== "string")
    || typeof input.expectedPhone !== "string") {
    return reply({ error: "Nhập tên và số điện thoại hợp lệ." }, 400);
  }
  const { data, error } = await client.rpc("nexa_update_customer_directory", {
    p_id: input.id, p_expected_name: input.expectedName, p_expected_phone: input.expectedPhone,
    p_name: name, p_phone: phone,
  });
  if (error?.code === "23505") return reply({ error: "Số điện thoại này đã thuộc hồ sơ khách khác." }, 409);
  if (error?.code === "40001") return reply({ error: "Hồ sơ vừa thay đổi. Đóng cửa sổ và mở lại hồ sơ trước khi sửa." }, 409);
  if (error) return reply({ error: "Chưa lưu được hồ sơ khách. Hãy thử lại." }, 503);
  if (!data) return reply({ error: "Không tìm thấy hồ sơ khách." }, 404);
  return reply(data);
}
