"use client";

import { Download, FileText, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { type DisplayPart, type Result } from "./model";
import { Code, CopyButton, Modal } from "./ui";

export async function fileMessage(file: Blob, mime: string, label: string) {
  if (file.size > 3_500_000) throw new Error("Choose a file under 3.5 MB.");
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the attachment."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
  return { Format: "binary" as const, Subformat: mime, Content: content, Label: label };
}

const artifactUrl = (id: string) => `/api/v1/artifacts/${id}`;

function PdfPreview({ url, name }: { url: string; name: string }) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${url}?text`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Preview unavailable");
      const { text } = await response.json() as { text: string };
      setPreview(text || "The PDF has no extractable text.");
    }).catch(() => { if (!controller.signal.aborted) setPreview("The text preview is unavailable. Open the original PDF."); });
    return () => controller.abort();
  }, [url]);
  return <div className="claim-document"><h3>{name}</h3>
    <p className="result-text">{preview || "Preparing PDF preview…"}</p>
    <a href={url} className="button button-small" target="_blank" rel="noopener noreferrer">Open original PDF</a>
  </div>;
}

export function RenderPart({ part }: { part: DisplayPart }) {
  if (part.artifact) {
    const { id, mime, name, size } = part.artifact;
    const url = artifactUrl(id);
    return <div className="artifact-preview">
      {mime.startsWith("image/") && <picture><img className="artifact-image" src={url} alt={name} /></picture>}
      {mime.startsWith("audio/") && <audio controls src={url} aria-label={name} />}
      {mime === "application/pdf" && <PdfPreview key={url} url={url} name={name} />}
      <div className="row-between artifact-link"><span><FileText size={16} /> {name} · {Math.ceil(size / 1024)} KB</span><a className="button button-small" href={`${url}?download`}><Download /> Download</a></div>
    </div>;
  }
  if (part.Format === "token") return <p className="value-block">[redacted token]</p>;
  if (part.Format === "location") return <div className="info-block"><MapPin size={16} /><Code value={part.Content} /></div>;
  if (part.Format === "text" && typeof part.Content === "string") return <p className="value-block result-text">{part.Content}</p>;
  return <Code value={part.Content} />;
}

export function ResultViewer({ result, close, route }: { result: Result; close: () => void; route: (position: number) => void }) {
  const [active, setActive] = useState(0);
  const [raw, setRaw] = useState(false);
  const part = result.parts[active];
  const [first, ...remaining] = result.parts;
  const rawValue = { ...first, ...(result.type ? { MessageType: result.type } : {}), ...(remaining.length ? { Submessages: remaining } : {}) };
  return <Modal title={first?.Label ?? "Agent result"} onClose={close} className="artifact-dialog">
    <div className="tabs inline-tabs"><button aria-pressed={!raw} onClick={() => setRaw(false)}>Rendered</button><button aria-pressed={raw} onClick={() => setRaw(true)}>Raw NLIP</button></div>
    {raw ? <><Code value={rawValue} /><CopyButton value={JSON.stringify(rawValue, null, 2)} /></> : <div className="artifact-grid">
      <RenderPart part={part} />
      <aside className="artifact-list"><h3>Message parts</h3>{result.parts.map((item, index) =>
        <button type="button" key={index} aria-pressed={index === active} onClick={() => setActive(index)}>{item.Label ?? `${item.Format} / ${item.Subformat}`}</button>,
      )}</aside>
    </div>}
    <div className="dialog-actions"><button className="button button-primary" disabled={part.Format === "token"} onClick={() => route(active)}>Route to Agent</button></div>
  </Modal>;
}
