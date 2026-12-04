"use client";

import { Graph, layout } from "@dagrejs/dagre";
import {
  Background, BackgroundVariant, ConnectionLineType, Handle, MarkerType, MiniMap, Panel,
  Position, ReactFlow, SelectionMode, useNodesState, type Connection, type Edge, type Node,
  type NodeProps, type ReactFlowInstance, type Viewport,
} from "@xyflow/react";
import { ArrowRight, FileJson, GitFork, Info, List, Map as MapIcon, Maximize, Minus, Network, Plus, Send, Trash2, Workflow } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { formatSchema, type Agent, type CanvasNode, type Format, type Proposal, type Result, type WorkspaceSession } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, Modal } from "./ui";

export type Action = { type: "agent" | "request"; agent: Agent } | { type: "result"; result: Result } |
  { type: "transfer"; result: Result; position: number } | { type: "suggestion"; proposal: Proposal };
type AgentNode = Node<{ agent: Agent; result?: Result; action: (value: Action) => void }, "agent">;
const nodeTypes = { agent: AgentCard };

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

const fitOptions = { padding: 0.18, maxZoom: 1.05 };
const portMarker = { type: MarkerType.ArrowClosed, width: 16, height: 16, color: "#7964a7" };

function watchNarrowScreen(notify: () => void) {
  const media = window.matchMedia("(max-width: 767px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function AgentCanvas({ session, action }: { session: WorkspaceSession; action: (value: Action) => void }) {
  const { command, perform, setConnectOpen } = useWorkspace();
  const narrow = useSyncExternalStore(watchNarrowScreen, () => window.matchMedia("(max-width: 767px)").matches, () => false);
  const [mode, setMode] = useState<"canvas" | "list">();
  const [overview, setOverview] = useState(session.agents.length > 4);
  const [focusedEdge, setFocusedEdge] = useState("");
  const [createRoute, setCreateRoute] = useState(false);
  const [saving, setSaving] = useState(false);
  const instance = useRef<ReactFlowInstance<AgentNode, Edge> | null>(null);
  const moving = useRef(false);
  const savingPositions = useRef(false);
  const [savedView, setSavedView] = useState(session.viewport);
  const sentView = useRef<Viewport>(undefined);
  const showList = mode === "list" || (mode === undefined && narrow);

  const graph = useMemo(() => {
    const positions = new Map(session.nodes.map((node) => [node.endpointId, node]));
    const results = new Map<string, Result>();
    for (const result of session.results) {
      if (!results.has(result.endpointId)) results.set(result.endpointId, result);
    }
    return session.agents.map((agent, index): AgentNode => {
      const position = positions.get(agent.id) ?? { x: index * 360, y: 50 };
      return {
        id: agent.id, type: "agent", position: { x: position.x, y: position.y }, ariaLabel: agent.name,
        dragHandle: ".agent-card-head", data: { agent, result: results.get(agent.id), action },
      };
    });
  }, [session.agents, session.nodes, session.results, action]);
  const [nodes, setNodes, onNodesChange] = useNodesState(graph);

  useEffect(() => {
    setNodes((current) => {
      const liveNodes = new Map(current.map((node) => [node.id, node]));
      return graph.map((node) => {
        const previous = liveNodes.get(node.id);
        if (!previous) return node;
        return { ...previous, ...node, position: previous.dragging || moving.current || savingPositions.current ? previous.position : node.position };
      });
    });
  }, [graph, setNodes]);

  const proposals = useMemo(() => {
    const byEdge = new Map<string, Proposal>();
    for (const proposal of session.proposals) {
      if (proposal.edgeId && !byEdge.has(proposal.edgeId)) byEdge.set(proposal.edgeId, proposal);
    }
    return byEdge;
  }, [session.proposals]);
  const agents = useMemo(() => new Map(session.agents.map((agent) => [agent.id, agent])), [session.agents]);
  const edges = useMemo(() => session.edges.map((edge): Edge => {
    const state = proposals.get(edge.id)?.status;
    return {
      id: edge.id, source: edge.sourceId, target: edge.destinationId, sourceHandle: edge.format, targetHandle: edge.format,
      type: "smoothstep", markerEnd: portMarker, label: edge.format, selected: focusedEdge === edge.id,
      ariaLabel: `${agents.get(edge.sourceId)?.name} to ${agents.get(edge.destinationId)?.name}, ${edge.format}`,
      labelShowBg: true, labelBgPadding: [7, 4], labelBgBorderRadius: 5,
      animated: state === "sending",
      style: { strokeDasharray: state === "delivered" ? undefined : "5 3" },
    };
  }), [session.edges, proposals, agents, focusedEdge]);
  const storedPositions = useRef(session.nodes);
  useEffect(() => { storedPositions.current = session.nodes; }, [session.nodes]);

  function saveView(viewport: Viewport) {
    const previous = sentView.current;
    if (previous && previous.x === viewport.x && previous.y === viewport.y && previous.zoom === viewport.zoom) return;
    setSavedView(viewport);
    sentView.current = viewport;
    perform({ type: "canvas.viewport", sessionId: session.id, viewport });
  }

  async function changeView(change: "zoomIn" | "zoomOut" | "fitView") {
    const flow = instance.current;
    if (!flow) return;
    const settings = { duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160 };
    const moved = change === "fitView" ? await flow.fitView({ ...fitOptions, ...settings }) : await flow[change](settings);
    if (moved) saveView(flow.getViewport());
  }

  async function saveLayout(positions: CanvasNode[], fit = false) {
    if (savingPositions.current || positions.length === 0) return;
    const byId = new Map(positions.map((position) => [position.endpointId, position]));
    savingPositions.current = true;
    setSaving(true);
    setNodes((current) => current.map((node) => {
      const position = byId.get(node.id);
      return position ? { ...node, dragging: false, position: { x: position.x, y: position.y } } : node;
    }));
    try {
      await command({ type: "canvas.layout", sessionId: session.id, revision: session.graphRevision, positions });
      if (fit) void changeView("fitView");
    } catch {
      const stored = new Map(storedPositions.current.map((position) => [position.endpointId, position]));
      setNodes((current) => current.map((node) => {
        const position = stored.get(node.id);
        return position ? { ...node, position: { x: position.x, y: position.y } } : node;
      }));
    } finally {
      savingPositions.current = false;
      setSaving(false);
    }
  }

  function arrange() {
    const graphLayout = new Graph({ multigraph: true }).setGraph({ rankdir: "LR", ranksep: 112, nodesep: 44, marginx: 28, marginy: 28 });
    graphLayout.setDefaultEdgeLabel(() => ({}));
    for (const node of nodes) graphLayout.setNode(node.id, { width: node.measured?.width ?? 280, height: node.measured?.height ?? 220 });
    for (const edge of edges) graphLayout.setEdge(edge.source, edge.target, {}, edge.id);
    layout(graphLayout);
    void saveLayout(nodes.map(({ id }) => {
      const { x, y, width, height } = graphLayout.node(id);
      return { endpointId: id, x: Math.round(x - width / 2), y: Math.round(y - height / 2) };
    }), true);
  }

  function saveDragged(node: AgentNode, selection: AgentNode[]) {
    moving.current = false;
    const updated = selection.length ? selection : [node];
    void saveLayout(updated.map(({ id, position }) => ({ endpointId: id, x: Math.round(position.x), y: Math.round(position.y) })));
  }

  function connect(value: Connection) {
    const format = formatSchema.safeParse(value.sourceHandle);
    if (!format.success) return;
    perform({ type: "route.create", sessionId: session.id, sourceId: value.source, destinationId: value.target, format: format.data, revision: session.graphRevision });
  }

  async function remove(edgeId: string) {
    try {
      await command({ type: "route.remove", sessionId: session.id, edgeId, revision: session.graphRevision });
      setFocusedEdge((current) => current === edgeId ? "" : current);
    } catch { /* The workspace shows the command error. */ }
  }

  return <>
    <div className="canvas-controls" aria-label="Agent layout controls">
      <div className="canvas-display" role="group" aria-label="Agent display">
        <button className="button button-small" aria-pressed={!showList} onClick={() => setMode("canvas")}><Network /> Canvas</button>
        <button className="button button-small" aria-pressed={showList} onClick={() => setMode("list")}><List /> List</button>
      </div>
      <div className="canvas-actions">
        {!showList && nodes.length > 1 && <button className="button button-small" disabled={saving} onClick={arrange}><Workflow /> {saving ? "Saving…" : "Arrange"}</button>}
        {session.agents.length > 1 && <button className="button button-small" onClick={() => setCreateRoute(true)}><GitFork /> Add Route</button>}
        <button className="button button-small button-primary" onClick={() => setConnectOpen(true)}><Plus /> Add Agent</button>
      </div>
    </div>
    {!showList && <div className="flow-canvas" role="region" aria-label="Agent canvas">
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={(changes) => {
        onNodesChange(changes);
        if (moving.current || savingPositions.current) return;
        const moved = [...changes].filter((change) => change.type === "position" && change.position && change.dragging === undefined);
        if (moved.length) void saveLayout(moved.flatMap((change) => change.type === "position" && change.position
          ? [{ endpointId: change.id, x: Math.round(change.position.x), y: Math.round(change.position.y) }] : []));
      }} onConnect={connect} onInit={(flow) => { instance.current = flow; }}
        nodesDraggable={!saving} snapToGrid snapGrid={[12, 12]} nodeDragThreshold={4}
        fitView={!savedView} defaultViewport={savedView} fitViewOptions={fitOptions}
        panOnScroll={!narrow} zoomOnScroll={false} selectionMode={SelectionMode.Partial} minZoom={0.25} maxZoom={2}
        onlyRenderVisibleElements={nodes.length > 40} deleteKeyCode={null} connectionLineType={ConnectionLineType.SmoothStep}
        isValidConnection={(value) => !saving && value.source !== value.target && value.sourceHandle !== null && value.sourceHandle === value.targetHandle}
        onMoveEnd={(event, viewport) => { if (event) saveView(viewport); }}
        onNodeDragStart={() => { moving.current = true; }}
        onNodeDragStop={(_, node, selection) => saveDragged(node, selection)}
        onSelectionDragStart={() => { moving.current = true; }}
        onSelectionDragStop={(_, selection) => { if (selection[0]) saveDragged(selection[0], selection); else moving.current = false; }}
        onEdgesChange={(changes) => {
          for (const change of changes) {
            if (change.type === "select") setFocusedEdge((current) => change.selected ? change.id : current === change.id ? "" : current);
          }
        }}
        onPaneClick={() => setFocusedEdge("")}>
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.1} color="var(--canvas-dot)" />
        <Panel position="bottom-left" className="canvas-navigation" aria-label="Canvas navigation">
          <button className="icon-button" title="Zoom out" aria-label="Zoom out" onClick={() => void changeView("zoomOut")}><Minus /></button>
          <button className="icon-button" title="Zoom in" aria-label="Zoom in" onClick={() => void changeView("zoomIn")}><Plus /></button>
          <button className="icon-button" title="Fit agents" aria-label="Fit agents" onClick={() => void changeView("fitView")}><Maximize /></button>
          <button className="icon-button" title="Overview map" aria-label="Overview map" aria-pressed={overview} onClick={() => setOverview(!overview)}><MapIcon /></button>
        </Panel>
        {overview && <MiniMap pannable zoomable ariaLabel="Canvas overview" nodeColor="#b7a6df" nodeStrokeColor="#7964a7"
          maskColor="#e5dcf491" style={{ width: narrow ? 105 : 145, height: narrow ? 69 : 96 }} />}
      </ReactFlow>
    </div>}
    {showList && <div className="agent-list">
      {graph.map(({ id, data }) => <article key={id} className="agent-card">
        <div className="agent-card-head"><AgentIcon /><h2>{data.agent.name}</h2></div>
        {data.result ? <ResultSummary result={data.result} /> : <p className="muted">{data.agent.description}</p>}
        <div className="card-actions"><button className="button button-small" onClick={() => action({ type: "agent", agent: data.agent })}>Capabilities</button>
          <button className="button button-small" onClick={() => action({ type: "request", agent: data.agent })}>Send</button>
          {data.result && <button className="button button-small" onClick={() => action({ type: "result", result: data.result! })}>View result</button>}
        </div>
      </article>)}
    </div>}
    {createRoute && <RouteForm session={session} close={() => setCreateRoute(false)} />}
    {session.edges.length > 0 && <section className="canvas-routes" aria-label="Saved routes">
      <h2>Routes <span>{session.edges.length}</span></h2>
      <ul>{session.edges.map((edge) => <li key={edge.id} className={focusedEdge === edge.id ? "canvas-route-selected" : undefined}>
        <button type="button" className="canvas-route-label" onClick={() => setFocusedEdge(focusedEdge === edge.id ? "" : edge.id)} aria-pressed={focusedEdge === edge.id}>
          <span>{agents.get(edge.sourceId)?.name}</span><ArrowRight size={13} /><span>{agents.get(edge.destinationId)?.name}</span><small>{edge.format}</small>
        </button>
        <button type="button" className="icon-button" title="Remove route" aria-label={focusedEdge === edge.id ? "Remove selected route" : `Remove ${edge.format} route from ${agents.get(edge.sourceId)?.name} to ${agents.get(edge.destinationId)?.name}`} onClick={() => void remove(edge.id)}><Trash2 /></button>
      </li>)}</ul>
    </section>}
  </>;
}
