"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function PublicMenu({ dark = false }: { dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function press(event: PointerEvent) { if (!container.current?.contains(event.target as Node)) setOpen(false); }
    function key(event: KeyboardEvent) { if (event.key === "Escape") setOpen(false); }
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", press); document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <div ref={container} className={`public-menu${dark ? " public-menu-dark" : ""}`}>
      <button
        type="button"
        className="icon-button"
        aria-expanded={open}
        aria-controls="public-menu-links"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      {open && (
        <nav id="public-menu-links" aria-label="Site">
          <Link href="/#exchange" onClick={() => setOpen(false)}>Exchange</Link>
          <Link href="/#protocol" onClick={() => setOpen(false)}>Formats</Link>
          <Link href="/workspace" onClick={() => setOpen(false)}>Workbench</Link>
          <Link href="/demo" onClick={() => setOpen(false)}>Demo</Link>
          <Link href="/ethics" onClick={() => setOpen(false)}>Ethics</Link>
          <Link href="/sign-in" onClick={() => setOpen(false)}>Sign In</Link>
          <Link href="/sign-up" onClick={() => setOpen(false)}>Sign Up</Link>
        </nav>
      )}
    </div>
  );
}
