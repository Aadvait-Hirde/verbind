"use client";

import { ArrowUpRight, Braces, Download, FileText, Image as ImageIcon, KeyRound, MapPin, AlignLeft, Box } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../design-system/primitives";
import { type DisplayPart, type Result } from "./model";
import { Code, CopyButton, Modal, toTitleCase } from "./ui";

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

function PartIcon({ format }: { format: string }) {
  switch (format) {
    case "structured": return <Braces size={14} strokeWidth={1.7} aria-hidden="true" />;
    case "binary": return <ImageIcon size={14} strokeWidth={1.7} aria-hidden="true" />;
    case "location": return <MapPin size={14} strokeWidth={1.7} aria-hidden="true" />;
    case "token": return <KeyRound size={14} strokeWidth={1.7} aria-hidden="true" />;
    case "text": return <AlignLeft size={14} strokeWidth={1.7} aria-hidden="true" />;
    default: return <Box size={14} strokeWidth={1.7} aria-hidden="true" />;
  }
}

function PdfPreview({ url, name }: { url: string; name: string }) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${url}?text`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Preview unavailable");
      const { text } = await response.json() as { text: string };
      setPreview(text.trim() || "This PDF has no text preview.");
    }).catch(() => { if (!controller.signal.aborted) setPreview("The preview is unavailable. You can open the PDF directly."); });
    return () => controller.abort();
  }, [url]);
  const lines = preview ? preview.split(/\n+/).map((line) => line.trim()).filter(Boolean) : [];
  return (
    <article className="document-attachment" aria-label={name}>
      <header className="document-meta">
        <h3>{toTitleCase(name.replace(/\.pdf$/i, ""))}</h3>
        <span className="document-meta-tag mono">PDF</span>
      </header>
      <div className="document-excerpt" aria-busy={preview === undefined}>
        {preview === undefined ? (
          <div style={{ display: "grid", gap: 8 }}>
            <span className="skeleton-bar" style={{ width: "68%", height: 13 }} />
            <span className="skeleton-bar" style={{ width: "92%", height: 12 }} />
            <span className="skeleton-bar" style={{ width: "78%", height: 12 }} />
          </div>
        ) : (
          lines.map((line, index) => <p key={index}>{line}</p>)
        )}
      </div>
      <footer className="document-actions">
        <a href={url} className="button button-small" target="_blank" rel="noopener noreferrer">Open PDF <ArrowUpRight aria-hidden="true" /></a>
        <a href={`${url}?download`} className="button button-small button-quiet" aria-label={`Download ${name}`}><Download aria-hidden="true" /> Download</a>
      </footer>
    </article>
  );
}

export function RenderPart({ part }: { part: DisplayPart }) {
  if (part.artifact) {
    const { id, mime, name, size } = part.artifact;
    const url = artifactUrl(id);
    if (mime === "application/pdf") return <PdfPreview key={id} url={url} name={name} />;
    return (
      <div className="artifact-preview">
        {mime.startsWith("image/") && <picture><img className="artifact-image" src={url} alt={name} /></picture>}
        {mime.startsWith("audio/") && <audio controls src={url} aria-label={name} />}
        <div className="attachment-row">
          <span><FileText size={16} aria-hidden="true" /> {name} · {Math.ceil(size / 1024)} KB</span>
          <a className="button button-small" href={`${url}?download`}><Download aria-hidden="true" /> Download</a>
        </div>
      </div>
    );
  }
  if (part.Format === "token") return <p className="value-block">[redacted token]</p>;
  if (part.Format === "location") {
    return (
      <div className="location-part-wrap">
        <Code value={part.Content} label={`NLIP · LOCATION (${part.Subformat.toUpperCase()})`} copy />
      </div>
    );
  }
  if (part.Format === "text" && typeof part.Content === "string") {
    return <div className="value-block result-text">{part.Content}</div>;
  }
  return <Code value={part.Content} label={`NLIP · ${part.Format.toUpperCase()} (${part.Subformat.toUpperCase()})`} copy />;
}

export function ResultViewer({ result, close, route }: { result: Result; close: () => void; route: (position: number) => void }) {
  const [active, setActive] = useState(0);
  const [raw, setRaw] = useState(false);
  const part = result.parts[active];
  const [first, ...remaining] = result.parts;
  const rawValue = { ...first, ...(result.type ? { MessageType: result.type } : {}), ...(remaining.length ? { Submessages: remaining } : {}) };
  const title = toTitleCase(first?.Label ?? "Agent Result");

  return (
    <Modal title={title} onClose={close} className="artifact-dialog">
      <div className="tabs inline-tabs">
        <button type="button" aria-pressed={!raw} onClick={() => setRaw(false)}>Rendered</button>
        <button type="button" aria-pressed={raw} onClick={() => setRaw(true)}>Raw NLIP</button>
      </div>

      {raw ? (
        <div className="stack-form">
          <Code value={rawValue} label="ECMA-430 · RAW ENVELOPE" copy />
          <div className="dialog-actions split-actions">
            <CopyButton value={JSON.stringify(rawValue, null, 2)} label="Copy JSON" />
            <Button kind="primary" disabled={part.Format === "token"} onClick={() => route(active)}>Route To Agent</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="artifact-grid">
            <div className="artifact-main-pane">
              <RenderPart part={part} />
            </div>
            <aside className="artifact-list" aria-label="Message parts">
              <div className="artifact-list-head">
                <h3>Message Parts</h3>
                <span className="mono">{result.parts.length}</span>
              </div>
              <div className="artifact-list-items">
                {result.parts.map((item, index) => (
                  <button
                    type="button"
                    key={index}
                    className="artifact-part-item"
                    aria-pressed={index === active}
                    onClick={() => setActive(index)}
                  >
                    <span className="artifact-part-icon"><PartIcon format={item.Format} /></span>
                    <span className="artifact-part-copy">
                      <strong>{toTitleCase(item.Label ?? `${item.Format} Payload`)}</strong>
                      <small className="mono">{item.Format} / {item.Subformat}</small>
                    </span>
                  </button>
                ))}
              </div>
            </aside>
          </div>
          <div className="dialog-actions">
            <Button kind="primary" disabled={part.Format === "token"} onClick={() => route(active)}>Route To Agent</Button>
          </div>
        </>
      )}
    </Modal>
  );
}
