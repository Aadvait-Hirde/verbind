"use client";

import { ArrowRight, FileJson, Loader2, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Brand, partnerAssets } from "../_components/brand";
import { Button, Icon } from "../design-system/primitives";
import { getSnapshot, selectedSessionKey, sendCommand, waitForRun } from "../workspace/api";
import { RenderPart } from "../workspace/artifacts";
import { type Proposal, type Result } from "../workspace/model";
import { Code } from "../workspace/ui";

const scenarioStages = [
  {
    step: "01",
    title: "Detect",
    nodes: [
      { name: "United Airlines", role: "UA 837 delay receipt", logo: `${partnerAssets}/brand-united.webp` },
      { name: "FAA Airspace", role: "SFO ground delay pin", logo: `${partnerAssets}/brand-faa.svg` },
      { name: "BART Transit", role: "31 min express rail", logo: `${partnerAssets}/brand-bart.webp` },
    ],
  },
  {
    step: "02",
    title: "Recover",
    nodes: [
      { name: "Allianz Travel", role: "$450 claim decision", logo: `${partnerAssets}/brand-allianz.webp` },
      { name: "Hilton Hotels", role: "Union Square suite hold", logo: `${partnerAssets}/brand-hilton.webp` },
      { name: "Uber Business", role: "Curbside Black Car", logo: `${partnerAssets}/brand-uber.svg` },
    ],
  },
  {
    step: "03",
    title: "Settle",
    nodes: [
      { name: "Stripe Treasury", role: "Instant Apple Pay card", logo: `${partnerAssets}/brand-stripe.svg` },
      { name: "SAP Concur", role: "$0 net expense audit", logo: `${partnerAssets}/brand-concur.svg` },
      { name: "OpenAI Concierge", role: "Executive action brief", logo: `${partnerAssets}/brand-openai.webp` },
    ],
  },
];

function FlightReceipt({ content }: { content: unknown }) {
  const receipt = content && typeof content === "object" ? content as Record<string, unknown> : {};
  const route = typeof receipt.origin === "string" && typeof receipt.destination === "string" ? `${receipt.origin} → ${receipt.destination}` : "—";
  const delay = typeof receipt.delayMinutes === "number" ? receipt.delayMinutes : null;
  const delayLabel = delay === null ? "—" : delay < 60 ? `${delay} m` : `${Math.floor(delay / 60)} h ${delay % 60} m`;
  return (
    <div className="demo-receipt">
      <div className="agent-inline"><Icon glyph={FileJson} size={18} /><strong>Flight Delay Receipt</strong></div>
      <dl className="demo-receipt-grid">
        <div><dt>Flight</dt><dd>{String(receipt.flight ?? "—")}</dd></div>
        <div><dt>Route</dt><dd>{route}</dd></div>
        <div><dt>Reported Delay</dt><dd>{delayLabel}</dd></div>
      </dl>
    </div>
  );
}

function DemoParties() {
  return (
    <div className="demo-parties">
      <span>
        <span className="demo-party-logo"><Image src={`${partnerAssets}/brand-united.webp`} width={24} height={24} alt="" unoptimized /></span>
        United Airlines
      </span>
      <Icon glyph={ArrowRight} size={16} />
      <span>
        <span className="demo-party-logo"><Image src={`${partnerAssets}/brand-allianz.webp`} width={24} height={24} alt="" unoptimized /></span>
        Allianz Travel
      </span>
    </div>
  );
}

export function Demo() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [session, setSession] = useState("");
  const [proposal, setProposal] = useState<Proposal>();
  const [decision, setDecision] = useState<Result>();
  const [pending, setPending] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState("");
  const [error, setError] = useState("");
  const request = useRef("");

  async function start(fresh = false) {
    setPending(true);
    setError("");
    setPhaseLabel("Connecting 9 vendor agents…");
    try {
      if (fresh || !request.current) request.current = crypto.randomUUID();
      const started = await sendCommand({ type: "demo", commandId: request.current });
      if (!started.sessionId || !started.runId || !started.demo) throw new Error("The demo runtime did not return a session.");
      sessionStorage.setItem(selectedSessionKey, started.sessionId);
      setPhaseLabel("Fetching United UA 837 receipt…");
      const receipt = await waitForRun(started.sessionId, started.runId);
      if (!receipt) throw new Error("No receipt was returned.");
      setPhaseLabel("Preparing Allianz consent preview…");
      const next = await sendCommand({ type: "transfer.propose", sessionId: started.sessionId, messageId: receipt.id, destinationId: started.demo.destinationId, position: 0 });
      if (!next.proposal) throw new Error("The transfer could not be prepared.");
      setSession(started.sessionId);
      setProposal(next.proposal);
      setStep(2);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The travel demo could not start.");
    } finally {
      setPending(false);
      setPhaseLabel("");
    }
  }

  async function decide(approval: "once" | "deny") {
    if (!proposal) return;
    setPending(true);
    setError("");
    setPhaseLabel(approval === "once" ? "Sending receipt to Allianz Travel…" : "Recording denial…");
    try {
      const sent = await sendCommand({ type: "transfer.decide", sessionId: session, proposalId: proposal.id, digest: proposal.digest, decision: approval });
      if (approval === "deny") {
        setProposal({ ...proposal, status: "denied" });
        return;
      }
      if (!sent.runId) throw new Error("The transfer did not return a run ID.");
      setPhaseLabel("Waiting for Allianz claim decision…");
      const result = await waitForRun(session, sent.runId);
      if (!result) throw new Error("Allianz Travel finished without a decision. Open Workbench to inspect the request.");
      setDecision(result);
      setStep(3);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The transfer failed.");
    } finally {
      setPending(false);
      setPhaseLabel("");
    }
  }

  async function openWorkspace() {
    if (session) await getSnapshot(session).catch(() => {});
    router.push("/workspace");
  }

  const title = step === 1 ? "Nine Agents,\nOne Recovery" : step === 2 ? "Review Your\nFirst Transfer" : "Claim Approved\nAcross Vendors";

  return (
    <main className="demo">
      <header className="demo-header">
        <Brand />
        <Link href="/workspace" className="button">{step === 3 ? "Open Workbench" : "Skip Demo"}</Link>
      </header>
      <div className="demo-grid demo-grid-wide" key={step}>
        <section className="demo-copy" aria-labelledby="demo-title">
          <div className="demo-progress">
            <span aria-hidden="true">{[1, 2, 3].map((index) => <i className={index <= step ? "step-seen" : ""} key={index} />)}</span>
            Step {step} of 3
          </div>
          <h1 id="demo-title">{title}</h1>
          {step === 1 && (
            <>
              <p>
                Maya Chen is at SFO Gate G9 waiting for United UA 837 to Tokyo when a mechanical inspection delays departure by 2 hours 45 minutes.
                Instead of juggling nine separate apps, insurance portals, and expense receipts, Verbind coordinates every vendor agent through one consent-gated workspace.
              </p>
              <div className="demo-launch-wrap">
                <button
                  type="button"
                  className="demo-launch-btn"
                  disabled={pending}
                  onClick={() => void start()}
                >
                  {pending ? (
                    <>
                      <Loader2 size={16} className="node-spinner" aria-hidden="true" />
                      <span>{phaseLabel || "Starting Demo…"}</span>
                    </>
                  ) : (
                    <>
                      <span>Launch Disruption Demo</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <p>Review United’s verified delay receipt before granting Allianz Travel permission to adjudicate the claim.</p>
              {proposal?.status === "denied" ? (
                <>
                  <p role="status">Transfer denied. Allianz Travel received no receipt.</p>
                  <div className="demo-actions">
                    <Button kind="primary" onClick={() => void start(true)} disabled={pending}>Request A Fresh Receipt</Button>
                  </div>
                </>
              ) : (
                <div className="demo-actions">
                  <Button kind="primary" onClick={() => void decide("once")} disabled={pending}>
                    {pending ? <><Loader2 size={14} className="node-spinner" /> {phaseLabel || "Sending…"}</> : "Allow Once And Send"}
                  </Button>
                  <Button onClick={() => void decide("deny")} disabled={pending}>Deny</Button>
                </div>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <p>Allianz Travel approved the $450 claim and attached a signed PDF determination. Open Workbench to inspect the live 9-agent graph, route payouts to Stripe Treasury, and reconcile with SAP Concur.</p>
              <div className="demo-actions">
                <Button kind="primary" onClick={() => void openWorkspace()}>Open Workbench <ArrowRight /></Button>
              </div>
            </>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>

        <section className={`panel demo-panel${step === 1 ? " demo-scenario-card" : ""}`} aria-label={step === 1 ? "Scenario workflow graph" : "Transfer details"}>
          {step === 1 && (
            <>
              <div className="demo-scenario-head">
                <div>
                  <h2>SFO → Tokyo Disruption Recovery</h2>
                  <p className="demo-example">United UA 837 · +165 min Delay · Gate G9</p>
                </div>
                <span className="status status-neutral">9 NLIP Agents</span>
              </div>

              <div className="demo-chain" role="list" aria-label="Multi-vendor workflow chain">
                {scenarioStages.map((stage, stageIdx) => (
                  <div className="demo-chain-column" key={stage.step} role="listitem">
                    <div className="demo-chain-stage-head">
                      <span className="mono">{stage.step}</span>
                      <strong>{stage.title}</strong>
                    </div>
                    <div className="demo-chain-nodes">
                      {stage.nodes.map((node) => (
                        <div className="demo-chain-node" key={node.name}>
                          <span className="demo-chain-logo">
                            <Image src={node.logo} width={26} height={26} alt="" unoptimized />
                          </span>
                          <div className="demo-chain-node-copy">
                            <strong>{node.name}</strong>
                            <small>{node.role}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                    {stageIdx < scenarioStages.length - 1 && (
                      <span className="demo-chain-arrow" aria-hidden="true">
                        <ArrowRight size={15} strokeWidth={1.75} />
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <p className="demo-scenario-footer">
                Every service exposes an open NLIP endpoint — either natively or wrapped via Endpoint Studio — while Verbind discovers capabilities, enforces user consent between hops, and audits every packet.
              </p>
            </>
          )}
          {step === 2 && (
            <>
              <h2>Transfer Preview</h2>
              <DemoParties />
              <FlightReceipt content={proposal?.payload.Content} />
              <details className="demo-exact-payload">
                <summary>View exact NLIP payload being shared</summary>
                <div style={{ marginTop: 10 }}>
                  <Code value={proposal?.payload.Content} label="ECMA-430 · FLIGHT DELAY RECEIPT" />
                </div>
              </details>
            </>
          )}
          {step === 3 && (
            <>
              <h2>Claim Decision</h2>
              {decision?.parts.map((part, index) => {
                const content = part.Content && typeof part.Content === "object" ? part.Content as Record<string, unknown> : null;
                if (!part.artifact && content?.status === "approved" && typeof content.amount === "number") {
                  return (
                    <div key={index} className="demo-decision">
                      <Icon glyph={ShieldCheck} size={20} />
                      <strong>Delay Claim Approved</strong>
                      <span>{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(content.amount)}</span>
                    </div>
                  );
                }
                return <RenderPart key={index} part={part} />;
              })}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
