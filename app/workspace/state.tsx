"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { authClient } from "@/utils/auth-client";
import { emptySession, emptyWorkspace, type Command, type Workspace } from "./model";
import { ApiError, getSnapshot, rememberWorkspace, selectedSessionKey, selectedWorkspaceKey, sendCommand } from "./api";

function useWorkspaceController() {
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [connectOpen, setConnectOpen] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState("");
  const selection = useRef("");
  const latest = useRef<Workspace>(emptyWorkspace);
  const requested = useRef(0);
  const seenUser = useRef<string | null | undefined>(undefined);
  const { data: authSession, isPending: authPending } = authClient.useSession();
  const userId = authSession?.user.id ?? null;
  const session = workspace.sessions.find(({ id }) => id === workspace.activeId) ?? emptySession();

  const refresh = useCallback(async (sessionId?: string, incremental = false) => {
    if (sessionId) selection.current = sessionId;
    const call = ++requested.current;
    let partial = incremental;
    for (;;) {
      const selected = latest.current.sessions.find(({ id }) => id === selection.current);
      try {
        const result = await getSnapshot(selection.current || undefined, partial ? selected?.sequence : undefined);
        if (call !== requested.current || result === undefined) return;
        const snapshot = result ?? emptyWorkspace;
        latest.current = snapshot;
        selection.current = snapshot.activeId;
        setWorkspace(snapshot);
        setSyncError("");
        setLoading(false);
        return;
      } catch (problem) {
        if (call !== requested.current) return;
        // A remembered session disappears when another account signs in or a guest workspace expires.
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
    // The first resolved account matches the initial snapshot. A later change means another
    // account signed in or out in this tab, so the remembered session no longer applies.
    if (seenUser.current !== undefined && seenUser.current !== userId) {
      selection.current = "";
      rememberWorkspace();
      void refresh();
    }
    seenUser.current = userId;
  }, [authPending, userId, refresh]);

  useEffect(() => {
    const active = session.runs.some(({ status }) => ["queued", "sending", "cancelling"].includes(status));
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(undefined, true); }, active ? 1000 : 5000);
    function resume() { if (document.visibilityState === "visible") void refresh(undefined, true); }
    document.addEventListener("visibilitychange", resume);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [session.runs, refresh]);

  // Pass quiet when the caller shows the error inline, so the message does not also appear as a toast.
  async function command(value: Command, options: { quiet?: boolean } = {}) {
    setError("");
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
      await refresh(result.sessionId);
      return result;
    } catch (problem) {
      if (!options.quiet) setError(problem instanceof Error ? problem.message : "The workspace command failed.");
      await refresh();
      throw problem;
    }
  }

  function perform(value: Command) { void command(value).catch(() => {}); }
  function selectSession(id: string) {
    sessionStorage.setItem(selectedSessionKey, id);
    void refresh(id);
  }
  function selectWorkspace(id: string) {
    if (id === latest.current.id) return;
    rememberWorkspace(id);
    selection.current = "";
    setLoading(true);
    void refresh();
  }

  return {
    workspace, session, user: authSession?.user, loading, authPending, error: error || syncError,
    clearError: () => { setError(""); setSyncError(""); }, command, perform,
    selectSession, selectWorkspace, createSession: () => perform({ type: "session.create" }),
    addAgent: (id: string) => command({ type: "agent.connect", sessionId: session.id, endpointId: id }),
    capturePaused: session.capturePaused,
    toggleCapture: () => perform({ type: "capture.set", sessionId: session.id, paused: !session.capturePaused }),
    connectOpen, setConnectOpen, endpointDraft, setEndpointDraft,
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
