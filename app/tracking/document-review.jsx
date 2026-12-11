"use client";

import { useRef, useState } from "react";

const titles = { contract: "Hợp đồng dịch vụ du lịch", waiver: "Biên bản cam kết và xác nhận" };

function DocumentPaper({ title, source, signature, draftPath, guestName }) {
  const name = source.match(/^Họ và tên · (.+)$/m)?.[1] ?? guestName;
  const blocks = source.trim().split(/\n\s*\n/);
  const sections = [];
  let parties = ["Đại diện Nexa", "Khách hàng"];
  for (const block of blocks) {
    const [heading, ...lines] = block.split("\n");
    if (/^ĐẠI DIỆN (BÊN A|NEXA) · XÁC NHẬN/.test(heading)) {
      parties = heading.split(" · ");
      if (lines.length) sections.push(<p key={sections.length}>{lines.join("\n")}</p>);
    } else if (/^(ĐIỀU \d+\.|BÊN [AB] ·|THÔNG TIN KHÁCH HÀNG$)/.test(heading)) {
      sections.push(<section key={sections.length}><h4>{heading}</h4><p>{lines.join("\n")}</p></section>);
    } else if (/^(HỢP ĐỒNG DỊCH VỤ DU LỊCH NỘI ĐỊA|BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA)$/.test(heading)) {
      sections.push(<div className="tracking-paper-title" key={sections.length}><h4>{heading}</h4><p>{lines.join("\n")}</p></div>);
    } else {
      sections.push(<p className={sections.length === 0 ? "tracking-paper-letterhead" : heading.startsWith("CỘNG HÒA") ? "tracking-paper-motto" : undefined}
        key={sections.length}>{block}</p>);
    }
  }
  return <article className="tracking-document-paper" aria-label={title}>
    {sections}
    <footer className="tracking-paper-signatures">
      <div><strong>{parties[0]}</strong></div>
      <div className="tracking-paper-customer">
        <strong>{parties[1]}</strong>
        {signature ? <img src={signature} alt="Chữ ký khách hàng đã lưu" /> : draftPath &&
          <svg viewBox="0 0 1000 350" role="img" aria-label="Chữ ký vừa vẽ">
            <path d={draftPath} fill="none" stroke="#172618" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          </svg>}
        {name && <span>{name}</span>}
      </div>
    </footer>
  </article>;
}

export default function DocumentReview({ documents, guestName, sending, error, onPreview, onSign, onBack }) {
  const readOnly = Boolean(documents);
  const [active, setActive] = useState(null);
  const [opened, setOpened] = useState({});
  const [accepted, setAccepted] = useState({});
  const [hasInk, setHasInk] = useState(false);
  const [draftPath, setDraftPath] = useState("");
  const dialog = useRef(null);
  const canvas = useRef(null);
  const signature = useRef([]);
  const pointer = useRef(null);
  const count = useRef(0);

  async function showDocument(key) {
    if (sending) return;
    const content = documents ?? await onPreview();
    if (!content?.[key] || !dialog.current) return;
    setActive({ title: titles[key], source: content[key] });
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.querySelector(".tracking-paper-scroll").scrollTop = 0;
    setOpened((current) => ({ ...current, [key]: true }));
  }

  function ink(event) {
    const bounds = canvas.current.getBoundingClientRect();
    return [
      Math.min(1000, Math.max(0, Math.round((event.clientX - bounds.left) / bounds.width * 1000))),
      Math.min(350, Math.max(0, Math.round((event.clientY - bounds.top) / bounds.height * 350))),
    ];
  }

  function start(event) {
    if (pointer.current !== null || event.button !== 0 || sending || signature.current.length >= 64 || count.current >= 4096) return;
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    signature.current.push([ink(event)]);
    count.current++;
  }

  function draw(event) {
    if (event.pointerId !== pointer.current || count.current >= 4096) return;
    const point = ink(event);
    const stroke = signature.current.at(-1);
    const previous = stroke.at(-1);
    if (point[0] === previous[0] && point[1] === previous[1]) return;
    const context = canvas.current.getContext("2d");
    context.strokeStyle = "#172618";
    context.lineWidth = 5;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(...previous);
    context.lineTo(...point);
    context.stroke();
    stroke.push(point);
    count.current++;
    setHasInk(true);
  }

  function stop(event) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setDraftPath(signature.current.filter((stroke) => stroke.length > 1)
      .map((stroke) => "M" + stroke.map((point) => point.join(" ")).join("L")).join(" "));
  }

  function clear() {
    canvas.current.getContext("2d").clearRect(0, 0, 1000, 350);
    signature.current = [];
    pointer.current = null;
    count.current = 0;
    setHasInk(false);
    setDraftPath("");
  }

  return <section className="tracking-form tracking-document-review" aria-label="Điều khoản và chữ ký">
    <fieldset>
      <legend>{readOnly ? "Văn bản đã ký" : "Điều khoản và chữ ký"}</legend>
      {Object.entries(titles).map(([key, title]) => (
        <div className="tracking-document-item" key={key}>
          {!readOnly && <input type="checkbox" aria-labelledby={`tracking-agreement-${key}`} disabled={!opened[key] || sending}
            checked={Boolean(accepted[key])} onChange={(event) => setAccepted({ ...accepted, [key]: event.target.checked })} />}
          <span id={`tracking-agreement-${key}`}>
            {!readOnly && "Tôi đã đọc và đồng ý với "}
            <a href="#tracking-document-title" className="tracking-document-link"
              onClick={(event) => { event.preventDefault(); void showDocument(key); }}>
              {key === "contract" ? "Hợp đồng du lịch" : title}
            </a>
          </span>
        </div>
      ))}
      {!readOnly && <>
        <p id="tracking-signature-label" className="tracking-signature-label">Chữ ký của khách</p>
        <canvas ref={canvas} width={1000} height={350} className="tracking-signature"
          aria-labelledby="tracking-signature-label" onPointerDown={start} onPointerMove={draw}
          onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} />
        <button className="tracking-secondary" type="button" onClick={clear} disabled={sending || !hasInk}>Xóa chữ ký</button>
      </>}
    </fieldset>
    <dialog ref={dialog} className="tracking-document-dialog" aria-labelledby="tracking-document-title">
      <header>
        <h3 id="tracking-document-title">{active?.title}</h3>
        <button type="button" className="tracking-secondary" onClick={() => dialog.current.close()} autoFocus>Đóng</button>
      </header>
      <div className="tracking-paper-scroll" tabIndex={0}>
        {active && <DocumentPaper {...active} signature={documents?.signature} draftPath={draftPath} guestName={guestName} />}
      </div>
    </dialog>
    {sending && !hasInk && <p className="tracking-helper" role="status">Đang chuẩn bị văn bản…</p>}
    {error && <p className="tracking-helper" role="alert">{error}</p>}
    <div className="tracking-actions">
      <button className="tracking-secondary" type="button" disabled={sending} onClick={onBack}>Quay lại</button>
      {!readOnly && <button className="tracking-primary" type="button" disabled={sending || !accepted.contract || !accepted.waiver || !hasInk}
        onClick={() => onSign({ contract: true, waiver: true, signature: signature.current })}>
        {sending ? "Đang lưu…" : "Xác nhận và ký"}
      </button>}
    </div>
  </section>;
}
