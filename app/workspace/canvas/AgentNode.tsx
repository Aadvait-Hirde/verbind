"use client";

import { Handle, NodeToolbar, Position, type NodeProps } from "@xyflow/react";
import { AlertCircle, FileJson, GitFork, Loader2, Play, SlidersHorizontal, Trash2 } from "lucide-react";
import { memo } from "react";
import type { Result } from "../model";
import { AgentIcon } from "../ui";
import { useCanvasInteraction, type FlowAgentNode } from "./types";

function ResultPreview({ result }: { result: Result }) {
  const part = result.parts[0];
  if (!part) return null;
  const value = part.Content;
  if (value && typeof value === "object" && "flight" in value && "delayMinutes" in value && typeof value.delayMinutes === "number") {
    return (
      <div className="flight-status">
        <span className="mono">
          {String(value.flight)}
          {"origin" in value ? ` · ${value.origin}` : ""}
          {"destination" in value ? ` → ${value.destination}` : ""}
        </span>
        <div className="row-between">
          <strong>Departure delayed</strong>
          <span className="status status-warning">+{value.delayMinutes} min</span>
        </div>
      </div>
    );
  }
  if (value && typeof value === "object" && "status" in value && "amount" in value && typeof value.amount === "number") {
    return (
      <div className="row-between claim-summary">
        <strong>{value.status === "approved" ? "Claim approved" : "Claim decision"}</strong>
        <span className="status status-success">
          {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value.amount)}
        </span>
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
    const fields = Object.entries(value)
      .filter(([, item]) => typeof item === "string" || typeof item === "number")
      .slice(0, 4);
    if (fields.length) {
      return (
        <dl className="agent-fields">
          {fields.map(([name, item]) => (
            <div key={name}>
              <dt>{name.replace(/([a-z])([A-Z])/g, "$1 $2")}</dt>
              <dd>{String(item)}</dd>
            </div>
          ))}
        </dl>
      );
    }
  }
  return typeof value === "string" ? <p className="agent-snippet">{value}</p> : null;
}

export const AgentNode = memo(function AgentNode({ data, selected }: NodeProps<FlowAgentNode>) {
  const { agent, result, latestRun, onInspect, onRoute, onDisconnect, onViewResult } = data;
  const { connecting } = useCanvasInteraction();
  const running = latestRun && ["queued", "sending", "cancelling"].includes(latestRun.status);
  const failed = latestRun && ["failed", "delivery_unknown"].includes(latestRun.status);
  const shareableFormats = agent.formats.filter((format) => format !== "token");
  const canRoute = Boolean(result && result.parts[0]?.Format !== "token");
  const transportShort = agent.transport === "WebSocket" ? "WS" : agent.transport;

  return (
    <>
      <NodeToolbar isVisible={selected} position={Position.Top} offset={10} className="canvas-node-toolbar">
        <button
          type="button"
          className="node-tool-btn node-tool-play"
          aria-label={`Run ${agent.name}`}
          title="Send request"
          onClick={() => onInspect(agent, "run")}
        >
          <Play size={14} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="node-tool-btn"
          aria-label={`Configure ${agent.name}`}
          title="Inspect & configure"
          onClick={() => onInspect(agent, "config")}
        >
          <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {canRoute && result && (
          <button
            type="button"
            className="node-tool-btn"
            aria-label={`Route result from ${agent.name}`}
            title="Route result"
            onClick={() => onRoute(result)}
          >
            <GitFork size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
        <span className="node-tool-sep" aria-hidden="true" />
        <button
          type="button"
          className="node-tool-btn node-tool-danger"
          aria-label={`Disconnect ${agent.name}`}
          title="Disconnect agent"
          onClick={() => onDisconnect(agent)}
        >
          <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </NodeToolbar>

      <article
        className={`agent-card flow-card${running ? " flow-card-running" : ""}${failed ? " flow-card-failed" : ""}`}
        onDoubleClick={(event) => {
          event.stopPropagation();
          onInspect(agent, result ? "results" : "run");
        }}
      >
        <div className="agent-card-head">
          <AgentIcon size={17} />
          <h2>{agent.name}</h2>
          <span className="node-transport mono">{transportShort}</span>
          {running ? (
            <Loader2 size={13} className="node-spinner" aria-label="Running request" />
          ) : (
            <span
              className={`connection-dot${agent.status !== "connected" ? " ready-dot" : ""}`}
              title={agent.status ?? "Ready"}
            />
          )}
        </div>

        <div className="flow-card-body">
          {failed && (
            <button
              type="button"
              className="node-error-strip nodrag"
              onClick={() => onInspect(agent, "run")}
            >
              <AlertCircle size={13} aria-hidden="true" />
              <span>{latestRun.error ?? "Request failed"}</span>
            </button>
          )}

          {result ? (
            <>
              <ResultPreview result={result} />
              <div className="artifact-row row-between">
                <button
                  type="button"
                  className="table-item nodrag"
                  onClick={() => onViewResult(result)}
                >
                  <FileJson size={14} aria-hidden="true" />
                  <span className="artifact-row-label">{result.parts[0]?.Label ?? "View result"}</span>
                </button>
                <button
                  type="button"
                  className="button button-small nodrag"
                  disabled={!canRoute}
                  onClick={() => onRoute(result)}
                >
                  Route
                </button>
              </div>
            </>
          ) : (
            <p className="muted node-desc">{agent.description || agent.url}</p>
          )}
        </div>

        <div className="flow-ports">
          {shareableFormats.map((format) => {
            const isTargetCompatible = Boolean(
              connecting && connecting.nodeId !== agent.id && connecting.handleType === "source" && connecting.handleId === format,
            );
            const isTargetDimmed = Boolean(
              connecting && connecting.nodeId !== agent.id && connecting.handleType === "source" && connecting.handleId !== format,
            );
            const isSourceCompatible = Boolean(
              connecting && connecting.nodeId !== agent.id && connecting.handleType === "target" && connecting.handleId === format,
            );
            const isSourceDimmed = Boolean(
              connecting && connecting.nodeId !== agent.id && connecting.handleType === "target" && connecting.handleId !== format,
            );

            return (
              <div className="flow-port" key={format}>
                <Handle
                  id={format}
                  position={Position.Left}
                  type="target"
                  title={`Receive ${format}`}
                  className={isTargetCompatible ? "handle-compatible" : isTargetDimmed ? "handle-dimmed" : undefined}
                />
                <span>{format}</span>
                <Handle
                  id={format}
                  position={Position.Right}
                  type="source"
                  title={`Send ${format}`}
                  className={isSourceCompatible ? "handle-compatible" : isSourceDimmed ? "handle-dimmed" : undefined}
                />
              </div>
            );
          })}
        </div>
      </article>
    </>
  );
});
