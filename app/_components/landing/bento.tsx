"use client";

import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useState } from "react";
import { partnerAssets } from "../brand";
import { LANDING_EASE, VIEWPORT_ONCE } from "./motion";

const formats = [
  {
    id: "text",
    label: "Text",
    desc: "Natural language instructions and summaries in any declared subformat.",
    payload: {
      MessageType: "control",
      Format: "text",
      Subformat: "English",
      Content: "Return the flight delay receipt for UA 837.",
    },
  },
  {
    id: "structured",
    label: "Structured",
    desc: "Typed JSON payloads validated against endpoint capability manifests.",
    payload: {
      MessageType: "response",
      Format: "structured",
      Subformat: "json",
      Content: {
        flight: "UA 837",
        route: "SFO → NRT",
        delayMinutes: 165,
        gate: "G9",
      },
    },
  },
  {
    id: "binary",
    label: "Binary",
    desc: "Signed PDFs, hotel vouchers, and media uploaded as content-addressed artifacts.",
    payload: {
      Format: "binary",
      Subformat: "application/pdf",
      Label: "Allianz Claim Determination",
      Content: "artifact:sha256:9f4c...a812",
    },
  },
  {
    id: "location",
    label: "Location",
    desc: "GPS coordinates and curbside pickup pins gated by workspace consent rules.",
    payload: {
      Format: "location",
      Subformat: "gps",
      Label: "SFO Terminal G Curbside",
      Content: { lat: 37.6152, lon: -122.3899 },
    },
  },
  {
    id: "token",
    label: "Token",
    desc: "Conversation correlators encrypted at rest and redacted from every wire trace.",
    payload: {
      Format: "token",
      Subformat: "conversation_verbind",
      Content: "[redacted · aes-256-gcm]",
    },
  },
  {
    id: "generic",
    label: "Generic",
    desc: "Extensible carrier for domain-specific attachments without breaking envelopes.",
    payload: {
      Format: "generic",
      Subformat: "application/vnd.iata.pnr",
      Content: "PNR/K8M4Q2/UA837/SFO-NRT",
    },
  },
] as const;

const transferFields = [
  { key: "flight", value: "UA 837" },
  { key: "delayMinutes", value: "165" },
  { key: "gate", value: "G9" },
] as const;

export function LandingBento() {
  const [activeFormat, setActiveFormat] = useState<(typeof formats)[number]["id"]>("structured");
  const [selectedFields, setSelectedFields] = useState<string[]>(["flight", "delayMinutes"]);
  const [consentState, setConsentState] = useState<"pending" | "approved" | "denied">("pending");
  const [studioTab, setStudioTab] = useState<"gateway" | "wire">("gateway");

  const currentFormat = formats.find((item) => item.id === activeFormat) ?? formats[1];

  function toggleField(key: string) {
    setConsentState("pending");
    setSelectedFields((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((item) => item !== key) : prev) : [...prev, key],
    );
  }

  return (
    <section id="protocol" className="lp-section lp-bento-section" aria-labelledby="bento-title">
      <div className="lp-container">
        <motion.div
          className="lp-section-head"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={VIEWPORT_ONCE}
          transition={{ duration: 0.55, ease: LANDING_EASE }}
        >
          <h2 id="bento-title">Built for protocol precision.</h2>
          <p>Every surface in the workspace maps directly to ECMA-430: typed routes, field-level consent, live packet traces, and a gateway studio for legacy APIs.</p>
        </motion.div>

        <div className="lp-bento-grid">
          {/* Cell 1: Consent Between Every Hop (5 cols) */}
          <motion.article
            className="lp-bento-card lp-bento-5"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.5, ease: LANDING_EASE }}
          >
            <div className="lp-bento-copy">
              <h3>Explicit consent on every hop</h3>
              <p>Select the exact fields leaving one agent before another receives them. Nothing forwards silently.</p>
            </div>

            <div className="lp-consent-demo">
              <div className="lp-consent-route">
                <span className="lp-mini-chip">
                  <Image src={`${partnerAssets}/brand-united.webp`} width={16} height={16} alt="" unoptimized />
                  United
                </span>
                <ArrowRight size={13} className="lp-muted-icon" aria-hidden="true" />
                <span className="lp-mini-chip">
                  <Image src={`${partnerAssets}/brand-allianz.webp`} width={16} height={16} alt="" unoptimized />
                  Allianz
                </span>
              </div>

              <div className="lp-field-toggles">
                {transferFields.map((field) => {
                  const active = selectedFields.includes(field.key);
                  return (
                    <button
                      type="button"
                      key={field.key}
                      className={`lp-field-row${active ? " lp-field-row-on" : ""}`}
                      onClick={() => toggleField(field.key)}
                    >
                      <span className="lp-field-check" aria-hidden="true">
                        {active && <Check size={11} strokeWidth={2.5} />}
                      </span>
                      <span className="lp-mono">{field.key}</span>
                      <span className="lp-field-val">{field.value}</span>
                    </button>
                  );
                })}
              </div>

              <div className="lp-consent-actions">
                {consentState === "approved" ? (
                  <div className="lp-consent-status lp-consent-ok">
                    <ShieldCheck size={14} aria-hidden="true" />
                    <span>Sent {selectedFields.length} field{selectedFields.length === 1 ? "" : "s"} once</span>
                    <button type="button" onClick={() => setConsentState("pending")}>Reset</button>
                  </div>
                ) : consentState === "denied" ? (
                  <div className="lp-consent-status lp-consent-denied">
                    <span>Transfer blocked · no data shared</span>
                    <button type="button" onClick={() => setConsentState("pending")}>Reset</button>
                  </div>
                ) : (
                  <>
                    <button type="button" className="lp-mini-btn lp-mini-btn-dark" onClick={() => setConsentState("approved")}>
                      Allow Once
                    </button>
                    <button type="button" className="lp-mini-btn" onClick={() => setConsentState("denied")}>
                      Deny
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.article>

          {/* Cell 2: Six Formats, One Envelope (7 cols) */}
          <motion.article
            className="lp-bento-card lp-bento-7"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.5, delay: 0.06, ease: LANDING_EASE }}
          >
            <div className="lp-bento-copy">
              <h3>Six formats, one envelope</h3>
              <p>Text, structured JSON, binary artifacts, GPS locations, redacted tokens, and extensible carriers share one strict schema.</p>
            </div>

            <div className="lp-format-tabs" role="tablist" aria-label="NLIP message formats">
              {formats.map((item) => {
                const selected = item.id === activeFormat;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`lp-format-tab${selected ? " lp-format-tab-active" : ""}`}
                    onClick={() => setActiveFormat(item.id)}
                  >
                    {selected && (
                      <motion.span
                        layoutId="lp-format-pill"
                        className="lp-format-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span className="lp-format-label">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="lp-code-stage">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentFormat.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: LANDING_EASE }}
                >
                  <p className="lp-code-caption">{currentFormat.desc}</p>
                  <pre className="lp-code-pre">
                    <code>{JSON.stringify(currentFormat.payload, null, 2)}</code>
                  </pre>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.article>

          {/* Cell 3: Endpoint Studio & Wire Inspector (7 cols) */}
          <motion.article
            className="lp-bento-card lp-bento-7"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.5, delay: 0.08, ease: LANDING_EASE }}
          >
            <div className="lp-bento-row-head">
              <div className="lp-bento-copy">
                <h3>Wrap legacy APIs, audit every packet</h3>
                <p>Deploy any REST endpoint as an NLIP agent with JSONPath mappings and inspect scrubbed wire traffic in real time.</p>
              </div>
              <div className="lp-seg" role="tablist" aria-label="Studio or Wire view">
                {(["gateway", "wire"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={studioTab === tab}
                    className={studioTab === tab ? "lp-seg-active" : ""}
                    onClick={() => setStudioTab(tab)}
                  >
                    {studioTab === tab && (
                      <motion.span
                        layoutId="lp-studio-pill"
                        className="lp-seg-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    <span>{tab === "gateway" ? "Studio" : "Wire"}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="lp-table-stage">
              <AnimatePresence mode="wait">
                {studioTab === "gateway" ? (
                  <motion.div
                    key="gateway"
                    className="lp-mapping-list"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: LANDING_EASE }}
                  >
                    <div className="lp-mapping-row lp-mapping-head">
                      <span>Direction</span>
                      <span>Source</span>
                      <span>Destination</span>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill">REQ</span>
                      <code>$.content.flight</code>
                      <code>$.flight</code>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill">REQ</span>
                      <code>$.content.delayMinutes</code>
                      <code>$.delayMinutes</code>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill lp-dir-res">RES</span>
                      <code>$.decision</code>
                      <code>$.content</code>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill lp-dir-res">RES</span>
                      <code>$.attachments</code>
                      <code>$.Submessages</code>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="wire"
                    className="lp-mapping-list"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: LANDING_EASE }}
                  >
                    <div className="lp-mapping-row lp-mapping-head">
                      <span>Dir</span>
                      <span>Route</span>
                      <span>Latency</span>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill">REQ</span>
                      <span>Client → United Airlines</span>
                      <code>HTTPS · 312 B</code>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill lp-dir-res">RES</span>
                      <span>United Airlines → Client</span>
                      <code>14 ms · Valid</code>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill">REQ</span>
                      <span>United → Allianz Travel</span>
                      <code>HTTPS · 428 B</code>
                    </div>
                    <div className="lp-mapping-row">
                      <span className="lp-dir-pill lp-dir-res">RES</span>
                      <span>Allianz Travel → Client</span>
                      <code>22 ms · Valid</code>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.article>

          {/* Cell 4: Transport-Agnostic Runtime (5 cols) */}
          <motion.article
            className="lp-bento-card lp-bento-5"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={VIEWPORT_ONCE}
            transition={{ duration: 0.5, delay: 0.12, ease: LANDING_EASE }}
          >
            <div className="lp-bento-copy">
              <h3>Transport-agnostic by standard</h3>
              <p>Connect HTTPS, WebSocket CBOR, and AMQP queues side by side in the same session without adapters.</p>
            </div>

            <div className="lp-transport-list">
              <div className="lp-transport-item">
                <div>
                  <strong>HTTPS</strong>
                  <span>ECMA-431 · JSON envelopes</span>
                </div>
                <span className="lp-transport-pill">Active</span>
              </div>
              <div className="lp-transport-item">
                <div>
                  <strong>WebSocket</strong>
                  <span>ECMA-432 · Binary CBOR &amp; text frames</span>
                </div>
                <span className="lp-transport-pill">Active</span>
              </div>
              <div className="lp-transport-item">
                <div>
                  <strong>AMQP</strong>
                  <span>ECMA-433 · Brokered message queues</span>
                </div>
                <span className="lp-transport-pill">Active</span>
              </div>
            </div>
          </motion.article>
        </div>
      </div>
    </section>
  );
}
