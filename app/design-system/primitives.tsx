import Image from "next/image";
import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Blocks, type LucideIcon } from "lucide-react";

type ButtonStyle = { kind?: "primary" | "secondary" | "quiet" | "white" | "inverse"; size?: "default" | "small"; wide?: boolean };

function buttonClass({ kind, size, wide }: ButtonStyle, className?: string) {
  return ["button", kind && kind !== "secondary" && `button-${kind}`, size === "small" && "button-small", wide && "button-wide", className].filter(Boolean).join(" ");
}

export function Button({ kind, size, wide, className, type = "button", ...props }: ButtonStyle & ComponentPropsWithoutRef<"button">) {
  return <button {...props} type={type} className={buttonClass({ kind, size, wide }, className)} />;
}

export function ButtonLink({ kind, size, wide, className, ...props }: ButtonStyle & ComponentPropsWithoutRef<typeof Link>) {
  return <Link {...props} className={buttonClass({ kind, size, wide }, className)} />;
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <label className="field-label"><span>{label}</span>{children}{hint && <small className="field-hint">{hint}</small>}</label>;
}

export function Icon({ glyph: Glyph, size = 18, className }: { glyph: LucideIcon; size?: number; className?: string }) {
  return <Glyph size={size} strokeWidth={1.65} className={className} aria-hidden="true" />;
}

export function WorkspaceMark({ logoUrl }: { logoUrl?: string }) {
  return <span className="workspace-emblem" aria-hidden="true">
    {logoUrl ? <Image src={logoUrl} width={32} height={32} alt="" unoptimized /> : <Icon glyph={Blocks} size={15} />}
  </span>;
}
