"use client";

import { ArrowRight, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, ConfirmDialog, IconButton, SearchInput, StatusBadge, TableSkeleton } from "../design-system/primitives";
import { formatTime } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, Empty } from "./ui";

export function Sessions() {
  const { workspace, session, createSession, selectSession, command, loading } = useWorkspace();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"overview" | "audit">("overview");
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirm, setConfirm] = useState<{ action: "end" | "delete"; id: string; name: string }>();
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState(false);
  const [grantNotice, setGrantNotice] = useState("");

  const matches = workspace.sessions.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()));
  const audit = session.activity.filter(({ status }) => ["Allowed once", "Allowed for session", "Denied"].includes(status));
  const canDelete = workspace.guest || workspace.spaces.some(({ id, role }) => id === workspace.id && role === "owner");

  function close() {
    if (pending) return;
    setConfirm(undefined);
    setActionError("");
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
    if (!confirm || pending) return;
    setPending(true);
    setActionError("");
    try {
      await command({ type: confirm.action === "delete" ? "session.delete" : "session.end", sessionId: confirm.id }, { quiet: true });
      toast.success(confirm.action === "delete" ? `Deleted ${confirm.name}` : `Ended ${confirm.name}`);
      setConfirm(undefined);
      if (confirm.action === "delete") {
        setQuery("");
        setView("overview");
        setGrantNotice("");
        setRenaming(false);
      }
    } catch (problem) {
      setActionError(problem instanceof Error ? problem.message : "The session could not be updated.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1>Sessions</h1>
        <Button disabled={workspace.guest} onClick={() => { void createSession(); setQuery(""); setView("overview"); }}>
          <Plus /> New Session
        </Button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
      <div className="session-grid">
        <div>
          <SearchInput label="Search sessions" placeholder="Search sessions" value={query} onChange={setQuery} />
          <div className="session-list">
            {matches.length ? matches.map((item) => {
              const agentsCount = item.agentCount ?? item.agents.length;
              const runsCount = item.runCount ?? item.runs.length;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={session.id === item.id}
                  onClick={() => { selectSession(item.id); setGrantNotice(""); setRenaming(false); }}
                >
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {item.demo ? "Travel demo" : "Workspace session"} · {agentsCount} {agentsCount === 1 ? "agent" : "agents"}
                      {runsCount > 0 ? ` · ${runsCount} ${runsCount === 1 ? "run" : "runs"}` : ""}
                    </small>
                  </span>
                  <StatusBadge>{item.ended ? "Ended" : "Active"}</StatusBadge>
                </button>
              );
            }) : <Empty title="No matching sessions" />}
          </div>
        </div>

        {session.id ? (
          <section className="panel session-detail">
            <div className="row-between session-detail-header">
              <div>
                {renaming ? (
                  <form className="inline-rename-form" onSubmit={(event) => void saveRename(event)}>
                    <input
                      autoFocus
                      aria-label="Session name"
                      maxLength={120}
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onKeyDown={(event) => { if (event.key === "Escape") setRenaming(false); }}
                    />
                    <IconButton type="submit" size="small" aria-label="Save name"><Check size={14} /></IconButton>
                    <IconButton size="small" aria-label="Cancel rename" onClick={() => setRenaming(false)}><X size={14} /></IconButton>
                  </form>
                ) : (
                  <div className="agent-inline">
                    <h2>{session.name}</h2>
                    {!session.ended && (
                      <IconButton
                        size="small"
                        aria-label="Rename session"
                        title="Rename session"
                        onClick={() => { setRenameDraft(session.name); setRenaming(true); }}
                      >
                        <Pencil size={13} />
                      </IconButton>
                    )}
                  </div>
                )}
                <span className="mono muted">{session.id}</span>
              </div>

              <div className="session-actions">
                {!session.ended && (
                  <Button size="small" onClick={() => setConfirm({ action: "end", id: session.id, name: session.name })}>
                    End session
                  </Button>
                )}
                {canDelete && (
                  <Button size="small" kind="danger-quiet" onClick={() => setConfirm({ action: "delete", id: session.id, name: session.name })}>
                    <Trash2 aria-hidden="true" /> Delete session
                  </Button>
                )}
              </div>
            </div>

            <div className="tabs inline-tabs">
              <button type="button" aria-pressed={view === "overview"} onClick={() => setView("overview")}>Overview</button>
              <button type="button" aria-pressed={view === "audit"} onClick={() => setView("audit")}>Consent Audit</button>
            </div>

            {view === "overview" ? (
              <>
                <h3 className="detail-heading">Connected Agents</h3>
                {session.agents.length ? (
                  <ul className="line-list">
                    {session.agents.map((agent) => (
                      <li key={agent.id}>
                        <span className="agent-inline"><AgentIcon name={agent.name} size={18} />{agent.name}</span>
                        <small>{agent.transport}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">{session.ended ? "All agent connections are closed." : "Connect an agent in Workbench."}</p>
                )}
                <Link href="/workspace" className="button button-primary">Open Workbench <ArrowRight /></Link>
              </>
            ) : (
              <>
                {audit.length ? (
                  <ul className="line-list">
                    {audit.map((event) => (
                      <li key={event.id}>
                        <span><strong>{event.title}</strong><small>{event.detail} · {event.status}</small></span>
                        <span className="mono muted">{formatTime(event.time)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No consent decisions recorded.</p>
                )}
                <h3 className="detail-heading">Active Session Grants</h3>
                {session.grants.length ? (
                  <ul className="line-list">
                    {session.grants.map((grant) => (
                      <li key={grant.id}>
                        <span>{grant.title} → {grant.destination}</span>
                        <Button
                          size="small"
                          onClick={() => {
                            void command({ type: "grant.revoke", sessionId: session.id, grantId: grant.id })
                              .then(() => { setGrantNotice("Session grant revoked."); toast.success("Session grant revoked"); })
                              .catch(() => {});
                          }}
                        >
                          Revoke
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No active grants.</p>
                )}
                {grantNotice && <p role="status" className="success-text">{grantNotice}</p>}
              </>
            )}
          </section>
        ) : (
          <section className="panel">
            <Empty title="No session selected" detail="Create a session to connect agents and start an exchange." />
          </section>
        )}
      </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.action === "delete" ? `Delete ${confirm.name}?` : `End ${confirm.name}?`}
          description={
            confirm.action === "delete"
              ? "This permanently removes the session, its saved routes, messages, traces, and consent audit. Uploaded files follow the workspace retention policy."
              : "The agent connections close and session permissions expire."
          }
          confirmLabel={confirm.action === "delete" ? "Delete session" : "End session"}
          danger={confirm.action === "delete"}
          pending={pending}
          error={actionError}
          onConfirm={() => void applySessionAction()}
          onClose={close}
        />
      )}
    </>
  );
}
