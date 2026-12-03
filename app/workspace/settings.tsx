"use client";

import { KeyRound, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { type Profile } from "./model";
import { LegacyImport } from "./legacy-import";
import { useWorkspace } from "./state";
import { Modal, Status } from "./ui";

const policies = [
  ["Cross-agent transfer", "Artifacts routed from one connected agent to another"],
  ["Precise location", "GPS coordinates and route geometry"],
  ["Local media or files", "Images, audio, PDFs, and other local attachments"],
  ["Identity card", "Your display name, organization, and contact email"],
];

export function WorkspaceSettings() {
  const { workspace, user, perform } = useWorkspace();
  const [tab, setTab] = useState<"identity" | "consent">("identity");
  const [credential, setCredential] = useState<string | null>(null);
  const grants = workspace.sessions.flatMap((session) => session.grants.map((grant) => ({ session, grant })));

  return <>
    <div className="page-heading"><h1>Settings</h1></div>
    <div className="tabs"><button aria-pressed={tab === "identity"} onClick={() => setTab("identity")}>Identity</button><button aria-pressed={tab === "consent"} onClick={() => setTab("consent")}>Consent Rules</button></div>
    <div className="content-split settings-grid">
      {tab === "identity" ? <>
        <div className="panel-stack">
          <IdentityForm key={user?.id ?? "guest"} initial={{ name: workspace.profile.name || user?.name || "", organization: workspace.profile.organization, email: workspace.profile.email || user?.email || "" }} />
          {!workspace.guest && <LegacyImport />}
          <section className="panel">
            <h2>Endpoint Credentials</h2>
            {workspace.credentialUrls.length > 0 && <ul className="line-list">{workspace.credentialUrls.map((url) => <li key={url}><span className="agent-inline"><KeyRound size={16} /><span className="endpoint-text">{url}</span></span><button className="button button-small" onClick={() => setCredential(url)}>Manage</button></li>)}</ul>}
            <p className="muted">Credentials are encrypted and scoped to the saved endpoint URL.</p>
            <button className="button button-primary" disabled={workspace.guest} onClick={() => setCredential("")}><Plus /> Add Credential</button>
          </section>
        </div>
        <aside className="panel aside-note"><h2><ShieldCheck size={20} /> Anonymous by Default</h2><p>Agents receive the request you send. Your identity stays in your workspace unless you choose to share it.</p></aside>
      </> : <>
        <div className="panel-stack">
          <section className="panel">
            <h2>Ask Before Sending</h2>
            <ul className="line-list">{policies.map(([title, detail]) => <li key={title}><span><strong>{title}</strong><small>{detail}</small></span><Status>Ask Every Time</Status></li>)}</ul>
          </section>
          <section className="panel">
            <h2>Active Session Grants</h2>
            {grants.length ? <ul className="line-list">{grants.map(({ session, grant }) => <li key={`${session.id}:${grant.id}`}><span><strong>{grant.title} → {grant.destination}</strong><small>{session.name} · Until session ends</small></span><button className="button button-small" onClick={() => perform({ type: "grant.revoke", sessionId: session.id, grantId: grant.id })}>Revoke</button></li>)}</ul> : <p className="muted">No active session grants.</p>}
            <Link className="button" href="/workspace/sessions">Open Session Audit</Link>
          </section>
        </div>
        <aside className="panel aside-note"><h2>Consent Audit</h2><p>Every approved and denied transfer is logged with the session it belongs to.</p><Link className="button" href="/workspace/sessions">View Sessions</Link></aside>
      </>}
    </div>
    {credential !== null && <CredentialForm initial={credential} close={() => setCredential(null)} />}
  </>;
}

function IdentityForm({ initial }: { initial: Profile }) {
  const { command, workspace } = useWorkspace();
  const [profile, setProfile] = useState(initial);
  const [saved, setSaved] = useState(false);

  function change(field: keyof Profile, value: string) {
    setProfile({ ...profile, [field]: value });
    setSaved(false);
  }

  return <section className="panel">
    <h2>User Identity</h2>
    <div className="avatar profile-avatar">{profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "G"}</div>
    <form className="stack-form" onSubmit={(event) => { event.preventDefault(); void command({ type: "profile.save", profile }).then(() => setSaved(true)).catch(() => {}); }}>
      <div className="form-columns">
        <label className="field-label">Display name<input value={profile.name} maxLength={80} onChange={(event) => change("name", event.target.value)} /></label>
        <label className="field-label">Organization<input value={profile.organization} maxLength={100} onChange={(event) => change("organization", event.target.value)} /></label>
        <label className="field-label">Contact email<input type="email" value={profile.email} onChange={(event) => change("email", event.target.value)} /></label>
      </div>
      <div className="dialog-actions split-actions"><span role="status" className="success-text">{saved && "Changes saved."}</span><button className="button button-primary" disabled={workspace.guest}>Save Changes</button></div>
    </form>
  </section>;
}

function CredentialForm({ initial, close }: { initial: string; close: () => void }) {
  const { command } = useWorkspace();
  const [endpoint, setEndpoint] = useState(initial);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");

  const [header, setHeader] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      await command({ type: "credential.set", url: endpoint, token, header: header || undefined }, { quiet: true });
      close();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The credential could not be saved."); }
  }

  return <Modal title={initial ? "Manage credential" : "Add credential"} onClose={close}>
    <form className="stack-form" onSubmit={save}>
      <label className="field-label">Endpoint URL<input type="url" value={endpoint} required readOnly={Boolean(initial)} onChange={(event) => setEndpoint(event.target.value)} /></label>
      <label className="field-label">Bearer token<input type="password" value={token} required autoComplete="off" onChange={(event) => setToken(event.target.value)} /></label>
      <label className="field-label">API key header (optional)<input value={header} placeholder="X-API-Key" onChange={(event) => setHeader(event.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions split-actions">{initial && <button type="button" className="button" onClick={() => {
        setError("");
        void command({ type: "credential.set", url: initial }, { quiet: true }).then(close)
          .catch((problem) => setError(problem instanceof Error ? problem.message : "The credential could not be removed."));
      }}>Remove</button>}<button className="button button-primary">Save Credential</button></div>
    </form>
  </Modal>;
}
