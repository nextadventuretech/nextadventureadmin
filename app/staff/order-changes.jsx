"use client";

import { useState } from "react";

const labels = { itinerary: "Đổi cung / ngày / gói", guest: "Sửa khách tham gia", contact: "Sửa người đại diện", reserve: "Bảo lưu", refund: "Ghi nhận hoàn tiền", payment_adjustment: "Điều chỉnh số tiền đã trả" };
const services = { base: "Chân núi", one: "Một chiều", round: "Hai chiều" };
const serviceName = (value) => services[value] ?? value?.replace(/^custom:/, "") ?? "—";
const money = (value) => new Intl.NumberFormat("vi-VN").format(value) + " đ";
const paidNumber = (value) => /^\d+(?:\.\d{3})*$/.test(value) ? Number(value.replaceAll(".", "")) : NaN;
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default function OrderChanges({ context, submit, detail }) {
  const [action, setAction] = useState(context.canChange && !detail ? "itinerary" : context.canRefund ? "refund" : "");
  const [reservationGuest, setReservationGuest] = useState("");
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
      if (detail && action === "reserve") {
        setAction(context.canRefund ? "refund" : "");
        setReservationGuest("");
      }
      setStatus("Đã lưu trên Supabase.");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setSaving(false);
    }
  }
  return <section className="staff-card">
    {detail && <OrderDetailEditor key={context.version} context={context} {...detail}
      reserveGuest={(id) => { setReservationGuest(id); setAction("reserve"); }} />}
    {action && <form onSubmit={save}>
      <fieldset disabled={saving}>
        <legend>Thay đổi đơn</legend>
        <label>Thao tác<select value={action} onChange={(event) => setAction(event.target.value)}>
          {context.canChange && <>{!detail && <option value="itinerary">{labels.itinerary}</option>}
            {(!detail || reservationGuest) && <option value="reserve">{labels.reserve}</option>}</>}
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
          <label>Khách bảo lưu<select name="booking" key={reservationGuest} defaultValue={reservationGuest} required><option value="">Chọn khách</option>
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
      {entry.changes.tour && <span>Cung {entry.changes.tour.join(" → ")}</span>}
      {entry.changes.guestContacts?.map((guest) => <span key={guest.booking}>Thông tin khách · {guest.name}</span>)}
      {entry.changes.payments?.map((guest) => <span key={guest.booking}>{guest.name} · {money(guest.before)} → {money(guest.after)}</span>)}
      {entry.changes.guests?.map((guest) => <span key={guest.booking}>
        {context.guests.find((item) => item.id === guest.booking)?.name ?? guest.booking}: {guest.service.map(serviceName).join(" → ")} · {guest.price.map(money).join(" → ")}
      </span>)}
      {entry.changes.amount != null && <span>{entry.changes.credit} · {money(entry.changes.amount)}</span>}
      {entry.changes.note && <small>{entry.changes.note}</small>}
    </li>)}</ul> : <p>Chưa có thay đổi được ghi nhận.</p>}
  </section>;
}

function OrderDetailEditor({ context, contacts, prices, retired, sources, schedules = {}, routes = [], saveDetail, reserveGuest }) {
  const [tour, setTour] = useState(context.tour);
  const [date, setDate] = useState(context.date);
  const [guests, setGuests] = useState({});
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const representative = contacts.representative;
  const rate = prices.find((entry) => entry.tour === tour && entry.effective_from <= date);
  const available = rate ? [...Object.keys(services), ...Object.keys(rate.extra ?? {})]
    .filter((key) => !retired.some((item) => item.tour === tour && item.service === key)) : [];
  const dates = [...new Set([...(schedules[tour] ?? []), ...(tour === context.tour ? [context.date] : [])])].sort();
  const activeGuests = context.guests.filter((guest) => guest.active);
  const originalGuest = (guest) => ({ name: guest.name, phone: contacts.phones?.[guest.id] ?? "", service: guest.service, paid: contacts.paid?.[guest.id] });

  function confirmGuest(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    fields.name = fields.name.trim();
    if (!fields.name) return;
    if (fields.paid !== undefined) {
      fields.paid = paidNumber(fields.paid);
      if (!Number.isSafeInteger(fields.paid) || fields.paid >= 1e15) {
        const input = event.currentTarget.elements.paid;
        input.setCustomValidity("Nhập số tiền đã trả hợp lệ.");
        input.reportValidity();
        return;
      }
    }
    setGuests({ ...guests, [editing.id]: fields });
    setEditing(null);
  }

  async function save(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const contact = ["name", "phone", "source"].some((key) => fields[key] !== (representative[key] ?? "")) ? fields : {};
    const guestContacts = {};
    const newServices = {};
    const paid = {};
    for (const guest of activeGuests) {
      const draft = guests[guest.id];
      if (!draft) continue;
      const original = originalGuest(guest);
      if (draft.name !== original.name || draft.phone !== original.phone) guestContacts[guest.id] = { name: draft.name, phone: draft.phone };
      if (draft.service !== original.service) newServices[guest.id] = draft.service;
      if (draft.paid !== original.paid) paid[guest.id] = { before: original.paid, amount: draft.paid };
    }
    if (Object.keys(guestContacts).length) contact.guests = guestContacts;
    const itinerary = tour !== context.tour || date !== context.date || Object.keys(newServices).length
      ? { tour, date, services: newServices } : null;
    const paidChanges = Object.keys(paid).length ? paid : null;
    if (!itinerary && !Object.keys(contact).length && !paidChanges) return;
    setSaving(true);
    try {
      await saveDetail(Object.keys(contact).length ? contact : null, itinerary, paidChanges);
    } catch (error) {
      setStatus(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <form onSubmit={save}>
      <fieldset disabled={saving || Boolean(editing)}>
        <legend>Chi tiết đơn</legend>
        <div className="staff-detail-save"><button type="submit">Lưu</button></div>
        <label>Tên người đại diện<input name="name" defaultValue={representative.name ?? ""} maxLength={120} /></label>
        <label>Số điện thoại<input name="phone" type="tel" defaultValue={representative.phone ?? ""} maxLength={24} /></label>
        <label>Nguồn khách<select name="source" defaultValue={representative.source ?? ""}>
          <option value="">Chọn nguồn khách</option>
          {[...new Set([...sources, representative.source].filter(Boolean))].map((source) => <option key={source}>{source}</option>)}
        </select></label>
        <label>Cung đường<select value={tour} onChange={(event) => {
          const next = event.target.value;
          setTour(next);
          setDate(next === context.tour ? context.date : "");
        }}>
          {[...new Set([context.tour, ...routes, ...prices.map((price) => price.tour)])].map((name) => <option key={name}>{name}</option>)}
        </select></label>
        <label>Ngày khởi hành<select value={date} onChange={(event) => setDate(event.target.value)} required>
          <option value="">{dates.length ? "Chọn ngày khởi hành" : "Chưa có lịch khởi hành"}</option>
          {dates.map((day) => <option key={day} value={day}>{day.split("-").reverse().join("/")}</option>)}
        </select></label>
        <h3>Khách tham gia</h3>
        {context.guests.map((guest) => {
          const row = guests[guest.id] ?? originalGuest(guest);
          return <p className="staff-guest-row" key={guest.id}>{row.name} · {serviceName(row.service)}
            {row.paid !== undefined && <span>Đã trả {money(row.paid)}</span>}
            {guest.active && <><button type="button" onClick={() => reserveGuest(guest.id)}>Bảo lưu</button>
              <button type="button" aria-label={`Sửa khách ${guest.name}`} onClick={() => setEditing(guest)}>✎</button></>}
          </p>;
        })}
      </fieldset>
    </form>
    {editing && <dialog ref={(node) => { if (node && !node.open) node.showModal(); }}
      className="staff-guest-dialog" aria-label="Sửa khách tham gia" onClose={() => setEditing(null)}>
      <form onSubmit={confirmGuest}>
        <h3>Sửa khách tham gia</h3>
        <label>Họ tên<input name="name" defaultValue={(guests[editing.id] ?? originalGuest(editing)).name} required maxLength={120} /></label>
        <label>Số điện thoại<input name="phone" type="tel" defaultValue={(guests[editing.id] ?? originalGuest(editing)).phone} maxLength={24} /></label>
        {originalGuest(editing).paid !== undefined && <label>Số tiền đã trả<input name="paid" inputMode="numeric" required
          defaultValue={new Intl.NumberFormat("vi-VN").format((guests[editing.id] ?? originalGuest(editing)).paid)}
          onChange={(event) => event.target.setCustomValidity("")}
          onBlur={(event) => {
            const amount = paidNumber(event.target.value);
            if (Number.isSafeInteger(amount)) event.target.value = new Intl.NumberFormat("vi-VN").format(amount);
          }} /></label>}
        <label>Gói dịch vụ<select name="service" defaultValue={(guests[editing.id] ?? originalGuest(editing)).service}>
          {[...new Set([editing.service, guests[editing.id]?.service, ...available].filter(Boolean))].map((key) => <option key={key} value={key}>{serviceName(key)}</option>)}
        </select></label>
        <button type="submit">Xác nhận</button> <button type="button" onClick={() => setEditing(null)}>Đóng</button>
      </form>
    </dialog>}
    {status && <p role="status">{status}</p>}
  </>;
}
