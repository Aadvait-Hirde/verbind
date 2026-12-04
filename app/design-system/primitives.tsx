"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Blocks, Check, ChevronDown, Copy, Search, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";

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

export function Skeleton({
  width,
  height = 14,
  radius = "var(--radius-control)",
  className = "",
}: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`skeleton-bar ${className}`.trim()}
      style={{ width, height, borderRadius: radius }}
    />
  );
}

export function CanvasSkeleton() {
  return (
    <div className="skeleton-stage" aria-busy="true" aria-label="Loading workspace">
      <div className="skeleton-toolbar">
        <div className="row-between">
          <Skeleton width={128} height={30} />
          <div className="row-between">
            <Skeleton width={88} height={30} />
            <Skeleton width={96} height={30} />
          </div>
        </div>
      </div>
      <div className="skeleton-canvas-grid">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div key={idx} className="skeleton-node-card">
            <div className="row-between">
              <div className="row-between">
                <Skeleton width={24} height={24} radius={6} />
                <Skeleton width={120} height={15} />
              </div>
              <Skeleton width={8} height={8} radius="50%" />
            </div>
            <Skeleton width="92%" height={12} />
            <Skeleton width="68%" height={12} />
            <div className="skeleton-ports-box">
              <Skeleton width="100%" height={28} />
              <Skeleton width="100%" height={28} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="skeleton-table-wrap" aria-busy="true" aria-label="Loading records">
      <div className="skeleton-table-head">
        <Skeleton width={110} height={12} />
        <Skeleton width={80} height={12} />
        <Skeleton width={80} height={12} />
        <Skeleton width={70} height={12} />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="skeleton-table-row">
          <div className="row-between" style={{ gap: 10 }}>
            <Skeleton width={24} height={24} radius={6} />
            <div style={{ display: "grid", gap: 6, flex: 1 }}>
              <Skeleton width={150} height={13} />
              <Skeleton width={220} height={11} />
            </div>
          </div>
          <Skeleton width={64} height={13} />
          <Skeleton width={72} height={22} radius={5} />
        </div>
      ))}
    </div>
  );
}

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
};

export function Select({
  value,
  onChange,
  options,
  placeholder = "Select…",
  ariaLabel,
  id,
  disabled = false,
  size = "default",
  fullWidth = false,
  align = "left",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  disabled?: boolean;
  size?: "default" | "small";
  fullWidth?: boolean;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % Math.max(1, options.length));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setFocusedIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
      } else if (event.key === "Enter" && focusedIndex >= 0 && options[focusedIndex]) {
        event.preventDefault();
        onChange(options[focusedIndex].value);
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, focusedIndex, options, onChange]);

  return (
    <div ref={containerRef} className={`ui-select${fullWidth ? " ui-select-full" : ""}${className ? ` ${className}` : ""}`}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        className={`ui-select-trigger${open ? " ui-select-trigger-open" : ""}${size === "small" ? " ui-select-trigger-small" : ""}`}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) setFocusedIndex(Math.max(0, options.findIndex((o) => o.value === value)));
        }}
      >
        <span className={`ui-select-trigger-label${!selectedOption || selectedOption.value === "" ? " ui-select-trigger-muted" : ""}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={14} strokeWidth={1.8} className="ui-select-chevron" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={listboxId}
            role="listbox"
            className={`ui-select-popover${align === "right" ? " ui-select-popover-right" : ""}`}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`ui-select-option${isSelected ? " ui-select-option-selected" : ""}${idx === focusedIndex ? " ui-select-option-focused" : ""}`}
                  onMouseEnter={() => setFocusedIndex(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className="ui-select-option-copy">
                    <span>{opt.label}</span>
                    {opt.description && <small>{opt.description}</small>}
                  </span>
                  {isSelected && <Check size={13} strokeWidth={2.1} className="ui-select-check" aria-hidden="true" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
