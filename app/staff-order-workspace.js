import { reply } from "./guest-links-db";

const isCode = (value, type) => typeof value === "string" && new RegExp("^NX-" + type + "-[0-9]{1,20}$").test(value);
const isAmount = (value) => Number.isSafeInteger(value) && value >= 0;
const isText = (value, max) => typeof value === "string" && value.length <= max;
const phoneKey = (value) => String(value ?? "").replace(/[^0-9]/g, "").replace(/^84(?=\d{9}$)/, "0");
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const invalid = (message = "Kiểm tra ngày khởi hành, giá, số tiền và dữ liệu đơn.") => reply({ error: message }, 400);

export async function applyOrderWorkspace(client, token, current, orders, input, changes) {
  const incoming = new Map(input.orders.map((order) => [order?.id, order]));
  if (incoming.size !== input.orders.length) return invalid();
  const stored = new Map(orders.map((order) => [order.id, order]));
  const created = input.orders.filter((order) => !stored.has(order?.id));
  const priorPayments = new Set((current.payments ?? []).map((payment) => payment.id));
  if (!Array.isArray(input.payments)) return invalid();
  const receipts = input.payments.filter((receipt) => !priorPayments.has(receipt?.id));
  if (!created.length && !receipts.length) return null;
  if (!isAmount(input.seq) || input.seq < (current.seq ?? 0) || input.seq > (current.seq ?? 0) + 2000
    || created.length > 1 || receipts.length > 20) return invalid();

  const orderUpdates = new Map((changes.orders ?? []).map((order) => [order.id, order]));
  const creditUpdates = new Map((changes.credits ?? current.credits ?? []).map((credit) => [credit.id, { ...credit }]));
  const credits = new Map((current.credits ?? []).map((credit) => [credit.id, credit]));
  const totals = new Map();
  const knownGuests = new Set(orders.flatMap((order) => order.guests.map((guest) => guest.id)));
  const payments = [];
  for (const receipt of receipts) {
    if (!receipt || !isCode(receipt.id, "PAY") || priorPayments.has(receipt.id) || !isCode(receipt.order, "ORD")
      || !isText(receipt.payer, 250) || !isText(receipt.ref ?? "", 500)
      || !isAmount(receipt.amount) || !receipt.amount || !Array.isArray(receipt.allocations) || !receipt.allocations.length) return invalid();
    const allocationKeys = new Set();
    const orderTotals = totals.get(receipt.order) ?? new Map();
    let sum = 0;
    for (const entry of receipt.allocations) {
      if (!entry || !isCode(entry.booking, "BK") || !isAmount(entry.amount) || !entry.amount
        || allocationKeys.has(entry.booking)) return invalid();
      sum += entry.amount;
      allocationKeys.add(entry.booking);
      orderTotals.set(entry.booking, (orderTotals.get(entry.booking) ?? 0) + entry.amount);
    }
    if (sum !== receipt.amount) return invalid();
    totals.set(receipt.order, orderTotals);
    priorPayments.add(receipt.id);
    payments.push({ id: receipt.id, order: receipt.order, payer: receipt.payer, amount: sum,
      ref: receipt.ref ?? "", at: new Date().toISOString(), allocations: receipt.allocations.map(({ booking, amount }) => ({ booking, amount })) });
  }

  for (const order of created) {
    if (!order || !isCode(order.id, "ORD") || order.captureCreator !== true
      || !isText(order.rep, 120) || !order.rep.trim() || !isText(order.phone, 30) || !phoneKey(order.phone)
      || !isText(order.tour, 120) || !isText(order.date, 10) || !Object.hasOwn(current.routeSchedules ?? {}, order.tour)
      || !current.routeSchedules[order.tour].includes(order.date)
      || !isText(order.source ?? "", 120) || !isText(order.campaign ?? "", 250)
      || !Number.isFinite(order.groupDiscount ?? 0) || (order.groupDiscount ?? 0) < 0 || (order.groupDiscount ?? 0) > 100
      || !Array.isArray(order.guests) || !order.guests.length || order.guests.length > 100) return invalid();
    const [price, retired, auth] = await Promise.all([
      client.from("nexa_tour_prices").select("base,one,round,extra").eq("tour", order.tour)
        .lte("effective_from", order.date).order("effective_from", { ascending: false }).limit(1).maybeSingle(),
      client.from("nexa_retired_tour_services").select("service").eq("tour", order.tour),
      client.auth.getUser(token),
    ]);
    if (price.error || retired.error || !auth.data?.user) return reply({ error: "Chưa xác minh được bảng giá hoặc người tạo đơn." }, 503);
    if (!price.data) return invalid("Chưa có bảng giá cho ngày khởi hành.");
    const retiredKeys = new Set(retired.data.map((row) => row.service));
    const orderTotals = totals.get(order.id) ?? new Map();
    const guests = [];
    for (const guest of order.guests) {
      if (!guest || !isCode(guest.id, "BK") || knownGuests.has(guest.id) || !isText(guest.name, 120)
        || !isText(guest.phone, 30) || typeof guest.service !== "string" || retiredKeys.has(guest.service)) return invalid();
      knownGuests.add(guest.id);
      const listed = ["base", "one", "round"].includes(guest.service) ? price.data[guest.service] : price.data.extra?.[guest.service];
      if (listed == null || ![guest.price, guest.deposit, guest.cash, guest.paid, guest.applied, guest.discount ?? 0].every(isAmount)
        || guest.price > Number(listed) || guest.deposit > guest.price || guest.paid > guest.price
        || guest.paid !== guest.cash + guest.applied || (orderTotals.get(guest.id) ?? 0) !== guest.cash) return invalid();
      if (guest.applied) {
        const credit = credits.get(guest.credit);
        const updated = creditUpdates.get(guest.credit);
        if (!credit || !updated || phoneKey(credit.phone) !== phoneKey(guest.phone)
          || (credit.expiry && credit.expiry < today()) || credit.amount - updated.closed - updated.used < guest.applied) {
          return invalid("Mã bảo lưu hoặc số dư không hợp lệ.");
        }
        updated.used += guest.applied;
      }
      orderTotals.delete(guest.id);
      const { id, name, phone, service, price: actual, deposit, paid, cash, credit, applied } = guest;
      guests.push({ id, name, phone, service, price: actual, deposit, discount: guest.discount ?? 0,
        paid, cash, credit: credit ?? "", applied, status: "Xác nhận" });
    }
    if (orderTotals.size) return invalid();
    totals.delete(order.id);
    const user = auth.data.user;
    orderUpdates.set(order.id, { id: order.id, rep: order.rep, phone: order.phone, tour: order.tour, date: order.date,
      source: order.source ?? "", campaign: order.campaign ?? "", groupDiscount: order.groupDiscount ?? 0, guests,
      creator: { id: user.id, email: user.email, name: user.user_metadata?.full_name ?? null } });
  }

  for (const [orderId, amounts] of totals) {
    const storedOrder = stored.get(orderId);
    if (!storedOrder || storedOrder.cancelled) return invalid();
    const order = orderUpdates.get(orderId) ?? storedOrder;
    const guests = order.guests.map((guest) => {
      const amount = amounts.get(guest.id);
      if (amount === undefined) return guest;
      const original = storedOrder.guests.find((item) => item.id === guest.id);
      if (original.status !== "Xác nhận" || original.paid + amount > original.price) return guest;
      amounts.delete(guest.id);
      return { ...guest, paid: original.paid + amount, cash: (original.cash ?? 0) + amount };
    });
    if (amounts.size) return invalid("Khoản thu vượt công nợ hoặc khách không còn hiệu lực.");
    orderUpdates.set(orderId, { ...order, guests });
  }

  changes.seq = input.seq;
  changes.orders = [...orderUpdates.values()];
  if (payments.length) changes.payments = [...(current.payments ?? []), ...payments];
  if (created.length) changes.credits = [...creditUpdates.values()];
  return null;
}
