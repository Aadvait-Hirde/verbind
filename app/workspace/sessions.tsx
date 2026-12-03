"use client";

import { ArrowRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatTime } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, Empty, Modal, Status } from "./ui";

export function Sessions() {
  const { workspace, session, createSession, selectSession, command } = useWorkspace();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"overview" | "audit">("overview");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endError, setEndError] = useState("");
  const [grantNotice, setGrantNotice] = useState("");
  const matches = workspace.sessions.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()));
  const audit = session.activity.filter(({ status }) => ["Allowed once", "Allowed for session", "Denied"].includes(status));

  return <>
    <div className="page-heading"><h1>Sessions</h1><button className="button" disabled={workspace.guest} onClick={() => { createSession(); setQuery(""); setView("overview"); }}><Plus /> New Session</button></div>
    <div className="session-grid">
      <div>
        <label className="field-icon"><Search size={16} /><input aria-label="Search sessions" placeholder="Search sessions" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="session-list">
          {matches.length ? matches.map((item) => <button key={item.id} aria-pressed={session.id === item.id} onClick={() => { selectSession(item.id); setGrantNotice(""); }}><span><strong>{item.name}</strong><small>{item.demo ? "Travel demo" : "Workspace session"}</small></span><Status>{item.ended ? "Ended" : "Active"}</Status></button>) : <Empty title="No matching sessions" />}
        </div>
      </div>
      <section className="panel session-detail">
        <div className="row-between"><div><h2>{session.name}</h2><span className="mono muted">{session.id}</span></div>{!session.ended && <button className="button" onClick={() => setConfirmEnd(true)}>End Session</button>}</div>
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
      </section>
    </div>
    {confirmEnd && <Modal title="End this session?" description="The agent connections close and session permissions expire." onClose={() => { setConfirmEnd(false); setEndError(""); }}>
      {endError && <p className="form-error" role="alert">{endError}</p>}
      <div className="dialog-actions"><button className="button" onClick={() => { setConfirmEnd(false); setEndError(""); }}>Cancel</button><button className="button button-primary" onClick={() => {
        setEndError("");
        void command({ type: "session.end", sessionId: session.id }, { quiet: true }).then(() => setConfirmEnd(false))
          .catch((problem) => setEndError(problem instanceof Error ? problem.message : "The session could not be ended."));
      }}>End session</button></div>
    </Modal>}
  </>;
}
