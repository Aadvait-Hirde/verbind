"use client";

import { GitFork, Maximize, Play, Plus, SlidersHorizontal, Trash2, Unplug, Workflow } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Agent, Proposal } from "../model";

export type ContextMenuTarget =
  | { kind: "pane"; x: number; y: number; flowPos: { x: number; y: number } }
  | { kind: "node"; x: number; y: number; agent: Agent; hasResult: boolean; hasEdges: boolean }
  | { kind: "edge"; x: number; y: number; edgeId: string; format: string; pendingProposal?: Proposal };

export function CanvasContextMenu({
  target,
  onClose,
  onAddAgent,
  onTidyUp,
  onFitView,
  onResetZoom,
  onInspectNode,
  onRouteNode,
  onDisconnectEdges,
  onDisconnectNode,
  onRemoveEdge,
  onReviewProposal,
}: {
  target: ContextMenuTarget;
  onClose: () => void;
  onAddAgent: (flowPos?: { x: number; y: number }) => void;
  onTidyUp: () => void;
  onFitView: () => void;
  onResetZoom: () => void;
  onInspectNode: (agent: Agent, tab: "run" | "results" | "config") => void;
  onRouteNode: (agent: Agent) => void;
  onDisconnectEdges: (agent: Agent) => void;
  onDisconnectNode: (agent: Agent) => void;
  onRemoveEdge: (edgeId: string) => void;
  onReviewProposal: (proposal: Proposal) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function pointerDown(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("pointerdown", pointerDown);
    document.addEventListener("keydown", keyDown);
    return () => {
      document.removeEventListener("pointerdown", pointerDown);
      document.removeEventListener("keydown", keyDown);
    };
  }, [onClose]);

  // Predictive viewport clamping so menu never clips off right/bottom edges
  const left = typeof window === "undefined" ? target.x : Math.min(target.x, window.innerWidth - 224);
  const top = typeof window === "undefined" ? target.y : Math.min(target.y, window.innerHeight - 230);

  return (
    <div
      ref={menuRef}
      role="menu"
      className="canvas-context-menu"
      style={{ left: Math.max(8, left), top: Math.max(8, top) }}
    >
      {target.kind === "node" && (
        <>
          <button role="menuitem" onClick={() => { onInspectNode(target.agent, "run"); onClose(); }}>
            <Play size={14} aria-hidden="true" /> Send request
          </button>
          <button role="menuitem" onClick={() => { onInspectNode(target.agent, "config"); onClose(); }}>
            <SlidersHorizontal size={14} aria-hidden="true" /> Inspect &amp; configure
          </button>
          {target.hasResult && (
            <button role="menuitem" onClick={() => { onRouteNode(target.agent); onClose(); }}>
              <GitFork size={14} aria-hidden="true" /> Route latest result
            </button>
          )}
          <div className="context-menu-sep" role="separator" />
          {target.hasEdges && (
            <button role="menuitem" onClick={() => { onDisconnectEdges(target.agent); onClose(); }}>
              <Unplug size={14} aria-hidden="true" /> Disconnect routes
            </button>
          )}
          <button role="menuitem" className="context-menu-danger" onClick={() => { onDisconnectNode(target.agent); onClose(); }}>
            <Trash2 size={14} aria-hidden="true" /> Remove from canvas
          </button>
        </>
      )}

      {target.kind === "edge" && (
        <>
          {target.pendingProposal && (
            <button role="menuitem" onClick={() => { onReviewProposal(target.pendingProposal!); onClose(); }}>
              <GitFork size={14} aria-hidden="true" /> Review pending transfer
            </button>
          )}
          <button role="menuitem" className="context-menu-danger" onClick={() => { onRemoveEdge(target.edgeId); onClose(); }}>
            <Trash2 size={14} aria-hidden="true" /> Remove {target.format} route
          </button>
        </>
      )}

      {target.kind === "pane" && (
        <>
          <button role="menuitem" onClick={() => { onAddAgent(target.flowPos); onClose(); }}>
            <Plus size={14} aria-hidden="true" /> Add agent here
          </button>
          <button role="menuitem" onClick={() => { onTidyUp(); onClose(); }}>
            <Workflow size={14} aria-hidden="true" /> Tidy up layout
          </button>
          <div className="context-menu-sep" role="separator" />
          <button role="menuitem" onClick={() => { onFitView(); onClose(); }}>
            <Maximize size={14} aria-hidden="true" /> Fit canvas
          </button>
          <button role="menuitem" onClick={() => { onResetZoom(); onClose(); }}>
            <Maximize size={14} aria-hidden="true" /> Reset zoom (100%)
          </button>
        </>
      )}
    </div>
  );
}
