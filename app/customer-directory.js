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
