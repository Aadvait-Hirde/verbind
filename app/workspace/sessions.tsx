"use client";

import { ArrowRight, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatTime } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, Empty, Modal, Status } from "./ui";

export function Sessions() {
  const { workspace, session, createSession, selectSession, command } = useWorkspace();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"overview" | "audit">("overview");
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

  async function applySessionAction() {
    if (!confirm || pending) return;
    setPending(true);
    setActionError("");
    try {
      await command({ type: confirm.action === "delete" ? "session.delete" : "session.end", sessionId: confirm.id }, { quiet: true });
      setConfirm(undefined);
      if (confirm.action === "delete") { setQuery(""); setView("overview"); setGrantNotice(""); }
    } catch (problem) {
      setActionError(problem instanceof Error ? problem.message : "The session could not be updated.");
    } finally { setPending(false); }
  }

  return <>
    <div className="page-heading"><h1>Sessions</h1><button className="button" disabled={workspace.guest} onClick={() => { createSession(); setQuery(""); setView("overview"); }}><Plus /> New Session</button></div>
    <div className="session-grid">
      <div>
        <label className="field-icon"><Search size={16} /><input aria-label="Search sessions" placeholder="Search sessions" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="session-list">
          {matches.length ? matches.map((item) => <button key={item.id} aria-pressed={session.id === item.id} onClick={() => { selectSession(item.id); setGrantNotice(""); }}><span><strong>{item.name}</strong><small>{item.demo ? "Travel demo" : "Workspace session"}</small></span><Status>{item.ended ? "Ended" : "Active"}</Status></button>) : <Empty title="No matching sessions" />}
        </div>
      </div>
      {session.id ? <section className="panel session-detail">
        <div className="row-between session-detail-header"><div><h2>{session.name}</h2><span className="mono muted">{session.id}</span></div>
          <div className="session-actions">
            {!session.ended && <button className="button button-small" onClick={() => setConfirm({ action: "end", id: session.id, name: session.name })}>End session</button>}
            {canDelete && <button className="button button-small session-delete" onClick={() => setConfirm({ action: "delete", id: session.id, name: session.name })}><Trash2 aria-hidden="true" /> Delete session</button>}
          </div>
        </div>
        <div className="tabs inline-tabs"><button aria-pressed={view === "overview"} onClick={() => setView("overview")}>Overview</button><button aria-pressed={view === "audit"} onClick={() => setView("audit")}>Consent Audit</button></div>
        {view === "overview" ? <>
          <h3 className="detail-heading">Connected Agents</h3>
          {session.agents.length ? <ul className="line-list">{session.agents.map((agent) => <li key={agent.id}><span className="agent-inline"><AgentIcon />{agent.name}</span><small>{agent.transport}</small></li>)}</ul> : <p className="muted">{session.ended ? "All agent connections are closed." : "Connect an agent in Workbench."}</p>}
          <Link href="/workspace" className="button button-primary">Open Workbench <ArrowRight /></Link>
        </> : <>
          {audit.length ? <ul className="line-list">{audit.map((event) => <li key={event.id}><span><strong>{event.title}</strong><small>{event.detail} · {event.status}</small></span><span className="mono muted">{formatTime(event.time)}</span></li>)}</ul> : <p className="muted">No consent decisions recorded.</p>}
          <h3 className="detail-heading">Active Session Grants</h3>
          {session.grants.length ? <ul className="line-list">{session.grants.map((grant) => <li key={grant.id}><span>{grant.title} → {grant.destination}</span><button className="button button-small" onClick={() => { void command({ type: "grant.revoke", sessionId: session.id, grantId: grant.id }).then(() => setGrantNotice("Session grant revoked.")).catch(() => {}); }}>Revoke</button></li>)}</ul> : <p className="muted">No active grants.</p>}
          {grantNotice && <p role="status" className="success-text">{grantNotice}</p>}
        </>}
      </section> : <section className="panel"><Empty title="No session selected" detail="Create a session to connect agents and start an exchange." /></section>}
    </div>
    {confirm && <Modal title={confirm.action === "delete" ? `Delete ${confirm.name}?` : `End ${confirm.name}?`}
      description={confirm.action === "delete" ? "This permanently removes the session, its saved routes, messages, traces, and consent audit. Uploaded files follow the workspace retention policy." : "The agent connections close and session permissions expire."} onClose={close}>
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      <div className="dialog-actions"><button className="button" disabled={pending} onClick={close}>Cancel</button>
        <button className={`button ${confirm.action === "delete" ? "button-danger" : "button-primary"}`} disabled={pending} onClick={() => void applySessionAction()}>
          {confirm.action === "delete" ? (pending ? "Deleting…" : "Delete session") : (pending ? "Ending…" : "End session")}
        </button></div>
    </Modal>}
  </>;
}
