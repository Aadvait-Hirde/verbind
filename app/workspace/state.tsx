"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { authClient } from "@/utils/auth-client";
import { emptySession, emptyWorkspace, type Command, type CommandResult, type Workspace, type WorkspaceSession } from "./model";
import { ApiError, getSnapshot, rememberWorkspace, selectedSessionKey, selectedWorkspaceKey, sendCommand } from "./api";

type CommandOptions = {
  quiet?: boolean;
  skipRefresh?: boolean;
  optimistic?: (workspace: Workspace) => Workspace;
};

function patchSession(workspace: Workspace, sessionId: string, patch: (session: WorkspaceSession) => WorkspaceSession): Workspace {
  return {
    ...workspace,
    sessions: workspace.sessions.map((item) => (item.id === sessionId ? patch(item) : item)),
  };
}

function defaultOptimistic(workspace: Workspace, cmd: Command): Workspace | null {
  switch (cmd.type) {
    case "session.rename":
      return patchSession(workspace, cmd.sessionId, (s) => ({ ...s, name: cmd.name }));
    case "capture.set":
      return patchSession(workspace, cmd.sessionId, (s) => ({ ...s, capturePaused: cmd.paused }));
    case "canvas.viewport":
      return patchSession(workspace, cmd.sessionId, (s) => ({ ...s, viewport: cmd.viewport }));
    case "canvas.layout":
      return patchSession(workspace, cmd.sessionId, (s) => {
        const byId = new Map(cmd.positions.map((p) => [p.endpointId, p]));
        return {
          ...s,
          graphRevision: s.graphRevision + 1,
          nodes: s.nodes.map((n) => {
            const p = byId.get(n.endpointId);
            return p ? { ...n, x: Math.round(p.x), y: Math.round(p.y) } : n;
          }),
        };
      });
    case "node.move":
      return patchSession(workspace, cmd.sessionId, (s) => ({
        ...s,
        graphRevision: s.graphRevision + 1,
        nodes: s.nodes.map((n) => (n.endpointId === cmd.endpointId ? { ...n, x: Math.round(cmd.x), y: Math.round(cmd.y) } : n)),
      }));
    case "route.create":
      return patchSession(workspace, cmd.sessionId, (s) => {
        const exists = s.edges.some((e) => e.sourceId === cmd.sourceId && e.destinationId === cmd.destinationId && e.format === cmd.format);
        if (exists) return s;
        return {
          ...s,
          graphRevision: s.graphRevision + 1,
          edges: [...s.edges, { id: `optimistic:${cmd.sourceId}:${cmd.destinationId}:${cmd.format}`, sourceId: cmd.sourceId, destinationId: cmd.destinationId, format: cmd.format }],
        };
      });
    case "route.remove":
      return patchSession(workspace, cmd.sessionId, (s) => ({
        ...s,
        graphRevision: s.graphRevision + 1,
        edges: s.edges.filter((e) => e.id !== cmd.edgeId),
      }));
    case "workspace.policies":
      return { ...workspace, policies: cmd.policies };
    case "agent.connect": {
      if (!cmd.endpointId) return null;
      const agent = workspace.directory.find((item) => item.id === cmd.endpointId);
      if (!agent) return null;
      return patchSession(workspace, cmd.sessionId, (s) => {
        if (s.agents.some((a) => a.id === agent.id)) return s;
        const pos = {
          endpointId: agent.id,
          x: Math.round(cmd.x ?? s.agents.length * 360),
          y: Math.round(cmd.y ?? 50),
        };
        return {
          ...s,
          graphRevision: s.graphRevision + 1,
          agents: [...s.agents, { ...agent, status: "connected" }],
          nodes: [...s.nodes.filter((n) => n.endpointId !== agent.id), pos],
          agentCount: (s.agentCount ?? s.agents.length) + 1,
        };
      });
    }
    case "agent.disconnect":
      return patchSession(workspace, cmd.sessionId, (s) => ({
        ...s,
        graphRevision: s.graphRevision + 1,
        agents: s.agents.filter((a) => a.id !== cmd.endpointId),
        nodes: s.nodes.filter((n) => n.endpointId !== cmd.endpointId),
        edges: s.edges.filter((e) => e.sourceId !== cmd.endpointId && e.destinationId !== cmd.endpointId),
        agentCount: Math.max(0, (s.agentCount ?? s.agents.length) - 1),
      }));
    case "grant.revoke":
      return patchSession(workspace, cmd.sessionId, (s) => ({
        ...s,
        grants: s.grants.filter((g) => g.id !== cmd.grantId),
      }));
    default:
      return null;
  }
}

function useWorkspaceController() {
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [connectOpen, setConnectOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState("");
  const selection = useRef("");
  const latest = useRef<Workspace>(emptyWorkspace);
  const requested = useRef(0);
  const inFlight = useRef(0);
  const seenUser = useRef<string | null | undefined>(undefined);
  const { data: authSession, isPending: authPending } = authClient.useSession();
  const userId = authSession?.user.id ?? null;
  const session = workspace.sessions.find(({ id }) => id === workspace.activeId) ?? emptySession();

  const refresh = useCallback(async (sessionId?: string, incremental = false) => {
    if (incremental && inFlight.current > 0) return;
    if (sessionId) selection.current = sessionId;
    const call = ++requested.current;
    let partial = incremental;
    for (;;) {
      const selected = latest.current.sessions.find(({ id }) => id === selection.current);
      try {
        const result = await getSnapshot(selection.current || undefined, partial ? selected?.sequence : undefined);
        if (call !== requested.current || result === undefined) return;
        if (incremental && inFlight.current > 0) return;
        const snapshot = result ?? emptyWorkspace;
        latest.current = snapshot;
        selection.current = snapshot.activeId;
        setWorkspace(snapshot);
        setSyncError("");
        setLoading(false);
        return;
      } catch (problem) {
        if (call !== requested.current) return;
        if (problem instanceof ApiError && problem.status === 404 && selection.current) {
          selection.current = "";
          window.sessionStorage.removeItem(selectedSessionKey);
          partial = false;
          continue;
        }
        if (problem instanceof ApiError && problem.status === 404 && sessionStorage.getItem(selectedWorkspaceKey)) {
          rememberWorkspace();
          partial = false;
          continue;
        }
        setSyncError(problem instanceof Error ? problem.message : "The workspace is unavailable.");
        setLoading(false);
        return;
      }
    }
  }, []);

  useEffect(() => {
    selection.current = window.sessionStorage.getItem(selectedSessionKey) ?? "";
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (authPending) return;
    if (seenUser.current !== undefined && seenUser.current !== userId) {
      selection.current = "";
      rememberWorkspace();
      void refresh();
    }
    seenUser.current = userId;
  }, [authPending, userId, refresh]);

  useEffect(() => {
    const active = session.runs.some(({ status }) => ["queued", "sending", "cancelling"].includes(status));
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && inFlight.current === 0) void refresh(undefined, true);
    }, active ? 1000 : 5000);
    function resume() {
      if (document.visibilityState === "visible" && inFlight.current === 0) void refresh(undefined, true);
    }
    document.addEventListener("visibilitychange", resume);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [session.runs, refresh]);

  const command = useCallback(async (value: Command, options: CommandOptions = {}): Promise<CommandResult> => {
    setError("");
    const previous = latest.current;
    const optimisticNext = options.optimistic ? options.optimistic(previous) : defaultOptimistic(previous, value);
    if (optimisticNext) {
      latest.current = optimisticNext;
      setWorkspace(optimisticNext);
    }
    inFlight.current += 1;
    try {
      const result = await sendCommand(value);
      if (result.workspaceId && result.workspaceId !== latest.current.id) {
        rememberWorkspace(result.workspaceId);
        selection.current = "";
      }
      if (value.type === "session.delete" && selection.current === value.sessionId) {
        selection.current = "";
        sessionStorage.removeItem(selectedSessionKey);
      }
      if (result.sessionId) sessionStorage.setItem(selectedSessionKey, result.sessionId);
      inFlight.current = Math.max(0, inFlight.current - 1);
      // Viewport persistence never needs a full snapshot reload; everything else reconciles cleanly.
      const skip = options.skipRefresh ?? value.type === "canvas.viewport";
      if (!skip && inFlight.current === 0) void refresh(result.sessionId);
      return result;
    } catch (problem) {
      inFlight.current = Math.max(0, inFlight.current - 1);
      if (optimisticNext) {
        latest.current = previous;
        setWorkspace(previous);
      }
      const message = problem instanceof Error ? problem.message : "The workspace command failed.";
      if (!options.quiet) toast.error(message);
      if (inFlight.current === 0) void refresh();
      throw problem;
    }
  }, [refresh]);

  const perform = useCallback((value: Command, options?: CommandOptions) => {
    void command(value, options).catch(() => {});
  }, [command]);

  const selectSession = useCallback((id: string) => {
    sessionStorage.setItem(selectedSessionKey, id);
    void refresh(id);
  }, [refresh]);

  const selectWorkspace = useCallback((id: string) => {
    if (id === latest.current.id) return;
    rememberWorkspace(id);
    selection.current = "";
    setLoading(true);
    void refresh();
  }, [refresh]);

  return {
    workspace,
    session,
    user: authSession?.user,
    loading,
    authPending,
    error: error || syncError,
    clearError: () => { setError(""); setSyncError(""); },
    command,
    perform,
    refresh,
    selectSession,
    selectWorkspace,
    createSession: (name?: string) => command({ type: "session.create", ...(name ? { name } : {}) }),
    addAgent: (id: string, position?: { x: number; y: number }) =>
      command({ type: "agent.connect", sessionId: session.id, endpointId: id, ...(position ?? {}) }),
    capturePaused: session.capturePaused,
    toggleCapture: () => perform({ type: "capture.set", sessionId: session.id, paused: !session.capturePaused }),
    connectOpen,
    setConnectOpen,
    paletteOpen,
    setPaletteOpen,
    endpointDraft,
    setEndpointDraft,
  };
}

const WorkspaceContext = createContext<ReturnType<typeof useWorkspaceController> | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const controller = useWorkspaceController();
  return <WorkspaceContext.Provider value={controller}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const controller = useContext(WorkspaceContext);
  if (!controller) throw new Error("WorkspaceProvider is required.");
  return controller;
}
