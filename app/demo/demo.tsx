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
  ["Review a receipt", "See the flight, route, and reported delay."],
  ["Approve the transfer", "Choose whether Allianz Travel can receive the receipt."],
  ["Read the decision", "See the claim decision the agent sends back."],
];

function FlightReceipt({ content }: { content: unknown }) {
  const receipt = content && typeof content === "object" ? content as Record<string, unknown> : {};
  const route = typeof receipt.origin === "string" && typeof receipt.destination === "string" ? `${receipt.origin} → ${receipt.destination}` : "—";
  const delay = typeof receipt.delayMinutes === "number" ? receipt.delayMinutes : null;
  const delayLabel = delay === null ? "—" : delay < 60 ? `${delay} m` : `${Math.floor(delay / 60)} h ${delay % 60} m`;
  return <div className="demo-receipt">
    <div className="agent-inline"><Icon glyph={FileJson} size={18} /><strong>Flight delay receipt</strong></div>
    <dl className="demo-receipt-grid"><div><dt>Flight</dt><dd>{String(receipt.flight ?? "—")}</dd></div><div><dt>Route</dt><dd>{route}</dd></div><div><dt>Reported delay</dt><dd>{delayLabel}</dd></div></dl>
  </div>;
}

function DemoParties({ sample = false }: { sample?: boolean }) {
  return <div className="demo-parties">
    <span>{sample && <Image src={`${partnerAssets}/brand-united.webp`} width={30} height={30} alt="" unoptimized />}{sample ? "United Airlines" : "Airline Ops"}</span>
    <Icon glyph={ArrowRight} size={18} />
    <span>{sample && <Image src={`${partnerAssets}/brand-allianz.webp`} width={30} height={30} alt="" unoptimized />}{sample ? "Allianz Travel" : "Travel Claims"}</span>
  </div>;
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
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The travel demo could not start."); }
    finally { setPending(false); }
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
      if (!result) throw new Error("Travel Claims finished without a decision. Open Workbench to inspect the request.");
      setDecision(result);
      setStep(3);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The transfer failed."); }
    finally { setPending(false); }
  }

  async function openWorkspace() {
    if (session) await getSnapshot(session).catch(() => {});
    router.push("/workspace");
  }

  const title = step === 1 ? "See agents\nwork together" : step === 2 ? "Review your\nfirst transfer" : "Your first transfer\nis complete";
  return <main className="demo">
    <header className="demo-header"><Brand /><Link href="/workspace" className="button">{step === 3 ? "Open Workbench" : "Skip demo"}</Link></header>
    <div className="demo-grid" key={step}>
      <section className="demo-copy" aria-labelledby="demo-title">
        <div className="demo-progress"><span aria-hidden="true">{[1, 2, 3].map((index) => <i className={index <= step ? "step-seen" : ""} key={index} />)}</span>Step {step} of 3</div>
        <h1 id="demo-title">{title}</h1>
        {step === 1 && <>
          <p>Send a synthetic flight delay receipt from Airline Ops to Travel Claims and watch the agents exchange results.</p>
          <div className="demo-options">
            <button className="demo-option demo-option-primary" disabled={pending} onClick={() => void start()}><Plane size={22} /><span><strong>{pending ? "Connecting demo agents…" : "Start the travel demo"}</strong><small>Explore with a synthetic receipt.</small></span><ArrowRight size={18} /></button>
            <Link className="demo-option" href="/workspace#connect"><Globe2 size={22} /><span><strong>Connect an endpoint</strong><small>Bring your own NLIP URL or manifest.</small></span><ArrowRight size={18} /></Link>
          </div>
        </>}
        {step === 2 && <>
          <p>Review the agent result and the destination before you send it.</p>
          {proposal?.status === "denied" ? <><p role="status">Transfer denied. The claims endpoint received no receipt.</p><div className="demo-actions"><button className="button button-primary" onClick={() => void start(true)} disabled={pending}>Request a fresh receipt</button></div></>
            : <div className="demo-actions"><Button kind="primary" onClick={() => void decide("once")} disabled={pending}>{pending ? "Waiting for Travel Claims…" : "Allow once and send"}</Button><Button onClick={() => void decide("deny")} disabled={pending}>Deny</Button></div>}
        </>}
        {step === 3 && <><p>Travel Claims returned a decision. You can inspect the request, response, and consent record in Workbench.</p><div className="demo-actions"><button className="button button-primary" onClick={() => void openWorkspace()}>Open Workbench <ArrowRight /></button></div></>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
      <section className={`panel demo-panel${step === 1 ? " demo-overview" : ""}`} aria-label={step === 1 ? "Travel demo overview" : "Transfer details"}>
        {step === 1 && <><h2>A delayed flight, two agents</h2><p className="demo-example"><span className="sr-only">Sample flight </span>UA 2611 · SFO to EWR</p>
          <DemoParties sample />
          <ol className="demo-overview-steps" role="list">{overviewSteps.map(([name, detail], index) => <li key={name}>
            <span aria-hidden="true">{index + 1}</span><div><strong>{name}</strong><p>{detail}</p></div>
          </li>)}</ol></>}
        {step === 2 && <><h2>Transfer preview</h2><DemoParties />
          <FlightReceipt content={proposal?.payload.Content} />
          <details className="demo-exact-payload"><summary>View exact fields being shared</summary><Code value={proposal?.payload.Content} /></details></>}
        {step === 3 && <><h2>Claim decision</h2>{decision?.parts.map((part, index) => {
          const content = part.Content && typeof part.Content === "object" ? part.Content as Record<string, unknown> : null;
          if (!part.artifact && content?.status === "approved" && typeof content.amount === "number") return <div key={index} className="demo-decision"><Icon glyph={ShieldCheck} size={22} /><strong>Delay claim approved</strong><span>{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(content.amount)}</span></div>;
          return <RenderPart key={index} part={part} />;
        })}</>}
      </section>
    </div>
  </main>;
}
