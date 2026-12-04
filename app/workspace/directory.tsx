"use client";

import { ArrowUpRight, KeyRound, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button, ConfirmDialog, Field, FormatTag, IconButton, SearchInput, Select, TableSkeleton } from "../design-system/primitives";
import { type Agent, type Format } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, CopyButton, Empty, Modal } from "./ui";

const allShareableFormats: Format[] = ["text", "structured", "binary", "location", "generic"];

export function Directory() {
  const router = useRouter();
  const { workspace, session, addAgent, command, setConnectOpen, loading } = useWorkspace();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [transport, setTransport] = useState("");
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState<Agent | null>(null);
  const [credTarget, setCredTarget] = useState<Agent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [discovering, setDiscovering] = useState(false);

  const entries = workspace.directory;
  const filtered = entries.filter((agent) => (
    (!source || agent.source === source) && (!transport || agent.transport === transport) &&
    `${agent.name} ${agent.description} ${agent.url}`.toLowerCase().includes(query.trim().toLowerCase())
  ));
  const agent = filtered.find(({ id }) => id === selected) ?? filtered[0];
  const paused = workspace.deployments.some((deployment) => deployment.paused && deployment.url === agent?.url);
  const alreadyConnected = Boolean(agent && !session.ended && session.agents.some(({ id }) => id === agent.id));
  const description = agent?.description.trim() ?? "";

  function open(target: Agent) {
    if (!session.ended && session.agents.some(({ id }) => id === target.id)) {
      router.push("/workspace");
      return;
    }
    void addAgent(target.id).then(() => router.push("/workspace")).catch(() => {});
  }

  async function refreshCapabilities(target: Agent) {
    setDiscovering(true);
    try {
      await command({ type: "agent.discover", endpointId: target.id });
      toast.success(`Refreshed capabilities for ${target.name}`);
    } catch {
      /* error toasted */
    } finally {
      setDiscovering(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deletePending) return;
    setDeletePending(true);
    setDeleteError("");
    try {
      await command({ type: "agent.delete", endpointId: deleteTarget.id }, { quiet: true });
      toast.success(`Removed ${deleteTarget.name}`);
      if (selected === deleteTarget.id) setSelected("");
      setDeleteTarget(null);
    } catch (problem) {
      setDeleteError(problem instanceof Error ? problem.message : "Could not delete endpoint.");
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1>Agent Directory</h1>
        <Button onClick={() => setConnectOpen(true)}><Plus /> Add Endpoint</Button>
      </div>
      <div className="content-split">
        <div>
          <div className="filter-bar">
            <SearchInput label="Search agents" placeholder="Search agents" value={query} onChange={setQuery} className="grow" />
            <Select
              ariaLabel="Source"
              value={source}
              onChange={setSource}
              options={[
                { value: "", label: "All Sources" },
                { value: "Demo", label: "Demo" },
                { value: "Studio", label: "Studio" },
                { value: "External", label: "External" },
              ]}
            />
            <Select
              ariaLabel="Transport"
              value={transport}
              onChange={setTransport}
              options={[
                { value: "", label: "All Transports" },
                { value: "HTTPS", label: "HTTPS" },
                { value: "WebSocket", label: "WebSocket" },
                { value: "AMQP", label: "AMQP" },
              ]}
            />
          </div>
          {loading ? (
            <TableSkeleton rows={6} />
          ) : filtered.length ? (
            <div className="table-wrap directory-table">
              <table className="workspace-table">
                <thead><tr><th>Agent</th><th>Transport</th><th>Source</th><th><span className="sr-only">Details</span></th></tr></thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className={agent?.id === item.id ? "selected-row" : ""}>
                      <td>
                        <button className="table-item" type="button" onClick={() => setSelected(item.id)}>
                          <AgentIcon name={item.name} size={18} />
                          <span><strong>{item.name}</strong><small>{item.description}</small></span>
                        </button>
                      </td>
                      <td>{item.transport}</td>
                      <td>{item.source}</td>
                      <td>
                        <IconButton size="small" aria-label={`View ${item.name}`} onClick={() => setSelected(item.id)}>
                          <ArrowUpRight />
                        </IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No matching agents" detail="Clear your filters or enter an endpoint directly.">
              <Button onClick={() => { setQuery(""); setSource(""); setTransport(""); }}>Clear filters</Button>
            </Empty>
          )}
        </div>

        {agent && (
          <aside className="panel directory-profile">
            <h2 className="agent-inline"><AgentIcon name={agent.name} size={22} />{agent.name}</h2>
            {description && <p className="muted">{/[.!?]$/.test(description) ? description : `${description}.`}</p>}
            <div className="field-label">
              Endpoint
              <span className="value-block mono">{agent.url}</span>
              <CopyButton label="Copy URL" value={agent.url} />
            </div>
            <dl className="details-list">
              <div><dt>Transport</dt><dd>{agent.transport} · {agent.transport === "HTTPS" ? "ECMA-431" : agent.transport === "AMQP" ? "ECMA-433" : "ECMA-432"}</dd></div>
              <div><dt>Authentication</dt><dd>{workspace.credentialUrls.includes(agent.url) ? "Stored credential" : "Anonymous"}</dd></div>
              {agent.capabilitySource && <div><dt>Capabilities</dt><dd>{agent.capabilitySource}</dd></div>}
            </dl>
            <h3 className="detail-heading">Modalities</h3>
            <div className="tag-list">{agent.formats.map((format) => <FormatTag key={format} format={format} />)}</div>
            <Button kind="primary" wide disabled={paused} onClick={() => open(agent)}>
              {paused ? "Endpoint paused" : alreadyConnected ? "View in Workbench" : "Open in Workbench"}
            </Button>

            {!workspace.guest && (
              <div className="directory-profile-actions">
                <Button size="small" onClick={() => setEditing(agent)}><Pencil size={13} /> Edit</Button>
                {agent.source === "External" && (
                  <Button size="small" disabled={discovering} onClick={() => void refreshCapabilities(agent)}>
                    <RefreshCw size={13} className={discovering ? "node-spinner" : undefined} /> Refresh
                  </Button>
                )}
                <Button size="small" onClick={() => setCredTarget(agent)}>
                  <KeyRound size={13} /> {workspace.credentialUrls.includes(agent.url) ? "Credential" : "Add Token"}
                </Button>
                {agent.source !== "Studio" && (
                  <Button
                    size="small"
                    kind="danger-quiet"
                    onClick={() => { setDeleteError(""); setDeleteTarget(agent); }}
                  >
                    <Trash2 size={13} /> Delete
                  </Button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {editing && <EditEndpointModal agent={editing} onClose={() => setEditing(null)} />}
      {credTarget && (
        <DirectoryCredentialModal
          agent={credTarget}
          hasExisting={workspace.credentialUrls.includes(credTarget.url)}
          onClose={() => setCredTarget(null)}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.name}?`}
          description="This permanently removes the endpoint from your workspace directory and disconnects it from sessions."
          confirmLabel="Delete endpoint"
          danger
          pending={deletePending}
          error={deleteError}
          onConfirm={() => void confirmDelete()}
          onClose={() => { if (!deletePending) setDeleteTarget(null); }}
        />
      )}
    </>
  );
}

function EditEndpointModal({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const { command } = useWorkspace();
  const [name, setName] = useState(agent.name);
  const [description, setDescription] = useState(agent.description);
  const [formats, setFormats] = useState<Format[]>(agent.formats.filter((f) => f !== "token"));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await command({
        type: "agent.update",
        endpointId: agent.id,
        name: name.trim(),
        description: description.trim(),
        ...(agent.source === "External" && formats.length ? { formats } : {}),
      }, { quiet: true });
      toast.success("Endpoint updated");
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save endpoint.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Edit ${agent.name}`} onClose={onClose}>
      <form className="stack-form" onSubmit={(event) => void save(event)}>
        <Field label="Display name">
          <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Description">
          <textarea rows={3} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        {agent.source === "External" && (
          <fieldset className="format-field">
            <legend>Declared Formats</legend>
            <div className="tag-list">
              {allShareableFormats.map((format) => (
                <label key={format}>
                  <input
                    type="checkbox"
                    checked={formats.includes(format)}
                    onChange={() => setFormats((prev) => prev.includes(format) ? prev.filter((item) => item !== format) : [...prev, format])}
                  />
                  <span>{format}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" disabled={saving || !name.trim() || (agent.source === "External" && !formats.length)}>
            {saving ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DirectoryCredentialModal({ agent, hasExisting, onClose }: { agent: Agent; hasExisting: boolean; onClose: () => void }) {
  const { command } = useWorkspace();
  const [token, setToken] = useState("");
  const [header, setHeader] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await command({ type: "credential.set", url: agent.url, token: token.trim(), header: header.trim() || undefined }, { quiet: true });
      toast.success("Credential saved");
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save credential.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    setError("");
    try {
      await command({ type: "credential.set", url: agent.url }, { quiet: true });
      toast.success("Credential removed");
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not remove credential.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={hasExisting ? `Manage credential · ${agent.name}` : `Add credential · ${agent.name}`} onClose={onClose}>
      <form className="stack-form" onSubmit={(event) => void save(event)}>
        <Field label="Endpoint URL"><input readOnly value={agent.url} /></Field>
        <Field label="Bearer token or API key"><input type="password" required autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} /></Field>
        <Field label="API key header (optional)"><input value={header} placeholder="X-API-Key" onChange={(event) => setHeader(event.target.value)} /></Field>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions split-actions">
          {hasExisting ? <Button kind="danger-quiet" disabled={saving} onClick={() => void remove()}>Remove</Button> : <span />}
          <Button type="submit" kind="primary" disabled={saving}>Save Credential</Button>
        </div>
      </form>
    </Modal>
  );
}
