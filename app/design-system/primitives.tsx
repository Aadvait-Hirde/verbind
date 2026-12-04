"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Blocks, Check, Copy, Search, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";

export type ButtonKind = "primary" | "secondary" | "quiet" | "danger" | "danger-quiet";
export type ButtonSize = "default" | "small" | "large";
type ButtonStyle = { kind?: ButtonKind; size?: ButtonSize; wide?: boolean };

function buttonClass({ kind, size, wide }: ButtonStyle, className?: string) {
  return [
    "button",
    kind && kind !== "secondary" && `button-${kind}`,
    size === "small" && "button-small",
    size === "large" && "button-large",
    wide && "button-wide",
    className,
  ].filter(Boolean).join(" ");
}

export function Button({ kind, size, wide, className, type = "button", ...props }: ButtonStyle & ComponentPropsWithoutRef<"button">) {
  return <button {...props} type={type} className={buttonClass({ kind, size, wide }, className)} />;
}

export function ButtonLink({ kind, size, wide, className, ...props }: ButtonStyle & ComponentPropsWithoutRef<typeof Link>) {
  return <Link {...props} className={buttonClass({ kind, size, wide }, className)} />;
}

export function IconButton({
  size = "default",
  danger = false,
  className,
  type = "button",
  ...props
}: { size?: "default" | "small"; danger?: boolean } & ComponentPropsWithoutRef<"button">) {
  const classes = [
    "icon-button",
    size === "small" && "icon-button-small",
    danger && "icon-button-danger",
    className,
  ].filter(Boolean).join(" ");
  return <button {...props} type={type} className={classes} />;
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <label className="field-label"><span>{label}</span>{children}{hint && <small className="field-hint">{hint}</small>}</label>;
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label?: string;
  className?: string;
}) {
  return (
    <label className={`field-icon ${className}`.trim()}>
      <Search size={15} strokeWidth={1.65} aria-hidden="true" />
      <input
        aria-label={label ?? placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onClick={() => onChange("")}
        >
          <X size={13} aria-hidden="true" />
        </button>
      )}
    </label>
  );
}

export function PageHeader({ title, badge, actions }: { title: ReactNode; badge?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-heading">
      <div className="page-heading-title">
        {typeof title === "string" ? <h1>{title}</h1> : title}
        {badge}
      </div>
      {actions && <div className="heading-actions">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, actions, className = "", children }: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`panel ${className}`.trim()}>
      {(title || actions) && (
        <header className="panel-header">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p className="muted panel-description">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatusBadge({ children }: { children: string }) {
  const tone = [
    "Valid", "Connected", "Approved", "Active", "Live", "Allowed once", "Allowed for session", "Preview ready", "Succeeded",
  ].includes(children)
    ? "success"
    : ["Failed", "Denied", "Delivery unknown", "Error"].includes(children)
      ? "danger"
      : ["Paused", "Schema warning", "Pending", "Sending", "Queued", "Ready"].includes(children)
        ? "warning"
        : "neutral";
  return <span className={`status status-${tone}`}>{children}</span>;
}

export function FormatTag({ format }: { format: string }) {
  return <span className="format-tag">{format}</span>;
}

export function EmptyState({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  return <div className="empty-state"><h2>{title}</h2>{detail && <p>{detail}</p>}{children}</div>;
}

export function MorphCopyButton({ value, label = "Copy JSON" }: { value: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1800);
  }

  return (
    <>
      <button className="button button-small" type="button" onClick={() => void copy()}>
        <span className="morph-icon" aria-hidden="true">
          <AnimatePresence mode="wait" initial={false}>
            {state === "copied" ? (
              <motion.span
                key="check"
                initial={{ opacity: 0, scale: 0.65 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.65 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              >
                <Check size={13} strokeWidth={2.1} />
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={{ opacity: 0, scale: 0.65 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.65 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              >
                <Copy size={13} strokeWidth={1.7} />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        {state === "copied" ? "Copied" : state === "failed" ? "Couldn’t copy" : label}
      </button>
      <span className="sr-only" role="status">{state === "copied" ? "Copied" : state === "failed" ? "Couldn’t copy" : ""}</span>
    </>
  );
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  danger = false,
  pending = false,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  pending?: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  return (
    <dialog
      ref={ref}
      className="workspace-dialog confirm-dialog"
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}
    >
      <div className="dialog-inner">
        <header className="dialog-header">
          <div><h2>{title}</h2><p>{description}</p></div>
          <IconButton onClick={onClose} disabled={pending} aria-label="Close dialog"><X /></IconButton>
        </header>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <Button disabled={pending} onClick={onClose}>Cancel</Button>
          <Button kind={danger ? "danger" : "primary"} disabled={pending} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  );
}

export function Icon({ glyph: Glyph, size = 16, className }: { glyph: LucideIcon; size?: number; className?: string }) {
  return <Glyph size={size} strokeWidth={1.65} className={className} aria-hidden="true" />;
}

export function WorkspaceMark({ logoUrl }: { logoUrl?: string }) {
  return <span className="workspace-emblem" aria-hidden="true">
    {logoUrl ? <Image src={logoUrl} width={32} height={32} alt="" unoptimized /> : <Icon glyph={Blocks} size={15} />}
  </span>;
}
