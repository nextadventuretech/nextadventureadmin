const codesByModule = {
  customer_service: ["ORD", "PAY", "BK", "HD", "BL"],
  operations: ["ORD", "BK", "HD"],
  customers: ["ORD", "BK", "BL", "RF"],
  accounting: ["ORD", "PAY", "BK", "HD", "BL", "RF", "EX"],
};

export async function readBusinessCodes(client, scopes = Object.keys(codesByModule)) {
  const kinds = [...new Set(scopes.flatMap((scope) => codesByModule[scope] ?? []))];
  if (!kinds.length) return {};
  const { data, error } = await client.rpc("nexa_read_business_codes", { p_kinds: kinds });
  return error ? null : data;
}
