import { ArrowRight, QrCode } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Brand, partnerAssets } from "../brand";
import { PublicMenu } from "../public-menu";

// Wire card and map layers from design/source/landing.pen.
const wireLines = [
  ["{", "#F4EFFC"],
  ['  "messagetype": "response",', "#F4EFFC"],
  ['  "format": "structured",', "#C9B4FF"],
  ['  "subformat": "json",', "#C9B4FF"],
  ['  "content": {', "#F4EFFC"],
  ['    "claimId": "CLM-1094",', "#C9B4FF"],
  ['    "status": "approved",', "#9CE7BC"],
  ['    "amount": 150,', "#F4EFFC"],
  ['    "currency": "USD"', "#C9B4FF"],
  ["  },", "#F4EFFC"],
  ['  "submessages": [', "#F4EFFC"],
  ['    { "format": "binary",', "#C9B4FF"],
  ['      "subformat": "image/png" }', "#9E8DBA"],
  ["  ]", "#F4EFFC"],
  ["}", "#F4EFFC"],
];

function WireCard() {
  return <div className="hero-envelope">
    <div className="hero-envelope-head"><span className="hero-envelope-leds"><i /><i /><i /></span><span>ECMA-430 · JSON</span></div>
    <pre><code>{wireLines.map(([line, color], index) => (
      <span className="hero-envelope-line" style={{ color }} key={index}>
        <span>{String(index + 1).padStart(2, "0")}</span>{line}
      </span>
    ))}</code></pre>
  </div>;
}

function TransitPass() {
  return <div className="hero-transit-pass">
    <div className="hero-pass-head">
      <Image src={`${partnerAssets}/brand-bart.webp`} width={22} height={22} alt="" unoptimized />
      <span>One-way · Adult</span>
    </div>
    <div className="hero-pass-route"><strong>SFO → Powell St</strong><span>37 min · Yellow line</span></div>
    <div className="hero-pass-qr"><QrCode aria-hidden="true" /></div>
    <span>Valid today until 11:59 PM</span>
  </div>;
}

function TransitMap() {
  return <div className="hero-transit-map">
    <div className="hero-map-head">
      <div className="hero-sample-identity"><span className="hero-sample-logo">
        <Image src={`${partnerAssets}/brand-bart.webp`} width={18} height={18} alt="" unoptimized />
      </span><strong>BART</strong></div>
      <span>37 min</span>
    </div>
    <svg viewBox="0 0 296 74" className="hero-map" aria-hidden="true">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path stroke="#E2DDEA" d="M0 13h314m-314 18h314m-314 19h314m-314 15h314m-284-65v70m19-70v70m28-70v70m14-70v70m30-70v70m27-70v70m23-70v70m33-70v70m30-70v70m26-70v70m36-70v70" />
        <path stroke="#D0C8DC" strokeWidth="1.5" d="M0 60l66-12 45-24 46 2 45-18 112-4m-291 66l53-10 51 2 54-19 75-10 58 14m-204-47l30 70m94-70l12 70" />
        <path stroke="#5534D8" strokeWidth="2" d="M43 49h43q8 0 15-5l31-15q6-3 13-3h40q11 0 19-6l24-9h32" />
      </g>
      <g fill="#5534D8" stroke="white"><circle cx="43.5" cy="49.5" r="3.5" /><circle cx="261" cy="12" r="4" /></g>
      <g fill="#62616B"><text x="14" y="60" fontSize="10">SFO</text><text x="235" y="38" fontSize="9">POWELL ST</text></g>
    </svg>
  </div>;
}

function ClaimCard() {
  return <div className="hero-claim">
    <div className="hero-sample-identity">
      <span className="hero-sample-logo"><Image src={`${partnerAssets}/brand-allianz.webp`} width={20} height={20} alt="" unoptimized /></span>
      <span><strong>Allianz Travel</strong><small>Claim approved</small></span>
    </div>
    <span className="hero-claim-amount">$150</span>
  </div>;
}

function ArtifactStage() {
  return <figure className="hero-artifact-stage" aria-label="Example NLIP response with a transit pass, map, and approved travel claim">
    <div aria-hidden="true">
      <div className="hero-stage-halo" />
      <svg className="hero-threads" viewBox="0 0 754 706" aria-hidden="true">
        <defs>
          <linearGradient id="hero-thread-top"><stop stopColor="#C4A8FF" stopOpacity=".13" /><stop offset=".55" stopColor="#D8C4FF" stopOpacity=".8" /><stop offset="1" stopColor="#fff" stopOpacity=".9" /></linearGradient>
          <linearGradient id="hero-thread-bottom"><stop stopColor="#D8C4FF" stopOpacity=".72" /><stop offset="1" stopColor="#B490FF" stopOpacity=".6" /></linearGradient>
        </defs>
        <path transform="translate(244 184)" stroke="url(#hero-thread-top)" d="M0 144c110 0 134-132 248-132" />
        <path transform="translate(210 356)" stroke="url(#hero-thread-bottom)" strokeDasharray="4 6" d="M0 12c92 0 118 138 218 138" />
      </svg>
      <WireCard />
      <TransitPass />
      <TransitMap />
      <ClaimCard />
    </div>
  </figure>;
}

export function LandingHero() {
  return <section className="hero" aria-labelledby="hero-title">
    <header className="landing-nav">
      <Brand light />
      <nav aria-label="Site" className="desktop-nav">
        <Link href="/workspace">Workbench</Link>
        <Link href="/workspace/studio">Endpoint Studio</Link>
        <a href="#protocol">Protocol</a>
        <a href="#docs">Docs</a>
      </nav>
      <div className="desktop-auth">
        <Link className="button button-inverse" href="/sign-in">Sign in</Link>
        <Link className="button button-white" href="/sign-in">Sign up</Link>
      </div>
      <PublicMenu dark />
    </header>
    <div className="hero-copy">
      <h1 id="hero-title">One Workspace<span>Any NLIP Agent</span></h1>
      <div className="hero-actions">
        <Link href="/workspace" className="button button-white">Open workspace <ArrowRight /></Link>
        <Link href="/demo" className="button button-inverse">Explore the demo</Link>
      </div>
    </div>
    <ArtifactStage />
  </section>;
}
