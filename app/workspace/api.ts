import { workspaceHeader, type Command, type CommandResult, type Result, type Workspace } from "@/lib/verbind/contracts";

export const selectedSessionKey = "verbind-selected-session";
export const selectedWorkspaceKey = "verbind-selected-workspace";

function workspaceHeaders() {
  const id = typeof window === "undefined" ? null : sessionStorage.getItem(selectedWorkspaceKey);
  return id ? { [workspaceHeader]: id } : undefined;
}

export function rememberWorkspace(id?: string) {
  if (id) sessionStorage.setItem(selectedWorkspaceKey, id);
  else sessionStorage.removeItem(selectedWorkspaceKey);
  sessionStorage.removeItem(selectedSessionKey);
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

async function read<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(response.status, data.error ?? "The workspace service is unavailable.");
  }
  return response.json() as Promise<T>;
}

export async function sendCommand(command: Command) {
  return read<CommandResult>(await fetch("/api/v1/workspace", {
    method: "POST", headers: { ...workspaceHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(command),
  }));
}

export async function getSnapshot(sessionId?: string, after?: number) {
  const parameters = new URLSearchParams();
  if (sessionId) parameters.set("session", sessionId);
  if (after !== undefined) parameters.set("after", String(after));
  const response = await fetch(`/api/v1/workspace?${parameters}`, { cache: "no-store", headers: workspaceHeaders() });
  if (response.status === 204) return undefined;
  if (response.status === 401) return null;
  return read<Workspace>(response);
}

export async function waitForRun(sessionId: string, runId: string, signal?: AbortSignal): Promise<Result | undefined> {
  const deadline = Date.now() + 90_000;
  const parameters = new URLSearchParams({ session: sessionId, runStatus: runId });
  while (Date.now() < deadline) {
    signal?.throwIfAborted();
    const response = await fetch(`/api/v1/workspace?${parameters}`, { cache: "no-store", headers: workspaceHeaders(), signal });
    if (response.ok) {
      const payload = await response.json() as { status: string; error?: string | null; result?: Result };
      if (payload.status === "succeeded") return payload.result;
      if (["failed", "cancelled", "delivery_unknown"].includes(payload.status)) {
        throw new Error(payload.error ?? `Request ${payload.status.replaceAll("_", " ")}.`);
      }
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
  }
  throw new Error("The request is still pending. You can follow it in Activity.");
}

export async function uploadReference(file: File) {
  const data = new FormData();
  data.set("file", file);
  return read<{ id: string; name: string }>(await fetch("/api/v1/artifacts", { method: "POST", headers: workspaceHeaders(), body: data }));
}

export async function loadHistory<T>(sessionId: string, history: "events" | "packets", before?: string | null, run?: string | null) {
  const parameters = new URLSearchParams({ session: sessionId, history });
  if (before) parameters.set("before", before);
  if (run) parameters.set("run", run);
  return read<{ entries: T[]; next: string | null }>(await fetch(`/api/v1/workspace?${parameters}`, { cache: "no-store", headers: workspaceHeaders() }));
}
