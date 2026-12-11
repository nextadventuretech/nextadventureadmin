"use client";

import { useRef, useState } from "react";

const titles = { contract: "Hợp đồng dịch vụ du lịch", waiver: "Biên bản cam kết và xác nhận" };

export default function DocumentReview({ documents, sectionRef, readOnly = false, sending, error, onSign }) {
  const [active, setActive] = useState("contract");
  const [opened, setOpened] = useState({});
  const [accepted, setAccepted] = useState({});
  const [hasInk, setHasInk] = useState(false);
  const dialog = useRef(null);
  const canvas = useRef(null);
  const signature = useRef([]);
  const pointer = useRef(null);
  const count = useRef(0);

  function showDocument(key) {
    setActive(key);
    dialog.current.showModal();
    dialog.current.querySelector("pre").scrollTop = 0;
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
    if (pointer.current === event.pointerId) pointer.current = null;
  }

  function clear() {
    canvas.current.getContext("2d").clearRect(0, 0, 1000, 350);
    signature.current = [];
    pointer.current = null;
    count.current = 0;
    setHasInk(false);
  }

  return <section ref={sectionRef} tabIndex={sectionRef ? -1 : undefined} className="tracking-form tracking-document-review" aria-label="Điều khoản và chữ ký">
    <fieldset>
      <legend>{readOnly ? "Văn bản đã ký" : "Điều khoản và chữ ký"}</legend>
      {!readOnly && <p className="tracking-helper">Kiểm tra thông tin trong từng văn bản, tích đồng ý và ký một lần cho cả hai.</p>}
      {Object.entries(titles).map(([key, title]) => (
        <div className="tracking-document-item" key={key}>
          <a href="#tracking-document-title" className="tracking-document-link" onClick={(event) => {
            event.preventDefault();
            showDocument(key);
          }}>{title}</a>
          {!readOnly && <label className="tracking-check">
            <input type="checkbox" disabled={!opened[key] || sending} checked={Boolean(accepted[key])}
              onChange={(event) => setAccepted({ ...accepted, [key]: event.target.checked })} />
            Tôi đã đọc và đồng ý với {title.toLocaleLowerCase("vi")}
          </label>}
        </div>
      ))}
      {readOnly && documents.signature && <img className="tracking-saved-signature" src={documents.signature} alt="Chữ ký đã lưu" />}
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
        <h3 id="tracking-document-title">{titles[active]}</h3>
        <button type="button" className="tracking-secondary" onClick={() => dialog.current.close()} autoFocus>Đóng</button>
      </header>
      <pre tabIndex={0}>{documents[active]}</pre>
    </dialog>
    {error && <p className="tracking-helper" role="alert">{error}</p>}
    {!readOnly && <div className="tracking-actions">
      <button className="tracking-primary" type="button" disabled={sending || !accepted.contract || !accepted.waiver || !hasInk}
        onClick={() => onSign({ contract: true, waiver: true, signature: signature.current })}>
        {sending ? "Đang lưu…" : "Xác nhận và ký"}
      </button>
    </div>}
  </section>;
}
