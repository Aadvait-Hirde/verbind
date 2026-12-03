"use client";

import { Download, Pause, Play, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { downloadFile, formatTime, type Packet } from "./model";
import { useOlderRecords } from "./history";
import { useWorkspace } from "./state";
import { Code, CopyButton, Empty, Modal, Status } from "./ui";
import { WorkbenchTabs } from "./workbench";

export function WireInspector() {
  const { session, capturePaused, toggleCapture } = useWorkspace();
  const runId = useSearchParams().get("run");
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("");
  const [transport, setTransport] = useState("");
  const [selected, setSelected] = useState<Packet | null>(null);
  const last = session.packets.at(-1);
  const base = runId ? session.packets.filter(({ runId: id }) => id === runId) : session.packets;
  const cached = useOlderRecords(session.id, "packets", base, runId && session.packets.length >= 150 ? "*" : last && session.packets.length >= 150 ? `${last.time}|${last.id}` : undefined, runId);
  const packets = cached.entries.filter((packet) => (!runId || packet.runId === runId) && (!direction || packet.direction === direction) && (!transport || packet.transport === transport) && `${packet.route} ${packet.transport}`.toLowerCase().includes(query.trim().toLowerCase()));

  return <>
    <div className="page-heading"><h1>{session.name}</h1><button className="button wire-export" aria-label="Export Trace" disabled={!packets.length} onClick={() => downloadFile(JSON.stringify(packets, null, 2), "verbind-trace.json")}><Download /> <span>Export Trace</span></button></div>
    <WorkbenchTabs current="wire" />
    <div className="filter-bar wire-filters">
      <select aria-label="Direction" value={direction} onChange={(event) => setDirection(event.target.value)}><option value="">Direction</option><option value="REQ">Request</option><option value="RES">Response</option></select>
      <select aria-label="Transport" value={transport} onChange={(event) => setTransport(event.target.value)}><option value="">Transport</option><option>HTTPS</option><option>WebSocket</option><option>AMQP</option></select>
      <label className="field-icon grow"><Search size={16} /><input aria-label="Filter by agent or transport" placeholder="Filter by agent or transport" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <button className="button button-small" aria-pressed={capturePaused} onClick={toggleCapture}>{capturePaused ? <Play /> : <Pause />}{capturePaused ? "Resume capture" : "Pause Capture"}</button>
      <span className="capture-indicator" role="status"><span className={capturePaused ? "connection-dot ready-dot" : "connection-dot"} />{capturePaused ? "Capture paused" : "Live capture"}</span>
    </div>
    {packets.length ? (
      <div className="table-wrap wire-table"><table className="workspace-table">
        <thead><tr><th>Time</th><th>Dir</th><th>Route</th><th>Transport</th><th>Latency</th><th>Size</th><th>Schema</th></tr></thead>
        <tbody>{packets.map((packet) => <tr key={packet.id}>
          <td className="mono">{formatTime(packet.time)}</td><td className="mono">{packet.direction}</td>
          <td><button className="table-item wire-route" onClick={() => setSelected(packet)}>{packet.route}<span className="mono wire-mobile-meta">{formatTime(packet.time)} · {packet.direction} · {packet.transport === "WebSocket" ? "WS" : packet.transport}</span></button></td>
          <td>{packet.transport === "WebSocket" ? "WS" : packet.transport}</td>
          <td className="mono">{packet.elapsed === undefined ? "—" : `${packet.elapsed} ms`}</td>
          <td className="mono">{((packet.size ?? new TextEncoder().encode(JSON.stringify(packet.envelope)).length) / 1024).toFixed(1)} KB</td>
          <td><Status>{packet.valid ? "Valid" : "Schema warning"}</Status></td>
        </tr>)}</tbody>
      </table></div>
    ) : <Empty title={session.packets.length ? "No matching packets" : "No packets captured"} detail={session.packets.length ? "Change the filters to see more packets." : "Connect an agent and send a request to start capturing."} />}
    {cached.next && <div className="dialog-actions"><button className="button" onClick={() => void cached.load()} disabled={cached.pending}>{cached.pending ? "Loading…" : "Load older packets"}</button></div>}
    {cached.error && <p className="form-error" role="alert">{cached.error}</p>}
    {selected && <PacketDetails key={selected.id} packet={selected} close={() => setSelected(null)} />}
  </>;
}

function PacketDetails({ packet, close }: { packet: Packet; close: () => void }) {
  const [tab, setTab] = useState("Envelope");
  return (
    <Modal title="Packet Details" description={`${formatTime(packet.time)}  /  ${packet.direction}  /  ${packet.transport}`} onClose={close} className="side-dialog">
      <div className="row-between"><p>{packet.route}</p><Status>{packet.valid ? "Valid" : "Schema warning"}</Status></div>
      <div className="tabs inline-tabs">{["Envelope", "Headers", "Validation"].map((item) => <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}</div>
      {tab === "Envelope" && <>{packet.truncated && <p className="muted">Large envelope. Showing the beginning of the capture.</p>}<Code value={packet.envelope ?? { retention: "The captured envelope has expired." }} /><CopyButton label={packet.truncated ? "Copy preview" : "Copy JSON"} value={packet.truncated ? String(packet.envelope) : JSON.stringify(packet.envelope, null, 2)} /></>}
      {tab === "Headers" && (packet.headers ? <Code value={packet.headers} /> : <p className="muted">No response headers recorded for this packet.</p>)}
      {tab === "Validation" && <p className="value-block">{packet.valid ? "The required NLIP envelope fields passed validation." : "Check the Format, Subformat, Content, and any Submessages in the raw envelope."}</p>}
    </Modal>
  );
}
