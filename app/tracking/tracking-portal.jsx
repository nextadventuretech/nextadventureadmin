"use client";

import { useEffect, useRef, useState } from "react";
import trackingFormConfig from "../../public/tracking-form-config";
import DocumentReview from "./document-review";
import travelDocuments from "../../public/travel-documents";
import mountains from "./assets/mountains.webp";
import logo from "./assets/nexa-logo.webp";
import langbiang from "./assets/langbiang.webp";
import lomburr from "./assets/lomburr.webp";
import bugiamap from "./assets/bugiamap.webp";

const routePhotos = new Map([["langbiang", langbiang], ["lomburr", lomburr], ["bugiamap", bugiamap]]);
const steps = ["Tìm chuyến", "Điền thông tin", "Hoàn tất"];
const { personalFields: personal, emergencyFields: emergency, tripInformationFields, healthFields } = trackingFormConfig;

function normalize(value) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d").trim();
}

function genderOption(value) {
  const normalized = normalize(value ?? "");
  if (normalized === "nam") return "Nam";
  if (normalized === "nu") return "Nữ";
  return "";
}

function TripChoice({ name, label, config, value = "", required }) {
  const options = config.format === "dropdown" && value && !config.options.includes(value)
    ? [...config.options, value] : config.options;
  const existingIndex = options.indexOf(value);
  const [choice, setChoice] = useState(existingIndex >= 0 ? String(existingIndex) : value ? "other" : "");
  return <>
    <select aria-label={label} value={choice} onChange={(event) => setChoice(event.target.value)} required={required}>
      <option value="">Chọn {label.toLocaleLowerCase("vi")}</option>
      {options.map((option, index) => <option key={option} value={String(index)}>{option}</option>)}
      {config.format === "other" && <option value="other">Khác</option>}
    </select>
    {choice === "other"
      ? <input name={name} aria-label={label + " khác"} placeholder="Nhập nội dung khác"
          maxLength={trackingFormConfig.maxOptionLength} required defaultValue={existingIndex < 0 ? value : ""} />
      : <input type="hidden" name={name} value={choice === "" ? "" : options[Number(choice)]} />}
  </>;
}

function TripMultiChoice({ name, label, config, value = "", required }) {
  const saved = value.split("\n").filter(Boolean);
  const options = [...new Set([...config.options, ...saved])];
  const [selected, setSelected] = useState(saved);
  const [hasOther, setHasOther] = useState(false);
  const [other, setOther] = useState("");
  const selectedCount = selected.length + Number(hasOther && Boolean(other.trim()));
  return <fieldset className={["healthHistory", "diet"].includes(name) ? "tracking-multi-choice tracking-wide" : "tracking-multi-choice"}>
    <legend>{label}{required && " *"}</legend>
    <details className="tracking-multi-dropdown" onInvalidCapture={(event) => {
      event.currentTarget.open = true;
    }}>
      <summary>{selectedCount
        ? `Đã chọn ${selectedCount} mục`
        : "Chọn một hoặc nhiều mục"}</summary>
      <div className="tracking-multi-options">
        {name === "diet" && <small>Nếu ăn chay và cần lưu ý thêm, ví dụ không ăn trứng, chọn Khác để ghi rõ.</small>}
        {options.map((option, index) => <label key={option}>
          <input type="checkbox" required={required && index === 0 && !selected.length && !hasOther} checked={selected.includes(option)} onChange={(event) => {
            setSelected(event.target.checked ? [...selected, option] : selected.filter((item) => item !== option));
          }} />
          <span>{option}</span>
        </label>)}
        {config.format === "other" && <label>
          <input type="checkbox" checked={hasOther} onChange={(event) => setHasOther(event.target.checked)} />
          <span>Khác</span>
        </label>}
        {hasOther && <input aria-label={label + " khác"} placeholder="Nhập nội dung khác"
          maxLength={trackingFormConfig.maxOptionLength} value={other} onChange={(event) => setOther(event.target.value)} required />}
      </div>
    </details>
    <input type="hidden" name={name} value={[...new Set([...selected, ...(hasOther && other.trim() ? [other.trim()] : [])])].join("\n")} />
  </fieldset>;
}

function Fields({ fields, requiredByDefault = true, values, lockPhone = false, phoneEvents, phoneSuggestion, fieldOptions = {} }) {
  return <div className="tracking-fields">{fields.filter(([key]) => fieldOptions[key]?.visible !== false).map(([key, label, type, required, autoComplete]) =>
    fieldOptions[key]?.multiple ? <TripMultiChoice key={key} name={key} label={label} config={fieldOptions[key]} value={values?.[key]} required={requiredByDefault && required} />
    : <div key={key} className={type === "textarea" ? "tracking-wide" : key === "phone" ? "tracking-profile-phone" : undefined}>
      <label>{label}{requiredByDefault && required && " *"}
      {key === "gender" ? <select name={key} required={requiredByDefault && required} defaultValue={genderOption(values?.[key])}>
        <option value="">Chọn giới tính</option>
        <option value="Nam">Nam</option>
        <option value="Nữ">Nữ</option>
      </select> : fieldOptions[key]?.options?.length ? <TripChoice name={key} label={label} config={fieldOptions[key]}
        value={values?.[key]} required={requiredByDefault && required} /> : type === "textarea" || (type === "text" && values?.[key]?.includes("\n")) ? <textarea name={key} rows={3} maxLength={type === "textarea" ? 500 : trackingFormConfig.maxMultiLength} defaultValue={values?.[key]} />
        : <input name={key} type={type} required={requiredByDefault && required} autoComplete={autoComplete}
          defaultValue={key === "dob" ? travelDocuments.parseBirthDate(values?.[key]) ?? "" : values?.[key]}
          readOnly={lockPhone && key === "phone"} {...(key === "phone" ? phoneEvents : {})}
          min={type === "number" ? 1 : undefined} step={type === "number" ? "any" : undefined}
          pattern={key === "medal" ? String.raw`\s*\S+(?:\s+\S+)?\s*` : undefined}
          title={key === "medal" ? "Tối đa 2 từ" : undefined}
          maxLength={type === "date" ? undefined : type === "tel" ? 24 : 120} />}
      </label>
      {key === "phone" && phoneSuggestion}
    </div>
  )}</div>;
}

const dateLabel = (value) => value.split("-").reverse().join("/");

export default function TrackingPortal({ routes, catalogFailed = false }) {
  const [birthInput, setBirthInput] = useState("");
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
  const isChild = trackingFormConfig.isUnder16(travelDocuments.parseBirthDate(birthInput) ?? "", date);
  const personalFields = [...personal, ...emergency].map(([key, label, type, required, autocomplete]) =>
    [key, label, type, required && (!isChild || !["email", "identity", "emergency", "emergencyPhone"].includes(key)), autocomplete]);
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
    setBirthInput("");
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
    if (!response.ok) throw Object.assign(new Error(result.error), { code: result.code });
    return result;
  }

  async function openSlots({ addMember = false, checkCapacity = false } = {}) {
    chooseProfile();
    if (!addMember) setSlots(null);
    setStep(1);
    setSending(true);
    try {
      const result = await trackingRequest("slots");
      setSlots(result.slots);
      if (addMember && result.canAdd) chooseProfile("new");
      if ((addMember || checkCapacity) && !result.canAdd) {
        setSubmitError(trackingFormConfig.noOpenSlotMessage);
      }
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
      setBirthInput(travelDocuments.parseBirthDate(result.profile?.dob) ?? "");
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
      if (field?.value !== value) continue;
      field.value = "";
      if (name === "dob") setBirthInput("");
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
      for (const name of ["name", "dob", "gender", "identity", "email"]) {
        const field = form.elements.namedItem(name);
        if (!field.value && profile[name]) {
          field.value = name === "dob" ? travelDocuments.parseBirthDate(profile[name]) ?? ""
            : name === "gender" ? genderOption(profile[name]) : profile[name];
          if (name === "dob") setBirthInput(field.value);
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

  async function prepareReview() {
    if (review) return review;
    if (sending || !leader || !profileForm.current?.reportValidity()) return null;
    const fields = new FormData(profileForm.current);
    const documentsOnly = edit?.readOnly === true;
    if (!documentsOnly) {
      const dob = travelDocuments.parseBirthDate(String(fields.get("dob") ?? ""));
      if (!dob) {
        setSubmitError("Chọn ngày sinh hợp lệ.");
        profileForm.current.elements.namedItem("dob").focus();
        return null;
      }
      fields.set("dob", dob);
      if (edit?.profile.address) fields.set("address", edit.profile.address);
      if (edit?.profile.dietNotes) fields.set("dietNotes", edit.profile.dietNotes);
      for (const key of ["pickup", "dropoff"]) {
        if (!fields.has(key) && edit?.profile[key]) fields.set(key, edit.profile[key]);
      }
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
      const prepared = { ...result, request };
      setReview(prepared);
      return prepared;
    } catch (error) {
      if (error.code === "slot-full") {
        await openSlots({ checkCapacity: true });
        return null;
      }
      setSubmitError(error.message || "Chưa tạo được văn bản.");
    } finally {
      setSending(false);
    }
  }

  async function signDocuments(consent) {
    if (sending) return;
    const prepared = await prepareReview();
    if (!prepared) return;
    setSending(true);
    setSubmitError("");
    try {
      const result = await trackingRequest("sign-documents", { ...prepared.request, proof: prepared.proof, ...consent });
      setReview(null);
      setEdit(null);
      setEditPhone("");
      setConfirmedSlot(result.slot);
      submission.current = null;
      setStep(2);
    } catch (error) {
      if (error.code === "slot-full") {
        await openSlots({ checkCapacity: true });
        return;
      }
      if (error.code === "document-date-changed") invalidateReview();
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
        <p className="tracking-lead">Tìm chuyến đã đặt và gửi thông tin tham gia<br />cho đội ngũ NEXA.</p>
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
                  <button type="button" aria-label="Xem cung trước" disabled={edges.start} onClick={() => scrollRoutes(-1)} />
                  <button type="button" aria-label="Xem cung tiếp theo" disabled={edges.end} onClick={() => scrollRoutes(1)} />
                </div>
                <div className="tracking-route-grid" ref={routeList} onScroll={measureRoutes}>
                  {routes.map(({ name, photo, color }) => {
                    const fallback = routePhotos.get(normalize(name).replaceAll(" ", "")) ?? mountains;
                    return <label key={name} className="tracking-route">
                      <input type="radio" name="route" checked={routeId === name} onChange={() => selectRoute(name)} />
                      <img src={photo || fallback.src} alt="" />
                      <span>{color && <i className="tracking-tour-color" style={{ "--tour-color": color }} aria-hidden="true" />}{name}</span>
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
                ? <button type="button" className="tracking-secondary" onClick={() => openSlots()}>Thử tải lại</button>
                : null}
              <button type="button" className={slots?.length ? "tracking-secondary" : "tracking-primary"}
                disabled={sending || slots === null} onClick={() => openSlots({ addMember: true })}>Thêm thành viên</button>
            </div>
          </form>}

          {step === 1 && profileMode && <form ref={profileForm} className="tracking-form tracking-profile" onSubmit={(event) => event.preventDefault()}>
            <p className="tracking-summary"><strong>{route.name}</strong> · {dateLabel(date)} <span>Người đại diện {leader.name}</span></p>
            {edit && <p className="tracking-helper">{edit.readOnly
              ? edit.documents ? "Hồ sơ đã được xác nhận và chỉ có thể xem lại."
                : "Hồ sơ đã xác nhận. Bạn có thể xem và ký văn bản ở cuối form."
              : `Bổ sung thông tin cho Khách ${chosenSlot}.`}</p>}
            <div className="tracking-form" onChange={(event) => {
              if (event.target.name === "dob") setBirthInput(event.target.value);
              invalidateReview();
            }}>
              <fieldset disabled={sending || edit?.readOnly}><legend>Thông tin cá nhân</legend>
                <Fields fields={personalFields} values={edit?.profile} lockPhone={Boolean(edit)}
                  phoneEvents={edit ? undefined : { onChange: changePrefillPhone, onBlur: (event) => {
                    clearTimeout(phoneTimer.current);
                    void findCustomer(event.target.value);
                  } }}
                  phoneSuggestion={!edit && phoneMatch && <ul className="tracking-matches tracking-phone-suggestions" aria-label="Hồ sơ khớp số điện thoại">
                    <li><button type="button" onClick={selectPhoneMatch}><strong>{phoneMatch.name}</strong><span>{phoneMatch.phone}</span></button></li>
                  </ul>} />
                {prefillMessage && <p className="tracking-helper" role="status">{prefillMessage}</p>}
              </fieldset>
              <fieldset className="tracking-trip-information" disabled={sending || edit?.readOnly}><legend>Thông tin chuyến đi</legend><Fields fields={tripInformationFields} values={edit?.profile} fieldOptions={route.trackingOptions} /></fieldset>
              <fieldset disabled={sending || edit?.readOnly}><legend>Thông tin sức khỏe</legend><Fields fields={healthFields} values={edit?.profile} fieldOptions={route.trackingOptions} /></fieldset>
            </div>
            <DocumentReview key={reviewRevision} documents={edit?.documents} guestName={edit?.profile.name}
              sending={sending} error={submitError} onPreview={async () => (await prepareReview())?.documents} onSign={signDocuments}
              onBack={() => chooseProfile()} />
          </form>}

          {step === 2 && <div className="tracking-complete">
            <p>Thông tin và hai văn bản đã ký đã được lưu vào suất <strong>Khách {confirmedSlot}</strong> của chuyến đi.</p>
            <div className="tracking-actions">
              <button type="button" className="tracking-secondary" onClick={reset}>Tìm chuyến khác</button>
              <button type="button" className="tracking-primary" onClick={() => openSlots()}>Về danh sách khách</button>
            </div>
          </div>}
        </div>
      </section>
    </main>
  </div>;
}
