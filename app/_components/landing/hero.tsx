"use client";

import { ArrowRight, CheckCircle2, FileJson, Lock, Radio, Workflow } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Brand, partnerAssets } from "../brand";
import { PublicMenu } from "../public-menu";
import { LANDING_EASE } from "./motion";

type PreviewNode = {
  id: string;
  name: string;
  logo: string;
  col: number;
  row: number;
  status: string;
  summary: string;
  badge: string;
  badgeTone: "warning" | "success" | "neutral";
  format: string;
  detail: string;
};

const previewNodes: PreviewNode[] = [
  {
    id: "united",
    name: "United Airlines",
    logo: `${partnerAssets}/brand-united.webp`,
    col: 0,
    row: 0,
    status: "Connected",
    summary: "UA 837 · SFO → NRT",
    badge: "+165 min",
    badgeTone: "warning",
    format: "structured",
    detail: "Verified mechanical delay receipt · Gate G9 · PNR K8M4Q2",
  },
  {
    id: "allianz",
    name: "Allianz Travel",
    logo: `${partnerAssets}/brand-allianz.webp`,
    col: 1,
    row: 0,
    status: "Connected",
    summary: "Trip Delay Claim",
    badge: "$450 Approved",
    badgeTone: "success",
    format: "binary",
    detail: "Signed PDF determination attached · routed with user consent",
  },
  {
    id: "hilton",
    name: "Hilton Hotels",
    logo: `${partnerAssets}/brand-hilton.webp`,
    col: 1,
    row: 1,
    status: "Connected",
    summary: "SF Union Square",
    badge: "Room Held",
    badgeTone: "success",
    format: "binary",
    detail: "Distressed-traveler king suite held at $289/nt with voucher PDF",
  },
  {
    id: "stripe",
    name: "Stripe Treasury",
    logo: `${partnerAssets}/brand-stripe.svg`,
    col: 2,
    row: 0,
    status: "Connected",
    summary: "Virtual Card Issued",
    badge: "$450 Settled",
    badgeTone: "success",
    format: "structured",
    detail: "Instant Apple Pay virtual card funded from approved Allianz claim",
  },
  {
    id: "concur",
    name: "SAP Concur",
    logo: `${partnerAssets}/brand-concur.svg`,
    col: 2,
    row: 1,
    status: "Connected",
    summary: "Policy Audit",
    badge: "$0 Net Cost",
    badgeTone: "neutral",
    format: "structured",
    detail: "Hotel voucher and claim determination reconciled automatically",
  },
  {
    id: "openai",
    name: "OpenAI Concierge",
    logo: `${partnerAssets}/brand-openai.webp`,
    col: 3,
    row: 0,
    status: "Connected",
    summary: "Recovery Brief",
    badge: "Ready",
    badgeTone: "success",
    format: "text",
    detail: "Cross-vendor itinerary synthesis prepared across all connected agents",
  },
];

const previewPaths = [
  { id: "u-a", d: "M 218 82 H 276", delay: 0 },
  { id: "u-h", d: "M 218 92 C 248 92, 248 214, 276 214", delay: 0.45 },
  { id: "a-s", d: "M 468 82 H 526", delay: 0.9 },
  { id: "a-c", d: "M 468 92 C 498 92, 498 214, 526 214", delay: 1.2 },
  { id: "h-c", d: "M 468 224 H 526", delay: 1.55 },
  { id: "s-o", d: "M 718 82 H 776", delay: 1.9 },
  { id: "c-o", d: "M 718 214 C 748 214, 748 92, 776 92", delay: 2.25 },
];

const nodeCoords: Record<string, { left: number; top: number }> = {
  united: { left: 26, top: 34 },
  allianz: { left: 276, top: 34 },
  hilton: { left: 276, top: 168 },
  stripe: { left: 526, top: 34 },
  concur: { left: 526, top: 168 },
  openai: { left: 776, top: 34 },
};

export function LandingHero() {
  const stageRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string>("allianz");
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ["start end", "end start"] });
  const previewY = useTransform(scrollYProgress, [0, 1], [14, -18]);

  const activeNode = previewNodes.find((n) => n.id === selectedId) ?? previewNodes[1];

  return (
    <section className="lp-hero-section">
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Brand />
          <nav className="lp-nav-links" aria-label="Primary">
            <Link href="/#exchange">Ecosystem</Link>
            <Link href="/#protocol">Capabilities</Link>
            <Link href="/demo">Demo</Link>
            <Link href="/ethics">Ethics</Link>
          </nav>
          <div className="lp-nav-actions">
            <Link href="/sign-in" className="lp-link-quiet">Sign In</Link>
            <Link href="/sign-up" className="lp-btn lp-btn-dark lp-btn-sm">Sign Up</Link>
          </div>
          <PublicMenu />
        </div>
      </header>

      <div className="lp-container lp-hero-copy">
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
        >
          One workspace for every NLIP agent.
        </motion.h1>
        <motion.p
          className="lp-hero-lead"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08, ease: LANDING_EASE }}
        >
          Connect independent agents across HTTPS, WebSocket, and AMQP. Route multimodal results with explicit consent and inspect every packet on a spatial canvas.
        </motion.p>
        <motion.div
          className="lp-hero-actions"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.14, ease: LANDING_EASE }}
        >
          <Link href="/demo" className="lp-btn lp-btn-dark">
            Launch Live Demo
            <ArrowRight size={15} strokeWidth={1.8} aria-hidden="true" />
          </Link>
          <Link href="/workspace" className="lp-btn lp-btn-ghost">
            Open Workbench
          </Link>
        </motion.div>
      </div>

      <motion.div
        ref={stageRef}
        className="lp-container lp-showcase-wrap"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.2, ease: LANDING_EASE }}
        style={reducedMotion ? undefined : { y: previewY }}
      >
        <div className="lp-window" role="region" aria-label="Interactive Verbind Workbench preview">
          <div className="lp-window-bar">
            <div className="lp-window-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="lp-window-address">
              <Lock size={11} aria-hidden="true" />
              <span>verbnd.com/workspace</span>
            </div>
            <div className="lp-window-meta">
              <span className="lp-live-dot" aria-hidden="true" />
              <span>SFO → Tokyo Disruption Recovery</span>
            </div>
          </div>

          <div className="lp-window-body">
            <aside className="lp-window-rail" aria-hidden="true">
              <div className="lp-rail-item lp-rail-active"><Workflow size={14} /><span>Workbench</span></div>
              <div className="lp-rail-item"><FileJson size={14} /><span>Directory</span></div>
              <div className="lp-rail-item"><Radio size={14} /><span>Wire Inspector</span></div>
            </aside>

            <div className="lp-canvas-stage">
              <div className="lp-canvas-viewport">
                <svg className="lp-canvas-edges" viewBox="0 0 996 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                  {previewPaths.map((edge) => (
                    <g key={edge.id}>
                      <path d={edge.d} fill="none" stroke="rgba(24,24,30,0.13)" strokeWidth="1.35" strokeDasharray="4 4" />
                      {!reducedMotion && (
                        <motion.path
                          d={edge.d}
                          fill="none"
                          stroke="#24232a"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          initial={{ pathLength: 0.18, pathOffset: 0, opacity: 0 }}
                          animate={{ pathOffset: [0, 1], opacity: [0, 0.85, 0.85, 0] }}
                          transition={{
                            duration: 2.2,
                            delay: edge.delay,
                            repeat: Infinity,
                            repeatDelay: 1.6,
                            ease: "easeInOut",
                          }}
                        />
                      )}
                    </g>
                  ))}
                </svg>

                {previewNodes.map((node) => {
                  const pos = nodeCoords[node.id];
                  const active = node.id === activeNode.id;
                  return (
                    <button
                      type="button"
                      key={node.id}
                      className={`lp-node${active ? " lp-node-active" : ""}`}
                      style={{ left: `${(pos.left / 996) * 100}%`, top: `${(pos.top / 300) * 100}%` }}
                      onClick={() => setSelectedId(node.id)}
                    >
                      <span className="lp-node-head">
                        <span className="lp-node-logo">
                          <Image src={node.logo} width={18} height={18} alt="" unoptimized />
                        </span>
                        <span className="lp-node-name">{node.name}</span>
                        <span className="lp-node-dot" aria-hidden="true" />
                      </span>
                      <span className="lp-node-body">
                        <span className="lp-node-summary">{node.summary}</span>
                        <span className={`lp-node-badge lp-badge-${node.badgeTone}`}>{node.badge}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lp-canvas-inspector">
                <div className="lp-inspector-left">
                  <CheckCircle2 size={14} className="lp-inspector-icon" aria-hidden="true" />
                  <strong>{activeNode.name}</strong>
                  <span className="lp-inspector-sep" aria-hidden="true">·</span>
                  <span>{activeNode.detail}</span>
                </div>
                <span className="lp-inspector-tag">{activeNode.format}</span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
