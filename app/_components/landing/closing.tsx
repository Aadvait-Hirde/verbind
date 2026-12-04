"use client";

import { ArrowRight, ArrowUp } from "lucide-react";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { Brand, BrandImage } from "../brand";
import { LANDING_EASE, LANDING_SPRING, VIEWPORT_ONCE } from "./motion";

const standards = [
  ["ECMA-430", "ecma-430"],
  ["HTTP binding", "ecma-431"],
  ["WebSocket binding", "ecma-432"],
];

export function LandingStatement() {
  const sectionRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start end", "end start"] });
  const markY = useTransform(scrollYProgress, [0, 1], [-30, 30]);
  const markRotate = useTransform(scrollYProgress, [0, 1], [-4, 4]);

  return <section ref={sectionRef} className="landing-statement" aria-labelledby="statement-title">
    <motion.div
      className="statement-mark-wrap"
      aria-hidden="true"
      style={reducedMotion ? undefined : { y: markY, rotate: markRotate }}
    >
      <Image className="statement-mark" src="/brand/logo-mark-black.png" width={353} height={406} alt="" unoptimized />
    </motion.div>
    <div className="statement-copy">
      <h2 id="statement-title">
        <motion.span
          className="statement-lead"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.78, ease: LANDING_EASE }}
        >Agents built by different teams, on different stacks, already speak the same protocol.</motion.span>
        <motion.span
          className="statement-accent"
          initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.82, delay: 0.16, ease: LANDING_EASE }}
        >Verbind is where they meet.</motion.span>
      </h2>
    </div>
  </section>;
}

export function LandingClosing() {
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInView(sectionRef, { amount: 0.25 });
  const entered = useInView(sectionRef, { once: true, amount: 0.25 });
  const reducedMotion = useReducedMotion();

  return <section ref={sectionRef} id="connect" className="landing-closing" aria-labelledby="closing-title">
    <div className="closing-inner">
      <div className="closing-emblem-stage">
        <svg className="closing-threads" viewBox="0 0 1440 240" aria-hidden="true">
          <defs>
            <linearGradient id="closing-left" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop stopColor="#7E5BC2" stopOpacity="0" />
              <stop offset="55%" stopColor="#7E5BC2" stopOpacity=".24" />
              <stop offset="100%" stopColor="#6B46B6" stopOpacity=".52" />
            </linearGradient>
            <linearGradient id="closing-right" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop stopColor="#7E5BC2" stopOpacity="0" />
              <stop offset="55%" stopColor="#7E5BC2" stopOpacity=".24" />
              <stop offset="100%" stopColor="#6B46B6" stopOpacity=".52" />
            </linearGradient>
            <radialGradient id="closing-halo">
              <stop stopColor="#8F6AE0" stopOpacity=".18" />
              <stop offset="58%" stopColor="#8F6AE0" stopOpacity=".05" />
              <stop offset="100%" stopColor="#8F6AE0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="720" cy="120" r="118" fill="url(#closing-halo)" />
          <motion.path
            d="M80 182 C 320 182, 460 120, 686 120"
            fill="none"
            stroke="url(#closing-left)"
            strokeWidth="1.25"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={entered ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
            transition={{ duration: 1.0, ease: LANDING_EASE }}
          />
          <motion.path
            d="M1360 182 C 1120 182, 980 120, 754 120"
            fill="none"
            stroke="url(#closing-right)"
            strokeWidth="1.25"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={entered ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
            transition={{ duration: 1.0, ease: LANDING_EASE }}
          />
          {inView && !reducedMotion && <>
            <motion.path
              d="M80 182 C 320 182, 460 120, 686 120"
              fill="none"
              stroke="#7C56D6"
              strokeWidth="1.8"
              strokeLinecap="round"
              initial={{ pathLength: 0.14, pathOffset: 0, opacity: 0 }}
              animate={{ pathOffset: [0, 1], opacity: [0, 0.78, 0.78, 0] }}
              transition={{ duration: 2.8, delay: 0.9, repeat: Infinity, repeatDelay: 2.6, ease: "easeInOut" }}
            />
            <motion.path
              d="M1360 182 C 1120 182, 980 120, 754 120"
              fill="none"
              stroke="#7C56D6"
              strokeWidth="1.8"
              strokeLinecap="round"
              initial={{ pathLength: 0.14, pathOffset: 0, opacity: 0 }}
              animate={{ pathOffset: [0, 1], opacity: [0, 0.78, 0.78, 0] }}
              transition={{ duration: 2.8, delay: 1.2, repeat: Infinity, repeatDelay: 2.6, ease: "easeInOut" }}
            />
          </>}
          <motion.circle
            cx="720"
            cy="120"
            r="46"
            fill="none"
            stroke="#7C58BE38"
            strokeDasharray="3 6"
            animate={inView && !reducedMotion ? { rotate: 360 } : { rotate: 0 }}
            transition={inView && !reducedMotion ? { duration: 40, repeat: Infinity, ease: "linear" } : { duration: 0 }}
            style={{ transformOrigin: "720px 120px" }}
          />
        </svg>
        <motion.div
          className="closing-emblem"
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.84 }}
          animate={entered ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.84 }}
          transition={{ duration: 0.68, ease: LANDING_EASE }}
          whileHover={{ scale: 1.07, transition: LANDING_SPRING }}
        >
          <BrandImage type="mark" />
        </motion.div>
      </div>
      <motion.h2
        id="closing-title"
        initial={{ opacity: 0, y: 18 }}
        animate={entered ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        transition={{ duration: 0.72, delay: 0.08, ease: LANDING_EASE }}
      >
        Ready To <span className="closing-accent">Connect?</span>
      </motion.h2>
      <motion.div
        className="closing-actions"
        initial={{ opacity: 0, y: 14 }}
        animate={entered ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
        transition={{ duration: 0.66, delay: 0.18, ease: LANDING_EASE }}
      >
        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={LANDING_SPRING}>
          <Link href="/workspace" className="button button-primary">Open Workspace <ArrowRight /></Link>
        </motion.div>
        <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={LANDING_SPRING}>
          <Link href="/demo" className="button closing-secondary">Explore The Demo</Link>
        </motion.div>
      </motion.div>
    </div>
  </section>;
}

export function LandingFooter() {
  const columns = [
    <Brand key="brand" />,
    <nav key="product" aria-label="Product">
      <h2>Product</h2>
      <Link href="/workspace">Workbench</Link>
      <Link href="/workspace/directory">Agent Directory</Link>
      <Link href="/workspace/studio">Endpoint Studio</Link>
    </nav>,
    <nav key="protocol" aria-label="Protocol documentation">
      <h2>Protocol</h2>
      {standards.map(([label, slug]) => (
        <a key={slug} href={`https://ecma-international.org/publications-and-standards/standards/${slug}/`}>{label}</a>
      ))}
    </nav>,
    <nav key="workspace" aria-label="Workspace">
      <h2>Workspace</h2>
      <Link href="/sign-in">Sign in</Link>
      <Link href="/demo">Try the demo</Link>
    </nav>,
  ];

  return <footer className="landing-footer" id="docs">
    <div className="footer-grid">
      {columns.map((column, index) => (
        <motion.div
          key={column.key}
          className={index === 0 ? "footer-brand-col" : undefined}
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.58, delay: index * 0.07, ease: LANDING_EASE }}
        >{column}</motion.div>
      ))}
    </div>
    <motion.div
      className="footer-wordmark"
      initial={{ opacity: 0.2, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.78, ease: LANDING_EASE }}
    >
      <BrandImage type="wordmark" tone="black" />
    </motion.div>
    <motion.div
      className="footer-base"
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration: 0.6, delay: 0.1, ease: LANDING_EASE }}
    >
      <p>Open-source NLIP client and endpoint studio</p>
      <a href="#top">Back to top <ArrowUp /></a>
    </motion.div>
  </footer>;
}
