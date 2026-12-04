"use client";

import Image from "next/image";
import { useRef, type CSSProperties } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import FadeContent from "@/components/react-bits/fade-content";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import { BrandImage, partnerAssets } from "../brand";
import { LANDING_EASE, LANDING_SPRING } from "./motion";

const agents = [
  { id: "united", name: "United", format: "structured", value: "UA 857 · SFO → PVG", metric: "+145m", x: 108, y: 214, color: "#8A5A2B" },
  { id: "bart", name: "BART", format: "location", value: "SFO → Embarcadero", metric: "31 min", x: 80, y: 428, color: "#5F3FA8" },
  { id: "openai", name: "OpenAI", format: "text", value: "Rebook & file claim", metric: "ECMA-430", x: 108, y: 642, color: "#5F3FA8" },
  { id: "allianz", name: "Allianz", format: "binary", value: "Claim approved", metric: "$450", x: 1052, y: 274, color: "#2C6E52" },
  { id: "hilton", name: "Hilton", format: "structured", value: "Nightly stay held", metric: "1 night", x: 1052, y: 582, color: "#5F3FA8" },
] as const;

const beams = [
  { d: "M388 273.5c134.4 0 145.6 212.5 280 212.5", port: [388, 273.5], pulse: [532.37, 386.12] },
  { d: "M360 487.5c147.8 0 160.2-1.5 308-1.5", port: [360, 487.5], pulse: [514, 486.75] },
  { d: "M388 701.5c134.4 0 145.6-215.5 280-215.5", port: [388, 701.5], pulse: [532.37, 587.29] },
  { d: "M772 486c134.4 0 145.6-152.5 280-152.5", port: [1052, 333.5], pulse: [907.63, 414.32] },
  { d: "M772 486c134.4 0 145.6 155.5 280 155.5", port: [1052, 641.5], pulse: [907.63, 559.09] },
].map((beam) => ({ ...beam, geometry: { d: beam.d, width: 1440, height: 900 } }));

export function SpatialExchange() {
  const region = useRef<HTMLElement>(null);
  const inView = useInView(region, { amount: 0.16 });
  const entered = useInView(region, { once: true, amount: 0.16 });
  const reducedMotion = useReducedMotion();

  return <section ref={region} id="exchange" className="landing-exchange" aria-labelledby="exchange-title">
    <FadeContent className="exchange-title" initialOpacity={0.64} duration={640}>
      <h2 id="exchange-title"><span className="exchange-title-accent">One Thread</span> Across Every Boundary</h2>
    </FadeContent>
    <figure className="exchange-network" aria-label="Example data exchange between five agents">
      <div className="exchange-beams" aria-hidden="true">
        <svg viewBox="0 0 1440 900">
          <defs>
            <linearGradient id="exchange-in"><stop stopColor="#7E5BC2" stopOpacity=".16" /><stop offset=".65" stopColor="#7E5BC2" stopOpacity=".6" /><stop offset="1" stopColor="#6B46B6" /></linearGradient>
            <linearGradient id="exchange-out"><stop stopColor="#6B46B6" /><stop offset=".55" stopColor="#7E5BC2" stopOpacity=".6" /><stop offset="1" stopColor="#7E5BC2" stopOpacity=".22" /></linearGradient>
          </defs>
          {beams.map(({ d, pulse: [cx, cy] }, index) => <g key={d}>
            <motion.path
              d={d}
              stroke={index < 3 ? "url(#exchange-in)" : "url(#exchange-out)"}
              fill="none"
              strokeWidth="1.5"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={entered ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
              transition={{ duration: 0.85, delay: index < 3 ? 0.14 + index * 0.08 : 0.42 + (index - 3) * 0.08, ease: LANDING_EASE }}
            />
            <motion.circle
              cx={cx}
              cy={cy}
              r="4"
              fill="#7D56C6"
              initial={{ scale: 0, opacity: 0 }}
              animate={entered ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
              transition={{ duration: 0.4, delay: index < 3 ? 0.45 + index * 0.07 : 0.72 + (index - 3) * 0.07, ease: LANDING_EASE }}
              style={{ transformOrigin: `${cx}px ${cy}px` }}
            />
          </g>)}
          <motion.circle
            cx="720"
            cy="486"
            r="104"
            fill="none"
            stroke="#7C58BE26"
            animate={inView && !reducedMotion ? { scale: [1, 1.045, 1], opacity: [0.55, 1, 0.55] } : { scale: 1, opacity: 1 }}
            transition={inView && !reducedMotion ? { duration: 5.5, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
            style={{ transformOrigin: "720px 486px" }}
          />
          <motion.circle
            cx="720"
            cy="486"
            r="76"
            fill="none"
            stroke="#7C58BE42"
            strokeDasharray="3 6"
            animate={inView && !reducedMotion ? { rotate: 360 } : { rotate: 0 }}
            transition={inView && !reducedMotion ? { duration: 42, repeat: Infinity, ease: "linear" } : { duration: 0 }}
            style={{ transformOrigin: "720px 486px" }}
          />
        </svg>
        {inView && !reducedMotion && beams.map(({ d, geometry }, index) => (
          <AnimatedBeam key={d} geometry={geometry} className="exchange-beam" pathOpacity={0} pathWidth={2.2}
            gradientStartColor="#ad85ed" gradientStopColor="#5632b1" delay={index * .3} duration={3.4} repeatDelay={1.4} />
        ))}
      </div>
      <motion.div
        className="exchange-hub"
        initial={{ opacity: 0, scale: 0.82 }}
        animate={entered ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.82 }}
        transition={{ duration: 0.65, delay: 0.24, ease: LANDING_EASE }}
        whileHover={{ scale: 1.06, transition: LANDING_SPRING }}
      >
        <BrandImage type="mark" />
      </motion.div>
      {agents.map(({ id, name, format, value, metric, x, y, color }, index) => {
        const isSource = index < 3;
        return <motion.article
          key={id}
          className="exchange-agent"
          style={{ "--agent-x": x, "--agent-y": y } as CSSProperties}
          initial={{ opacity: 0, x: isSource ? -18 : 18, y: 6 }}
          animate={entered ? { opacity: 1, x: 0, y: 0 } : { opacity: 0, x: isSource ? -18 : 18, y: 6 }}
          transition={{ duration: 0.66, delay: isSource ? 0.08 + index * 0.08 : 0.36 + (index - 3) * 0.1, ease: LANDING_EASE }}
          whileHover={{ y: -3, scale: 1.015, transition: LANDING_SPRING }}
        >
          <header>
            <span className="exchange-agent-identity"><span className="exchange-agent-logo">
              <Image src={`${partnerAssets}/brand-${id}.webp`} width={20} height={20} alt="" unoptimized />
            </span><strong>{name}</strong></span>
            <small>{format}</small>
          </header>
          <div className="exchange-agent-payload"><span>{value}</span><strong style={{ color }}>{metric}</strong></div>
        </motion.article>;
      })}
      <svg className="exchange-ports" viewBox="0 0 1440 900" aria-hidden="true">
        {beams.map(({ d, port: [cx, cy] }, index) => <motion.circle
          key={d}
          cx={cx}
          cy={cy}
          r="4"
          fill="#fff"
          stroke="#7D56C6"
          strokeWidth="2"
          initial={{ scale: 0, opacity: 0 }}
          animate={entered ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
          transition={{ duration: 0.36, delay: index < 3 ? 0.24 + index * 0.08 : 0.56 + (index - 3) * 0.08, ease: LANDING_EASE }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
        />)}
      </svg>
    </figure>
  </section>;
}
