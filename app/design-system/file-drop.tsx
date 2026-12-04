"use client";

import { Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { Icon } from "./primitives";

export function FileDrop({ label, hint, accept, multiple, disabled, busy, onFiles }: {
  label: string; hint: string; accept: string; multiple?: boolean; disabled?: boolean; busy?: boolean; onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [dragging, setDragging] = useState(false);
  const blocked = disabled || busy;

  function over(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = blocked ? "none" : "copy";
    if (!blocked) setDragging(true);
  }

  return <div className="file-drop-field" onDragOver={over} onDragLeave={(event) => {
    if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
  }} onDrop={(event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setDragging(false);
    if (!blocked) onFiles(Array.from(event.dataTransfer.files));
  }}>
    <span className="field-label">{label}</span>
    <input ref={input} type="file" accept={accept} multiple={multiple} disabled={blocked} hidden onChange={(event) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      if (files.length) onFiles(files);
    }} />
    <button type="button" className={`file-drop${dragging ? " file-drop-active" : ""}`} disabled={blocked} aria-busy={busy || undefined}
      aria-label={`Choose ${label.toLowerCase()}`} aria-describedby={hintId} onClick={() => input.current?.click()}>
      <span className="file-drop-icon"><Icon glyph={Upload} size={20} /></span>
      <strong>{busy ? "Uploading…" : <>Drop {multiple ? "files" : "a file"} here or <span>browse</span></>}</strong>
      <span className="field-hint" id={hintId}>{hint}</span>
    </button>
  </div>;
}
