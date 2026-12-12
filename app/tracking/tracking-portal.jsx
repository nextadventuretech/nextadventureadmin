"use client";

import { useEffect, useRef, useState } from "react";
import DocumentReview from "./document-review";
import travelDocuments from "../../public/travel-documents";
import mountains from "./assets/mountains.webp";
import logo from "./assets/nexa-logo.webp";
import langbiang from "./assets/langbiang.webp";
import lomburr from "./assets/lomburr.webp";
import bugiamap from "./assets/bugiamap.webp";

const routePhotos = new Map([["langbiang", langbiang], ["lomburr", lomburr], ["bugiamap", bugiamap]]);
const steps = ["Tìm chuyến", "Điền thông tin", "Hoàn tất"];
const personal = [
  ["phone", "Số điện thoại", "tel", true, "tel"],
  ["name", "Họ và tên", "text", true, "name"],
  ["dob", "Ngày sinh", "text", true, "bday"],
  ["gender", "Giới tính", "text", true],
  ["identity", "CCCD / Hộ chiếu", "text", true],
  ["email", "Email", "email", false, "email"],
  ["address", "Địa chỉ", "text", true],
  ["medal", "Tên in trên huy chương", "text", true],
];
const tripFields = [
  ["pickup", "Điểm đón", "text"], ["dropoff", "Điểm trả", "text"],
  ["height", "Chiều cao (cm)", "number"], ["weight", "Cân nặng (kg)", "number"],
  ["diet", "Chế độ ăn", "text"],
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

function Fields({ fields, requiredByDefault = true, values, lockPhone = false, phoneEvents, phoneSuggestion }) {
  return <div className="tracking-fields">{fields.map(([key, label, type, required, autoComplete]) =>
    <div key={key} className={type === "textarea" ? "tracking-wide" : key === "phone" ? "tracking-profile-phone" : undefined}>
      <label>{label}{requiredByDefault && required && " *"}
      {type === "textarea" ? <textarea name={key} rows={3} maxLength={500} defaultValue={values?.[key]} />
        : <input name={key} type={type} required={requiredByDefault && required} autoComplete={autoComplete}
          defaultValue={key === "dob" ? travelDocuments.formatBirthDate(values?.[key]) : values?.[key]}
          placeholder={key === "dob" ? "DD/MM/YYYY" : undefined}
          readOnly={lockPhone && key === "phone"} {...(key === "phone" ? phoneEvents : {})}
          min={type === "number" ? 1 : undefined} step={type === "number" ? "any" : undefined}
          maxLength={key === "dob" ? 10 : type === "tel" ? 24 : 120} />}
      </label>
      {key === "phone" && phoneSuggestion}
    </div>
  )}</div>;
}

const dateLabel = (value) => value.split("-").reverse().join("/");

export default function TrackingPortal({ routes, catalogFailed = false }) {
  const [step, setStep] = useState(0);
  const [routeId, setRouteId] = useState("");
  const [date, setDate] = useState("");
  const [query, setQuery] = useState("");
  const [leader, setLeader] = useState(null);
  const [review, setReview] = useState(null);
  const [reviewRevision, setReviewRevision] = useState(0);
  const profileForm = useRef(null);
  const prefilled = useRef(null);
  const requestedPhone = useRef("");
  const phoneTimer = useRef(null);
  const [phoneMatch, setPhoneMatch] = useState(null);
  const [prefillMessage, setPrefillMessage] = useState("");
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
  const panelBody = useRef(null);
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
    clearTimeout(phoneTimer.current);
    prefilled.current = null;
    requestedPhone.current = "";
    setPhoneMatch(null);
    setPrefillMessage("");
    submission.current = null;
    setSubmitError("");
    setProfileMode(mode);
    setChosenSlot(null);
    setEditPhone("");
    setEdit(null);
    setReview(null);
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

  function prefillPhone(value) {
    return value.replace(/\D/g, "").replace(/^(?:00)?84(?=\d{9}$)/, "0");
  }

  function clearPrefill(event) {
    const phone = prefillPhone(event.target.value);
    if (phone === requestedPhone.current) return;
    requestedPhone.current = "";
    setPhoneMatch(null);
    setPrefillMessage("");
    if (!prefilled.current) return;
    for (const [name, value] of Object.entries(prefilled.current)) {
      const field = profileForm.current?.elements.namedItem(name);
      if (field?.value === value) field.value = "";
    }
    prefilled.current = null;
  }

  function changePrefillPhone(event) {
    clearTimeout(phoneTimer.current);
    clearPrefill(event);
    const value = event.target.value;
    if (prefillPhone(value).length >= 10) {
      phoneTimer.current = setTimeout(() => findCustomer(value), 330);
    }
  }

  async function findCustomer(value) {
    const form = profileForm.current;
    const phone = prefillPhone(value);
    if (!/^\d{8,15}$/.test(phone) || phone === requestedPhone.current) return;
    requestedPhone.current = phone;
    setPrefillMessage("Đang tìm hồ sơ theo số điện thoại…");
    try {
      const { match } = await trackingRequest("customer-prefill", { phone, matchOnly: true });
      if (!form?.isConnected || requestedPhone.current !== phone) return;
      setPhoneMatch(match);
      setPrefillMessage("");
    } catch (error) {
      if (form?.isConnected && requestedPhone.current === phone) {
        requestedPhone.current = "";
        setPrefillMessage(error.message || "Chưa tải được hồ sơ. Bạn vẫn có thể điền thông tin.");
      }
    }
  }

  async function selectPhoneMatch() {
    const form = profileForm.current;
    const phone = phoneMatch?.phone;
    if (!phone || requestedPhone.current !== phone) return;
    setPhoneMatch(null);
    try {
      const { profile } = await trackingRequest("customer-prefill", { phone, selection: phoneMatch.selection });
      if (!form?.isConnected || requestedPhone.current !== phone || !profile) return;
      const applied = {};
      for (const name of ["name", "dob", "gender", "identity", "email", "address"]) {
        const field = form.elements.namedItem(name);
        if (!field.value && profile[name]) {
          field.value = name === "dob" ? travelDocuments.formatBirthDate(profile[name]) : profile[name];
          applied[name] = field.value;
        }
      }
      prefilled.current = applied;
      invalidateReview();
      setPrefillMessage("Đã điền thông tin từ hồ sơ khách. Bạn có thể chỉnh sửa trước khi xác nhận.");
    } catch (error) {
      if (form?.isConnected && requestedPhone.current === phone) {
        setPrefillMessage(error.message || "Chưa tải được hồ sơ. Bạn vẫn có thể điền thông tin.");
      }
    }
  }

  function invalidateReview() {
    if (!review) return;
    setReview(null);
    setReviewRevision((revision) => revision + 1);
    setSubmitError("");
  }

  async function previewProfile() {
    if (review) return review.documents;
    if (sending || !leader || !profileForm.current?.reportValidity()) return null;
    const fields = new FormData(profileForm.current);
    const documentsOnly = edit?.readOnly === true;
    if (!documentsOnly) {
      const dob = travelDocuments.parseBirthDate(String(fields.get("dob") ?? ""));
      if (!dob) {
        setSubmitError("Nhập ngày sinh hợp lệ theo định dạng DD/MM/YYYY.");
        profileForm.current.elements.namedItem("dob").focus();
        return null;
      }
      fields.set("dob", dob);
    }
    submission.current ??= crypto.randomUUID();
    setSending(true);
    setSubmitError("");
    try {
      const request = {
        submission: submission.current, profile: documentsOnly ? edit.profile : Object.fromEntries(fields), documentsOnly,
        ...(edit && { slot: chosenSlot, phone: editPhone, version: edit.version }),
      };
      const result = await trackingRequest("preview-documents", request);
      setReview({ ...result, request });
      return result.documents;
    } catch (error) {
      setSubmitError(error.message || "Chưa tạo được văn bản.");
    } finally {
      setSending(false);
    }
  }

  async function signDocuments(consent) {
    if (sending || !review) return;
    setSending(true);
    setSubmitError("");
    try {
      const result = await trackingRequest("sign-documents", { ...review.request, proof: review.proof, ...consent });
      setReview(null);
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
    if (panelBody.current) panelBody.current.scrollTop = 0;
    if (step > 0) heading.current?.focus({ preventScroll: true });
  }, [step, profileMode]);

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
    setReview(null);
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
    <main className="tracking-main">
      <div className="tracking-intro">
        <img className="tracking-logo" src={logo.src} width="90" height="40" alt="NEXA" />
        <h1 id="tracking-title">Hẹn gặp bạn<br /> <em>trên cung đường.</em></h1>
        <p className="tracking-lead">Tìm chuyến đã đặt và gửi thông tin tham gia cho đội ngũ Nexa.</p>
      </div>

      <section className="tracking-panel" aria-labelledby="tracking-step-heading">
        <ol className="tracking-steps" aria-label="Các bước">
          {steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}>
            <span aria-hidden="true">{index < step ? "✓" : index + 1}</span>{label}
          </li>)}
        </ol>
        <div className="tracking-panel-body" ref={panelBody}>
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
                  setLeader(candidate); setQuery(candidate.name); clearLookup();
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
              {!leader.singleGuest && <button type="button" className={slots?.length ? "tracking-secondary" : "tracking-primary"}
                disabled={sending || slots === null} onClick={() => chooseProfile("new")}>Điền thông tin mới</button>}
            </div>
          </form>}

          {step === 1 && profileMode && <form ref={profileForm} className="tracking-form tracking-profile" onSubmit={(event) => event.preventDefault()}>
            <p className="tracking-summary"><strong>{route.name}</strong> · {dateLabel(date)} <span>Người đại diện {leader.name}</span></p>
            {edit && <p className="tracking-helper">{edit.readOnly
              ? edit.documents ? "Hồ sơ đã được xác nhận và chỉ có thể xem lại."
                : "Hồ sơ đã xác nhận. Bạn có thể xem và ký văn bản ở cuối form."
              : `Bổ sung thông tin cho Khách ${chosenSlot}.`}</p>}
            {!edit && slots?.some(({ slot }) => slot === 1) && <button type="button" className="tracking-secondary"
              disabled={sending} onClick={() => { chooseProfile(); setChosenSlot(1); }}>Tôi là người đại diện</button>}
            <div className="tracking-form" onChange={invalidateReview}>
              <fieldset disabled={sending || edit?.readOnly}><legend>Hồ sơ khách</legend>
                <Fields fields={personal} values={edit?.profile} lockPhone={Boolean(edit)}
                  phoneEvents={edit ? undefined : { onChange: changePrefillPhone, onBlur: (event) => {
                    clearTimeout(phoneTimer.current);
                    void findCustomer(event.target.value);
                  } }}
                  phoneSuggestion={!edit && phoneMatch && <ul className="tracking-matches tracking-phone-suggestions" aria-label="Hồ sơ khớp số điện thoại">
                    <li><button type="button" onClick={selectPhoneMatch}><strong>{phoneMatch.name}</strong><span>{phoneMatch.phone}</span></button></li>
                  </ul>} />
                {prefillMessage && <p className="tracking-helper" role="status">{prefillMessage}</p>}
              </fieldset>
              <fieldset disabled={sending || edit?.readOnly}><legend>Thông tin chuyến đi</legend><Fields fields={tripFields} values={edit?.profile} /></fieldset>
              <fieldset disabled={sending || edit?.readOnly}><legend>Liên hệ khẩn cấp</legend><Fields fields={emergency} values={edit?.profile} requiredByDefault={!edit} /></fieldset>
            </div>
            <DocumentReview key={reviewRevision} documents={edit?.documents} guestName={edit?.profile.name}
              sending={sending} error={submitError} onPreview={previewProfile} onSign={signDocuments}
              onBack={() => chooseProfile()} />
          </form>}

          {step === 2 && <div className="tracking-complete">
            <p>Thông tin và hai văn bản đã ký đã được lưu vào suất <strong>Khách {confirmedSlot}</strong> của chuyến đi.</p>
            <div className="tracking-actions">
              <button type="button" className="tracking-secondary" onClick={reset}>Tìm chuyến khác</button>
              <button type="button" className="tracking-primary" onClick={openSlots}>Về danh sách khách</button>
            </div>
          </div>}
        </div>
      </section>
    </main>
  </div>;
}
