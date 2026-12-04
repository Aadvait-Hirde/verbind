"use client";

import { Globe, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { EmptyState, IconButton, MorphCopyButton, StatusBadge } from "../design-system/primitives";

export function AgentIcon({ size = 18 }: { size?: number }) {
  return <Globe className="agent-brand" size={size} strokeWidth={1.65} aria-hidden="true" />;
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
          <IconButton onClick={onClose} aria-label="Close dialog"><X /></IconButton>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export const Status = StatusBadge;
export const Empty = EmptyState;
export const CopyButton = MorphCopyButton;

export function Code({ value }: { value: unknown }) {
  return <pre className="code-block" tabIndex={0}>{typeof value === "string" ? value : JSON.stringify(value, null, 2)}</pre>;
}
