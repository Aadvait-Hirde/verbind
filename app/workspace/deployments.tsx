"use client";

import { ArrowLeft, ArrowRight, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type Deployment } from "./model";
import { useWorkspace } from "./state";
import { Studio } from "./studio";
import { Code, CopyButton, Empty, Status } from "./ui";

export function Deployments() {
  const { workspace, command, addAgent } = useWorkspace();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [token, setToken] = useState("");
  const [notice, setNotice] = useState("");
  const deployment = workspace.deployments.find(({ id }) => id === selected);
  const entries = workspace.deployments.filter((item) => (!status || state(item) === status) && `${item.name} ${item.kind}`.toLowerCase().includes(query.toLowerCase()));
  const agent = workspace.directory.find(({ url }) => url === deployment?.url);

  if (deployment && editing) return <><button className="button button-quiet" onClick={() => setEditing(false)}><ArrowLeft /> Back to deployment</button><Studio initial={deployment} /></>;
  if (deployment) return <>
    <button className="button button-quiet" onClick={() => { setSelected(""); setToken(""); setNotice(""); }}><ArrowLeft /> Deployments</button>
    <div className="page-heading"><div className="agent-inline"><h1>{deployment.name}</h1><Status>{state(deployment)}</Status></div>
      {agent && <button className="button button-primary" disabled={deployment.paused} onClick={() => void addAgent(agent.id).then(() => router.push("/workspace")).catch(() => {})}>Open in Workbench <ArrowRight /></button>}
    </div>
    <div className="content-split">
      <div className="panel-stack">
        <section className="panel"><h2>Published Endpoint</h2>
          {deployment.url ? <><p className="value-block mono">{deployment.url}</p><CopyButton value={deployment.url} label="Copy URL" /></> : <p className="muted">Run a live test in Studio to publish this draft.</p>}
          {token && <div className="info-block"><strong>Endpoint token · shown once</strong><Code value={token} /><CopyButton value={token} label="Copy token" /></div>}
          {notice && <p role="status">{notice}</p>}
        </section>
        <section className="panel"><h2>Configuration</h2><dl className="details-list">
          <div><dt>Deployment type</dt><dd>{deployment.kind}</dd></div><div><dt>Draft revision</dt><dd>{deployment.revision}</dd></div>
          {deployment.provider && <div><dt>Model</dt><dd>{deployment.provider}</dd></div>}
          {deployment.target && <div><dt>Target Webhook</dt><dd>{deployment.target}</dd></div>}
          <div><dt>Formats</dt><dd>{deployment.formats.join(" · ")}</dd></div>
        </dl></section>
        {Boolean(deployment.releases?.length) && <section className="panel"><h2>Revision History</h2><ul className="line-list">
          {deployment.releases?.map((release) => <li key={release.number}><span>Release {release.number} · Revision {release.revision}</span>
            {deployment.release === release.number ? <Status>Active</Status> : <button className="button button-small" onClick={() => void command({ type: "studio.rollback", id: deployment.id, release: release.number }).catch(() => {})}>Roll back</button>}</li>)}
        </ul></section>}
      </div>
      <aside className="panel aside-note"><h2>Endpoint Controls</h2>
        <div className="panel-stack">
          <button className="button" onClick={() => setEditing(true)}>Edit Configuration</button>
          {deployment.release && <>
            <button className="button button-primary" onClick={() => void command({ type: "studio.pause", id: deployment.id, paused: !deployment.paused }).catch(() => {})}>{deployment.paused ? "Resume Endpoint" : "Pause Endpoint"}</button>
            <button className="button" onClick={() => void command({ type: "studio.token", id: deployment.id }).then(({ token }) => { setToken(token ?? ""); setNotice("Previous tokens revoked."); }).catch(() => {})}>Rotate Endpoint Token</button>
            <button className="button" onClick={() => void command({ type: "studio.token", id: deployment.id, revokeOnly: true }).then(() => { setToken(""); setNotice("Endpoint tokens revoked."); }).catch(() => {})}>Revoke Endpoint Token</button>
          </>}
        </div>
      </aside>
    </div>
  </>;
  return <>
    <div className="page-heading"><h1>Deployments</h1><Link className="button" href="/workspace/studio"><Plus /> New Endpoint</Link></div>
    <div className="filter-bar"><label className="field-icon grow"><Search size={16} /><input aria-label="Search endpoints" placeholder="Search endpoints" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <select aria-label="Deployment status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Status: All</option><option>Draft</option><option>Live</option><option>Paused</option></select>
    </div>
    {entries.length ? <div className="table-wrap"><table className="workspace-table"><thead><tr><th>Endpoint</th><th>Type</th><th>Status</th><th>Last updated</th></tr></thead><tbody>
      {entries.map((item) => <tr key={item.id}><td><button className="table-item" onClick={() => setSelected(item.id)}><span><strong>{item.name}</strong><small className="mono">{item.url ?? "Unpublished"}</small></span></button></td><td>{item.kind}</td><td><Status>{state(item)}</Status></td><td>{new Date(item.updated).toLocaleDateString()}</td></tr>)}
    </tbody></table></div> : <Empty title="No matching endpoints" detail="Create a Hosted Agent or REST Gateway in Endpoint Studio." />}
  </>;
}

const state = (deployment: Deployment) => !deployment.release ? "Draft" : deployment.paused ? "Paused" : "Live";
