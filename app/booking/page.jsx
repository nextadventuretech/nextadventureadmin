"use client";

import { useEffect, useRef, useState } from "react";
import "./booking.css";

async function request(action, token, fields = {}) {
  const response = await fetch("/api/booking", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, token, ...fields }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

export default function Booking() {
  const token = useRef("");
  const [trip, setTrip] = useState(null);
  const [message, setMessage] = useState("Đang kiểm tra link…");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    token.current = window.location.hash.slice(1);
    request("view", token.current)
      .then((data) => { setTrip(data); setMessage(""); })
      .catch((error) => setMessage(error.message));
  }, []);

  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const accepted = data.get("accepted") === "on";
    data.delete("accepted");
    setSending(true);
    setMessage("");
    try {
      await request("submit", token.current, { profile: Object.fromEntries(data), accepted });
      setTrip(null);
      setMessage("NEXA đã nhận thông tin tham gia. Nếu cần sửa, liên hệ NEXA để nhận link mới.");
      window.history.replaceState(null, "", "/booking");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSending(false);
    }
  }

  return <main className="booking-form">
    <header><strong>NEXA</strong><h1>Thông tin tham gia hành trình</h1></header>
    {trip && <>
      <p><strong>{trip.tour}</strong> · {trip.departure_date}</p>
      <p>Bản thử nghiệm. Chỉ nhập dữ liệu giả.</p>
      <form onSubmit={submit}>
        <h2>Hồ sơ khách</h2>
        <label>Họ tên<input name="name" required maxLength={120} autoComplete="name" /></label>
        <label>Số điện thoại<input name="phone" required maxLength={20} type="tel" autoComplete="tel" /></label>
        <label>Ngày sinh<input name="dob" required type="date" /></label>
        <h2>Thông tin chuyến này</h2>
        <label>Người liên hệ khẩn cấp<input name="emergency" required maxLength={120} /></label>
        <label>Số điện thoại khẩn cấp<input name="emergencyPhone" required maxLength={20} type="tel" /></label>
        <label>Tên in trên huy chương<input name="medal" maxLength={120} /></label>
        <label>Chiều cao (cm)<input name="height" type="number" min="1" max="300" step="any" /></label>
        <label>Cân nặng (kg)<input name="weight" type="number" min="1" max="500" step="any" /></label>
        <label>Ghi chú<textarea name="notes" maxLength={500} /></label>
        <label className="booking-consent"><input name="accepted" type="checkbox" required />
          Tôi đồng ý lưu thông tin giả này vào Supabase để thử quy trình đăng ký.
        </label>
        <button disabled={sending}>{sending ? "Đang gửi…" : "Gửi thông tin"}</button>
      </form>
    </>}
    <p role="status">{message}</p>
  </main>;
}
