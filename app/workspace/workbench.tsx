"use client";

import { ArrowRight, Check, Ellipsis, Loader2, Pencil, Plus, Shield, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, ConfirmDialog, IconButton, SearchInput, StatusBadge } from "../design-system/primitives";
import { RenderPart, ResultViewer } from "./artifacts";
import { AgentCanvas, type CanvasAction } from "./canvas";
import { useOlderRecords } from "./history";
import { formatTime, type Proposal, type Result } from "./model";
import { useWorkspace } from "./state";
import { Code, Empty, Modal } from "./ui";

export function WorkbenchTabs({ current }: { current: "canvas" | "activity" | "wire" }) {
  return (
    <nav className="tabs" aria-label="Workbench view">
      <Link href="/workspace" aria-current={current === "canvas" ? "page" : undefined}>
        <span className="desktop-canvas-name">Canvas</span>
        <span className="mobile-canvas-name">Agents</span>
      </Link>
      <Link href="/workspace/activity" aria-current={current === "activity" ? "page" : undefined}>Activity</Link>
      <Link href="/workspace/wire" aria-current={current === "wire" ? "page" : undefined}>Wire Inspector</Link>
    </nav>
  );
}

export function Workbench({ activity = false }: { activity?: boolean }) {
  const { session, createSession, command, setConnectOpen, workspace } = useWorkspace();
  const [overlay, setOverlay] = useState<CanvasAction | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmAction, setConfirmAction] = useState<"end" | "delete" | null>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  const close = () => setOverlay(null);
  const suggestions = session.proposals.filter(({ status }) => status === "pending");
  const canDelete = workspace.guest || workspace.spaces.some(({ id, role }) => id === workspace.id && role === "owner");
  const identityLabel = workspace.profile.name ? workspace.profile.name : "Anonymous";

  const restart = workspace.guest
    ? <Link className="button button-primary" href="/demo">Restart Travel Demo</Link>
    : <Button kind="primary" onClick={() => void createSession()}>New Session</Button>;

  function beginRename() {
    if (!session.id || session.ended) return;
    setRenameDraft(session.name);
    setRenaming(true);
  }

  async function saveRename(event: FormEvent) {
    event.preventDefault();
    const trimmed = renameDraft.trim();
    setRenaming(false);
    if (!trimmed || trimmed === session.name || !session.id) return;
    try {
      await command({ type: "session.rename", sessionId: session.id, name: trimmed });
      toast.success("Session renamed");
    } catch {
      /* error toasted */
    }
  }

  async function applySessionAction() {
    if (!confirmAction || !session.id || confirmPending) return;
    setConfirmPending(true);
    setConfirmError("");
    try {
      await command({
        type: confirmAction === "delete" ? "session.delete" : "session.end",
        sessionId: session.id,
      }, { quiet: true });
      toast.success(confirmAction === "delete" ? `Deleted ${session.name}` : `Ended ${session.name}`);
      setConfirmAction(null);
    } catch (problem) {
      setConfirmError(problem instanceof Error ? problem.message : "Could not update session.");
    } finally {
      setConfirmPending(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        {renaming ? (
          <form className="inline-rename-form" onSubmit={(event) => void saveRename(event)}>
            <input
              autoFocus
              className="inline-rename-input"
              aria-label="Session name"
              maxLength={120}
              value={renameDraft}
              onChange={(event) => setRenameDraft(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Escape") setRenaming(false); }}
            />
            <IconButton type="submit" aria-label="Save session name"><Check size={16} /></IconButton>
            <IconButton aria-label="Cancel rename" onClick={() => setRenaming(false)}><X size={16} /></IconButton>
          </form>
        ) : (
          <div className="page-title-inline">
            <h1 onDoubleClick={beginRename} title={session.ended ? undefined : "Double-click to rename"}>
              {session.name}
            </h1>
            {session.id && !session.ended && (
              <IconButton size="small" className="rename-trigger" aria-label="Rename session" title="Rename session" onClick={beginRename}>
                <Pencil size={14} />
              </IconButton>
            )}
          </div>
        )}

        <div className="heading-actions">
          <Link href="/workspace/settings" className="button identity-button">
            <Shield size={14} /> {identityLabel}
          </Link>
          <details className="toolbar-menu">
            <summary className="icon-button" aria-label="Session options"><Ellipsis /></summary>
            <div className="menu-popover">
              {!workspace.guest && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    void createSession();
                  }}
                >
                  New Session
                </button>
              )}
              {session.id && !session.ended && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    beginRename();
                  }}
                >
                  Rename Session
                </button>
              )}
              <Link href="/workspace/sessions">Session Overview</Link>
              {session.id && !session.ended && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    setConfirmError("");
                    setConfirmAction("end");
                  }}
                >
                  End Session
                </button>
              )}
              {session.id && canDelete && (
                <button
                  type="button"
                  className="session-delete"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    setConfirmError("");
                    setConfirmAction("delete");
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" /> Delete Session
                </button>
              )}
            </div>
          </details>
        </div>
      </div>

      <WorkbenchTabs current={activity ? "activity" : "canvas"} />

      {activity ? (
        <ActivityTable />
      ) : session.ended ? (
        <Empty title="Session ended">{restart}</Empty>
      ) : session.agents.length ? (
        <>
          {suggestions.length > 0 && (
            <div className="suggestion-strip">
              <strong>Suggested transfers</strong>
              {suggestions.map((proposal) => (
                <Button size="small" key={proposal.id} onClick={() => setOverlay({ type: "suggestion", proposal })}>
                  Review {proposal.payload.Label ?? proposal.payload.Format} <ArrowRight />
                </Button>
              ))}
            </div>
          )}
          <AgentCanvas key={session.id} session={session} action={setOverlay} />
        </>
      ) : (
        <div className="canvas canvas-empty">
          <Empty title="Connect Your First Agent" detail="Add an endpoint or start with the travel demo.">
            <span className="empty-actions">
              <Button kind="primary" onClick={() => setConnectOpen(true)}><Plus /> Connect an Agent</Button>
              <Link className="button" href="/demo">Try Travel Demo</Link>
            </span>
          </Empty>
        </div>
      )}

      {overlay?.type === "result" && (
        <ResultViewer
          result={overlay.result}
          close={close}
          route={(position) => setOverlay({ type: "transfer", result: overlay.result, position })}
        />
      )}
      {overlay?.type === "transfer" && (
        <Transfer result={overlay.result} position={overlay.position} close={close} />
      )}
      {overlay?.type === "suggestion" && (
        <Transfer initial={overlay.proposal} close={close} />
      )}
      {confirmAction && (
        <ConfirmDialog
          title={confirmAction === "delete" ? `Delete ${session.name}?` : `End ${session.name}?`}
          description={
            confirmAction === "delete"
              ? "This permanently removes the session, its saved routes, messages, traces, and consent audit."
              : "All agent connections in this session will close and session permissions will expire."
          }
          confirmLabel={confirmAction === "delete" ? "Delete session" : "End session"}
          danger={confirmAction === "delete"}
          pending={confirmPending}
          error={confirmError}
          onConfirm={() => void applySessionAction()}
          onClose={() => { if (!confirmPending) setConfirmAction(null); }}
        />
      )}
    </>
  );
}

function Transfer({ initial, result, position = 0, close }: { initial?: Proposal; result?: Result; position?: number; close: () => void }) {
  const { session, command } = useWorkspace();
  const part = result?.parts[position];
  const source = session.agents.find(({ id }) => id === (initial?.sourceId ?? result?.endpointId));
  const targets = session.agents.filter((agent) => agent.id !== source?.id && (!part || agent.formats.includes(part.Format)));
  const [destination, setDestination] = useState(initial?.destinationId ?? targets[0]?.id ?? "");
  const [fields, setFields] = useState<string[]>([]);
  const [proposal, setProposal] = useState<Proposal | undefined>(initial);
  const [preparing, setPreparing] = useState(!initial && Boolean(result && targets[0]));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const target = targets.find(({ id }) => id === destination);

  const keys = part?.Format === "structured" && part.Content && typeof part.Content === "object" && !Array.isArray(part.Content)
    ? Object.keys(part.Content).filter((key) => /^[\w-]+$/.test(key) && !["__proto__", "constructor", "prototype"].includes(key))
    : [];

  const prepareProposal = useCallback(async (destId: string, selectedFields: string[]) => {
    if (!result || !destId) return;
    setPreparing(true);
    setError("");
    try {
      const response = await command({
        type: "transfer.propose",
        sessionId: session.id,
        messageId: result.id,
        position,
        destinationId: destId,
        ...(selectedFields.length ? { fields: selectedFields.map((field) => `$.${field}`) } : {}),
      }, { quiet: true });
      setProposal(response.proposal);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The transfer could not be prepared.");
    } finally {
      setPreparing(false);
    }
  }, [command, position, result, session.id]);

  // Auto-prepare the transfer proposal immediately when opening or changing target/fields.
  useEffect(() => {
    if (initial || !result || !destination) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void prepareProposal(destination, fields);
    }, 60);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [initial, result, destination, fields, prepareProposal]);

  async function decide(decision: "once" | "session" | "deny" | "grant") {
    if (!proposal) return;
    setPending(true);
    setError("");
    try {
      await command({
        type: "transfer.decide",
        sessionId: session.id,
        proposalId: proposal.id,
        digest: proposal.digest,
        decision,
      }, { quiet: true });
      toast.success(decision === "deny" ? "Transfer denied" : `Shared with ${target?.name ?? "agent"}`);
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The decision could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      title="Review Transfer"
      description={target ? `Share a result from ${source?.name} with ${target.name}.` : "Connect another agent that accepts this format."}
      onClose={close}
      className="transfer-dialog"
    >
      <div className="transfer-parties">
        <div><span>From</span><strong>{source?.name}</strong></div>
        <ArrowRight size={16} />
        <div>
          <label htmlFor="route-target">To</label>
          <select
            id="route-target"
            value={destination}
            disabled={Boolean(initial)}
            onChange={(event) => {
              setDestination(event.target.value);
              setProposal(undefined);
            }}
          >
            {targets.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </select>
        </div>
      </div>

      {!initial && keys.length > 0 && (
        <fieldset className="field-picker">
          <legend>Select fields (all by default)</legend>
          {keys.map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={fields.includes(key)}
                onChange={() => setFields(fields.includes(key) ? fields.filter((field) => field !== key) : [...fields, key])}
              /> {key}
            </label>
          ))}
        </fieldset>
      )}

      {preparing && !proposal ? (
        <div className="transfer-payload">
          <span className="muted"><Loader2 size={14} className="node-spinner" /> Preparing signed payload preview…</span>
        </div>
      ) : proposal ? (
        <>
          <div className="transfer-payload">
            <strong>{proposal.payload.Label ?? proposal.payload.Format}</strong>
            <Code value={proposal.payload.Content} />
          </div>
          {part?.artifact && <RenderPart part={part} />}
          {proposal.status === "pending" ? (
            <div className="dialog-actions split-actions">
              <Button disabled={pending || preparing} onClick={() => void decide("deny")}>Deny</Button>
              <div>
                <Button className="consent-session" disabled={pending || preparing} onClick={() => void decide("session")}>Allow for Session</Button>
                <Button kind="primary" disabled={pending || preparing} onClick={() => void decide(proposal.covered ? "grant" : "once")}>
                  {proposal.covered ? "Send with Grant" : "Allow Once"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="muted">This transfer is {proposal.status}. Request a fresh result for another transfer.</p>
          )}
        </>
      ) : !target ? (
        <p className="muted">No other connected agent in this session accepts {part?.Format ?? "this"} format.</p>
      ) : null}

      {error && (
        <div className="row-between">
          <p role="alert" className="form-error">{error}</p>
          {!initial && target && <Button size="small" onClick={() => void prepareProposal(destination, fields)}>Retry</Button>}
        </div>
      )}
    </Modal>
  );
}

export function ActivityTable() {
  const { session } = useWorkspace();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const history = useOlderRecords(session.id, "events", session.activity, session.activity.length >= 100 ? session.activity.at(-1)?.id : undefined);

  const filtered = history.entries.filter((event) => {
    if (statusFilter === "consent" && !["Allowed once", "Allowed for session", "Denied"].includes(event.status)) return false;
    if (statusFilter === "succeeded" && !["Succeeded", "Allowed once", "Allowed for session", "Delivered", "Valid"].includes(event.status)) return false;
    if (statusFilter === "failed" && !["Failed", "Denied", "Delivery unknown", "Cancelled"].includes(event.status)) return false;
    const text = `${event.title} ${event.detail} ${event.status}`.toLowerCase();
    return text.includes(query.trim().toLowerCase());
  });

  if (!history.entries.length) {
    return <Empty title="No activity yet" detail="Send a request or route a result to see it here." />;
  }

  return (
    <>
      <div className="filter-bar">
        <SearchInput label="Search activity" placeholder="Search events and details" value={query} onChange={setQuery} />
        <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">All statuses</option>
          <option value="succeeded">Succeeded</option>
          <option value="consent">Consent decisions</option>
          <option value="failed">Failed &amp; denied</option>
        </select>
      </div>

      {filtered.length ? (
        <div className="table-wrap">
          <table className="workspace-table">
            <thead><tr><th>Event</th><th>Status</th><th>Time</th></tr></thead>
            <tbody>
              {filtered.map((event) => (
                <tr key={event.id}>
                  <td>
                    <strong>{event.title}</strong>
                    <small>
                      {event.detail}
                      {event.runId && <> · <Link href={`/workspace/wire?run=${event.runId}`}>Packets</Link></>}
                    </small>
                  </td>
                  <td>{event.status && <StatusBadge>{event.status}</StatusBadge>}</td>
                  <td className="mono">{formatTime(event.time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No matching events" detail="Try clearing your search or status filter." />
      )}

      {history.next && (
        <div className="dialog-actions">
          <Button disabled={history.pending} onClick={() => void history.load()}>Load older events</Button>
        </div>
      )}
      {history.error && <p className="form-error" role="alert">{history.error}</p>}
    </>
  );
}
