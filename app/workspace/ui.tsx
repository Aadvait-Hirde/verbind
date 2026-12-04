"use client";

import { Globe, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { EmptyState, IconButton, MorphCopyButton, StatusBadge } from "../design-system/primitives";

const brandLogoMatchers: [RegExp, string][] = [
  [/united|airline/i, "/partners/brand-united.webp"],
  [/allianz|travel claims|claims/i, "/partners/brand-allianz.webp"],
  [/bart|metro transit|transit/i, "/partners/brand-bart.webp"],
  [/hilton|hotel/i, "/partners/brand-hilton.webp"],
  [/openai|concierge|briefing/i, "/partners/brand-openai.webp"],
  [/faa|airspace|weather/i, "/partners/brand-faa.svg"],
  [/uber|ground/i, "/partners/brand-uber.svg"],
  [/stripe|treasury|payout/i, "/partners/brand-stripe.svg"],
  [/concur|sap|expense/i, "/partners/brand-concur.svg"],
];

export function resolveAgentLogo(name?: string): string | null {
  if (!name) return null;
  for (const [pattern, src] of brandLogoMatchers) {
    if (pattern.test(name)) return src;
  }
  return null;
}

export function AgentIcon({ name, size = 18 }: { name?: string; size?: number }) {
  const logo = resolveAgentLogo(name);
  if (logo) {
    return (
      <span className="agent-brand-badge" style={{ width: size + 6, height: size + 6 }} aria-hidden="true">
        <Image src={logo} width={size} height={size} alt="" unoptimized />
      </span>
    );
  }
  return <Globe className="agent-brand" size={size} strokeWidth={1.65} aria-hidden="true" />;
}

export function toTitleCase(input: string) {
  return input
    .trim()
    .replace(/\b([a-z])([a-z]*)/gi, (word, first: string, rest: string) => {
      if (/^(NLIP|JSON|PDF|GPS|HTTP|HTTPS|AMQP|WS|URL|API|SFO|EWR|NRT|FAA|SAP|BART|PNR|ETA|USD)$/i.test(word)) {
        return word.toUpperCase();
      }
      return first.toUpperCase() + rest.toLowerCase();
    });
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
    <dialog
      ref={ref}
      className={`workspace-dialog ${className}`}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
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

function highlightJsonLine(line: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const regex = /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(<span key={key++} className="tok-punct">{line.slice(lastIndex, match.index)}</span>);
    }
    const raw = match[0];
    if (raw.startsWith('"')) {
      if (match[2]) {
        const colonIdx = raw.lastIndexOf(":");
        const keyPart = raw.slice(0, colonIdx);
        const colonPart = raw.slice(colonIdx);
        tokens.push(<span key={key++} className="tok-key">{keyPart}</span>);
        tokens.push(<span key={key++} className="tok-punct">{colonPart}</span>);
      } else {
        const lower = raw.toLowerCase();
        const isPositive = /"approved"|"valid"|"confirmed"|"settled"|"active"|"connected"|"succeeded"/.test(lower);
        tokens.push(<span key={key++} className={isPositive ? "tok-positive" : "tok-string"}>{raw}</span>);
      }
    } else if (/^true|false$/.test(raw)) {
      tokens.push(<span key={key++} className="tok-bool">{raw}</span>);
    } else if (raw === "null") {
      tokens.push(<span key={key++} className="tok-null">{raw}</span>);
    } else {
      tokens.push(<span key={key++} className="tok-number">{raw}</span>);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push(<span key={key++} className="tok-punct">{line.slice(lastIndex)}</span>);
  }
  return tokens.length ? tokens : [line];
}

export function Code({ value, label = "ECMA-430 · JSON", copy = false }: { value: unknown; label?: string; copy?: boolean }) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const lines = text.split("\n");
  const isJson = typeof value !== "string" || /^[\s]*[{[]/.test(text);

  return (
    <div className="code-frame">
      <div className="code-frame-head">
        <span className="code-frame-leds" aria-hidden="true"><i /><i /><i /></span>
        <span className="code-frame-label mono">{label}</span>
        {copy && <MorphCopyButton value={text} label="Copy" />}
      </div>
      <pre className="code-block" tabIndex={0}>
        <code>
          {lines.map((line, index) => (
            <span className="code-line" key={index}>
              <span className="code-ln" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <span className="code-src">{isJson ? highlightJsonLine(line) : line}</span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
