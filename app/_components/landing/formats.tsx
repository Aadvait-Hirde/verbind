"use client";

import { AlignLeft, Box, Braces, Image as ImageIcon, KeyRound, Mail, MapPin } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { LANDING_EASE, LANDING_SPRING } from "./motion";

const formats = [
  { name: "Text", icon: AlignLeft, position: "text", x: 405, y: 127 },
  { name: "Structured", icon: Braces, position: "structured", x: 598.12, y: 239.5 },
  { name: "Binary", icon: ImageIcon, position: "binary", x: 598.12, y: 464.5 },
  { name: "Location", icon: MapPin, position: "location", x: 405, y: 577 },
  { name: "Token", icon: KeyRound, position: "token", x: 211.88, y: 464.5 },
  { name: "Generic", icon: Box, position: "generic", x: 211.88, y: 239.5 },
];

export function LandingFormats() {
  const orbit = useRef<HTMLElement>(null);
  const inView = useInView(orbit, { amount: .2 });
  const entered = useInView(orbit, { once: true, amount: .2 });
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState<string | null>(null);

  return <section className="landing-formats grain" id="protocol" ref={orbit} aria-labelledby="formats-title">
    <div className="formats-copy">
      <h2 id="formats-title">
        <motion.span
          className="formats-title-primary"
          initial={{ opacity: 0, y: 20 }}
          animate={entered ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: 0.7, ease: LANDING_EASE }}
        >Six Formats</motion.span>
        <motion.span
          className="formats-title-accent"
          initial={{ opacity: 0, y: 20 }}
          animate={entered ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: 0.7, delay: 0.12, ease: LANDING_EASE }}
        >One Envelope</motion.span>
      </h2>
    </div>
    <figure className="format-orbit" aria-label="Six formats supported by NLIP">
      <svg className="orbit-lines" viewBox="0 0 826 699" aria-hidden="true">
        <defs>
          <radialGradient id="orbit-glow"><stop stopColor="#543777" stopOpacity=".4" /><stop offset=".5" stopColor="#332549" stopOpacity=".33" /><stop offset="1" stopColor="#15111C" stopOpacity="0" /></radialGradient>
          <radialGradient id="orbit-halo"><stop stopColor="#A883FD" stopOpacity=".38" /><stop offset=".5" stopColor="#533584" stopOpacity=".27" /><stop offset="1" stopColor="#342447" stopOpacity="0" /></radialGradient>
        </defs>
        <ellipse cx="405.5" cy="348.5" rx="367.5" ry="337.5" fill="url(#orbit-glow)" opacity=".62" />
        <motion.g
          fill="none"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={entered ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.92 }}
          transition={{ duration: 0.9, ease: LANDING_EASE }}
          style={{ transformOrigin: "405px 352px" }}
        >
          <ellipse cx="405" cy="352" rx="223" ry="225" stroke="#8069A870" strokeWidth="1.2" />
          <motion.ellipse
            cx="405"
            cy="352"
            rx="165"
            ry="164"
            stroke="#846FAD66"
            strokeDasharray="3 7"
            animate={inView && !reducedMotion ? { rotate: -360 } : { rotate: 0 }}
            transition={inView && !reducedMotion ? { duration: 72, repeat: Infinity, ease: "linear" } : { duration: 0 }}
            style={{ transformOrigin: "405px 352px" }}
          />
          <circle cx="405" cy="352" r="113" stroke="#B39CD659" />
          <ellipse cx="405" cy="352" rx="267" ry="96" stroke="#715D984E" />
        </motion.g>
        <motion.circle
          cx="405"
          cy="352"
          r="82"
          fill="url(#orbit-halo)"
          animate={inView && !reducedMotion ? { opacity: [0.48, 0.78, 0.48], scale: [1, 1.07, 1] } : { opacity: 0.62, scale: 1 }}
          transition={inView && !reducedMotion ? { duration: 6.5, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
          style={{ transformOrigin: "405px 352px" }}
        />
        <motion.g style={{ transformOrigin: "405px 352px" }}
          animate={inView && !reducedMotion ? { rotate: 360 } : { rotate: 0 }} transition={inView && !reducedMotion ? { duration: 18, repeat: Infinity, ease: "linear" } : { duration: 0 }}>
          <circle cx="306.5" cy="398.5" r="3.5" fill="#CEB5FF" />
        </motion.g>
        <motion.g style={{ transformOrigin: "405px 352px" }}
          animate={inView && !reducedMotion ? { rotate: -360 } : { rotate: 0 }} transition={inView && !reducedMotion ? { duration: 25, repeat: Infinity, ease: "linear" } : { duration: 0 }}>
          <circle cx="517" cy="237" r="3" fill="#8F73CF" />
        </motion.g>
      </svg>
      <motion.div
        className="orbit-center"
        aria-hidden="true"
        style={{ x: "-50%", y: "-50%" }}
        initial={{ opacity: 0, scale: 0.84 }}
        animate={entered ? { opacity: 1, scale: hovered ? 1.06 : 1 } : { opacity: 0, scale: 0.84 }}
        transition={hovered ? LANDING_SPRING : { duration: 0.68, delay: 0.14, ease: LANDING_EASE }}
      >
        <Mail /><span>NLIP</span>
      </motion.div>
      <ul>{formats.map(({ name, icon: Icon, position, x, y }, index) => (
        <li
          key={name}
          className={`orbit-item orbit-${position}${hovered === name ? " orbit-item-active" : ""}`}
          style={{ left: `${x / 826 * 100}%`, top: `${y / 699 * 100}%` }}
          onMouseEnter={() => setHovered(name)}
          onMouseLeave={() => setHovered(null)}
        >
          <motion.span
            className="orbit-icon"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={entered ? { opacity: 1, scale: hovered === name ? 1.15 : 1 } : { opacity: 0, scale: 0.7 }}
            transition={hovered === name ? LANDING_SPRING : { duration: 0.52, delay: 0.18 + index * 0.07, ease: LANDING_EASE }}
          ><Icon aria-hidden="true" /></motion.span>
          <motion.span
            className="orbit-label"
            initial={{ opacity: 0 }}
            animate={entered ? { opacity: hovered && hovered !== name ? 0.55 : 1 } : { opacity: 0 }}
            transition={{ duration: 0.42, delay: hovered !== null ? 0 : 0.28 + index * 0.07, ease: LANDING_EASE }}
          >{name}</motion.span>
        </li>
      ))}</ul>
    </figure>
  </section>;
}
