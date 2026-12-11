"use client";

import { useEffect, useRef, useState } from "react";
import mountains from "./assets/mountains.webp";
import logo from "./assets/nexa-logo.webp";
import langbiang from "./assets/langbiang.webp";
import lomburr from "./assets/lomburr.webp";
import bugiamap from "./assets/bugiamap.webp";

const routePhotos = new Map([["langbiang", langbiang], ["lomburr", lomburr], ["bugiamap", bugiamap]]);
const site = "https://www.nextadventure.vn";
const steps = ["Tìm chuyến", "Điền thông tin", "Hoàn tất"];
const personal = [
  ["name", "Họ và tên", "text", true, "name"],
  ["phone", "Số điện thoại", "tel", true, "tel"],
  ["dob", "Ngày sinh", "date", false, "bday"],
  ["gender", "Giới tính", "text"],
  ["identity", "CCCD / Hộ chiếu", "text"],
  ["email", "Email", "email", false, "email"],
  ["address", "Địa chỉ", "text"],
];
const tripFields = [
  ["pickup", "Điểm đón", "text"], ["dropoff", "Điểm trả", "text"],
  ["height", "Chiều cao (cm)", "number"], ["weight", "Cân nặng (kg)", "number"],
  ["medal", "Tên in trên huy chương", "text"], ["diet", "Chế độ ăn", "text"],
  ["allergy", "Dị ứng", "text"], ["experience", "Kinh nghiệm trekking", "text"],
  ["health", "Thông tin sức khỏe", "text"], ["notes", "Ghi chú", "textarea"],
];
const emergency = [
  ["emergency", "Người liên hệ khẩn cấp", "text", true],
  ["emergencyPhone", "SĐT khẩn cấp", "tel", true],
  ["relation", "Mối quan hệ", "text"],
];

function normalize(value) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d").trim();
}

function Fields({ fields, requiredByDefault = true, values, lockPhone = false }) {
  return <div className="tracking-fields">{fields.map(([key, label, type, required, autoComplete]) =>
    <label key={key} className={type === "textarea" ? "tracking-wide" : undefined}>{label}{requiredByDefault && required && " *"}
      {type === "textarea" ? <textarea name={key} rows={3} maxLength={500} defaultValue={values?.[key]} />
        : <input name={key} type={type} required={requiredByDefault && required} autoComplete={autoComplete}
          defaultValue={values?.[key]} readOnly={lockPhone && key === "phone"}
          min={type === "number" ? 1 : undefined} step={type === "number" ? "any" : undefined}
          maxLength={type === "tel" ? 24 : 120} />}
    </label>
  )}</div>;
}

const dateLabel = (value) => value.split("-").reverse().join("/");

export default function TrackingPortal({ routes, catalogFailed = false }) {
  const [step, setStep] = useState(0);
  const [routeId, setRouteId] = useState("");
  const [date, setDate] = useState("");
  const [query, setQuery] = useState("");
  const [leader, setLeader] = useState(null);
  const [representative, setRepresentative] = useState(false);
  const [matches, setMatches] = useState(null);
  const [looking, setLooking] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [sending, setSending] = useState(false);
  const [slots, setSlots] = useState(null);
  const [chosenSlot, setChosenSlot] = useState(null);
  const [editPhone, setEditPhone] = useState("");
  const [profileMode, setProfileMode] = useState(null);
  const [edit, setEdit] = useState(null);
  const submission = useRef(null);
  const [confirmedSlot, setConfirmedSlot] = useState(null);
  const heading = useRef(null);
  const routeList = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const route = routes.find(({ name }) => name === routeId);
  const searchName = normalize(query);
  useEffect(() => {
    if (step !== 0 || leader || !routeId || !date || searchName.length < 5 || !searchName.includes(" ")) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      setLooking(true);
      setLookupError("");
      try {
        const response = await fetch("/api/tracking", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: request.signal,
          body: JSON.stringify({ action: "lookup", tour: routeId, date, name: searchName }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!request.signal.aborted) setMatches(result.matches);
      } catch (error) {
        if (!request.signal.aborted) setLookupError(error.message || "Chưa tra cứu được. Hãy thử lại.");
      } finally {
        if (!request.signal.aborted) setLooking(false);
      }
    }, 250);
    return () => { clearTimeout(timer); request.abort(); };
  }, [date, leader, routeId, searchName, step]);

  function clearLookup() {
    setMatches(null);
    setLooking(false);
    setLookupError("");
  }

  function chooseProfile(mode = null) {
    submission.current = null;
    setSubmitError("");
    setProfileMode(mode);
    setChosenSlot(null);
    setEditPhone("");
    setEdit(null);
    setRepresentative(leader.singleGuest);
  }

  async function trackingRequest(action, fields = {}) {
    const response = await fetch("/api/tracking", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, token: leader.token, ...fields }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  async function openSlots() {
    chooseProfile();
    setSlots(null);
    setStep(1);
    setSending(true);
    try {
      const result = await trackingRequest("slots");
      setSlots(result.slots);
    } catch (error) {
      setSubmitError(error.message || "Chưa tải được danh sách khách.");
    } finally {
      setSending(false);
    }
  }

  async function verifySlot(event) {
    event.preventDefault();
    if (sending || chosenSlot === null) return;
    setSending(true);
    setSubmitError("");
    try {
      const result = await trackingRequest("verify-slot", { slot: chosenSlot, phone: editPhone });
      setEdit(result);
      setProfileMode("edit");
    } catch (error) {
      setSubmitError(error.message || "Chưa xác minh được số điện thoại.");
    } finally {
      setSending(false);
    }
  }

  async function submitProfile(event) {
    event.preventDefault();
    if (sending || !leader || edit?.readOnly) return;
    const fields = new FormData(event.currentTarget);
    const accepted = fields.get("accepted") === "on";
    fields.delete("accepted");
    submission.current ??= crypto.randomUUID();
    setSending(true);
    setSubmitError("");
    try {
      const result = await trackingRequest(edit ? "save-edit" : "submit", {
        submission: submission.current, profile: Object.fromEntries(fields), accepted, representative,
        ...(edit && { slot: chosenSlot, phone: editPhone, version: edit.version }),
      });
      setEdit(null);
      setEditPhone("");
      setConfirmedSlot(result.slot);
      submission.current = null;
      setStep(2);
    } catch (error) {
      setSubmitError(error.message || "Chưa lưu được thông tin.");
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  function measureRoutes() {
    const list = routeList.current;
    if (list) setEdges({ start: list.scrollLeft < 2, end: list.scrollLeft + list.clientWidth >= list.scrollWidth - 2 });
  }

  useEffect(() => {
    const list = routeList.current;
    if (!list) return;
    const resize = new ResizeObserver(measureRoutes);
    resize.observe(list);
    return () => resize.disconnect();
  }, [step]);

  function scrollRoutes(direction) {
    const list = routeList.current;
    const card = list?.firstElementChild;
    if (!card) return;
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    list.scrollBy({ left: direction * (card.offsetWidth + gap),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function selectRoute(id) {
    setRouteId(id);
    setDate("");
    setQuery("");
    setLeader(null);
    setRepresentative(false);
    clearLookup();
  }

  function reset() {
    selectRoute("");
    setConfirmedSlot(null);
    submission.current = null;
    setSubmitError("");
    setStep(0);
  }

  return <div className="tracking" style={{ "--tracking-landscape": "url(" + mountains.src + ")" }}>
    <header className="tracking-header">
      <a href={site} className="tracking-logo" aria-label="Trang chủ Nexa"><img src={logo.src} width="90" height="40" alt="NEXA" /></a>
      <nav aria-label="Menu chính">
        <a href={site + "/cung-duong"}>Cung đường</a>
        <a href={site + "/lich-trinh"}>Lịch trình</a>
        <a href={site + "/lien-he"}>Liên hệ</a>
      </nav>
      <span aria-current="page" className="tracking-current">Tracking</span>
    </header>

    <main className="tracking-main">
      <section className="tracking-intro" aria-labelledby="tracking-title">
        <p className="tracking-kicker">NEXA <span aria-hidden="true">/</span> THÔNG TIN CHUYẾN ĐI</p>
        <h1 id="tracking-title">Hẹn gặp bạn<br /> <em>trên cung đường.</em></h1>
        <p className="tracking-lead">Tìm chuyến đã đặt và gửi thông tin tham gia cho đội ngũ Nexa.</p>
      </section>

      <section className="tracking-panel" aria-labelledby="tracking-step-heading">
        <ol className="tracking-steps" aria-label="Các bước">
          {steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}>
            <span aria-hidden="true">{index < step ? "✓" : index + 1}</span>{label}
          </li>)}
        </ol>
        <div className="tracking-panel-body">
          <h2 ref={heading} tabIndex={-1} id="tracking-step-heading">{["Tìm chuyến của bạn", "Thông tin tham gia", "Đã nhận thông tin"][step]}</h2>

          {step === 0 && <form className="tracking-form" onSubmit={(event) => { event.preventDefault(); if (leader) void openSlots(); }}>
            <fieldset className="tracking-routes">
              <legend>Chọn cung đường</legend>
              {routes.length > 0 && <>
                <div className="tracking-carousel-actions">
                  <button type="button" aria-label="Xem cung trước" disabled={edges.start} onClick={() => scrollRoutes(-1)}>‹</button>
                  <button type="button" aria-label="Xem cung tiếp theo" disabled={edges.end} onClick={() => scrollRoutes(1)}>›</button>
                </div>
                <div className="tracking-route-grid" ref={routeList} onScroll={measureRoutes}>
                  {routes.map(({ name, photo }) => {
                    const fallback = routePhotos.get(normalize(name).replaceAll(" ", "")) ?? mountains;
                    return <label key={name} className="tracking-route">
                      <input type="radio" name="route" checked={routeId === name} onChange={() => selectRoute(name)} />
                      <img src={photo || fallback.src} alt="" />
                      <span>{name}</span>
                    </label>;
                  })}
                </div>
              </>}
            </fieldset>
            {!routes.length && <p className="tracking-helper" role="status">
              {catalogFailed ? "Chưa tải được danh sách cung. Hãy tải lại trang." : "Hiện chưa có cung đường."}
            </p>}
            <label>Ngày khởi hành
              <select required value={date} disabled={!route?.dates.length} onChange={(event) => {
                setDate(event.target.value); setQuery(""); setLeader(null); clearLookup();
              }}>
                <option value="">{!route ? "Chọn cung đường trước" : route.dates.length ? "Chọn ngày khởi hành" : "Cung này chưa có lịch khởi hành"}</option>
                {route?.dates.map((day) => <option key={day} value={day}>{dateLabel(day)}</option>)}
              </select>
            </label>
            <div className="tracking-lookup">
              <label>Tên người đại diện
                <input value={query} disabled={!date} placeholder="Nhập ít nhất hai từ trong tên" autoComplete="off" maxLength={120}
                  onChange={(event) => { setQuery(event.target.value); setLeader(null); clearLookup(); }} />
              </label>
              {looking && <p className="tracking-helper" role="status">Đang tìm chuyến…</p>}
              {lookupError && <p className="tracking-helper" role="alert">{lookupError}</p>}
              {matches && (matches.length > 0 ? <ul className="tracking-matches" aria-label="Người đại diện phù hợp">
                {matches.map((candidate) => <li key={candidate.token}><button type="button" onClick={() => {
                  setLeader(candidate); setRepresentative(candidate.singleGuest); setQuery(candidate.name); clearLookup();
                }}><strong>{candidate.name}</strong><span>{candidate.phone}</span></button></li>)}
              </ul> : <p className="tracking-helper" role="status">Không tìm thấy người đại diện. Kiểm tra lại tên, cung đường và ngày khởi hành.</p>)}
              {leader && <p className="tracking-selected" role="status">Đã chọn {leader.name} · {leader.phone}</p>}
            </div>
            <button className="tracking-primary" disabled={!leader}>Tiếp tục <span aria-hidden="true">→</span></button>
          </form>}

          {step === 1 && !profileMode && <form className="tracking-form" onSubmit={verifySlot}>
            <p className="tracking-summary"><strong>{route.name}</strong> · {dateLabel(date)} <span>Người đại diện {leader.name}</span></p>
            {slots === null && sending && <p role="status">Đang tải danh sách khách…</p>}
            {slots?.length > 0 && <fieldset><legend>Chọn khách để mở hồ sơ</legend>
              <div className="tracking-slots">{slots.map(({ slot, name }) => <label className="tracking-check tracking-slot" key={slot}>
                <input type="checkbox" checked={chosenSlot === slot} disabled={sending} onChange={(event) => {
                  setChosenSlot(event.target.checked ? slot : null);
                  setEditPhone("");
                  setSubmitError("");
                }} />
                <span><strong>{name}</strong><small>Khách {slot}{slot === 1 ? " · Người đại diện" : ""}</small></span>
              </label>)}</div>
            </fieldset>}
            {slots?.length === 0 && <p>Chưa có khách nào điền thông tin.</p>}
            {chosenSlot !== null && <label>Số điện thoại đã lưu<input type="tel" autoComplete="tel" maxLength={24}
              required value={editPhone} disabled={sending} onChange={(event) => setEditPhone(event.target.value)} /></label>}
            {submitError && <p className="tracking-helper" role="alert">{submitError}</p>}
            {chosenSlot !== null && <button className="tracking-primary" disabled={sending}>{sending ? "Đang kiểm tra…" : "Mở hồ sơ"}</button>}
            <div className="tracking-actions">
              <button type="button" className="tracking-secondary" disabled={sending} onClick={() => setStep(0)}>Quay lại</button>
              {slots === null && !sending
                ? <button type="button" className="tracking-secondary" onClick={openSlots}>Thử tải lại</button>
                : null}
              <button type="button" className={slots?.length ? "tracking-secondary" : "tracking-primary"}
                disabled={sending} onClick={() => chooseProfile("new")}>Điền thông tin mới</button>
            </div>
          </form>}

          {step === 1 && profileMode && <form className="tracking-form tracking-profile" onSubmit={submitProfile}>
            <p className="tracking-summary"><strong>{route.name}</strong> · {dateLabel(date)} <span>Người đại diện {leader.name}</span></p>
            {edit ? <p className="tracking-helper">{edit.readOnly
              ? "Hồ sơ đã được xác nhận và chỉ có thể xem lại."
              : `Bổ sung thông tin cho Khách ${chosenSlot}.`}</p> : leader.singleGuest
              ? <p className="tracking-helper">Đơn này có một khách. Form sẽ lưu vào hồ sơ người đại diện (Khách 1).</p>
              : <label className="tracking-check"><input type="checkbox" checked={representative} disabled={sending}
                  onChange={(event) => {
                    setRepresentative(event.target.checked); setSubmitError(""); submission.current = null;
                  }} /> Tôi là người đại diện</label>}
            <div className="tracking-form" key={edit ? chosenSlot : representative ? "representative" : "guest"}>
              <fieldset disabled={edit?.readOnly}><legend>Hồ sơ khách</legend>
                {!edit && representative && <>
                  <div className="tracking-fields">
                    <label>Họ và tên<input value={leader.name} readOnly /></label>
                    <label>Số điện thoại<input value={leader.phone} readOnly /></label>
                  </div>
                  <p className="tracking-helper">Thông tin đã có trong đơn hoặc hồ sơ Khách hàng được dùng khi bạn để trống trường tương ứng.</p>
                </>}
                <Fields fields={!edit && representative ? personal.slice(2) : personal} values={edit?.profile}
                  lockPhone={Boolean(edit)} requiredByDefault={Boolean(edit) || !representative} />
                {!edit && !representative && <p className="tracking-helper">Nếu bạn đã đi cùng Nexa, dùng đúng họ tên và SĐT đã đăng ký để dùng lại thông tin hồ sơ khi lưu.</p>}
              </fieldset>
              <fieldset disabled={edit?.readOnly}><legend>Thông tin chuyến đi</legend><Fields fields={tripFields} values={edit?.profile} /></fieldset>
              <fieldset disabled={edit?.readOnly}><legend>Liên hệ khẩn cấp</legend><Fields fields={emergency} values={edit?.profile} requiredByDefault={!edit && !representative} /></fieldset>
            </div>
            {!edit?.readOnly && <label className="tracking-check"><input type="checkbox" name="accepted" required /> Tôi đồng ý gửi thông tin cho Nexa để chuẩn bị chuyến đi.</label>}
            {submitError && <p className="tracking-helper" role="alert">{submitError}</p>}
            <div className="tracking-actions">
              <button type="button" className="tracking-secondary" disabled={sending} onClick={() => chooseProfile()}>Quay lại</button>
              {!edit?.readOnly && <button className="tracking-primary" disabled={sending}>{sending ? "Đang lưu…" : "Xác nhận"} <span aria-hidden="true">→</span></button>}
            </div>
          </form>}

          {step === 2 && <div className="tracking-complete">
            <p>Thông tin đã được lưu vào suất <strong>Khách {confirmedSlot}</strong> của chuyến đi.</p>
            <div className="tracking-actions">
              <button type="button" className="tracking-secondary" onClick={reset}>Tìm chuyến khác</button>
              <button type="button" className="tracking-primary" onClick={openSlots}>Về danh sách khách</button>
            </div>
          </div>}
        </div>
      </section>
    </main>
    <footer className="tracking-footer"><span>© Next Adventure</span><a href="https://zalo.me/0983477598">Hỗ trợ qua Zalo ↗</a></footer>
  </div>;
}
