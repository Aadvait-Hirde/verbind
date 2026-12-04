import { createContext, useContext } from "react";
import type { Edge, Node } from "@xyflow/react";
import type { Agent, Format, Proposal, Result, Run } from "../model";

export type CanvasAction =
  | { type: "inspect"; agent: Agent; tab?: "run" | "results" | "config" | "packets" }
  | { type: "result"; result: Result }
  | { type: "transfer"; result: Result; position: number }
  | { type: "suggestion"; proposal: Proposal };

export type ConnectingWire = {
  nodeId: string;
  handleId: Format;
  handleType: "source" | "target";
} | null;

export type AgentNodeData = {
  agent: Agent;
  result?: Result;
  latestRun?: Run;
  edgeCount: number;
  onInspect: (agent: Agent, tab?: "run" | "results" | "config" | "packets") => void;
  onRoute: (result: Result) => void;
  onDisconnect: (agent: Agent) => void;
  onViewResult: (result: Result) => void;
};

export type RouteEdgeData = {
  format: Format;
  status?: string;
  pendingProposal?: Proposal;
  onRemove: (edgeId: string) => void;
  onReviewProposal: (proposal: Proposal) => void;
};

export type FlowAgentNode = Node<AgentNodeData, "agent">;
export type FlowRouteEdge = Edge<RouteEdgeData, "route">;

export const CanvasInteractionContext = createContext<{ connecting: ConnectingWire }>({ connecting: null });
export const useCanvasInteraction = () => useContext(CanvasInteractionContext);
