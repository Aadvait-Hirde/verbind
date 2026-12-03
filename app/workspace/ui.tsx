"use client";

import { Globe, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function AgentIcon({ size = 22 }: { size?: number }) {
  return <Globe className="agent-brand" size={size} aria-hidden="true" />;
}

export function Modal({
  title, description, children, onClose, className = "",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  return (
    <dialog ref={ref} className={`workspace-dialog ${className}`} aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="dialog-inner">
        <header className="dialog-header">
          <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog"><X /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Status({ children }: { children: string }) {
  const tone = ["Valid", "Connected", "Approved", "Active", "Live", "Allowed once", "Allowed for session", "Preview ready"].includes(children)
    ? "success"
    : ["Failed", "Denied"].includes(children) ? "danger"
    : ["Paused", "Schema warning"].includes(children) ? "warning" : "neutral";
  return <span className={`status status-${tone}`}>{children}</span>;
}

export function Empty({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  return <div className="empty-state"><h2>{title}</h2>{detail && <p>{detail}</p>}{children}</div>;
}

export function Code({ value }: { value: unknown }) {
  return <pre className="code-block" tabIndex={0}>{typeof value === "string" ? value : JSON.stringify(value, null, 2)}</pre>;
}

export function CopyButton({ value, label = "Copy JSON" }: { value: string; label?: string }) {
  const [feedback, setFeedback] = useState("");
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("Copied");
    } catch {
      setFeedback("Couldn’t copy");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback(""), 2000);
  }

  return <>
    <button className="button button-small" type="button" onClick={() => void copy()}>{feedback || label}</button>
    <span className="sr-only" role="status">{feedback}</span>
  </>;
}
