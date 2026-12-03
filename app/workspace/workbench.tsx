"use client";

import { Background, BackgroundVariant, Controls, Handle, Position, ReactFlow, useNodesState, type Connection, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { ArrowRight, Ellipsis, FileJson, Info, Plus, Send, Shield } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { fileMessage, RenderPart, ResultViewer } from "./artifacts";
import { waitForRun } from "./api";
import { useOlderRecords } from "./history";
import { formatSchema, formatTime, plainText, type Agent, type Envelope, type Format, type Proposal, type Result, type WorkspaceSession } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, Code, Empty, Modal, Status } from "./ui";

type Action = { type: "agent" | "request"; agent: Agent } | { type: "result"; result: Result } |
  { type: "transfer"; result: Result; position: number } | { type: "suggestion"; proposal: Proposal };
type AgentNode = Node<{ agent: Agent; result?: Result; action: (value: Action) => void }, "agent">;
const nodeTypes = { agent: AgentCard };

export function WorkbenchTabs({ current }: { current: "canvas" | "activity" | "wire" }) {
  return <nav className="tabs" aria-label="Workbench view">
    <Link href="/workspace" aria-current={current === "canvas" ? "page" : undefined}><span className="desktop-canvas-name">Canvas</span><span className="mobile-canvas-name">Agents</span></Link>
    <Link href="/workspace/activity" aria-current={current === "activity" ? "page" : undefined}>Activity</Link>
    <Link href="/workspace/wire" aria-current={current === "wire" ? "page" : undefined}>Wire Inspector</Link>
  </nav>;
}

function ResultSummary({ result }: { result: Result }) {
  const part = result.parts[0];
  const value = part.Content;
  if (value && typeof value === "object" && "flight" in value && "delayMinutes" in value && typeof value.delayMinutes === "number") {
    return <div className="flight-status"><span className="mono">{String(value.flight)}{"origin" in value ? ` · ${value.origin}` : ""}{"destination" in value ? ` → ${value.destination}` : ""}</span>
      <div className="row-between"><strong>Departure delayed</strong><span className="status status-warning">+{value.delayMinutes} min</span></div></div>;
  }
  if (value && typeof value === "object" && "status" in value && "amount" in value && typeof value.amount === "number") {
    return <div className="row-between claim-summary"><strong>{value.status === "approved" ? "Claim approved" : "Claim decision"}</strong>
      <span className="status status-success">{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value.amount)}</span></div>;
  }
  if (value && typeof value === "object" && "travelMinutes" in value && "origin" in value && "destination" in value) {
    return <div className="row-between"><strong>{String(value.origin)} → {String(value.destination)}</strong><span className="mono">{String(value.travelMinutes)} min</span></div>;
  }
  if (part.Format === "structured" && value && typeof value === "object") {
    const fields = Object.entries(value).filter(([, item]) => typeof item === "string" || typeof item === "number").slice(0, 4);
    return <dl className="agent-fields">{fields.map(([name, item]) => <div key={name}><dt>{name.replace(/([a-z])([A-Z])/g, "$1 $2")}</dt><dd>{String(item)}</dd></div>)}</dl>;
  }
  return typeof value === "string" ? <p className="agent-snippet">{value}</p> : null;
}

function AgentCard({ data }: NodeProps<AgentNode>) {
  const { agent, result, action } = data;
  return <article className="agent-card flow-card">
    <div className="agent-card-head"><AgentIcon /><h2>{agent.name}</h2><span className={`connection-dot${agent.status !== "connected" ? " ready-dot" : ""}`} title={agent.status ?? "Ready"} />
      <div className="agent-card-options">
        <button type="button" className="icon-button nodrag" aria-label={`${agent.name} capabilities`} onClick={() => action({ type: "agent", agent })}><Info /></button>
        <button type="button" className="icon-button nodrag" aria-label={`Send to ${agent.name}`} onClick={() => action({ type: "request", agent })}><Send /></button>
      </div>
    </div>
    {result ? <>
      <ResultSummary result={result} />
      <div className="artifact-row row-between">
        <button className="table-item nodrag" onClick={() => action({ type: "result", result })}><FileJson size={15} /> {result.parts[0]?.Label ?? "View result"}</button>
        <button className="button button-small nodrag" disabled={result.parts[0]?.Format === "token"} onClick={() => action({ type: "transfer", result, position: 0 })}>Route</button>
      </div>
    </> : <p className="muted">{agent.description}</p>}
    <div className="flow-ports">{agent.formats.filter((format) => format !== "token").map((format) => (
      <div className="flow-port" key={format}>
        <Handle id={format} position={Position.Left} type="target" title={`Receive ${format}`} />
        <span>{format}</span>
        <Handle id={format} position={Position.Right} type="source" title={`Send ${format}`} />
      </div>
    ))}</div>
  </article>;
}

function AgentCanvas({ session, action }: { session: WorkspaceSession; action: (value: Action) => void }) {
  const { perform } = useWorkspace();
  const [list, setList] = useState(false);
  const [focusedEdge, setFocusedEdge] = useState("");
  const [createRoute, setCreateRoute] = useState(false);
  const moving = useRef("");
  const [nodes, setNodes, onNodesChange] = useNodesState<AgentNode>([]);
  const graph = useMemo(() => session.agents.map((agent, index): AgentNode => {
    const position = session.nodes.find(({ endpointId }) => endpointId === agent.id) ?? { x: index * 360, y: 50 };
    return { id: agent.id, type: "agent", position: { x: position.x, y: position.y },
      data: { agent, result: session.results.find(({ endpointId }) => endpointId === agent.id), action } };
  }), [session.agents, session.nodes, session.results, action]);

  useEffect(() => {
    setNodes((current) => graph.map((node) => {
      const old = current.find(({ id }) => id === node.id);
      return old && moving.current === node.id ? { ...node, position: old.position, dragging: true } : node;
    }));
  }, [graph, setNodes]);

  const edges = session.edges.map((edge): Edge => {
    const proposal = session.proposals.find(({ edgeId }) => edgeId === edge.id);
    return { id: edge.id, source: edge.sourceId, target: edge.destinationId, sourceHandle: edge.format,
      targetHandle: edge.format, label: proposal ? `${edge.format} · ${proposal.status.replaceAll("_", " ")}` : edge.format,
      animated: proposal?.status === "sending", style: { stroke: focusedEdge === edge.id ? "#5534d8" : "#8476ad", strokeDasharray: proposal?.status === "delivered" ? undefined : "5 3" } };
  });

  function connect(value: Connection) {
    const format = formatSchema.safeParse(value.sourceHandle);
    if (!format.success || value.sourceHandle !== value.targetHandle || value.source === value.target) return;
    perform({ type: "route.create", sessionId: session.id, sourceId: value.source, destinationId: value.target, format: format.data, revision: session.graphRevision });
  }

  return <>
    <div className="canvas-controls">
      {session.agents.length > 1 && <button className="button button-small" onClick={() => setCreateRoute(true)}>Add Route</button>}
      <button className="button button-small canvas-mode" aria-pressed={list} onClick={() => setList(!list)}>{list ? "Show canvas" : "Show list"}</button>
      {focusedEdge && session.edges.some(({ id }) => id === focusedEdge) && <button className="button button-small" onClick={() => {
        perform({ type: "route.remove", sessionId: session.id, edgeId: focusedEdge, revision: session.graphRevision }); setFocusedEdge("");
      }}>Remove selected route</button>}
    </div>
    {!list && <div className="flow-canvas" aria-label="Agent canvas">
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onConnect={connect}
        fitView={!session.viewport} defaultViewport={session.viewport} minZoom={0.25} maxZoom={2} onlyRenderVisibleElements={nodes.length > 40} deleteKeyCode={null}
        isValidConnection={(value) => value.source !== value.target && value.sourceHandle !== null && value.sourceHandle === value.targetHandle}
        onMoveEnd={(event, viewport) => { if (event) perform({ type: "canvas.viewport", sessionId: session.id, viewport }); }}
        onNodeDragStart={(_, node) => { moving.current = node.id; }}
        onNodeDragStop={(_, node) => { moving.current = ""; perform({ type: "node.move", sessionId: session.id, endpointId: node.id,
          x: node.position.x, y: node.position.y, revision: session.graphRevision }); }}
        onEdgeClick={(_, edge) => setFocusedEdge(edge.id)} onPaneClick={() => setFocusedEdge("")}>
        <Background variant={BackgroundVariant.Dots} gap={17} color="#d1cadd" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>}
    {createRoute && <RouteForm session={session} close={() => setCreateRoute(false)} />}
    <div className={`agent-list${list ? " agent-list-visible" : ""}`}>
      {graph.map(({ id, data }) => <article key={id} className="agent-card">
        <div className="agent-card-head"><AgentIcon /><h2>{data.agent.name}</h2></div>
        {data.result && <ResultSummary result={data.result} />}
        <div className="card-actions"><button className="button button-small" onClick={() => action({ type: "agent", agent: data.agent })}>Capabilities</button>
          <button className="button button-small" onClick={() => action({ type: "request", agent: data.agent })}>Send</button>
          {data.result && <button className="button button-small" onClick={() => action({ type: "result", result: data.result! })}>View result</button>}
        </div>
      </article>)}
    </div>
  </>;
}

function RouteForm({ session, close }: { session: WorkspaceSession; close: () => void }) {
  const { command } = useWorkspace();
  const [sourceId, setSourceId] = useState(session.agents[0]?.id ?? "");
  const [destinationId, setDestinationId] = useState(session.agents[1]?.id ?? "");
  const [selected, setSelected] = useState<Format>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const source = session.agents.find(({ id }) => id === sourceId);
  const destination = session.agents.find(({ id }) => id === destinationId);
  const compatible = source?.formats.filter((format) => format !== "token" && destination?.formats.includes(format)) ?? [];
  const format = selected && compatible.includes(selected) ? selected : compatible[0];
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!format) return;
    setPending(true);
    setError("");
    try {
      await command({ type: "route.create", sessionId: session.id, sourceId, destinationId, format, revision: session.graphRevision }, { quiet: true });
      close();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The route could not be saved."); }
    finally { setPending(false); }
  }
  return <Modal title="Add Route" description="Matching results will appear as suggested transfers." onClose={close}>
    <form className="stack-form" onSubmit={save}>
      <label className="field-label">From<select value={sourceId} onChange={(event) => { setSourceId(event.target.value); if (event.target.value === destinationId) setDestinationId(session.agents.find(({ id }) => id !== event.target.value)?.id ?? ""); }}>
        {session.agents.map((agent) => <option value={agent.id} key={agent.id}>{agent.name}</option>)}
      </select></label>
      <label className="field-label">To<select value={destinationId} onChange={(event) => setDestinationId(event.target.value)}>
        {session.agents.filter(({ id }) => id !== sourceId).map((agent) => <option value={agent.id} key={agent.id}>{agent.name}</option>)}
      </select></label>
      <label className="field-label">Format<select value={format ?? ""} onChange={(event) => setSelected(event.target.value as Format)} disabled={!compatible.length}>
        {compatible.length ? compatible.map((entry) => <option key={entry}>{entry}</option>) : <option value="">No matching ports</option>}
      </select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="button button-primary" disabled={pending || !format}>Save Route</button></div>
    </form>
  </Modal>;
}

export function Workbench({ activity = false }: { activity?: boolean }) {
  const { session, createSession, setConnectOpen, workspace } = useWorkspace();
  const [overlay, setOverlay] = useState<Action | null>(null);
  const close = () => setOverlay(null);
  const suggestions = session.proposals.filter(({ status }) => status === "pending");
  // Guest workspaces hold only the travel demo, so a new guest session starts from the demo page.
  const restart = workspace.guest
    ? <Link className="button button-primary" href="/demo">Restart Travel Demo</Link>
    : <button className="button button-primary" onClick={createSession}>New Session</button>;
  return <>
    <div className="page-heading"><h1>{session.name}</h1><div className="heading-actions">
      <Link href="/workspace/settings" className="button identity-button"><Shield size={14} /> Anonymous</Link>
      <details className="toolbar-menu"><summary className="icon-button" aria-label="Session options"><Ellipsis /></summary><div className="menu-popover">{!workspace.guest && <button onClick={createSession}>New Session</button>}<Link href="/workspace/sessions">Session overview</Link></div></details>
    </div></div>
    <WorkbenchTabs current={activity ? "activity" : "canvas"} />
    {activity ? <ActivityTable /> : session.ended ? <Empty title="Session ended">{restart}</Empty>
      : session.agents.length ? <>
        {suggestions.length > 0 && <div className="suggestion-strip"><strong>Suggested transfers</strong>{suggestions.map((proposal) => <button className="button button-small" key={proposal.id} onClick={() => setOverlay({ type: "suggestion", proposal })}>Review {proposal.payload.Label ?? proposal.payload.Format} <ArrowRight /></button>)}</div>}
        <AgentCanvas key={session.id} session={session} action={setOverlay} />
      </> : <div className="canvas canvas-empty"><Empty title="Connect Your First Agent" detail="Add an endpoint or start with the travel demo."><span className="empty-actions"><button className="button button-primary" onClick={() => setConnectOpen(true)}><Plus /> Connect an Agent</button><Link className="button" href="/demo">Try Travel Demo</Link></span></Empty></div>}
    {overlay?.type === "agent" && <Capabilities agent={overlay.agent} close={close} send={() => setOverlay({ type: "request", agent: overlay.agent })} />}
    {overlay?.type === "request" && <Request agent={overlay.agent} close={close} openResult={(result) => setOverlay({ type: "result", result })} />}
    {overlay?.type === "result" && <ResultViewer result={overlay.result} close={close} route={(position) => setOverlay({ type: "transfer", result: overlay.result, position })} />}
    {overlay?.type === "transfer" && <Transfer result={overlay.result} position={overlay.position} close={close} />}
    {overlay?.type === "suggestion" && <Transfer initial={overlay.proposal} close={close} />}
  </>;
}

function Capabilities({ agent, close, send }: { agent: Agent; close: () => void; send: () => void }) {
  const { session, command, workspace } = useWorkspace();
  const [error, setError] = useState("");
  function disconnect() {
    setError("");
    void command({ type: "agent.disconnect", sessionId: session.id, endpointId: agent.id }, { quiet: true }).then(close)
      .catch((problem) => setError(problem instanceof Error ? problem.message : "The agent could not be disconnected."));
  }
  return <Modal title="Agent Capabilities" onClose={close} className="side-dialog">
    <div className="agent-inline"><AgentIcon /><strong>{agent.name}</strong></div>
    <p className="value-block mono">{agent.url}</p>
    <dl className="details-list">
      <div><dt>Transport</dt><dd>{agent.transport} · {agent.transport === "AMQP" ? "ECMA-433" : agent.transport === "HTTPS" ? "ECMA-431" : "ECMA-432"}</dd></div>
      <div><dt>Capabilities</dt><dd>{agent.capabilitySource}</dd></div>
      <div><dt>Authentication</dt><dd>{workspace.credentialUrls.includes(agent.url) ? "Stored credential" : "Anonymous"}</dd></div>
      <div><dt>Connection</dt><dd>{agent.status ?? "Ready"}</dd></div>
    </dl>
    <h3 className="detail-heading">Declared Formats</h3><div className="tag-list">{agent.formats.map((format) => <span key={format}>{format}</span>)}</div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="dialog-actions split-actions"><button className="button" onClick={disconnect}>Disconnect</button>
      <button className="button button-primary" onClick={send}>Send Request</button></div>
  </Modal>;
}

function Request({ agent, close, openResult }: { agent: Agent; close: () => void; openResult: (value: Result) => void }) {
  const { session, command, perform, workspace } = useWorkspace();
  const [format, setFormat] = useState<Format>(agent.formats.find((entry) => entry !== "token") ?? "text");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File>();
  const [shareIdentity, setShareIdentity] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = useRef("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const sensitive = Boolean(file || format === "location" || format === "binary" || shareIdentity);

  async function send(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    controller.current = new AbortController();
    try {
      if (sensitive && !confirmed) throw new Error("Confirm the data you are sharing.");
      let envelope: Envelope;
      if (format === "binary") {
        if (!file) throw new Error("Choose an attachment.");
        envelope = await fileMessage(file, file.type || "application/octet-stream", file.name);
      } else {
        let content: unknown = body;
        if (format === "structured" || format === "location") {
          try { content = JSON.parse(body); } catch { throw new Error(`Enter the ${format} message as valid JSON.`); }
        }
        envelope = format === "text" ? plainText(body) : {
          Format: format, Subformat: format === "structured" ? "json" : format === "location" ? "GPS" : "generic", Content: content,
        };
        if (file) envelope.Submessages = [await fileMessage(file, file.type || "application/octet-stream", file.name)];
      }
      const result = await command({ type: "run.create", sessionId: session.id, endpointId: agent.id, commandId: crypto.randomUUID(), envelope, confirmedSensitive: confirmed, shareIdentity }, { quiet: true });
      if (!result.runId) throw new Error("The runtime did not return a run ID.");
      run.current = result.runId;
      const output = await waitForRun(session.id, result.runId, controller.current.signal);
      if (output) openResult(output);
      else close();
    } catch (problem) { if (!controller.current.signal.aborted) setError(problem instanceof Error ? problem.message : "The request failed."); }
    finally { setPending(false); }
  }

  function cancel() {
    if (run.current) perform({ type: "run.cancel", sessionId: session.id, runId: run.current });
    close();
  }
  return <Modal title={`Send to ${agent.name}`} onClose={cancel}>
    <form className="stack-form" onSubmit={send}>
      <label className="field-label">Format<select value={format} onChange={(event) => { setFormat(event.target.value as Format); setConfirmed(false); }}>{agent.formats.filter((entry) => entry !== "token").map((entry) => <option key={entry}>{entry}</option>)}</select></label>
      {format !== "binary" && <label className="field-label">Message<textarea rows={5} required value={body} onChange={(event) => { setBody(event.target.value); setConfirmed(false); }} placeholder={format === "location" ? '{"latitude":37.6,"longitude":-122.4}' : format === "structured" ? '{"query":"..."}' : undefined} /></label>}
      {agent.formats.includes("binary") && <label className="field-label">Attach File<input type="file" onChange={(event) => { setFile(event.target.files?.[0]); setConfirmed(false); }} /></label>}
      {workspace.profile.name && <label><input type="checkbox" checked={shareIdentity} onChange={(event) => { setShareIdentity(event.target.checked); setConfirmed(false); }} /> Include saved identity</label>}
      {sensitive && <label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> Confirm sharing {shareIdentity ? `${workspace.profile.name}, ${workspace.profile.organization}, ${workspace.profile.email}` : "the attachment or location"} with {agent.name}</label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button" onClick={cancel}>{pending ? "Cancel wait" : "Cancel"}</button><button className="button button-primary" disabled={pending}>{pending ? "Waiting for agent…" : "Send Request"}</button></div>
    </form>
  </Modal>;
}

function Transfer({ initial, result, position = 0, close }: { initial?: Proposal; result?: Result; position?: number; close: () => void }) {
  const { session, command } = useWorkspace();
  const part = result?.parts[position];
  const source = session.agents.find(({ id }) => id === (initial?.sourceId ?? result?.endpointId));
  const targets = session.agents.filter((agent) => agent.id !== source?.id && (!part || agent.formats.includes(part.Format)));
  const [destination, setDestination] = useState(initial?.destinationId ?? targets[0]?.id ?? "");
  const [fields, setFields] = useState<string[]>([]);
  const [proposal, setProposal] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const target = targets.find(({ id }) => id === destination);
  // The server accepts top-level field paths made of word characters and hyphens only.
  const keys = part?.Format === "structured" && part.Content && typeof part.Content === "object" && !Array.isArray(part.Content)
    ? Object.keys(part.Content).filter((key) => /^[\w-]+$/.test(key) && !["__proto__", "constructor", "prototype"].includes(key)) : [];

  async function review() {
    if (!result || !target) return;
    setPending(true);
    setError("");
    try {
      const response = await command({ type: "transfer.propose", sessionId: session.id, messageId: result.id, position,
        destinationId: destination, ...(fields.length ? { fields: fields.map((field) => `$.${field}`) } : {}) }, { quiet: true });
      setProposal(response.proposal);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The transfer could not be prepared."); }
    finally { setPending(false); }
  }

  async function decide(decision: "once" | "session" | "deny" | "grant") {
    if (!proposal) return;
    setPending(true);
    setError("");
    try {
      await command({ type: "transfer.decide", sessionId: session.id, proposalId: proposal.id, digest: proposal.digest, decision }, { quiet: true });
      close();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The decision could not be saved."); }
    finally { setPending(false); }
  }

  return <Modal title="Review Transfer" description={target ? `Share a result from ${source?.name} with ${target.name}.` : "Connect another agent that accepts this format."} onClose={close} className="transfer-dialog">
    <div className="transfer-parties"><div><span>From</span><strong>{source?.name}</strong></div><ArrowRight size={16} /><div>
      <label htmlFor="route-target">To</label><select id="route-target" value={destination} disabled={Boolean(initial)} onChange={(event) => { setDestination(event.target.value); setProposal(undefined); }}>
        {targets.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
      </select>
    </div></div>
    {!proposal && keys.length > 0 && <fieldset className="field-picker"><legend>Select fields (all by default)</legend>{keys.map((key) => <label key={key}><input type="checkbox" checked={fields.includes(key)} onChange={() => setFields(fields.includes(key) ? fields.filter((field) => field !== key) : [...fields, key])} /> {key}</label>)}</fieldset>}
    {proposal ? <>
      <div className="transfer-payload"><strong>{proposal.payload.Label ?? proposal.payload.Format}</strong><Code value={proposal.payload.Content} /></div>
      {part?.artifact && <RenderPart part={part} />}
      {proposal.status === "pending" ? <div className="dialog-actions split-actions">
        <button className="button" disabled={pending} onClick={() => void decide("deny")}>Deny</button>
        <div><button className="button consent-session" disabled={pending} onClick={() => void decide("session")}>Allow for Session</button>
          <button className="button button-primary" disabled={pending} onClick={() => void decide(proposal.covered ? "grant" : "once")}>{proposal.covered ? "Send with grant" : "Allow Once"}</button></div>
      </div> : <p className="muted">This transfer is {proposal.status}. Request a fresh result for another transfer.</p>}
    </> : <div className="dialog-actions"><button className="button button-primary" disabled={pending || !target} onClick={() => void review()}>Preview Transfer</button></div>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </Modal>;
}

export function ActivityTable() {
  const { session } = useWorkspace();
  const history = useOlderRecords(session.id, "events", session.activity, session.activity.length >= 100 ? session.activity.at(-1)?.id : undefined);
  return history.entries.length ? <><div className="table-wrap"><table className="workspace-table">
    <thead><tr><th>Event</th><th>Status</th><th>Time</th></tr></thead><tbody>
      {history.entries.map((event) => <tr key={event.id}><td><strong>{event.title}</strong><small>{event.detail}{event.runId && <> · <Link href={`/workspace/wire?run=${event.runId}`}>Packets</Link></>}</small></td><td>{event.status && <Status>{event.status}</Status>}</td><td className="mono">{formatTime(event.time)}</td></tr>)}
    </tbody>
  </table></div>{history.next && <div className="dialog-actions"><button className="button" disabled={history.pending} onClick={() => void history.load()}>Load older events</button></div>}
  {history.error && <p className="form-error" role="alert">{history.error}</p>}</> : <Empty title="No activity yet" detail="Send a request or route a result to see it here." />;
}
