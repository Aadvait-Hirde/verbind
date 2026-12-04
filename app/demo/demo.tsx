"use client";

import { ArrowRight, FileJson, Globe2, Plane, ShieldCheck } from "lucide-react";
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

const overviewSteps = [
  ["Inspect Live Telemetry", "United Airlines, FAA Airspace, BART Transit, Hilton, and Uber report live disruption state."],
  ["Approve Cross-Vendor Consent", "Review the exact JSON fields before sharing United’s delay receipt with Allianz Travel."],
  ["Explore The 9-Agent Graph", "Open Workbench to inspect PDFs, route payouts to Stripe Treasury, and reconcile in SAP Concur."],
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
      <span><Image src={`${partnerAssets}/brand-united.webp`} width={26} height={26} alt="" unoptimized /> United Airlines</span>
      <Icon glyph={ArrowRight} size={18} />
      <span><Image src={`${partnerAssets}/brand-allianz.webp`} width={26} height={26} alt="" unoptimized /> Allianz Travel</span>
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
  const [error, setError] = useState("");
  const request = useRef("");

  async function start(fresh = false) {
    setPending(true);
    setError("");
    try {
      if (fresh || !request.current) request.current = crypto.randomUUID();
      const started = await sendCommand({ type: "demo", commandId: request.current });
      if (!started.sessionId || !started.runId || !started.demo) throw new Error("The demo runtime did not return a session.");
      sessionStorage.setItem(selectedSessionKey, started.sessionId);
      const receipt = await waitForRun(started.sessionId, started.runId);
      if (!receipt) throw new Error("No receipt was returned.");
      const next = await sendCommand({ type: "transfer.propose", sessionId: started.sessionId, messageId: receipt.id, destinationId: started.demo.destinationId, position: 0 });
      if (!next.proposal) throw new Error("The transfer could not be prepared.");
      setSession(started.sessionId);
      setProposal(next.proposal);
      setStep(2);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The travel demo could not start.");
    } finally {
      setPending(false);
    }
  }

  async function decide(approval: "once" | "deny") {
    if (!proposal) return;
    setPending(true);
    setError("");
    try {
      const sent = await sendCommand({ type: "transfer.decide", sessionId: session, proposalId: proposal.id, digest: proposal.digest, decision: approval });
      if (approval === "deny") {
        setProposal({ ...proposal, status: "denied" });
        return;
      }
      if (!sent.runId) throw new Error("The transfer did not return a run ID.");
      const result = await waitForRun(session, sent.runId);
      if (!result) throw new Error("Allianz Travel finished without a decision. Open Workbench to inspect the request.");
      setDecision(result);
      setStep(3);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The transfer failed.");
    } finally {
      setPending(false);
    }
  }

  async function openWorkspace() {
    if (session) await getSnapshot(session).catch(() => {});
    router.push("/workspace");
  }

  const title = step === 1 ? "See Nine Agents\nRecover One Flight" : step === 2 ? "Review Your\nFirst Transfer" : "Claim Approved\nAcross Vendors";

  return (
    <main className="demo">
      <header className="demo-header">
        <Brand />
        <Link href="/workspace" className="button">{step === 3 ? "Open Workbench" : "Skip Demo"}</Link>
      </header>
      <div className="demo-grid" key={step}>
        <section className="demo-copy" aria-labelledby="demo-title">
          <div className="demo-progress">
            <span aria-hidden="true">{[1, 2, 3].map((index) => <i className={index <= step ? "step-seen" : ""} key={index} />)}</span>
            Step {step} of 3
          </div>
          <h1 id="demo-title">{title}</h1>
          {step === 1 && (
            <>
              <p>Orchestrate a live international disruption across United Airlines, FAA Airspace, BART, Hilton, Allianz, Uber, Stripe, SAP Concur, and OpenAI Concierge over real NLIP envelopes.</p>
              <div className="demo-options">
                <button className="demo-option demo-option-primary" disabled={pending} onClick={() => void start()}>
                  <Plane size={22} />
                  <span>
                    <strong>{pending ? "Connecting 9 Live Vendor Agents…" : "Launch 9-Agent Disruption Demo"}</strong>
                    <small>Live HTTPS &amp; WebSocket NLIP exchange with real PDF receipts.</small>
                  </span>
                  <ArrowRight size={18} />
                </button>
                <Link className="demo-option" href="/workspace#connect">
                  <Globe2 size={22} />
                  <span>
                    <strong>Connect Your Own Endpoint</strong>
                    <small>Bring any ECMA-430 NLIP URL or manifest.</small>
                  </span>
                  <ArrowRight size={18} />
                </Link>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <p>Review the verified United Airlines delay receipt before granting Allianz Travel consent to process the claim.</p>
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
                    {pending ? "Waiting For Allianz Travel…" : "Allow Once And Send"}
                  </Button>
                  <Button onClick={() => void decide("deny")} disabled={pending}>Deny</Button>
                </div>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <p>Allianz Travel approved the $450 claim and issued a signed PDF determination. Open Workbench to explore all 9 connected vendor nodes, inspect live wire packets, and route payouts to Stripe Treasury or SAP Concur.</p>
              <div className="demo-actions">
                <Button kind="primary" onClick={() => void openWorkspace()}>Open 9-Agent Workbench <ArrowRight /></Button>
              </div>
            </>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>

        <section className={`panel demo-panel${step === 1 ? " demo-overview" : ""}`} aria-label={step === 1 ? "Travel demo overview" : "Transfer details"}>
          {step === 1 && (
            <>
              <h2>SFO → Tokyo Disruption Recovery</h2>
              <p className="demo-example"><span className="sr-only">Sample flight </span>UA 837 · SFO to NRT · +165 min mechanical delay</p>
              <DemoParties />
              <ol className="demo-overview-steps" role="list">
                {overviewSteps.map(([name, detail], index) => (
                  <li key={name}>
                    <span aria-hidden="true">{index + 1}</span>
                    <div><strong>{name}</strong><p>{detail}</p></div>
                  </li>
                ))}
              </ol>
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
                      <Icon glyph={ShieldCheck} size={22} />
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
