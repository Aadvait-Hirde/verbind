"use client";

import { Graph, layout } from "@dagrejs/dagre";
import {
  Background, BackgroundVariant, ConnectionLineType, MarkerType, MiniMap, Panel,
  ReactFlow, SelectionMode, useNodesState,
  type Connection, type OnConnectStartParams, type ReactFlowInstance, type Viewport,
} from "@xyflow/react";
import { AnimatePresence } from "motion/react";
import { ArrowRight, GitFork, List, Map as MapIcon, Maximize, Minus, Network, Plus, Trash2, Workflow } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { toast } from "sonner";
import { Button, Field, IconButton, Select } from "../../design-system/primitives";
import {
  formatSchema,
  type Agent, type CanvasNode, type Format, type Proposal, type Result, type Run, type WorkspaceSession,
} from "../model";
import { useWorkspace } from "../state";
import { AgentIcon, Modal } from "../ui";
import { AgentNode } from "./AgentNode";
import { CanvasCommandPalette } from "./CanvasCommandPalette";
import { CanvasContextMenu, type ContextMenuTarget } from "./CanvasContextMenu";
import { NodeInspectorDrawer, type InspectorTab } from "./NodeInspectorDrawer";
import { RouteEdge } from "./RouteEdge";
import {
  CanvasInteractionContext,
  type CanvasAction, type ConnectingWire, type FlowAgentNode, type FlowRouteEdge,
} from "./types";

const nodeTypes = { agent: AgentNode };
const edgeTypes = { route: RouteEdge };
const fitOptions = { padding: 0.18, maxZoom: 1.05 };
const portMarker = { type: MarkerType.ArrowClosed, width: 15, height: 15, color: "#686876" };

type HistoryEntry = {
  label: string;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
};

type ClipboardNode = {
  endpointId: string;
  name: string;
  x: number;
  y: number;
};

type PaletteRequest = {
  filterFormat?: Format;
  dropPosition?: { x: number; y: number };
  pendingWire?: ConnectingWire;
};

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("dialog[open], [cmdk-dialog]"));
}

function watchNarrowScreen(notify: () => void) {
  const media = window.matchMedia("(max-width: 767px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function ResultSummaryCompact({ result }: { result: Result }) {
  const part = result.parts[0];
  if (!part) return null;
  const value = part.Content;
  if (value && typeof value === "object" && "flight" in value && "delayMinutes" in value && typeof value.delayMinutes === "number") {
    return (
      <div className="flight-status">
        <span className="mono">{String(value.flight)}{"origin" in value ? ` · ${value.origin}` : ""}{"destination" in value ? ` → ${value.destination}` : ""}</span>
        <div className="row-between"><strong>Departure delayed</strong><span className="status status-warning">+{value.delayMinutes} min</span></div>
      </div>
    );
  }
  if (value && typeof value === "object" && "status" in value && "amount" in value && typeof value.amount === "number") {
    return (
      <div className="row-between claim-summary">
        <strong>{value.status === "approved" ? "Claim approved" : "Claim decision"}</strong>
        <span className="status status-success">{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value.amount)}</span>
      </div>
    );
  }
  if (value && typeof value === "object" && "travelMinutes" in value && "origin" in value && "destination" in value) {
    return (
      <div className="row-between">
        <strong>{String(value.origin)} → {String(value.destination)}</strong>
        <span className="mono">{String(value.travelMinutes)} min</span>
      </div>
    );
  }
  if (part.Format === "structured" && value && typeof value === "object") {
    const fields = Object.entries(value).filter(([, item]) => typeof item === "string" || typeof item === "number").slice(0, 4);
    return (
      <dl className="agent-fields">
        {fields.map(([name, item]) => (
          <div key={name}><dt>{name.replace(/([a-z])([A-Z])/g, "$1 $2")}</dt><dd>{String(item)}</dd></div>
        ))}
      </dl>
    );
  }
  return typeof value === "string" ? <p className="agent-snippet">{value}</p> : null;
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
      await command({
        type: "route.create",
        sessionId: session.id,
        sourceId,
        destinationId,
        format,
        revision: session.graphRevision,
      }, { quiet: true });
      toast.success(`Added ${format} route`);
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The route could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal title="Add Route" description="Define a typed NLIP data route between two connected agents." onClose={close}>
      <form className="stack-form" onSubmit={save}>
        <Field label="From">
          <Select
            ariaLabel="Source agent"
            value={sourceId}
            fullWidth
            options={session.agents.map((agent) => ({ value: agent.id, label: agent.name }))}
            onChange={(next) => {
              setSourceId(next);
              if (next === destinationId) {
                setDestinationId(session.agents.find(({ id }) => id !== next)?.id ?? "");
              }
            }}
          />
        </Field>
        <Field label="To">
          <Select
            ariaLabel="Destination agent"
            value={destinationId}
            fullWidth
            options={session.agents.filter(({ id }) => id !== sourceId).map((agent) => ({ value: agent.id, label: agent.name }))}
            onChange={setDestinationId}
          />
        </Field>
        <Field label="Format">
          <Select
            ariaLabel="NLIP format"
            value={format ?? ""}
            disabled={!compatible.length}
            fullWidth
            placeholder="No matching ports"
            options={compatible.map((entry) => ({ value: entry, label: entry }))}
            onChange={(next) => setSelected(next as Format)}
          />
        </Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <Button type="submit" kind="primary" disabled={pending || !format}>Save Route</Button>
        </div>
      </form>
    </Modal>
  );
}

export function AgentCanvas({ session, action }: { session: WorkspaceSession; action: (value: CanvasAction) => void }) {
  const { command, perform, addAgent, setConnectOpen, setEndpointDraft, paletteOpen, setPaletteOpen } = useWorkspace();
  const narrow = useSyncExternalStore(watchNarrowScreen, () => window.matchMedia("(max-width: 767px)").matches, () => false);

  const [mode, setMode] = useState<"canvas" | "list">();
  const [overview, setOverview] = useState(session.agents.length > 4);
  const [focusedEdge, setFocusedEdge] = useState("");
  const [createRoute, setCreateRoute] = useState(false);
  const [saving, setSaving] = useState(false);
  const [zoomPct, setZoomPct] = useState(Math.round((session.viewport?.zoom ?? 1) * 100));
  const [connecting, setConnecting] = useState<ConnectingWire>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null);
  const [inspected, setInspected] = useState<{ agentId: string; tab: InspectorTab } | null>(null);
  const [paletteRequest, setPaletteRequest] = useState<PaletteRequest>({});

  const instance = useRef<ReactFlowInstance<FlowAgentNode, FlowRouteEdge> | null>(null);
  const moving = useRef(false);
  const savingPositions = useRef(false);
  const connectCompleted = useRef(false);
  const dragStartPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const sentView = useRef<Viewport | undefined>(undefined);
  const [savedView, setSavedView] = useState(session.viewport);

  const sessionRef = useRef(session);
  const nodesRef = useRef<FlowAgentNode[]>([]);
  const focusedEdgeRef = useRef(focusedEdge);
  const historyRef = useRef<HistoryEntry[]>([]);
  const redoRef = useRef<HistoryEntry[]>([]);
  const clipboardRef = useRef<ClipboardNode[]>([]);

  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => { focusedEdgeRef.current = focusedEdge; }, [focusedEdge]);

  const showList = mode === "list" || (mode === undefined && narrow);
  const inspectedAgent = inspected ? session.agents.find((a) => a.id === inspected.agentId) ?? null : null;

  const pushHistory = useCallback((entry: HistoryEntry) => {
    historyRef.current = [...historyRef.current.slice(-29), entry];
    redoRef.current = [];
  }, []);

  const performUndo = useCallback(async () => {
    const entry = historyRef.current.pop();
    if (!entry) return;
    try {
      await entry.undo();
      redoRef.current.push(entry);
      toast.success(`Undid: ${entry.label}`);
    } catch {
      /* command error already toasted */
    }
  }, []);

  const performRedo = useCallback(async () => {
    const entry = redoRef.current.pop();
    if (!entry) return;
    try {
      await entry.redo();
      historyRef.current.push(entry);
      toast.success(`Redid: ${entry.label}`);
    } catch {
      /* command error already toasted */
    }
  }, []);

  const openInspector = useCallback((agent: Agent, tab: InspectorTab = "run") => {
    setInspected({ agentId: agent.id, tab });
  }, []);

  const removeEdgesBatch = useCallback(async (edgeList: { id: string; sourceId: string; destinationId: string; format: Format }[], label: string) => {
    if (!edgeList.length) return;
    const current = sessionRef.current;
    let rev = current.graphRevision;
    const sessionId = current.id;
    const restore = async () => {
      let r = sessionRef.current.graphRevision;
      for (let i = 0; i < edgeList.length; i++) {
        const edge = edgeList[i];
        await command({
          type: "route.create",
          sessionId,
          sourceId: edge.sourceId,
          destinationId: edge.destinationId,
          format: edge.format,
          revision: r++,
        }, { skipRefresh: i < edgeList.length - 1 });
      }
    };
    const removeAgain = async () => {
      const latest = sessionRef.current;
      let r = latest.graphRevision;
      const targets = latest.edges.filter((e) =>
        edgeList.some((item) => item.sourceId === e.sourceId && item.destinationId === e.destinationId && item.format === e.format),
      );
      for (let i = 0; i < targets.length; i++) {
        await command({
          type: "route.remove",
          sessionId,
          edgeId: targets[i].id,
          revision: r++,
        }, { skipRefresh: i < targets.length - 1 });
      }
    };

    const persisted = edgeList.filter((edge) => !edge.id.startsWith("optimistic:"));
    if (!persisted.length) return;
    try {
      for (let i = 0; i < persisted.length; i++) {
        const edge = persisted[i];
        await command({
          type: "route.remove",
          sessionId,
          edgeId: edge.id,
          revision: rev++,
        }, { skipRefresh: i < persisted.length - 1 });
      }
      setFocusedEdge((prev) => (edgeList.some((e) => e.id === prev) ? "" : prev));
      pushHistory({ label, undo: restore, redo: removeAgain });
      toast(label, {
        action: {
          label: "Undo",
          onClick: () => { void performUndo(); },
        },
      });
    } catch {
      /* error toasted by command */
    }
  }, [command, performUndo, pushHistory]);

  const disconnectAgentsBatch = useCallback(async (agentList: Agent[]) => {
    if (!agentList.length) return;
    const current = sessionRef.current;
    const sessionId = current.id;
    const ids = new Set(agentList.map((a) => a.id));
    const savedNodes = agentList.map((agent) => {
      const node = current.nodes.find((n) => n.endpointId === agent.id);
      return { endpointId: agent.id, name: agent.name, x: node?.x ?? 80, y: node?.y ?? 80 };
    });
    const savedEdges = current.edges.filter((e) => ids.has(e.sourceId) || ids.has(e.destinationId));
    const label = agentList.length === 1 ? `Removed ${agentList[0].name}` : `Removed ${agentList.length} agents`;

    const restore = async () => {
      for (let i = 0; i < savedNodes.length; i++) {
        const n = savedNodes[i];
        await command({
          type: "agent.connect",
          sessionId,
          endpointId: n.endpointId,
          x: n.x,
          y: n.y,
        }, { skipRefresh: savedEdges.length > 0 || i < savedNodes.length - 1 });
      }
      if (savedEdges.length) {
        let r = sessionRef.current.graphRevision;
        for (let i = 0; i < savedEdges.length; i++) {
          const edge = savedEdges[i];
          await command({
            type: "route.create",
            sessionId,
            sourceId: edge.sourceId,
            destinationId: edge.destinationId,
            format: edge.format,
            revision: r++,
          }, { skipRefresh: i < savedEdges.length - 1 });
        }
      }
    };

    const disconnectAgain = async () => {
      for (let i = 0; i < savedNodes.length; i++) {
        await command({
          type: "agent.disconnect",
          sessionId,
          endpointId: savedNodes[i].endpointId,
        }, { skipRefresh: i < savedNodes.length - 1 });
      }
    };

    try {
      for (let i = 0; i < agentList.length; i++) {
        await command({
          type: "agent.disconnect",
          sessionId,
          endpointId: agentList[i].id,
        }, { skipRefresh: i < agentList.length - 1 });
      }
      setInspected((prev) => (prev && ids.has(prev.agentId) ? null : prev));
      pushHistory({ label, undo: restore, redo: disconnectAgain });
      toast(label, {
        action: {
          label: "Undo",
          onClick: () => { void performUndo(); },
        },
      });
    } catch {
      /* error toasted by command */
    }
  }, [command, performUndo, pushHistory]);

  const removeSingleEdge = useCallback((edgeId: string) => {
    const edge = sessionRef.current.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    void removeEdgesBatch([edge], `Removed ${edge.format} route`);
  }, [removeEdgesBatch]);

  const disconnectSingleAgent = useCallback((agent: Agent) => {
    void disconnectAgentsBatch([agent]);
  }, [disconnectAgentsBatch]);

  const handleRouteResult = useCallback((result: Result) => {
    action({ type: "transfer", result, position: 0 });
  }, [action]);

  const handleViewResult = useCallback((result: Result) => {
    action({ type: "result", result });
  }, [action]);

  const handleReviewProposal = useCallback((proposal: Proposal) => {
    action({ type: "suggestion", proposal });
  }, [action]);

  const graph = useMemo(() => {
    const positions = new Map(session.nodes.map((node) => [node.endpointId, node]));
    const results = new Map<string, Result>();
    for (const result of session.results) {
      if (!results.has(result.endpointId)) results.set(result.endpointId, result);
    }
    const latestRuns = new Map<string, Run>();
    for (const run of session.runs) {
      if (!latestRuns.has(run.endpointId)) latestRuns.set(run.endpointId, run);
    }
    const edgeCounts = new Map<string, number>();
    for (const edge of session.edges) {
      edgeCounts.set(edge.sourceId, (edgeCounts.get(edge.sourceId) ?? 0) + 1);
      edgeCounts.set(edge.destinationId, (edgeCounts.get(edge.destinationId) ?? 0) + 1);
    }

    return session.agents.map((agent, index): FlowAgentNode => {
      const position = positions.get(agent.id) ?? { x: index * 360, y: 50 };
      return {
        id: agent.id,
        type: "agent",
        position: { x: position.x, y: position.y },
        ariaLabel: agent.name,
        dragHandle: ".agent-card-head",
        data: {
          agent,
          result: results.get(agent.id),
          latestRun: latestRuns.get(agent.id),
          edgeCount: edgeCounts.get(agent.id) ?? 0,
          onInspect: openInspector,
          onRoute: handleRouteResult,
          onDisconnect: disconnectSingleAgent,
          onViewResult: handleViewResult,
        },
      };
    });
  }, [session.agents, session.nodes, session.results, session.runs, session.edges, openInspector, handleRouteResult, disconnectSingleAgent, handleViewResult]);

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowAgentNode>(graph);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    setNodes((current) => {
      const liveNodes = new Map(current.map((node) => [node.id, node]));
      return graph.map((node) => {
        const previous = liveNodes.get(node.id);
        if (!previous) return node;
        return {
          ...previous,
          ...node,
          selected: previous.selected,
          position: previous.dragging || moving.current || savingPositions.current ? previous.position : node.position,
        };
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

  const edges = useMemo(() => session.edges.map((edge): FlowRouteEdge => {
    const proposal = proposals.get(edge.id);
    const pendingProposal = proposal && ["pending", "queued"].includes(proposal.status) ? proposal : undefined;
    return {
      id: edge.id,
      source: edge.sourceId,
      target: edge.destinationId,
      sourceHandle: edge.format,
      targetHandle: edge.format,
      type: "route",
      markerEnd: portMarker,
      selected: focusedEdge === edge.id,
      ariaLabel: `${agents.get(edge.sourceId)?.name} to ${agents.get(edge.destinationId)?.name}, ${edge.format}`,
      data: {
        format: edge.format,
        status: proposal?.status,
        pendingProposal,
        onRemove: removeSingleEdge,
        onReviewProposal: handleReviewProposal,
      },
    };
  }), [session.edges, proposals, agents, focusedEdge, removeSingleEdge, handleReviewProposal]);

  const saveView = useCallback((viewport: Viewport) => {
    setZoomPct(Math.round(viewport.zoom * 100));
    const previous = sentView.current;
    if (previous && previous.x === viewport.x && previous.y === viewport.y && previous.zoom === viewport.zoom) return;
    setSavedView(viewport);
    sentView.current = viewport;
    perform({ type: "canvas.viewport", sessionId: sessionRef.current.id, viewport }, { skipRefresh: true, quiet: true });
  }, [perform]);

  const changeView = useCallback(async (change: "zoomIn" | "zoomOut" | "fitView" | "resetZoom") => {
    const flow = instance.current;
    if (!flow) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
    if (change === "resetZoom") {
      const current = flow.getViewport();
      await flow.setViewport({ x: current.x, y: current.y, zoom: 1 }, { duration });
      saveView(flow.getViewport());
      return;
    }
    const moved = change === "fitView"
      ? await flow.fitView({ ...fitOptions, duration })
      : await flow[change]({ duration });
    if (moved) saveView(flow.getViewport());
  }, [saveView]);

  const saveLayout = useCallback(async (positions: CanvasNode[], fit = false, previousPositions?: CanvasNode[], label = "Moved nodes") => {
    if (savingPositions.current || positions.length === 0) return;
    const byId = new Map(positions.map((position) => [position.endpointId, position]));
    const sessionId = sessionRef.current.id;
    savingPositions.current = true;
    setSaving(true);
    setNodes((current) => current.map((node) => {
      const position = byId.get(node.id);
      return position ? { ...node, dragging: false, position: { x: position.x, y: position.y } } : node;
    }));
    try {
      await command({
        type: "canvas.layout",
        sessionId,
        revision: sessionRef.current.graphRevision,
        positions,
      });
      if (fit) void changeView("fitView");
      if (previousPositions && previousPositions.length) {
        pushHistory({
          label,
          undo: async () => {
            await command({ type: "canvas.layout", sessionId, revision: sessionRef.current.graphRevision, positions: previousPositions });
          },
          redo: async () => {
            await command({ type: "canvas.layout", sessionId, revision: sessionRef.current.graphRevision, positions });
          },
        });
      }
    } catch {
      const stored = new Map(sessionRef.current.nodes.map((position) => [position.endpointId, position]));
      setNodes((current) => current.map((node) => {
        const position = stored.get(node.id);
        return position ? { ...node, position: { x: position.x, y: position.y } } : node;
      }));
    } finally {
      savingPositions.current = false;
      setSaving(false);
    }
  }, [changeView, command, pushHistory, setNodes]);

  const arrange = useCallback(() => {
    const currentNodes = nodesRef.current;
    if (currentNodes.length < 2) return;
    const previousPositions: CanvasNode[] = currentNodes.map((n) => ({
      endpointId: n.id,
      x: Math.round(n.position.x),
      y: Math.round(n.position.y),
    }));
    const graphLayout = new Graph({ multigraph: true }).setGraph({ rankdir: "LR", ranksep: 112, nodesep: 44, marginx: 28, marginy: 28 });
    graphLayout.setDefaultEdgeLabel(() => ({}));
    for (const node of currentNodes) graphLayout.setNode(node.id, { width: node.measured?.width ?? 288, height: node.measured?.height ?? 220 });
    for (const edge of sessionRef.current.edges) graphLayout.setEdge(edge.sourceId, edge.destinationId, {}, edge.id);
    layout(graphLayout);
    const nextPositions = currentNodes.map(({ id }) => {
      const { x, y, width, height } = graphLayout.node(id);
      return { endpointId: id, x: Math.round(x - width / 2), y: Math.round(y - height / 2) };
    });
    void saveLayout(nextPositions, true, previousPositions, "Tidied layout");
  }, [saveLayout]);

  const saveDragged = useCallback((node: FlowAgentNode, selection: FlowAgentNode[]) => {
    moving.current = false;
    const updated = selection.length ? selection : [node];
    const previousPositions: CanvasNode[] = [];
    const nextPositions: CanvasNode[] = [];
    for (const item of updated) {
      const start = dragStartPositions.current.get(item.id);
      const nextX = Math.round(item.position.x);
      const nextY = Math.round(item.position.y);
      if (start && Math.round(start.x) === nextX && Math.round(start.y) === nextY) continue;
      if (start) previousPositions.push({ endpointId: item.id, x: Math.round(start.x), y: Math.round(start.y) });
      nextPositions.push({ endpointId: item.id, x: nextX, y: nextY });
    }
    dragStartPositions.current.clear();
    if (!nextPositions.length) return;
    void saveLayout(nextPositions, false, previousPositions.length ? previousPositions : undefined, "Moved node");
  }, [saveLayout]);

  const connect = useCallback((value: Connection) => {
    connectCompleted.current = true;
    const format = formatSchema.safeParse(value.sourceHandle);
    if (!format.success || !value.source || !value.target) return;
    const sourceId = value.source;
    const destinationId = value.target;
    const sessionId = sessionRef.current.id;
    void (async () => {
      try {
        await command({
          type: "route.create",
          sessionId,
          sourceId,
          destinationId,
          format: format.data,
          revision: sessionRef.current.graphRevision,
        });
        pushHistory({
          label: `Created ${format.data} route`,
          undo: async () => {
            const match = sessionRef.current.edges.find((e) => e.sourceId === sourceId && e.destinationId === destinationId && e.format === format.data);
            if (match) {
              await command({ type: "route.remove", sessionId, edgeId: match.id, revision: sessionRef.current.graphRevision });
            }
          },
          redo: async () => {
            await command({ type: "route.create", sessionId, sourceId, destinationId, format: format.data, revision: sessionRef.current.graphRevision });
          },
        });
      } catch {
        /* error toasted */
      }
    })();
  }, [command, pushHistory]);

  const onConnectStart = useCallback((_: unknown, params: OnConnectStartParams) => {
    connectCompleted.current = false;
    const parsed = formatSchema.safeParse(params.handleId);
    if (!params.nodeId || !parsed.success || (params.handleType !== "source" && params.handleType !== "target")) return;
    setConnecting({ nodeId: params.nodeId, handleId: parsed.data, handleType: params.handleType });
  }, []);

  const onConnectEnd = useCallback((event: globalThis.MouseEvent | TouchEvent) => {
    const activeWire = connecting;
    setConnecting(null);
    if (connectCompleted.current || !activeWire) return;
    const target = event.target as HTMLElement | null;
    if (!target?.closest(".react-flow__pane")) return;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    const flowPos = instance.current?.screenToFlowPosition({ x: point.clientX, y: point.clientY });
    if (!flowPos) return;
    setPaletteRequest({
      filterFormat: activeWire.handleId,
      dropPosition: { x: Math.round(flowPos.x), y: Math.round(flowPos.y) },
      pendingWire: activeWire,
    });
    setPaletteOpen(true);
  }, [connecting, setPaletteOpen]);

  const handlePaletteSelectAgent = useCallback(async (agent: Agent, position?: { x: number; y: number }) => {
    const current = sessionRef.current;
    const wire = paletteRequest.pendingWire;
    const alreadyConnected = current.agents.some((a) => a.id === agent.id);
    try {
      if (!alreadyConnected) {
        await addAgent(agent.id, position);
      }
      if (wire && wire.nodeId !== agent.id) {
        const sourceId = wire.handleType === "source" ? wire.nodeId : agent.id;
        const destinationId = wire.handleType === "source" ? agent.id : wire.nodeId;
        await command({
          type: "route.create",
          sessionId: current.id,
          sourceId,
          destinationId,
          format: wire.handleId,
          revision: sessionRef.current.graphRevision,
        });
        toast.success(`Connected ${agent.name} via ${wire.handleId}`);
      } else if (alreadyConnected) {
        setNodes((prev) => prev.map((n) => ({ ...n, selected: n.id === agent.id })));
        const existing = nodesRef.current.find((n) => n.id === agent.id);
        if (existing && instance.current) {
          void instance.current.setCenter(existing.position.x + 140, existing.position.y + 90, { zoom: 1, duration: 240 });
        }
      } else {
        toast.success(`Added ${agent.name} to canvas`);
      }
    } catch {
      /* error toasted */
    } finally {
      setPaletteRequest({});
    }
  }, [addAgent, command, paletteRequest.pendingWire, setNodes]);

  const handlePaletteConnectUrl = useCallback(async (url: string, position?: { x: number; y: number }) => {
    const current = sessionRef.current;
    const wire = paletteRequest.pendingWire;
    try {
      const created = await command({
        type: "agent.connect",
        sessionId: current.id,
        url,
        ...(position ?? {}),
      });
      if (wire && created.id && created.id !== wire.nodeId) {
        const sourceId = wire.handleType === "source" ? wire.nodeId : created.id;
        const destinationId = wire.handleType === "source" ? created.id : wire.nodeId;
        await command({
          type: "route.create",
          sessionId: current.id,
          sourceId,
          destinationId,
          format: wire.handleId,
          revision: sessionRef.current.graphRevision,
        });
      }
      toast.success("Endpoint connected");
    } catch {
      /* error toasted */
    } finally {
      setPaletteRequest({});
    }
  }, [command, paletteRequest.pendingWire]);

  const openPaletteAt = useCallback((dropPosition?: { x: number; y: number }) => {
    setPaletteRequest(dropPosition ? { dropPosition } : {});
    setPaletteOpen(true);
  }, [setPaletteOpen]);

  const handleNodeContextMenu = useCallback((event: MouseEvent, node: FlowAgentNode) => {
    event.preventDefault();
    setContextMenu({
      kind: "node",
      x: event.clientX,
      y: event.clientY,
      agent: node.data.agent,
      hasResult: Boolean(node.data.result && node.data.result.parts[0]?.Format !== "token"),
      hasEdges: node.data.edgeCount > 0,
    });
  }, []);

  const handleEdgeContextMenu = useCallback((event: MouseEvent, edge: FlowRouteEdge) => {
    event.preventDefault();
    setContextMenu({
      kind: "edge",
      x: event.clientX,
      y: event.clientY,
      edgeId: edge.id,
      format: edge.data?.format ?? "text",
      pendingProposal: edge.data?.pendingProposal,
    });
  }, []);

  const handlePaneContextMenu = useCallback((event: MouseEvent | globalThis.MouseEvent) => {
    event.preventDefault();
    const flowPos = instance.current?.screenToFlowPosition({ x: event.clientX, y: event.clientY }) ?? { x: 120, y: 120 };
    setContextMenu({
      kind: "pane",
      x: event.clientX,
      y: event.clientY,
      flowPos: { x: Math.round(flowPos.x), y: Math.round(flowPos.y) },
    });
  }, []);

  // Silent keyboard commands — no shortcuts or key hints rendered anywhere on the canvas.
  useEffect(() => {
    if (showList) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setContextMenu(null);
        setInspected(null);
        setFocusedEdge("");
        setNodes((prev) => prev.map((n) => (n.selected ? { ...n, selected: false } : n)));
        return;
      }
      if (isEditableTarget(event.target)) return;

      const meta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      // Cmd/Ctrl+K or N → quick add / command palette
      if ((meta && key === "k") || (!meta && !event.altKey && key === "n")) {
        event.preventDefault();
        openPaletteAt();
        return;
      }

      // Cmd/Ctrl+Z (Undo) / Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y (Redo)
      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) void performRedo();
        else void performUndo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        void performRedo();
        return;
      }

      // Cmd/Ctrl+A → select all nodes
      if (meta && key === "a") {
        event.preventDefault();
        setNodes((prev) => prev.map((n) => ({ ...n, selected: true })));
        return;
      }

      const selectedNodes = nodesRef.current.filter((n) => n.selected);

      // Cmd/Ctrl+C → copy selected node(s)
      if (meta && key === "c" && selectedNodes.length) {
        event.preventDefault();
        clipboardRef.current = selectedNodes.map((n) => ({
          endpointId: n.id,
          name: n.data.agent.name,
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
        }));
        toast.success(selectedNodes.length === 1 ? `Copied ${selectedNodes[0].data.agent.name}` : `Copied ${selectedNodes.length} agents`);
        return;
      }

      // Cmd/Ctrl+X → cut selected node(s)
      if (meta && key === "x" && selectedNodes.length) {
        event.preventDefault();
        clipboardRef.current = selectedNodes.map((n) => ({
          endpointId: n.id,
          name: n.data.agent.name,
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
        }));
        void disconnectAgentsBatch(selectedNodes.map((n) => n.data.agent));
        return;
      }

      // Cmd/Ctrl+V → paste copied node(s)
      if (meta && key === "v" && clipboardRef.current.length) {
        event.preventDefault();
        const items = clipboardRef.current;
        const current = sessionRef.current;
        const missing = items.filter((item) => !current.agents.some((a) => a.id === item.endpointId));
        if (!missing.length) {
          toast("Agent is already on this canvas");
          return;
        }
        void (async () => {
          for (let i = 0; i < missing.length; i++) {
            const item = missing[i];
            await command({
              type: "agent.connect",
              sessionId: current.id,
              endpointId: item.endpointId,
              x: item.x + 48,
              y: item.y + 48,
            }, { skipRefresh: i < missing.length - 1 });
          }
          toast.success(missing.length === 1 ? `Pasted ${missing[0].name}` : `Pasted ${missing.length} agents`);
        })();
        return;
      }

      // Delete / Backspace:
      // 1) If an edge is selected → remove that edge.
      // 2) If node(s) are selected AND have attached routes → Delete ONCE disconnects all attached routes.
      // 3) If node(s) have NO attached routes (Delete TWICE) → removes the node(s) from the canvas.
      if (event.key === "Delete" || event.key === "Backspace") {
        const edgeId = focusedEdgeRef.current;
        if (edgeId) {
          event.preventDefault();
          const edge = sessionRef.current.edges.find((e) => e.id === edgeId);
          if (edge) void removeEdgesBatch([edge], `Removed ${edge.format} route`);
          return;
        }
        if (selectedNodes.length) {
          event.preventDefault();
          const selectedIds = new Set(selectedNodes.map((n) => n.id));
          const attached = sessionRef.current.edges.filter((e) => selectedIds.has(e.sourceId) || selectedIds.has(e.destinationId));
          if (attached.length > 0) {
            void removeEdgesBatch(attached, attached.length === 1 ? "Disconnected 1 route" : `Disconnected ${attached.length} routes`);
          } else {
            void disconnectAgentsBatch(selectedNodes.map((n) => n.data.agent));
          }
        }
        return;
      }

      if (meta || event.altKey) return;

      // Enter / E → inspect selected node
      if ((event.key === "Enter" || key === "e") && selectedNodes.length === 1) {
        event.preventDefault();
        openInspector(selectedNodes[0].data.agent, selectedNodes[0].data.result ? "results" : "run");
        return;
      }

      // Viewport & layout keys
      if (key === "1") { event.preventDefault(); void changeView("fitView"); return; }
      if (key === "0") { event.preventDefault(); void changeView("resetZoom"); return; }
      if (key === "+" || key === "=") { event.preventDefault(); void changeView("zoomIn"); return; }
      if (key === "-") { event.preventDefault(); void changeView("zoomOut"); return; }
      if (key === "l") { event.preventDefault(); arrange(); return; }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showList, arrange, changeView, command, disconnectAgentsBatch, openInspector, openPaletteAt, performRedo, performUndo, removeEdgesBatch, setNodes]);

  return (
    <>
      <div className="canvas-controls" aria-label="Agent layout controls">
        <div className="canvas-display" role="group" aria-label="Agent display">
          <button type="button" className="button button-small" aria-pressed={!showList} onClick={() => setMode("canvas")}><Network /> Canvas</button>
          <button type="button" className="button button-small" aria-pressed={showList} onClick={() => setMode("list")}><List /> List</button>
        </div>
        <div className="canvas-actions">
          {!showList && nodes.length > 1 && (
            <Button size="small" disabled={saving} onClick={arrange}>
              <Workflow /> {saving ? "Saving…" : "Arrange"}
            </Button>
          )}
          {session.agents.length > 1 && (
            <Button size="small" onClick={() => setCreateRoute(true)}>
              <GitFork /> Add Route
            </Button>
          )}
          <Button size="small" kind="primary" onClick={() => openPaletteAt()}>
            <Plus /> Add Agent
          </Button>
        </div>
      </div>

      {!showList && (
        <div className="flow-canvas-stage">
          <div className="flow-canvas" data-theme="light" role="region" aria-label="Agent canvas">
            <CanvasInteractionContext.Provider value={{ connecting }}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={(changes) => {
                  onNodesChange(changes);
                  if (moving.current || savingPositions.current) return;
                  const moved = [...changes].filter((change) => change.type === "position" && change.position && change.dragging === undefined);
                  if (moved.length) {
                    void saveLayout(moved.flatMap((change) =>
                      change.type === "position" && change.position
                        ? [{ endpointId: change.id, x: Math.round(change.position.x), y: Math.round(change.position.y) }]
                        : [],
                    ));
                  }
                }}
                onConnect={connect}
                onConnectStart={onConnectStart}
                onConnectEnd={onConnectEnd}
                onInit={(flow) => {
                  instance.current = flow;
                  setZoomPct(Math.round(flow.getViewport().zoom * 100));
                }}
                nodesDraggable={!saving}
                snapToGrid
                snapGrid={[12, 12]}
                nodeDragThreshold={4}
                fitView={!savedView}
                defaultViewport={savedView}
                fitViewOptions={fitOptions}
                panOnScroll={!narrow}
                zoomOnScroll={false}
                selectionMode={SelectionMode.Partial}
                minZoom={0.25}
                maxZoom={2}
                onlyRenderVisibleElements={nodes.length > 40}
                deleteKeyCode={null}
                connectionLineType={ConnectionLineType.SmoothStep}
                isValidConnection={(value) => !saving && value.source !== value.target && value.sourceHandle !== null && value.sourceHandle === value.targetHandle}
                onMove={(_, viewport) => setZoomPct(Math.round(viewport.zoom * 100))}
                onMoveEnd={(event, viewport) => { if (event) saveView(viewport); }}
                onNodeDragStart={(_, node, selection) => {
                  moving.current = true;
                  dragStartPositions.current.clear();
                  for (const item of selection.length ? selection : [node]) {
                    dragStartPositions.current.set(item.id, { x: item.position.x, y: item.position.y });
                  }
                }}
                onNodeDragStop={(_, node, selection) => saveDragged(node, selection)}
                onSelectionDragStart={(_, selection) => {
                  moving.current = true;
                  dragStartPositions.current.clear();
                  for (const item of selection) {
                    dragStartPositions.current.set(item.id, { x: item.position.x, y: item.position.y });
                  }
                }}
                onSelectionDragStop={(_, selection) => {
                  if (selection[0]) saveDragged(selection[0], selection);
                  else moving.current = false;
                }}
                onEdgesChange={(changes) => {
                  for (const change of changes) {
                    if (change.type === "select") {
                      setFocusedEdge((current) => (change.selected ? change.id : current === change.id ? "" : current));
                    }
                  }
                }}
                onNodeContextMenu={handleNodeContextMenu}
                onEdgeContextMenu={handleEdgeContextMenu}
                onPaneContextMenu={handlePaneContextMenu}
                onPaneClick={() => {
                  setFocusedEdge("");
                  setContextMenu(null);
                }}
              >
                <Background variant={BackgroundVariant.Dots} gap={13} size={1.05} color="var(--canvas-dot)" />
                <Panel position="bottom-left" className="canvas-navigation" aria-label="Canvas navigation">
                  <IconButton title="Zoom out" aria-label="Zoom out" onClick={() => void changeView("zoomOut")}><Minus /></IconButton>
                  <button type="button" className="canvas-zoom-readout mono" title="Reset zoom" onClick={() => void changeView("resetZoom")}>{zoomPct}%</button>
                  <IconButton title="Zoom in" aria-label="Zoom in" onClick={() => void changeView("zoomIn")}><Plus /></IconButton>
                  <IconButton title="Fit agents" aria-label="Fit agents" onClick={() => void changeView("fitView")}><Maximize /></IconButton>
                  <IconButton title="Overview map" aria-label="Overview map" aria-pressed={overview} onClick={() => setOverview(!overview)}><MapIcon /></IconButton>
                </Panel>
                {overview && (
                  <MiniMap
                    pannable
                    zoomable
                    ariaLabel="Canvas overview"
                    nodeColor="#d4d4dc"
                    nodeStrokeColor="#24232a"
                    maskColor="rgba(24, 24, 27, 0.08)"
                    style={{ width: narrow ? 105 : 148, height: narrow ? 69 : 96 }}
                  />
                )}
              </ReactFlow>
            </CanvasInteractionContext.Provider>
          </div>

          <AnimatePresence>
            {inspectedAgent && inspected && (
              <NodeInspectorDrawer
                key={`${inspectedAgent.id}:${inspected.tab}`}
                agent={inspectedAgent}
                initialTab={inspected.tab}
                onClose={() => setInspected(null)}
                onRoute={(result, position) => action({ type: "transfer", result, position })}
                onDisconnect={disconnectSingleAgent}
              />
            )}
          </AnimatePresence>
        </div>
      )}

      {showList && (
        <div className="agent-list">
          {graph.map(({ id, data }) => (
            <article key={id} className="agent-card agent-list-card">
              <div className="agent-card-head"><AgentIcon name={data.agent.name} size={18} /><h2>{data.agent.name}</h2></div>
              <div className="agent-list-card-body">
                {data.result ? <ResultSummaryCompact result={data.result} /> : <p className="muted node-desc">{data.agent.description}</p>}
              </div>
              <div className="card-actions">
                <Button size="small" onClick={() => openInspector(data.agent, "config")}>Configure</Button>
                <Button size="small" onClick={() => openInspector(data.agent, "run")}>Send</Button>
                {data.result && <Button size="small" onClick={() => action({ type: "result", result: data.result! })}>View Result</Button>}
              </div>
            </article>
          ))}
          <AnimatePresence>
            {inspectedAgent && inspected && (
              <NodeInspectorDrawer
                key={`list:${inspectedAgent.id}:${inspected.tab}`}
                agent={inspectedAgent}
                initialTab={inspected.tab}
                onClose={() => setInspected(null)}
                onRoute={(result, position) => action({ type: "transfer", result, position })}
                onDisconnect={disconnectSingleAgent}
              />
            )}
          </AnimatePresence>
        </div>
      )}

      {createRoute && <RouteForm session={session} close={() => setCreateRoute(false)} />}

      {contextMenu && (
        <CanvasContextMenu
          target={contextMenu}
          onClose={() => setContextMenu(null)}
          onAddAgent={(pos) => openPaletteAt(pos)}
          onTidyUp={arrange}
          onFitView={() => void changeView("fitView")}
          onResetZoom={() => void changeView("resetZoom")}
          onInspectNode={(agent, tab) => openInspector(agent, tab)}
          onRouteNode={(agent) => {
            const latest = session.results.find((r) => r.endpointId === agent.id);
            if (latest) action({ type: "transfer", result: latest, position: 0 });
          }}
          onDisconnectEdges={(agent) => {
            const attached = session.edges.filter((e) => e.sourceId === agent.id || e.destinationId === agent.id);
            void removeEdgesBatch(attached, attached.length === 1 ? "Disconnected 1 route" : `Disconnected ${attached.length} routes`);
          }}
          onDisconnectNode={disconnectSingleAgent}
          onRemoveEdge={removeSingleEdge}
          onReviewProposal={handleReviewProposal}
        />
      )}

      <CanvasCommandPalette
        open={paletteOpen}
        onClose={() => { setPaletteOpen(false); setPaletteRequest({}); }}
        filterFormat={paletteRequest.filterFormat}
        dropPosition={paletteRequest.dropPosition}
        onSelectAgent={(agent, pos) => { void handlePaletteSelectAgent(agent, pos); }}
        onConnectUrl={(url, pos) => { void handlePaletteConnectUrl(url, pos); }}
        onTidyUp={arrange}
        onFitView={() => void changeView("fitView")}
        onOpenConnectDialog={(draft) => {
          if (draft) setEndpointDraft(draft);
          setConnectOpen(true);
        }}
      />

      {showList && session.edges.length > 0 && (
        <section className="canvas-routes" aria-label="Saved routes">
          <h2>Routes <span>{session.edges.length}</span></h2>
          <ul>
            {session.edges.map((edge) => (
              <li key={edge.id} className={focusedEdge === edge.id ? "canvas-route-selected" : undefined}>
                <button
                  type="button"
                  className="canvas-route-label"
                  onClick={() => setFocusedEdge(focusedEdge === edge.id ? "" : edge.id)}
                  aria-pressed={focusedEdge === edge.id}
                >
                  <span>{agents.get(edge.sourceId)?.name}</span>
                  <ArrowRight size={13} />
                  <span>{agents.get(edge.destinationId)?.name}</span>
                  <small>{edge.format}</small>
                </button>
                <IconButton
                  size="small"
                  danger
                  title="Remove route"
                  aria-label={focusedEdge === edge.id ? "Remove selected route" : `Remove ${edge.format} route from ${agents.get(edge.sourceId)?.name} to ${agents.get(edge.destinationId)?.name}`}
                  onClick={() => removeSingleEdge(edge.id)}
                >
                  <Trash2 />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
