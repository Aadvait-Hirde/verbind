"use client";

import { Building2, KeyRound, LogOut, Plus, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { authClient } from "@/utils/auth-client";
import { Button, ConfirmDialog, Field, Select, WorkspaceMark } from "../design-system/primitives";
import { LegacyImport } from "./legacy-import";
import { type ConsentPolicies, type ConsentPolicyMode, type Profile, type WorkspaceSummary } from "./model";
import { useWorkspace } from "./state";
import { Modal } from "./ui";

const policies: { key: keyof ConsentPolicies; title: string; detail: string }[] = [
  { key: "transfer", title: "Cross-Agent Transfer", detail: "Artifacts routed from one connected agent to another" },
  { key: "location", title: "Precise Location", detail: "GPS coordinates and route geometry" },
  { key: "binary", title: "Local Media Or Files", detail: "Images, audio, PDFs, and other local attachments" },
  { key: "identity", title: "Identity Card", detail: "Your display name, organization, and contact email" },
];

const policyOptions: { value: ConsentPolicyMode; label: string; description: string }[] = [
  { value: "ask", label: "Ask Every Time", description: "Prompt for explicit review before sending" },
  { value: "allow", label: "Allow Automatically", description: "Permit without a manual confirmation step" },
  { value: "deny", label: "Block", description: "Prevent agents from receiving this data type" },
];

export function WorkspaceSettings() {
  const router = useRouter();
  const { workspace, user, command, perform } = useWorkspace();
  const [tab, setTab] = useState<"identity" | "consent" | "workspace">("identity");
  const [credential, setCredential] = useState<string | null>(null);
  const grants = workspace.sessions.flatMap((session) => session.grants.map((grant) => ({ session, grant })));
  const activeSpace = workspace.spaces.find(({ id }) => id === workspace.id);

  async function updatePolicy(key: keyof ConsentPolicies, mode: ConsentPolicyMode) {
    const next: ConsentPolicies = { ...workspace.policies, [key]: mode };
    try {
      await command({ type: "workspace.policies", policies: next });
      toast.success("Consent rule updated");
    } catch {
      /* error toasted */
    }
  }

  async function signOut() {
    const result = await authClient.signOut();
    if (!result.error) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <>
      <div className="page-heading"><h1>Settings</h1></div>
      <div className="tabs">
        <button type="button" aria-pressed={tab === "identity"} onClick={() => setTab("identity")}>Identity</button>
        <button type="button" aria-pressed={tab === "consent"} onClick={() => setTab("consent")}>Consent Rules</button>
        {!workspace.guest && activeSpace && (
          <button type="button" aria-pressed={tab === "workspace"} onClick={() => setTab("workspace")}>Workspace</button>
        )}
      </div>

      <div className="content-split settings-grid">
        {tab === "identity" ? (
          <>
            <div className="panel-stack">
              <IdentityForm
                key={user?.id ?? "guest"}
                initial={{
                  name: workspace.profile.name || user?.name || "",
                  organization: workspace.profile.organization,
                  email: workspace.profile.email || user?.email || "",
                }}
              />
              {!workspace.guest && <LegacyImport />}
              <section className="panel">
                <h2>Endpoint Credentials</h2>
                {workspace.credentialUrls.length > 0 && (
                  <ul className="line-list">
                    {workspace.credentialUrls.map((url) => (
                      <li key={url}>
                        <span className="agent-inline"><KeyRound size={16} /><span className="endpoint-text">{url}</span></span>
                        <Button size="small" onClick={() => setCredential(url)}>Manage</Button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="muted">Credentials are encrypted and scoped to the saved endpoint URL.</p>
                <Button kind="primary" disabled={workspace.guest} onClick={() => setCredential("")}><Plus /> Add Credential</Button>
              </section>
            </div>
            <div className="panel-stack">
              <aside className="panel aside-note">
                <h2><ShieldCheck size={20} /> Anonymous by Default</h2>
                <p>Agents receive the request you send. Your identity stays in your workspace unless you choose to share it.</p>
              </aside>
              {user && (
                <aside className="panel aside-note">
                  <h2>Account</h2>
                  <p className="mono">{user.email}</p>
                  <Button size="small" onClick={() => void signOut()}><LogOut size={14} /> Sign Out</Button>
                </aside>
              )}
            </div>
          </>
        ) : tab === "consent" ? (
          <>
            <div className="panel-stack">
              <section className="panel">
                <h2>Data Sharing Rules</h2>
                <p className="muted" style={{ marginTop: 4 }}>Enforced across every request and cross-agent transfer in this workspace.</p>
                <ul className="line-list">
                  {policies.map(({ key, title, detail }) => (
                    <li key={key}>
                      <span><strong>{title}</strong><small>{detail}</small></span>
                      <Select
                        ariaLabel={`${title} policy`}
                        size="small"
                        align="right"
                        disabled={workspace.guest}
                        value={workspace.policies[key]}
                        options={policyOptions}
                        onChange={(next) => void updatePolicy(key, next as ConsentPolicyMode)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
              <section className="panel">
                <h2>Active Session Grants</h2>
                {grants.length ? (
                  <ul className="line-list">
                    {grants.map(({ session, grant }) => (
                      <li key={`${session.id}:${grant.id}`}>
                        <span><strong>{grant.title} → {grant.destination}</strong><small>{session.name} · Until session ends</small></span>
                        <Button
                          size="small"
                          onClick={() => {
                            perform({ type: "grant.revoke", sessionId: session.id, grantId: grant.id });
                            toast.success("Session grant revoked");
                          }}
                        >
                          Revoke
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No active session grants.</p>
                )}
                <Link className="button" href="/workspace/sessions">Open Session Audit</Link>
              </section>
            </div>
            <aside className="panel aside-note">
              <h2>Consent Audit</h2>
              <p>Every approved and denied transfer is logged with the session it belongs to.</p>
              <Link className="button" href="/workspace/sessions">View Sessions</Link>
            </aside>
          </>
        ) : activeSpace ? (
          <WorkspaceTab
            key={activeSpace.id}
            space={activeSpace}
            canDelete={activeSpace.role === "owner" && workspace.spaces.length > 1}
          />
        ) : null}
      </div>

      {credential !== null && <CredentialForm initial={credential} close={() => setCredential(null)} />}
    </>
  );
}

function WorkspaceTab({ space, canDelete }: { space: WorkspaceSummary; canDelete: boolean }) {
  const { command } = useWorkspace();
  const [name, setName] = useState(space.name);
  const [kind, setKind] = useState(space.kind);
  const [description, setDescription] = useState(space.description);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await command({
        type: "workspace.configure",
        mode: "edit",
        commandId: crypto.randomUUID(),
        name: name.trim(),
        kind,
        description: description.trim(),
      }, { quiet: true });
      toast.success("Workspace updated");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update workspace.");
    } finally {
      setSaving(false);
    }
  }

  async function removeWorkspace() {
    setSaving(true);
    setDeleteError("");
    try {
      await command({ type: "workspace.delete", workspaceId: space.id }, { quiet: true });
      toast.success(`Deleted ${space.name}`);
      setConfirmDelete(false);
    } catch (problem) {
      setDeleteError(problem instanceof Error ? problem.message : "Could not delete workspace.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="panel-stack">
        <section className="panel">
          <div className="agent-inline" style={{ marginBottom: 14 }}>
            <WorkspaceMark logoUrl={space.logoUrl} />
            <h2>{space.name}</h2>
          </div>
          <form className="stack-form" onSubmit={(event) => void save(event)}>
            <div className="form-columns">
              <Field label="Workspace name">
                <input required maxLength={80} value={name} disabled={space.role !== "owner"} onChange={(event) => setName(event.target.value)} />
              </Field>
              <Field label="Type">
                <Select
                  ariaLabel="Workspace type"
                  fullWidth
                  value={kind}
                  disabled={space.role !== "owner"}
                  options={[
                    { value: "personal", label: "Personal" },
                    { value: "organization", label: "Organization" },
                  ]}
                  onChange={(next) => setKind(next as WorkspaceSummary["kind"])}
                />
              </Field>
            </div>
            <Field label="Description">
              <textarea rows={3} maxLength={280} value={description} disabled={space.role !== "owner"} onChange={(event) => setDescription(event.target.value)} />
            </Field>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="dialog-actions split-actions">
              <Link className="button" href="/onboarding/manage">Logo &amp; Branding</Link>
              {space.role === "owner" && (
                <Button type="submit" kind="primary" disabled={saving || !name.trim()}>
                  {saving ? "Saving…" : "Save Workspace"}
                </Button>
              )}
            </div>
          </form>
        </section>

        {canDelete && (
          <section className="panel">
            <h2>Delete Workspace</h2>
            <p className="muted">Permanently delete this workspace, its sessions, endpoints, credentials, and deployments.</p>
            <Button kind="danger-quiet" onClick={() => { setDeleteError(""); setConfirmDelete(true); }}>
              <Trash2 size={14} /> Delete Workspace
            </Button>
          </section>
        )}
      </div>

      <aside className="panel aside-note">
        <h2><Building2 size={18} /> Workspaces</h2>
        <p>Create isolated workspaces for personal experiments, team evaluations, or organization environments.</p>
        <Link className="button" href="/onboarding/new"><Plus size={14} /> New Workspace</Link>
      </aside>

      {confirmDelete && (
        <ConfirmDialog
          title={`Delete ${space.name}?`}
          description="This permanently deletes the workspace and all sessions, endpoints, and deployments inside it."
          confirmLabel="Delete workspace"
          danger
          pending={saving}
          error={deleteError}
          onConfirm={() => void removeWorkspace()}
          onClose={() => { if (!saving) setConfirmDelete(false); }}
        />
      )}
    </>
  );
}

function IdentityForm({ initial }: { initial: Profile }) {
  const { command, workspace } = useWorkspace();
  const [profile, setProfile] = useState(initial);
  const [saved, setSaved] = useState(false);

  function change(field: keyof Profile, value: string) {
    setProfile({ ...profile, [field]: value });
    setSaved(false);
  }

  return (
    <section className="panel">
      <h2>User Identity</h2>
      <div className="avatar profile-avatar">
        {profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "G"}
      </div>
      <form
        className="stack-form"
        onSubmit={(event) => {
          event.preventDefault();
          void command({ type: "profile.save", profile }).then(() => { setSaved(true); toast.success("Identity saved"); }).catch(() => {});
        }}
      >
        <div className="form-columns">
          <Field label="Display name"><input value={profile.name} maxLength={80} onChange={(event) => change("name", event.target.value)} /></Field>
          <Field label="Organization"><input value={profile.organization} maxLength={100} onChange={(event) => change("organization", event.target.value)} /></Field>
          <Field label="Contact email"><input type="email" value={profile.email} onChange={(event) => change("email", event.target.value)} /></Field>
        </div>
        <div className="dialog-actions split-actions">
          <span role="status" className="success-text">{saved && "Changes saved."}</span>
          <Button type="submit" kind="primary" disabled={workspace.guest}>Save Changes</Button>
        </div>
      </form>
    </section>
  );
}

function CredentialForm({ initial, close }: { initial: string; close: () => void }) {
  const { command } = useWorkspace();
  const [endpoint, setEndpoint] = useState(initial);
  const [token, setToken] = useState("");
  const [header, setHeader] = useState("");
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      await command({ type: "credential.set", url: endpoint, token, header: header || undefined }, { quiet: true });
      toast.success("Credential saved");
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The credential could not be saved.");
    }
  }

  return (
    <Modal title={initial ? "Manage credential" : "Add credential"} onClose={close}>
      <form className="stack-form" onSubmit={(event) => void save(event)}>
        <Field label="Endpoint URL"><input type="url" value={endpoint} required readOnly={Boolean(initial)} onChange={(event) => setEndpoint(event.target.value)} /></Field>
        <Field label="Bearer token"><input type="password" value={token} required autoComplete="off" onChange={(event) => setToken(event.target.value)} /></Field>
        <Field label="API key header (optional)"><input value={header} placeholder="X-API-Key" onChange={(event) => setHeader(event.target.value)} /></Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions split-actions">
          {initial ? (
            <Button
              kind="danger-quiet"
              onClick={() => {
                setError("");
                void command({ type: "credential.set", url: initial }, { quiet: true })
                  .then(() => { toast.success("Credential removed"); close(); })
                  .catch((problem) => setError(problem instanceof Error ? problem.message : "The credential could not be removed."));
              }}
            >
              Remove
            </Button>
          ) : <span />}
          <Button type="submit" kind="primary">Save Credential</Button>
        </div>
      </form>
    </Modal>
  );
}
