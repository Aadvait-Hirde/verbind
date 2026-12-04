"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight, Check, ChevronsUpDown, Ellipsis, Loader2, Pencil, Plus,
  Power, RotateCw, Trash2, X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, CanvasSkeleton, ConfirmDialog, IconButton, SearchInput, Select, Skeleton, StatusBadge, TableSkeleton } from "../design-system/primitives";
import { RenderPart, ResultViewer } from "./artifacts";
import { AgentCanvas, type CanvasAction } from "./canvas";
import { useOlderRecords } from "./history";
import { formatTime, plainText, type Proposal, type Result } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, Code, Empty, Modal } from "./ui";

const DROPDOWN_EASE = [0.22, 1, 0.36, 1] as const;

export function WorkbenchTabs({ current }: { current: "canvas" | "activity" }) {
  return (
    <nav className="tabs" aria-label="Workbench view">
      <Link href="/workspace" aria-current={current === "canvas" ? "page" : undefined}>
        <span className="desktop-canvas-name">Canvas</span>
        <span className="mobile-canvas-name">Agents</span>
      </Link>
      <Link href="/workspace/activity" aria-current={current === "activity" ? "page" : undefined}>Activity</Link>
    </nav>
  );
}

function SessionSwitcher({
  onRequestDelete,
}: {
  onRequestDelete: (target: { id: string; name: string }) => void;
}) {
  const { workspace, session, selectSession, createSession, command } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const canDelete = workspace.guest || workspace.spaces.some(({ id, role }) => id === workspace.id && role === "owner");

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setRenamingId(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setRenamingId(null);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function saveInlineRename(event: FormEvent, sessionId: string) {
    event.preventDefault();
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed) return;
    try {
      await command({ type: "session.rename", sessionId, name: trimmed });
      toast.success("Session renamed");
    } catch {
      /* toasted by command */
    }
  }

  return (
    <div ref={containerRef} className="session-switcher">
      <button
        type="button"
        className={`session-switcher-trigger${open ? " session-switcher-trigger-open" : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Switch session"
        title="Switch session"
        onClick={() => setOpen((prev) => !prev)}
      >
        <ChevronsUpDown size={15} strokeWidth={1.75} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            className="session-switcher-menu"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.98 }}
            transition={{ duration: 0.16, ease: DROPDOWN_EASE }}
          >
            <span className="ws-menu-heading">Sessions</span>
            <div className="session-switcher-list">
              {workspace.sessions.map((item) => {
                const active = item.id === session.id;
                const count = item.agentCount ?? item.agents.length;
                return (
                  <div key={item.id} className={`session-item-row${active ? " session-item-row-active" : ""}`}>
                    {renamingId === item.id ? (
                      <form className="session-inline-form" onSubmit={(event) => void saveInlineRename(event, item.id)}>
                        <input
                          autoFocus
                          aria-label="Rename session"
                          maxLength={120}
                          value={renameDraft}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setRenamingId(null); } }}
                        />
                        <IconButton type="submit" size="small" aria-label="Save name"><Check size={13} /></IconButton>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          className="session-select-btn"
                          onClick={() => {
                            selectSession(item.id);
                            setOpen(false);
                          }}
                        >
                          <span className={`session-dot${item.ended ? " session-dot-ended" : ""}`} aria-hidden="true" />
                          <span className="session-select-copy">
                            <span className="session-select-name">{item.name}</span>
                            <span className="session-select-meta">{count} {count === 1 ? "agent" : "agents"}{item.ended ? " · Ended" : ""}</span>
                          </span>
                          {active && <Check size={13} strokeWidth={2.1} className="ws-menu-check" aria-hidden="true" />}
                        </button>
                        <span className="session-item-actions">
                          {!item.ended && (
                            <button
                              type="button"
                              title="Rename Session"
                              aria-label={`Rename ${item.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setRenamingId(item.id);
                                setRenameDraft(item.name);
                              }}
                            >
                              <Pencil size={12} aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="session-action-danger"
                              title="Delete Session"
                              aria-label={`Delete ${item.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setOpen(false);
                                onRequestDelete({ id: item.id, name: item.name });
                              }}
                            >
                              <Trash2 size={12} aria-hidden="true" />
                            </button>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="menu-sep" role="separator" />
            <div className="ws-menu-actions">
              {workspace.guest ? (
                <Link role="menuitem" href="/demo" onClick={() => setOpen(false)}>
                  <Plus size={14} aria-hidden="true" /> <span>Restart Travel Demo</span>
                </Link>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    void createSession();
                  }}
                >
                  <Plus size={14} aria-hidden="true" /> <span>New Session</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Workbench({ activity = false }: { activity?: boolean }) {
  const { session, createSession, command, setConnectOpen, workspace, loading } = useWorkspace();
  const [overlay, setOverlay] = useState<CanvasAction | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ action: "end" | "delete"; id: string; name: string } | null>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const optionsRef = useRef<HTMLDivElement>(null);

  const close = () => setOverlay(null);
  const canDelete = workspace.guest || workspace.spaces.some(({ id, role }) => id === workspace.id && role === "owner");

  useEffect(() => {
    if (!optionsOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!optionsRef.current?.contains(event.target as Node)) setOptionsOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOptionsOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [optionsOpen]);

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
    if (!confirmAction || confirmPending) return;
    setConfirmPending(true);
    setConfirmError("");
    try {
      await command({
        type: confirmAction.action === "delete" ? "session.delete" : "session.end",
        sessionId: confirmAction.id,
      }, { quiet: true });
      toast.success(confirmAction.action === "delete" ? `Deleted ${confirmAction.name}` : `Ended ${confirmAction.name}`);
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
        {loading ? (
          <Skeleton width={240} height={34} />
        ) : renaming ? (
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
            {workspace.sessions.length > 0 && (
              <SessionSwitcher
                onRequestDelete={(target) => {
                  setConfirmError("");
                  setConfirmAction({ action: "delete", ...target });
                }}
              />
            )}
            {session.id && !session.ended && (
              <IconButton size="small" className="rename-trigger" aria-label="Rename session" title="Rename session" onClick={beginRename}>
                <Pencil size={14} />
              </IconButton>
            )}
          </div>
        )}

        <div className="heading-actions">
          {!workspace.guest && (
            <Button size="small" onClick={() => void createSession()}>
              <Plus size={14} /> New Session
            </Button>
          )}
          <div ref={optionsRef} className="toolbar-menu">
            <IconButton
              aria-label="Session options"
              aria-expanded={optionsOpen}
              onClick={() => setOptionsOpen((prev) => !prev)}
            >
              <Ellipsis />
            </IconButton>
            <AnimatePresence>
              {optionsOpen && (
                <motion.div
                  role="menu"
                  className="menu-popover"
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -3, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: DROPDOWN_EASE }}
                >
                  {session.id && !session.ended && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setOptionsOpen(false); beginRename(); }}
                    >
                      <Pencil size={14} aria-hidden="true" /> <span>Rename Session</span>
                    </button>
                  )}
                  <Link role="menuitem" href="/workspace/sessions" onClick={() => setOptionsOpen(false)}>
                    <ArrowRight size={14} aria-hidden="true" /> <span>Session Overview</span>
                  </Link>
                  {session.id && !session.ended && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOptionsOpen(false);
                        setConfirmError("");
                        setConfirmAction({ action: "end", id: session.id, name: session.name });
                      }}
                    >
                      <Power size={14} aria-hidden="true" /> <span>End Session</span>
                    </button>
                  )}
                  {session.id && canDelete && (
                    <>
                      <div className="menu-sep" role="separator" />
                      <button
                        type="button"
                        role="menuitem"
                        className="session-delete"
                        onClick={() => {
                          setOptionsOpen(false);
                          setConfirmError("");
                          setConfirmAction({ action: "delete", id: session.id, name: session.name });
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" /> <span>Delete Session</span>
                      </button>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <WorkbenchTabs current={activity ? "activity" : "canvas"} />

      {loading ? (
        activity ? <TableSkeleton rows={6} /> : <CanvasSkeleton />
      ) : activity ? (
        <ActivityTable />
      ) : session.ended ? (
        <Empty title="Session Ended">{restart}</Empty>
      ) : session.agents.length ? (
        <AgentCanvas key={session.id} session={session} action={setOverlay} />
      ) : (
        <div className="canvas canvas-empty">
          <div className="canvas-empty-card">
            <Empty title="Connect Your First Agent" detail="Add an NLIP endpoint or explore the 9-agent disruption recovery demo.">
              <span className="empty-actions">
                <Button kind="primary" onClick={() => setConnectOpen(true)}><Plus /> Connect An Agent</Button>
                <Link className="button" href="/demo">Try Live Demo</Link>
              </span>
            </Empty>
          </div>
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
          title={confirmAction.action === "delete" ? `Delete ${confirmAction.name}?` : `End ${confirmAction.name}?`}
          description={
            confirmAction.action === "delete"
              ? "This permanently removes the session, its saved routes, messages, traces, and consent audit."
              : "All agent connections in this session will close and session permissions will expire."
          }
          confirmLabel={confirmAction.action === "delete" ? "Delete session" : "End session"}
          danger={confirmAction.action === "delete"}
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
  const [syncing, setSyncing] = useState(!initial && Boolean(result && targets[0]));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const requestSeq = useRef(0);
  const target = targets.find(({ id }) => id === destination);

  const keys = part?.Format === "structured" && part.Content && typeof part.Content === "object" && !Array.isArray(part.Content)
    ? Object.keys(part.Content).filter((key) => /^[\w-]+$/.test(key) && !["__proto__", "constructor", "prototype"].includes(key))
    : [];

  // Instantaneous optimistic preview — zero delay or box height jumping when toggling fields.
  const optimisticContent = (() => {
    if (initial) return initial.payload.Content;
    if (!part) return proposal?.payload.Content;
    if (fields.length > 0 && part.Format === "structured" && part.Content && typeof part.Content === "object" && !Array.isArray(part.Content)) {
      const record = part.Content as Record<string, unknown>;
      const picked: Record<string, unknown> = {};
      for (const key of fields) {
        if (Object.hasOwn(record, key)) picked[key] = record[key];
      }
      return picked;
    }
    return part.Content;
  })();

  const prepareProposal = useCallback(async (destId: string, selectedFields: string[]) => {
    if (!result || !destId) return;
    const seq = ++requestSeq.current;
    setSyncing(true);
    setError("");
    try {
      const response = await command({
        type: "transfer.propose",
        sessionId: session.id,
        messageId: result.id,
        position,
        destinationId: destId,
        ...(selectedFields.length ? { fields: selectedFields.map((field) => `$.${field}`) } : {}),
      }, { quiet: true, skipRefresh: true });
      if (seq === requestSeq.current) setProposal(response.proposal);
    } catch (problem) {
      if (seq === requestSeq.current) {
        setError(problem instanceof Error ? problem.message : "The transfer could not be prepared.");
      }
    } finally {
      if (seq === requestSeq.current) setSyncing(false);
    }
  }, [command, position, result, session.id]);

  useEffect(() => {
    if (initial || !result || !destination) return;
    const timer = window.setTimeout(() => {
      void prepareProposal(destination, fields);
    }, 90);
    return () => window.clearTimeout(timer);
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

  const displayLabel = proposal?.payload.Label ?? part?.Label ?? `NLIP · ${(part?.Format ?? proposal?.payload.Format ?? "json").toUpperCase()}`;
  const proposalPending = !proposal || proposal.status === "pending";

  return (
    <Modal
      title="Review Transfer"
      description={target ? `Share a result from ${source?.name} with ${target.name}.` : "Connect another agent that accepts this format."}
      onClose={close}
      className="transfer-dialog"
    >
      <div className="transfer-parties">
        <div className="transfer-party-col">
          <span className="transfer-party-label">From</span>
          <div className="transfer-party-agent">
            <AgentIcon name={source?.name} size={18} />
            <strong>{source?.name}</strong>
          </div>
        </div>
        <span className="transfer-arrow-badge" aria-hidden="true">
          <ArrowRight size={15} strokeWidth={1.8} />
        </span>
        <div className="transfer-party-col">
          <span className="transfer-party-label">To</span>
          <Select
            id="route-target"
            ariaLabel="Destination agent"
            value={destination}
            disabled={Boolean(initial)}
            fullWidth
            size="small"
            options={targets.map((agent) => ({ value: agent.id, label: agent.name }))}
            onChange={(next) => {
              setDestination(next);
            }}
          />
        </div>
      </div>

      {!initial && keys.length > 0 && (
        <div className="transfer-fields-card">
          <div className="transfer-fields-head">
            <span>Select Fields</span>
            <small>{fields.length ? `${fields.length} of ${keys.length} selected` : "All fields included"}</small>
          </div>
          <div className="transfer-field-chips" role="group" aria-label="Fields to include">
            {keys.map((key) => {
              const active = fields.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  className={`field-chip${active ? " field-chip-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => setFields(active ? fields.filter((field) => field !== key) : [...fields, key])}
                >
                  {active && <Check size={12} strokeWidth={2.2} aria-hidden="true" />}
                  <span className="mono">{key}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {target || initial ? (
        <>
          <div className="transfer-payload-wrap transfer-payload-stable">
            <Code value={optimisticContent} label={displayLabel} />
          </div>
          {part?.artifact && <RenderPart part={part} />}
          {proposalPending ? (
            <div className="dialog-actions split-actions">
              <Button disabled={pending || syncing || !proposal} onClick={() => void decide("deny")}>Deny</Button>
              <div>
                <Button className="consent-session" disabled={pending || syncing || !proposal} onClick={() => void decide("session")}>Allow For Session</Button>
                <Button kind="primary" disabled={pending || syncing || !proposal} onClick={() => void decide(proposal?.covered ? "grant" : "once")}>
                  {pending ? <><Loader2 size={14} className="node-spinner" /> Sending…</> : proposal?.covered ? "Send With Grant" : "Allow Once"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="muted">This transfer is {proposal.status}. Request a fresh result for another transfer.</p>
          )}
        </>
      ) : (
        <p className="muted">No other connected agent in this session accepts {part?.Format ?? "this"} format.</p>
      )}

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
  const { session, command } = useWorkspace();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [retryingRunId, setRetryingRunId] = useState<string | null>(null);
  const history = useOlderRecords(session.id, "events", session.activity, session.activity.length >= 100 ? session.activity.at(-1)?.id : undefined);

  const runsById = new Map(session.runs.map((r) => [r.id, r]));

  async function retryRun(runId: string) {
    const failedRun = runsById.get(runId);
    if (!failedRun) return;
    setRetryingRunId(runId);
    try {
      const reqPacket = session.packets.find((p) => p.runId === runId && p.direction === "REQ");
      const rawEnvelope = reqPacket?.envelope && typeof reqPacket.envelope === "object" && "Format" in reqPacket.envelope
        ? (reqPacket.envelope as Parameters<typeof command>[0] extends { envelope: infer E } ? E : never)
        : plainText("Retry previous request");
      await command({
        type: "run.create",
        sessionId: session.id,
        endpointId: failedRun.endpointId,
        commandId: crypto.randomUUID(),
        envelope: rawEnvelope,
        confirmedSensitive: true,
      });
      toast.success("Retrying request");
    } catch {
      /* toasted */
    } finally {
      setRetryingRunId(null);
    }
  }

  const filtered = history.entries.filter((event) => {
    if (statusFilter === "consent" && !["Allowed once", "Allowed for session", "Denied"].includes(event.status)) return false;
    if (statusFilter === "succeeded" && !["Succeeded", "Allowed once", "Allowed for session", "Delivered", "Valid"].includes(event.status)) return false;
    if (statusFilter === "failed" && !["Failed", "Denied", "Delivery unknown", "Cancelled"].includes(event.status)) return false;
    const text = `${event.title} ${event.detail} ${event.status}`.toLowerCase();
    return text.includes(query.trim().toLowerCase());
  });

  if (!history.entries.length) {
    return <Empty title="No Activity Yet" detail="Send a request or route a result to see it here." />;
  }

  return (
    <>
      <div className="filter-bar">
        <SearchInput label="Search activity" placeholder="Search events and details" value={query} onChange={setQuery} className="grow" />
        <Select
          ariaLabel="Filter by status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: "all", label: "All Statuses" },
            { value: "succeeded", label: "Succeeded" },
            { value: "consent", label: "Consent Decisions" },
            { value: "failed", label: "Failed & Denied" },
          ]}
        />
      </div>

      {filtered.length ? (
        <div className="table-wrap">
          <table className="workspace-table">
            <thead><tr><th>Event</th><th>Status</th><th>Time</th></tr></thead>
            <tbody>
              {filtered.map((event) => {
                const failedRun = event.runId ? runsById.get(event.runId) : undefined;
                const canRetry = Boolean(failedRun && ["failed", "delivery_unknown", "cancelled"].includes(failedRun.status) && !session.ended);
                return (
                  <tr key={event.id}>
                    <td>
                      <strong>{event.title}</strong>
                      <small>
                        {event.detail}
                        {event.runId && <> · <Link href={`/workspace/wire?run=${event.runId}`}>Packets</Link></>}
                      </small>
                    </td>
                    <td>
                      <div className="row-between" style={{ justifyContent: "flex-start" }}>
                        {event.status && <StatusBadge>{event.status}</StatusBadge>}
                        {canRetry && event.runId && (
                          <Button
                            size="small"
                            kind="quiet"
                            disabled={retryingRunId === event.runId}
                            onClick={() => void retryRun(event.runId!)}
                          >
                            <RotateCw size={12} className={retryingRunId === event.runId ? "node-spinner" : undefined} /> Retry
                          </Button>
                        )}
                      </div>
                    </td>
                    <td className="mono">{formatTime(event.time)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No Matching Events" detail="Try clearing your search or status filter." />
      )}

      {history.next && (
        <div className="dialog-actions">
          <Button disabled={history.pending} onClick={() => void history.load()}>Load Older Events</Button>
        </div>
      )}
      {history.error && <p className="form-error" role="alert">{history.error}</p>}
    </>
  );
}
