"use client";

import { ArrowUpRight, Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type Agent } from "./model";
import { useWorkspace } from "./state";
import { AgentIcon, CopyButton, Empty } from "./ui";

export function Directory() {
  const router = useRouter();
  const { workspace, session, addAgent, setConnectOpen } = useWorkspace();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [transport, setTransport] = useState("");
  const [selected, setSelected] = useState("");
  const entries = workspace.directory;
  const filtered = entries.filter((agent) => (
    (!source || agent.source === source) && (!transport || agent.transport === transport) &&
    `${agent.name} ${agent.description} ${agent.url}`.toLowerCase().includes(query.trim().toLowerCase())
  ));
  const agent = filtered.find(({ id }) => id === selected) ?? filtered[0];
  const paused = workspace.deployments.some((deployment) => deployment.paused && deployment.url === agent?.url);
  const description = agent?.description.trim() ?? "";

  function open(agent: Agent) {
    void addAgent(agent.id).then(() => router.push("/workspace")).catch(() => {});
  }

  return <>
    <div className="page-heading"><h1>Agent Directory</h1><button className="button" onClick={() => setConnectOpen(true)}><Plus /> Add Endpoint</button></div>
    <div className="content-split">
      <div>
        <div className="filter-bar">
          <label className="field-icon grow"><Search size={16} /><input aria-label="Search agents" placeholder="Search agents" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          <select aria-label="Source" value={source} onChange={(event) => setSource(event.target.value)}><option value="">Source</option><option>Demo</option><option>Studio</option><option>External</option></select>
          <select aria-label="Transport" value={transport} onChange={(event) => setTransport(event.target.value)}><option value="">Transport</option><option>HTTPS</option><option>WebSocket</option><option>AMQP</option></select>
        </div>
        {filtered.length ? (
          <div className="table-wrap directory-table"><table className="workspace-table">
            <thead><tr><th>Agent</th><th>Transport</th><th>Source</th><th><span className="sr-only">Details</span></th></tr></thead>
            <tbody>{filtered.map((item) => (
              <tr key={item.id} className={agent?.id === item.id ? "selected-row" : ""}>
                <td><button className="table-item" type="button" onClick={() => setSelected(item.id)}><AgentIcon /><span><strong>{item.name}</strong><small>{item.description}</small></span></button></td>
                <td>{item.transport}</td><td>{item.source}</td><td><button className="icon-button" aria-label={`View ${item.name}`} onClick={() => setSelected(item.id)}><ArrowUpRight /></button></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty title="No matching agents" detail="Clear your filters or enter an endpoint directly."><button className="button" onClick={() => { setQuery(""); setSource(""); setTransport(""); }}>Clear filters</button></Empty>}
      </div>
      {agent && (
        <aside className="panel directory-profile">
          <h2 className="agent-inline"><AgentIcon size={25} />{agent.name}</h2>
          {description && <p className="muted">{/[.!?]$/.test(description) ? description : `${description}.`}</p>}
          <div className="field-label">Endpoint<span className="value-block mono">{agent.url}</span><CopyButton label="Copy URL" value={agent.url} /></div>
          <dl className="details-list"><div><dt>Transport</dt><dd>{agent.transport} · {agent.transport === "HTTPS" ? "ECMA-431" : agent.transport === "AMQP" ? "ECMA-433" : "ECMA-432"}</dd></div><div><dt>Authentication</dt><dd>{workspace.credentialUrls.includes(agent.url) ? "Stored credential" : "Anonymous"}</dd></div></dl>
          <h3 className="detail-heading">Modalities</h3><div className="tag-list">{agent.formats.map((format) => <span key={format}>{format}</span>)}</div>
          <button className="button button-primary button-wide" disabled={paused} onClick={() => open(agent)}>{paused ? "Endpoint paused" : !session.ended && session.agents.some(({ id }) => id === agent.id) ? "View in Workbench" : "Open in Workbench"}</button>
        </aside>
      )}
    </div>
  </>;
}
