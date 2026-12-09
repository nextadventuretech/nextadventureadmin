export async function readLegacyOrderTimes(client, orders = []) {
  const createdAt = {};
  const codes = orders.map((order) => order.id);
  for (let offset = 0; offset < codes.length; offset += 100) {
    const { data, error } = await client.from("nexa_orders").select("legacy_code,created_at")
      .in("legacy_code", codes.slice(offset, offset + 100));
    if (error) return null;
    for (const row of data) createdAt[row.legacy_code] = row.created_at;
  }
  return createdAt;
}
