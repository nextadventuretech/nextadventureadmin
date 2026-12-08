"use client";

import { useState } from "react";

const labels = { itinerary: "Đổi ngày / gói", reserve: "Bảo lưu", refund: "Ghi nhận hoàn tiền" };
const services = { base: "Chân núi", one: "Một chiều", round: "Hai chiều" };
const serviceName = (value) => services[value] ?? value?.replace(/^custom:/, "") ?? "—";
const money = (value) => new Intl.NumberFormat("vi-VN").format(value) + " đ";
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default function OrderChanges({ context, submit }) {
  const [action, setAction] = useState(context.canChange ? "itinerary" : context.canRefund ? "refund" : "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (action === "refund") {
      if (!/^\d+(?:\.\d{3})*$/.test(fields.amount)) {
        setStatus("Nhập số tiền hoàn hợp lệ.");
        return;
      }
      fields.amount = fields.amount.replaceAll(".", "");
    }
    setSaving(true);
    try {
      await submit(action, fields);
      setStatus("Đã lưu trên Supabase.");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setSaving(false);
    }
  }
  return <section className="staff-card">
    {action && <form onSubmit={save}>
      <fieldset disabled={saving}>
        <legend>Thay đổi đơn</legend>
        <label>Thao tác<select value={action} onChange={(event) => setAction(event.target.value)}>
          {context.canChange && <><option value="itinerary">{labels.itinerary}</option><option value="reserve">{labels.reserve}</option></>}
          {context.canRefund && <option value="refund">{labels.refund}</option>}
        </select></label>
        {action === "itinerary" && <>
          <label>Ngày khởi hành<input name="date" type="date" defaultValue={context.date} required /></label>
          <label>Khách đổi gói<select name="booking"><option value="">Giữ gói hiện tại</option>
            {context.guests.filter((g) => g.active).map((g) => <option key={g.id} value={g.id}>{g.name} · {serviceName(g.service)}</option>)}
          </select></label>
          <label>Gói mới<select name="service"><option value="">Chọn nếu đổi gói</option>
            {context.services.map((service) => <option key={service} value={service}>{serviceName(service)}</option>)}
          </select></label>
        </>}
        {action === "reserve" && <>
          <label>Khách bảo lưu<select name="booking" required><option value="">Chọn khách</option>
            {context.guests.filter((g) => g.active).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select></label>
          <label>Hạn bảo lưu<input name="expiry" type="date" /></label>
          <label>Lý do<input name="note" required maxLength={500} /></label>
        </>}
        {action === "refund" && <>
          <label>Khoản bảo lưu<select name="credit" required><option value="">Chọn khoản bảo lưu</option>
            {context.credits.filter((credit) => credit.balance > 0).map((credit) =>
              <option key={credit.id} value={credit.id}>{credit.id} · {credit.name} · {money(credit.balance)}</option>)}
          </select></label>
          <label>Số tiền đã hoàn<input name="amount" inputMode="numeric" required /></label>
          <label>Mã giao dịch hoặc lý do<input name="note" required maxLength={500} /></label>
        </>}
        <button type="submit">Lưu</button>
      </fieldset>
    </form>}
    {status && <p role="status">{status}</p>}
    <h3>Lịch sử thay đổi</h3>
    {context.history.length ? <ul className="staff-orders">{context.history.map((entry) => <li key={entry.id}>
      <strong>{entry.actor_name || entry.actor_email || "Tài khoản cũ"} · {labels[entry.action] ?? entry.action}</strong>
      <time dateTime={entry.at}>{time.format(new Date(entry.at))}</time>
      {entry.changes.date && <span>Ngày {entry.changes.date.join(" → ")}</span>}
      {entry.changes.guests?.map((guest) => <span key={guest.booking}>
        {context.guests.find((item) => item.id === guest.booking)?.name ?? guest.booking}: {guest.service.map(serviceName).join(" → ")} · {guest.price.map(money).join(" → ")}
      </span>)}
      {entry.changes.amount != null && <span>{entry.changes.credit} · {money(entry.changes.amount)}</span>}
      {entry.changes.note && <small>{entry.changes.note}</small>}
    </li>)}</ul> : <p>Chưa có thay đổi được ghi nhận.</p>}
  </section>;
}
