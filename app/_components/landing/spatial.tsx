"use client";

import { motion } from "motion/react";
import Image from "next/image";
import type { ReactNode } from "react";
import { partnerAssets } from "../brand";
import { LANDING_EASE, VIEWPORT_ONCE } from "./motion";

type OrbitLogo = {
  id: string;
  name: string;
  src?: string;
  svg?: ReactNode;
};

const innerOrbit: OrbitLogo[] = [
  { id: "united", name: "United Airlines", src: `${partnerAssets}/brand-united.webp` },
  { id: "allianz", name: "Allianz Travel", src: `${partnerAssets}/brand-allianz.webp` },
  { id: "hilton", name: "Hilton Hotels", src: `${partnerAssets}/brand-hilton.webp` },
  { id: "uber", name: "Uber Business", src: `${partnerAssets}/brand-uber.svg` },
  { id: "stripe", name: "Stripe Treasury", src: `${partnerAssets}/brand-stripe.svg` },
  { id: "concur", name: "SAP Concur", src: `${partnerAssets}/brand-concur.svg` },
];

const outerOrbit: OrbitLogo[] = [
  { id: "openai", name: "OpenAI", src: `${partnerAssets}/brand-openai.webp` },
  { id: "bart", name: "BART Transit", src: `${partnerAssets}/brand-bart.webp` },
  { id: "faa", name: "FAA Airspace", src: `${partnerAssets}/brand-faa.svg` },
  {
    id: "github",
    name: "GitHub",
    svg: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="#18181b" aria-hidden="true">
        <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.11.79-.25.79-.55v-2.15c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.19-1.49 3.15-1.18 3.15-1.18.63 1.59.24 2.76.12 3.05.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.26 5.67.42.36.79 1.07.79 2.15v3.19c0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
      </svg>
    ),
  },
  {
    id: "slack",
    name: "Slack",
    svg: (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#E01E5A" d="M6 15a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 1 1 4 0v5a2 2 0 1 1-4 0v-5Z" />
        <path fill="#36C5F0" d="M9 6a2 2 0 1 1 2-2v2H9Zm0 1a2 2 0 1 1 0 4H4a2 2 0 1 1 0-4h5Z" />
        <path fill="#2EB67D" d="M18 9a2 2 0 1 1 2 2h-2V9Zm-1 0a2 2 0 1 1-4 0V4a2 2 0 1 1 4 0v5Z" />
        <path fill="#ECB22E" d="M15 18a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 1 1 0-4h5a2 2 0 1 1 0 4h-5Z" />
      </svg>
    ),
  },
  {
    id: "linear",
    name: "Linear",
    svg: (
      <svg width="19" height="19" viewBox="0 0 24 24" fill="#18181b" aria-hidden="true">
        <path d="M2.6 13.7 10.3 21.4A10 10 0 0 1 2.6 13.7Zm-.4-2.5 10.6 10.6c.7-.1 1.4-.3 2-.6L2.8 9.2c-.3.6-.5 1.3-.6 2Zm1.5-3.6 12.7 12.7c.5-.3 1-.7 1.4-1.1L4.8 6.2c-.4.4-.8.9-1.1 1.4ZM12 2a10 10 0 0 0-5.8 1.9l13.9 13.9A10 10 0 0 0 12 2Z" />
      </svg>
    ),
  },
  {
    id: "anthropic",
    name: "Anthropic",
    svg: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="#18181b" aria-hidden="true">
        <path d="M14.3 4h2.8l5.4 16h-2.9l-1.1-3.5h-4.7L12.7 20H9.9L14.3 4Zm1.4 3.7-1.6 6.2h3.3l-1.7-6.2ZM7.1 4h2.8L4.5 20H1.6L7.1 4Z" />
      </svg>
    ),
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    svg: (
      <svg width="21" height="21" viewBox="0 0 24 24" fill="#F38020" aria-hidden="true">
        <path d="M16.9 16.5H6.2a3.2 3.2 0 0 1-.4-6.38A5.2 5.2 0 0 1 15.6 8.9a3.8 3.8 0 0 1 1.3 7.6Z" />
      </svg>
    ),
  },
];

export function SpatialExchange() {
  return (
    <section id="exchange" className="lp-section lp-orbit-section" aria-labelledby="exchange-title">
      <div className="lp-container">
        <motion.div
          className="lp-section-head lp-centered"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
        >
          <h2 id="exchange-title">One thread across every boundary.</h2>
          <p>
            Airlines, insurers, hotels, banks, transit agencies, and internal tools stay sovereign. Each exposes an open NLIP endpoint while Verbind connects them in one session.
          </p>
        </motion.div>

        <motion.div
          className="lp-orbit-stage"
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.65, ease: LANDING_EASE }}
          aria-label="Connected vendor ecosystem"
        >
          <div className="lp-orbit-ring lp-orbit-ring-outer" aria-hidden="true" />
          <div className="lp-orbit-ring lp-orbit-ring-inner" aria-hidden="true" />

          <div className="lp-orbit-core" title="Verbind">
            <Image src="/brand/logo-mark-black.png" width={30} height={35} alt="Verbind" unoptimized />
          </div>

          <div className="lp-orbit-track lp-orbit-track-inner">
            {innerOrbit.map((logo, index) => {
              const angle = (360 / innerOrbit.length) * index;
              return (
                <div
                  key={logo.id}
                  className="lp-orbit-arm"
                  style={{ transform: `rotate(${angle}deg) translateY(calc(var(--inner-radius) * -1))` }}
                >
                  <div
                    className="lp-orbit-counter lp-orbit-counter-inner"
                    style={{ "--start-angle": `${-angle}deg` } as React.CSSProperties}
                  >
                    <div className="lp-orbit-badge" title={logo.name}>
                      {logo.src ? (
                        <Image src={logo.src} width={44} height={44} alt={logo.name} unoptimized />
                      ) : (
                        <span className="lp-orbit-svg">{logo.svg}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lp-orbit-track lp-orbit-track-outer">
            {outerOrbit.map((logo, index) => {
              const angle = (360 / outerOrbit.length) * index + 22;
              return (
                <div
                  key={logo.id}
                  className="lp-orbit-arm"
                  style={{ transform: `rotate(${angle}deg) translateY(calc(var(--outer-radius) * -1))` }}
                >
                  <div
                    className="lp-orbit-counter lp-orbit-counter-outer"
                    style={{ "--start-angle": `${-angle}deg` } as React.CSSProperties}
                  >
                    <div className="lp-orbit-badge" title={logo.name}>
                      {logo.src ? (
                        <Image src={logo.src} width={44} height={44} alt={logo.name} unoptimized />
                      ) : (
                        <span className="lp-orbit-svg">{logo.svg}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
