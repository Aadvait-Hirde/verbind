"use client";

import { ArrowRight, ArrowUp } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { Brand } from "../brand";
import { LANDING_EASE, VIEWPORT_ONCE } from "./motion";

export function LandingClosing() {
  return (
    <section id="connect" className="lp-section lp-closing-section" aria-labelledby="closing-title">
      <div className="lp-container">
        <motion.div
          className="lp-closing-box"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
        >
          <h2 id="closing-title">Try the nine-agent workspace.</h2>
          <p>Run the live disruption recovery workflow or connect your own NLIP endpoint in seconds.</p>
          <div className="lp-hero-actions">
            <Link href="/demo" className="lp-btn lp-btn-dark">
              Launch Live Demo
              <ArrowRight size={15} strokeWidth={1.8} aria-hidden="true" />
            </Link>
            <Link href="/sign-up" className="lp-btn lp-btn-ghost">
              Create Account
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-container lp-footer-inner">
        <div className="lp-footer-brand">
          <Brand />
          <span className="lp-footer-spec">ECMA-430 · 431 · 432 · 433</span>
        </div>
        <nav className="lp-footer-links" aria-label="Footer">
          <Link href="/demo">Demo</Link>
          <Link href="/workspace">Workbench</Link>
          <Link href="/ethics">Ethics</Link>
          <Link href="/sign-in">Sign In</Link>
          <Link href="/sign-up">Sign Up</Link>
        </nav>
        <a href="#top" className="lp-top-btn" aria-label="Back to top">
          <ArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}
