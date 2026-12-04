import { ArrowDownRight, ArrowUp } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import FadeContent from "@/components/react-bits/fade-content";
import { Brand, BrandImage } from "../brand";

const standards = [
  ["ECMA-430", "ecma-430"],
  ["HTTP binding", "ecma-431"],
  ["WebSocket binding", "ecma-432"],
];

export function LandingStatement() {
  return <section className="landing-statement" aria-labelledby="statement-title">
    <Image className="statement-mark" src="/brand/logo-mark-black.png" width={353} height={406} alt="" unoptimized />
    <FadeContent className="statement-copy" initialOpacity={0.62} blur duration={800}>
      <h2 id="statement-title">Agents built by different teams, on different stacks, already speak the same protocol.<span>Verbind is where they meet.</span></h2>
    </FadeContent>
  </section>;
}

export function LandingClosing() {
  return <section className="landing-closing" aria-labelledby="closing-title">
    <FadeContent className="closing-copy" initialOpacity={0.62} blur duration={730}>
      <h2 id="closing-title">Ready to<span>connect?</span></h2>
    </FadeContent>
    <div className="closing-art">
      <BrandImage type="mark" className="closing-mark" />
      <Link href="/workspace" className="button button-white">Open workspace <ArrowDownRight /></Link>
    </div>
  </section>;
}

export function LandingFooter() {
  return <footer className="landing-footer grain" id="docs">
    <div className="footer-grid">
      <Brand light />
      <nav aria-label="Product">
        <h2>Product</h2>
        <Link href="/workspace">Workbench</Link>
        <Link href="/workspace/directory">Agent Directory</Link>
        <Link href="/workspace/studio">Endpoint Studio</Link>
      </nav>
      <nav aria-label="Protocol documentation">
        <h2>Protocol</h2>
        {standards.map(([label, slug]) => (
          <a key={slug} href={`https://ecma-international.org/publications-and-standards/standards/${slug}/`}>{label}</a>
        ))}
      </nav>
      <nav aria-label="Workspace">
        <h2>Workspace</h2>
        <Link href="/sign-in">Sign in</Link>
        <Link href="/demo">Try the demo</Link>
      </nav>
    </div>
    <FadeContent className="footer-wordmark" initialOpacity={0.65} duration={700}>
      <BrandImage type="wordmark" />
    </FadeContent>
    <div className="footer-base">
      <p>Open-source NLIP client and endpoint studio</p>
      <a href="#top">Back to top <ArrowUp /></a>
    </div>
  </footer>;
}
