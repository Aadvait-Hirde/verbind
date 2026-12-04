"use client";

import { ArrowLeft, ArrowRight, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, ConfirmDialog, SearchInput, Select, StatusBadge, TableSkeleton } from "../design-system/primitives";
import { type Deployment } from "./model";
import { useWorkspace } from "./state";
import { Studio } from "./studio";
import { Code, CopyButton, Empty } from "./ui";

export function Deployments() {
  const { workspace, command, addAgent, loading } = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const deployment = workspace.deployments.find(({ id }) => id === selected);
  const entries = workspace.deployments.filter((item) => (!status || state(item) === status) && `${item.name} ${item.kind}`.toLowerCase().includes(query.toLowerCase()));
  const agent = workspace.directory.find(({ url }) => url === deployment?.url);

  async function deleteDeployment() {
    if (!deployment || deletePending) return;
    setDeletePending(true);
    setDeleteError("");
    try {
      await command({ type: "studio.delete", id: deployment.id }, { quiet: true });
      toast.success(`Deleted ${deployment.name}`);
      setConfirmDelete(false);
      setSelected("");
      setToken("");
      setNotice("");
    } catch (problem) {
      setDeleteError(problem instanceof Error ? problem.message : "Could not delete deployment.");
    } finally {
      setDeletePending(false);
    }
  }

  if (deployment && editing) {
    return (
      <>
        <Button kind="quiet" onClick={() => setEditing(false)}><ArrowLeft /> Back to deployment</Button>
        <Studio
          initial={deployment}
          onSaved={() => toast.success("Configuration saved")}
          onDeleted={() => { setEditing(false); setSelected(""); }}
        />
      </>
    );
  }

  if (deployment) {
    const curlSnippet = deployment.url
      ? `curl -X POST "${deployment.url}" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${token || "<YOUR_ENDPOINT_TOKEN>"}" \\\n  -d '{"Format":"text","Subformat":"English","Content":"Hello from Verbind"}'`
      : "";

    return (
      <>
        <Button kind="quiet" onClick={() => { setSelected(""); setToken(""); setNotice(""); }}>
          <ArrowLeft /> Deployments
        </Button>
        <div className="page-heading">
          <div className="agent-inline">
            <h1>{deployment.name}</h1>
            <StatusBadge>{state(deployment)}</StatusBadge>
          </div>
          {agent && (
            <Button
              kind="primary"
              disabled={deployment.paused}
              onClick={() => void addAgent(agent.id).then(() => router.push("/workspace")).catch(() => {})}
            >
              Open in Workbench <ArrowRight />
            </Button>
          )}
        </div>

        <div className="content-split">
          <div className="panel-stack">
            <section className="panel">
              <h2>Published Endpoint</h2>
              {deployment.url ? (
                <>
                  <p className="value-block mono">{deployment.url}</p>
                  <div className="card-actions">
                    <CopyButton value={deployment.url} label="Copy URL" />
                    <CopyButton value={curlSnippet} label="Copy cURL" />
                  </div>
                </>
              ) : (
                <p className="muted">Run a live test in Studio to publish this draft.</p>
              )}
              {token && (
                <div className="info-block">
                  <strong>Endpoint token · shown once</strong>
                  <Code value={token} />
                  <CopyButton value={token} label="Copy token" />
                </div>
              )}
              {notice && <p role="status" className="success-text">{notice}</p>}
            </section>

            <section className="panel">
              <h2>Configuration</h2>
              <dl className="details-list">
                <div><dt>Deployment type</dt><dd>{deployment.kind}</dd></div>
                <div><dt>Draft revision</dt><dd>{deployment.revision}</dd></div>
                {deployment.provider && <div><dt>Model</dt><dd>{deployment.provider}</dd></div>}
                {deployment.target && <div><dt>Target Webhook</dt><dd>{deployment.target}</dd></div>}
                <div><dt>Formats</dt><dd>{deployment.formats.join(" · ")}</dd></div>
              </dl>
            </section>

            {Boolean(deployment.releases?.length) && (
              <section className="panel">
                <h2>Revision History</h2>
                <ul className="line-list">
                  {deployment.releases?.map((release) => (
                    <li key={release.number}>
                      <span>Release {release.number} · Revision {release.revision}</span>
                      {deployment.release === release.number ? (
                        <StatusBadge>Active</StatusBadge>
                      ) : (
                        <Button
                          size="small"
                          onClick={() => void command({ type: "studio.rollback", id: deployment.id, release: release.number }).then(() => toast.success(`Rolled back to release ${release.number}`)).catch(() => {})}
                        >
                          Roll back
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="panel aside-note">
            <h2>Endpoint Controls</h2>
            <div className="panel-stack">
              <Button onClick={() => setEditing(true)}>Edit Configuration</Button>
              {deployment.release && (
                <>
                  <Button
                    kind="primary"
                    onClick={() => void command({ type: "studio.pause", id: deployment.id, paused: !deployment.paused }).then(() => toast.success(deployment.paused ? "Endpoint resumed" : "Endpoint paused")).catch(() => {})}
                  >
                    {deployment.paused ? "Resume Endpoint" : "Pause Endpoint"}
                  </Button>
                  <Button
                    onClick={() => void command({ type: "studio.token", id: deployment.id }).then(({ token: fresh }) => { setToken(fresh ?? ""); setNotice("Previous tokens revoked."); toast.success("Endpoint token rotated"); }).catch(() => {})}
                  >
                    Rotate Endpoint Token
                  </Button>
                  <Button
                    onClick={() => void command({ type: "studio.token", id: deployment.id, revokeOnly: true }).then(() => { setToken(""); setNotice("Endpoint tokens revoked."); toast.success("Endpoint tokens revoked"); }).catch(() => {})}
                  >
                    Revoke Endpoint Token
                  </Button>
                </>
              )}
              {!workspace.guest && (
                <Button kind="danger-quiet" onClick={() => { setDeleteError(""); setConfirmDelete(true); }}>
                  <Trash2 size={14} /> Delete Deployment
                </Button>
              )}
            </div>
          </aside>
        </div>

        {confirmDelete && (
          <ConfirmDialog
            title={`Delete ${deployment.name}?`}
            description="This permanently removes the deployment, its published NLIP endpoint, tokens, and revision history."
            confirmLabel="Delete deployment"
            danger
            pending={deletePending}
            error={deleteError}
            onConfirm={() => void deleteDeployment()}
            onClose={() => { if (!deletePending) setConfirmDelete(false); }}
          />
        )}
      </>
    );
  }

  return (
    <>
      <div className="page-heading">
        <h1>Deployments</h1>
        <Link className="button" href="/workspace/studio"><Plus /> New Endpoint</Link>
      </div>
      <div className="filter-bar">
        <SearchInput label="Search endpoints" placeholder="Search endpoints" value={query} onChange={setQuery} className="grow" />
        <Select
          ariaLabel="Deployment status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "All Statuses" },
            { value: "Draft", label: "Draft" },
            { value: "Live", label: "Live" },
            { value: "Paused", label: "Paused" },
          ]}
        />
      </div>
      {loading ? (
        <TableSkeleton rows={4} />
      ) : entries.length ? (
        <div className="table-wrap">
          <table className="workspace-table">
            <thead><tr><th>Endpoint</th><th>Type</th><th>Status</th><th>Last updated</th></tr></thead>
            <tbody>
              {entries.map((item) => (
                <tr key={item.id}>
                  <td>
                    <button className="table-item" onClick={() => setSelected(item.id)}>
                      <span><strong>{item.name}</strong><small className="mono">{item.url ?? "Unpublished"}</small></span>
                    </button>
                  </td>
                  <td>{item.kind}</td>
                  <td><StatusBadge>{state(item)}</StatusBadge></td>
                  <td>{new Date(item.updated).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No matching endpoints" detail="Create a Hosted Agent or REST Gateway in Endpoint Studio." />
      )}
    </>
  );
}

const state = (deployment: Deployment) => (!deployment.release ? "Draft" : deployment.paused ? "Paused" : "Live");
