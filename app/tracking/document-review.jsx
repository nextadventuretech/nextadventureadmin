"use client";

import { trackingPrivacyNotice } from "../tracking-privacy";

import { useEffect, useRef, useState } from "react";
import travelDocuments from "../../public/travel-documents";

const titles = { contract: "Hợp đồng dịch vụ du lịch", waiver: "Biên bản cam kết và xác nhận" };

function cropSignature(canvas) {
  const { width, height } = canvas;
  const context = canvas.getContext("2d");
  const { data } = context.getImageData(0, 0, width, height);
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      if (data[offset + 3] < 24 || Math.min(data[offset], data[offset + 1], data[offset + 2]) > 235) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return "";
  const padding = Math.max(4, Math.ceil((right - left) * .04));
  const cropped = document.createElement("canvas");
  cropped.width = right - left + 1 + 2 * padding;
  cropped.height = bottom - top + 1 + 2 * padding;
  cropped.getContext("2d").drawImage(canvas, padding - left, padding - top);
  return cropped.toDataURL("image/png");
}

function PaperSignature({ signature, draftSignature }) {
  const [cropped, setCropped] = useState(null);
  useEffect(() => {
    if (!signature) return;
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      try {
        const source = cropSignature(canvas);
        if (source) setCropped({ original: signature, source });
      } catch {
        // Display the original image if its pixels cannot be read.
      }
    };
    image.src = signature;
    return () => { image.onload = null; };
  }, [signature]);
  const source = cropped?.original === signature ? cropped?.source : signature;
  const preview = source || draftSignature;
  return preview ? <img src={preview} alt={signature ? "Chữ ký khách hàng đã lưu" : "Chữ ký vừa vẽ"} /> : null;
}

function StyledText({ children }) {
  return travelDocuments.documentTextRuns(children).map(({ style: Tag, text }, index) =>
    Tag ? <Tag key={index}>{text}</Tag> : text);
}

function DocumentPaper({ title, source, signature, draftSignature, guestName, companySeal }) {
  const name = travelDocuments.documentGuestName(source, guestName);
  const isWaiver = travelDocuments.waiverTitle.test(travelDocuments.plainContractText(source));
  const blocks = travelDocuments.documentBlocks(source.replace(/\{\{[a-z_]+\}\}/g, "Chưa cập nhật"));
  const sections = [];
  const appendix = [];
  let target = sections;
  let parties = ["Đại diện Nexa", "Khách hàng"];
  let signatureColumns;
  for (const block of blocks) {
    const [titleText, ...lines] = block.split("\n");
    const heading = travelDocuments.plainContractText(titleText);
    if (heading === "PHỤ LỤC 01") target = appendix;
    const cancellation = travelDocuments.cancellationTable(block);
    const itinerary = travelDocuments.itineraryRows(block);
    const columns = travelDocuments.contractSignatureColumns(block);
    if (columns) {
      signatureColumns = columns;
    } else if (cancellation) {
      target.push(<section className="legal-cancellation" key={target.length}>
        <h5>{cancellation.heading}</h5><p><StyledText>{cancellation.intro}</StyledText></p>
        <table className="legal-itinerary" aria-label="Phí hủy tour">
          <thead><tr>{cancellation.headers.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{cancellation.rows.map((row) => <tr key={row[0]}>
            {row.map((cell, index) => <td key={cancellation.headers[index]}><StyledText>{cell}</StyledText></td>)}
          </tr>)}</tbody>
        </table>
        <p><StyledText>{cancellation.closing}</StyledText></p>
      </section>);
    } else if (itinerary) {
      target.push(<table className="legal-itinerary" aria-label="Lịch trình và dịch vụ" key={target.length}><tbody>
        {itinerary.map(([label, content]) => <tr key={label}><th scope="row">{label}</th><td><StyledText>{content}</StyledText></td></tr>)}
      </tbody></table>);
    } else if (travelDocuments.buGiaMapSubheading.test(heading)) {
      target.push(<section key={target.length}><h5><StyledText>{titleText}</StyledText></h5>{lines.length > 0 && <p><StyledText>{lines.join("\n")}</StyledText></p>}</section>);
    } else if (target.length === 0 && heading === travelDocuments.legalName && lines.length) {
      target.push(<header className="legal-letterhead" key={target.length}><strong>{heading}</strong><p><StyledText>{lines.join("\n")}</StyledText></p></header>);
    } else if (/^ĐẠI DIỆN (BÊN A|NEXA) · XÁC NHẬN/.test(heading)) {
      parties = heading.split(" · ");
      if (lines.length) target.push(<p key={target.length}><StyledText>{lines.join("\n")}</StyledText></p>);
    } else if (/^(ĐIỀU \d+\.|BÊN [AB](?: ·|:)|THÔNG TIN KHÁCH HÀNG$)/.test(heading)) {
      target.push(<section className={heading.startsWith("ĐIỀU ") ? "legal-clause" : "legal-party"}
        key={target.length}><h5><StyledText>{titleText}</StyledText></h5><p><StyledText>{lines.join("\n")}</StyledText></p></section>);
    } else if (/^(HỢP ĐỒNG (?:DU LỊCH TRONG NƯỚC|DỊCH VỤ DU LỊCH NỘI ĐỊA)|PHỤ LỤC 01|BIÊN BẢN CAM KẾT VÀ XÁC NHẬN THAM GIA(?: TOUR)?)$/.test(heading)) {
      target.push(<div className="legal-title" key={target.length}><h4><StyledText>{titleText}</StyledText></h4><p><StyledText>{lines.join("\n")}</StyledText></p></div>);
    } else if (isWaiver && travelDocuments.waiverPersonalLine.test(heading)) {
      target.push(<p key={target.length}><strong><StyledText>{block}</StyledText></strong></p>);
    } else {
      target.push(<p className={heading.startsWith("Căn cứ ") ? "legal-basis" : heading.startsWith("CỘNG HÒA XÃ HỘI") ? "legal-motto" : undefined}
        key={target.length}><StyledText>{block}</StyledText></p>);
    }
  }
  return <article className={`legal-sheet tracking-document-paper${isWaiver ? " legal-waiver" : ""}`} aria-label={title}>
    {sections}
    <footer className="legal-signatures">
      <div className="legal-company-signature">
        <strong>{signatureColumns?.[0][0] ?? parties[0]}</strong>
        {signatureColumns && <><p>{signatureColumns[0][1]}</p><p><i>{signatureColumns[0][2]}</i></p></>}
        {companySeal && <img src={companySeal} alt="Chữ ký và con dấu Next Adventure" />}
        {signatureColumns && <span className="legal-signature-name">{signatureColumns[0][3]}</span>}
      </div>
      <div className="tracking-paper-customer">
        <strong>{signatureColumns?.[1][0] ?? parties[1]}</strong>
        {signatureColumns && <><p>{signatureColumns[1][1]}</p><p><i>{signatureColumns[1][2]}</i></p></>}
        <PaperSignature signature={signature} draftSignature={draftSignature} />
        {(signatureColumns?.[1][3] || name) && <span>{signatureColumns?.[1][3] || name}</span>}
      </div>
    </footer>
    {appendix.length > 0 && <section className="legal-appendix">{appendix}</section>}
  </article>;
}

export default function DocumentReview({ documents, guestName, sending, error, onPreview, onSign, onBack }) {
  const readOnly = Boolean(documents);
  const [active, setActive] = useState(null);
  const [accepted, setAccepted] = useState({});
  const [hasInk, setHasInk] = useState(false);
  const [draftSignature, setDraftSignature] = useState("");
  const dialog = useRef(null);
  const canvas = useRef(null);
  const signature = useRef([]);
  const pointer = useRef(null);
  const count = useRef(0);

  async function showDocument(key) {
    if (sending) return;
    const content = documents ?? await onPreview();
    if (!content?.[key] || !dialog.current) return;
    setActive({ title: titles[key], source: content[key], companySeal: content.companySeal });
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.querySelector(".tracking-paper-scroll").scrollTop = 0;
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
    setDraftSignature(cropSignature(canvas.current));
  }

  function clear() {
    canvas.current.getContext("2d").clearRect(0, 0, 1000, 350);
    signature.current = [];
    pointer.current = null;
    count.current = 0;
    setHasInk(false);
    setDraftSignature("");
  }

  return <section className="tracking-form tracking-document-review" aria-label="Điều khoản và chữ ký">
    <fieldset>
      <legend>{readOnly ? "Văn bản đã ký" : "Điều khoản và chữ ký"}</legend>
      {Object.entries(titles).map(([key, title]) => (
        <div className="tracking-document-item" key={key}>
          {!readOnly && <input type="checkbox" aria-labelledby={`tracking-agreement-${key}`} disabled={sending}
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
        <div className="tracking-document-item">
          <input type="checkbox" aria-labelledby="tracking-privacy-label" disabled={sending}
            checked={Boolean(accepted.privacy)} onChange={(event) => setAccepted({ ...accepted, privacy: event.target.checked })} />
          <span id="tracking-privacy-label">{trackingPrivacyNotice.text}{" "}
            <a className="tracking-document-link" href={trackingPrivacyNotice.policy} target="_blank" rel="noopener noreferrer">Chính sách bảo vệ dữ liệu cá nhân</a>
          </span>
        </div>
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
        {active && <DocumentPaper {...active} signature={documents?.signature} draftSignature={draftSignature} guestName={guestName} />}
      </div>
    </dialog>
    {sending && !hasInk && <p className="tracking-helper" role="status">Đang chuẩn bị văn bản…</p>}
    {error && <p className="tracking-helper" role="alert">{error}</p>}
    <div className="tracking-actions">
      <button className="tracking-secondary" type="button" disabled={sending} onClick={onBack}>Quay lại</button>
      {!readOnly && <button className="tracking-primary" type="button" disabled={sending || !accepted.contract || !accepted.waiver || !accepted.privacy || !hasInk}
        onClick={() => onSign({ contract: true, waiver: true, privacy: true, signature: signature.current })}>
        {sending ? "Đang lưu…" : "Xác nhận và ký"}
      </button>}
    </div>
  </section>;
}
