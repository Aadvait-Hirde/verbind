"use client";

import { ArrowRight, QrCode } from "lucide-react";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { Brand, partnerAssets } from "../brand";
import { PublicMenu } from "../public-menu";
import { LANDING_EASE, LANDING_SPRING } from "./motion";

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
  return <motion.div
    className="hero-envelope"
    initial={{ opacity: 0, y: 18, scale: 0.97 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 0.72, delay: 0.14, ease: LANDING_EASE }}
  >
    <div className="hero-envelope-head"><span className="hero-envelope-leds"><i /><i /><i /></span><span>ECMA-430 · JSON</span></div>
    <pre><code>{wireLines.map(([line, color], index) => (
      <motion.span
        className="hero-envelope-line"
        style={{ color }}
        key={index}
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.36, delay: 0.24 + index * 0.024, ease: LANDING_EASE }}
      >
        <span>{String(index + 1).padStart(2, "0")}</span>{line}
      </motion.span>
    ))}</code></pre>
  </motion.div>;
}

function TransitPass() {
  return <motion.div
    className="hero-transit-pass"
    initial={{ opacity: 0, y: 22, rotate: 5.5, scale: 0.95 }}
    animate={{ opacity: 1, y: 0, rotate: 3, scale: 1 }}
    transition={{ duration: 0.78, delay: 0.46, ease: LANDING_EASE }}
    whileHover={{ y: -5, rotate: 2.2, transition: LANDING_SPRING }}
  >
    <div className="hero-pass-head">
      <Image src={`${partnerAssets}/brand-bart.webp`} width={22} height={22} alt="" unoptimized />
      <span>One-way · Adult</span>
    </div>
    <div className="hero-pass-route"><strong>SFO → Powell St</strong><span>37 min · Yellow line</span></div>
    <div className="hero-pass-qr"><QrCode aria-hidden="true" /></div>
    <span>Valid today until 11:59 PM</span>
  </motion.div>;
}

function TransitMap({ animatePulse }: { animatePulse: boolean }) {
  return <motion.div
    className="hero-transit-map"
    initial={{ opacity: 0, y: 20, scale: 0.96 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 0.76, delay: 0.58, ease: LANDING_EASE }}
    whileHover={{ y: -4, transition: LANDING_SPRING }}
  >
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
        <motion.path
          stroke="#5534D8"
          strokeWidth="2"
          d="M43 49h43q8 0 15-5l31-15q6-3 13-3h40q11 0 19-6l24-9h32"
          initial={{ pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 1.05, delay: 0.82, ease: LANDING_EASE }}
        />
      </g>
      <g fill="#5534D8" stroke="white">
        <circle cx="43.5" cy="49.5" r="3.5" />
        {animatePulse && <motion.circle
          cx="261"
          cy="12"
          r="4"
          fill="none"
          stroke="#5534D8"
          strokeWidth="1.2"
          initial={{ scale: 1, opacity: 0 }}
          animate={{ scale: [1, 2.5], opacity: [0.55, 0] }}
          transition={{ duration: 2.4, delay: 1.85, repeat: Infinity, repeatDelay: 1.4, ease: "easeOut" }}
          style={{ transformOrigin: "261px 12px" }}
        />}
        <motion.circle
          cx="261"
          cy="12"
          r="4"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.4, delay: 1.72, ease: LANDING_EASE }}
          style={{ transformOrigin: "261px 12px" }}
        />
      </g>
      <g fill="#62616B"><text x="14" y="60" fontSize="10">SFO</text><text x="235" y="38" fontSize="9">POWELL ST</text></g>
    </svg>
  </motion.div>;
}

function ClaimCard() {
  return <motion.div
    className="hero-claim"
    initial={{ opacity: 0, y: 18, scale: 0.96 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 0.72, delay: 0.52, ease: LANDING_EASE }}
    whileHover={{ y: -4, transition: LANDING_SPRING }}
  >
    <div className="hero-sample-identity">
      <span className="hero-sample-logo"><Image src={`${partnerAssets}/brand-allianz.webp`} width={20} height={20} alt="" unoptimized /></span>
      <span><strong>Allianz Travel</strong><small>Claim approved</small></span>
    </div>
    <span className="hero-claim-amount">$150</span>
  </motion.div>;
}

function ArtifactStage({ stageRef }: { stageRef: React.RefObject<HTMLElement | null> }) {
  const reducedMotion = useReducedMotion();
  const inView = useInView(stageRef, { amount: 0.1 });
  const animatePulse = inView && !reducedMotion;
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ["start start", "end start"] });
  const stageY = useTransform(scrollYProgress, [0, 1], [0, 32]);

  return <figure className="hero-artifact-stage" aria-label="Example NLIP response with a transit pass, map, and approved travel claim">
    <motion.div aria-hidden="true" style={animatePulse ? { y: stageY } : undefined}>
      <motion.div
        className="hero-stage-halo"
        animate={animatePulse ? { scale: [1, 1.06, 1], opacity: [0.85, 1, 0.85] } : undefined}
        transition={{ duration: 8.5, repeat: Infinity, ease: "easeInOut" }}
      />
      <svg className="hero-threads" viewBox="0 0 754 706" aria-hidden="true">
        <defs>
          <linearGradient id="hero-thread-top"><stop stopColor="#C4A8FF" stopOpacity=".13" /><stop offset=".55" stopColor="#D8C4FF" stopOpacity=".8" /><stop offset="1" stopColor="#fff" stopOpacity=".9" /></linearGradient>
          <linearGradient id="hero-thread-bottom"><stop stopColor="#D8C4FF" stopOpacity=".72" /><stop offset="1" stopColor="#B490FF" stopOpacity=".6" /></linearGradient>
        </defs>
        <motion.path
          transform="translate(244 184)"
          stroke="url(#hero-thread-top)"
          d="M0 144c110 0 134-132 248-132"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.9, delay: 0.36, ease: LANDING_EASE }}
        />
        {animatePulse && <motion.path
          transform="translate(244 184)"
          stroke="#F4ECFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          d="M0 144c110 0 134-132 248-132"
          initial={{ pathLength: 0.16, pathOffset: 0, opacity: 0 }}
          animate={{ pathOffset: [0, 1], opacity: [0, 0.9, 0.9, 0] }}
          transition={{ duration: 2.6, delay: 1.5, repeat: Infinity, repeatDelay: 2.2, ease: "easeInOut" }}
        />}
        <motion.path
          transform="translate(210 356)"
          stroke="url(#hero-thread-bottom)"
          strokeDasharray="4 6"
          d="M0 12c92 0 118 138 218 138"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.9, delay: 0.48, ease: LANDING_EASE }}
        />
      </svg>
      <WireCard />
      <TransitPass />
      <TransitMap animatePulse={animatePulse} />
      <ClaimCard />
    </motion.div>
  </figure>;
}

export function LandingHero() {
  const heroRef = useRef<HTMLElement>(null);

  return <section ref={heroRef} className="hero grain" aria-labelledby="hero-title">
    <motion.header
      className="landing-nav"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.58, ease: LANDING_EASE }}
    >
      <Brand light />
      <nav aria-label="Site" className="desktop-nav">
        <Link href="/workspace">Workbench</Link>
        <Link href="/workspace/directory">Directory</Link>
        <Link href="/workspace/studio">Endpoint Studio</Link>
        <a href="#protocol">Protocol</a>
        <Link href="/ethics">Ethics</Link>
      </nav>
      <div className="desktop-auth">
        <Link className="button button-inverse" href="/sign-in">Sign In</Link>
        <Link className="button button-white" href="/sign-in">Sign Up</Link>
      </div>
      <PublicMenu dark />
    </motion.header>
    <div className="hero-copy">
      <h1 id="hero-title">
        <motion.span
          className="hero-title-primary"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, delay: 0.06, ease: LANDING_EASE }}
        >One Workspace</motion.span>
        <motion.span
          className="hero-title-secondary"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, delay: 0.16, ease: LANDING_EASE }}
        >Any NLIP Agent</motion.span>
      </h1>
      <motion.div
        className="hero-actions"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.64, delay: 0.28, ease: LANDING_EASE }}
      >
        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={LANDING_SPRING}>
          <Link href="/workspace" className="button button-white">Open Workspace <ArrowRight /></Link>
        </motion.div>
        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={LANDING_SPRING}>
          <Link href="/demo" className="button button-inverse">Explore The Demo</Link>
        </motion.div>
      </motion.div>
    </div>
    <ArtifactStage stageRef={heroRef} />
  </section>;
}
