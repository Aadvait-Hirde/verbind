"use client";

import { Download, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, SearchInput, Select, StatusBadge, TableSkeleton } from "../design-system/primitives";
import { useOlderRecords } from "./history";
import { downloadFile, formatTime, type Packet } from "./model";
import { useWorkspace } from "./state";
import { Code, CopyButton, Empty, Modal } from "./ui";

export function WireInspector() {
  const router = useRouter();
  const { session, capturePaused, toggleCapture, loading } = useWorkspace();
  const runId = useSearchParams().get("run");
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("");
  const [transport, setTransport] = useState("");
  const [selected, setSelected] = useState<Packet | null>(null);

  const last = session.packets.at(-1);
  const base = runId ? session.packets.filter(({ runId: id }) => id === runId) : session.packets;
  const cached = useOlderRecords(
    session.id,
    "packets",
    base,
    runId && session.packets.length >= 150 ? "*" : last && session.packets.length >= 150 ? `${last.time}|${last.id}` : undefined,
    runId,
  );

  const packets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cached.entries.filter((packet) => {
      if (runId && packet.runId !== runId) return false;
      if (direction && packet.direction !== direction) return false;
      if (transport && packet.transport !== transport) return false;
      if (!q) return true;
      const envelopeText = packet.envelope ? JSON.stringify(packet.envelope) : "";
      return `${packet.route} ${packet.transport} ${envelopeText}`.toLowerCase().includes(q);
    });
  }, [cached.entries, runId, direction, transport, query]);

  const stats = useMemo(() => {
    const valid = packets.filter((p) => p.valid).length;
    const warnings = packets.length - valid;
    const latencies = packets.map((p) => p.elapsed).filter((ms): ms is number => typeof ms === "number");
    const avgLatency = latencies.length ? Math.round(latencies.reduce((sum, ms) => sum + ms, 0) / latencies.length) : null;
    return { valid, warnings, avgLatency };
  }, [packets]);

  return (
    <>
      <div className="page-heading">
        <h1>Wire Inspector</h1>
        <Button
          className="wire-export"
          aria-label="Export Trace"
          disabled={!packets.length}
          onClick={() => downloadFile(JSON.stringify(packets, null, 2), "verbind-trace.json")}
        >
          <Download /> <span>Export Trace</span>
        </Button>
      </div>

      {runId && (
        <div className="wire-filter-banner" role="status">
          <span>Filtered to run <code className="mono">{runId.slice(0, 8)}</code> ({packets.length} {packets.length === 1 ? "packet" : "packets"})</span>
          <Button size="small" onClick={() => router.push("/workspace/wire")}>
            <X size={13} /> Show All Packets
          </Button>
        </div>
      )}

      <div className="filter-bar wire-filters">
        <Select
          ariaLabel="Direction"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "", label: "All Directions" },
            { value: "REQ", label: "Request" },
            { value: "RES", label: "Response" },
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
        <SearchInput label="Filter by agent, transport, or payload" placeholder="Filter by route, transport, or JSON payload" value={query} onChange={setQuery} className="grow" />
        <button
          type="button"
          className={`capture-toggle${capturePaused ? " capture-paused" : ""}`}
          aria-pressed={!capturePaused}
          aria-label={capturePaused ? "Resume capture" : "Pause Capture"}
          title={capturePaused ? "Capture paused — click to resume" : "Live capture — click to pause"}
          onClick={toggleCapture}
        >
          <span className="capture-record" aria-hidden="true" />
        </button>
        <span className="sr-only" role="status">{capturePaused ? "Capture paused" : "Live capture"}</span>
      </div>

      {packets.length > 0 && (
        <div className="wire-stats-strip">
          <span><strong>{packets.length}</strong> {packets.length === 1 ? "packet" : "packets"}</span>
          <span><strong>{stats.valid}</strong> valid</span>
          {stats.warnings > 0 && <span><strong>{stats.warnings}</strong> schema {stats.warnings === 1 ? "warning" : "warnings"}</span>}
          {stats.avgLatency !== null && <span>Avg latency <strong className="mono">{stats.avgLatency} ms</strong></span>}
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} />
      ) : packets.length ? (
        <div className="table-wrap wire-table">
          <table className="workspace-table">
            <thead><tr><th>Time</th><th>Dir</th><th>Route</th><th>Transport</th><th>Latency</th><th>Size</th><th>Schema</th></tr></thead>
            <tbody>
              {packets.map((packet) => (
                <tr key={packet.id}>
                  <td className="mono">{formatTime(packet.time)}</td>
                  <td className="mono">{packet.direction}</td>
                  <td>
                    <button className="table-item wire-route" onClick={() => setSelected(packet)}>
                      {packet.route}
                      <span className="mono wire-mobile-meta">
                        {formatTime(packet.time)} · {packet.direction} · {packet.transport === "WebSocket" ? "WS" : packet.transport}
                      </span>
                    </button>
                  </td>
                  <td>{packet.transport === "WebSocket" ? "WS" : packet.transport}</td>
                  <td className="mono">{packet.elapsed === undefined ? "—" : `${packet.elapsed} ms`}</td>
                  <td className="mono">{((packet.size ?? new TextEncoder().encode(JSON.stringify(packet.envelope)).length) / 1024).toFixed(1)} KB</td>
                  <td><StatusBadge>{packet.valid ? "Valid" : "Schema warning"}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title={session.packets.length ? "No matching packets" : "No packets captured"}
          detail={session.packets.length ? "Change the filters to see more packets." : "Connect an agent and send a request to start capturing."}
        />
      )}

      {cached.next && (
        <div className="dialog-actions">
          <Button onClick={() => void cached.load()} disabled={cached.pending}>
            {cached.pending ? "Loading…" : "Load older packets"}
          </Button>
        </div>
      )}
      {cached.error && <p className="form-error" role="alert">{cached.error}</p>}
      {selected && <PacketDetails key={selected.id} packet={selected} close={() => setSelected(null)} />}
    </>
  );
}

function PacketDetails({ packet, close }: { packet: Packet; close: () => void }) {
  const [tab, setTab] = useState("Envelope");
  return (
    <Modal title="Packet Details" description={`${formatTime(packet.time)}  /  ${packet.direction}  /  ${packet.transport}`} onClose={close} className="side-dialog">
      <div className="row-between"><p>{packet.route}</p><StatusBadge>{packet.valid ? "Valid" : "Schema warning"}</StatusBadge></div>
      <div className="tabs inline-tabs">
        {["Envelope", "Headers", "Validation"].map((item) => (
          <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>
        ))}
      </div>
      {tab === "Envelope" && (
        <>
          {packet.truncated && <p className="muted">Large envelope. Showing the beginning of the capture.</p>}
          <Code value={packet.envelope ?? { retention: "The captured envelope has expired." }} />
          <CopyButton
            label={packet.truncated ? "Copy preview" : "Copy JSON"}
            value={packet.truncated ? String(packet.envelope) : JSON.stringify(packet.envelope, null, 2)}
          />
        </>
      )}
      {tab === "Headers" && (packet.headers ? <Code value={packet.headers} /> : <p className="muted">No response headers recorded for this packet.</p>)}
      {tab === "Validation" && (
        <p className="value-block">
          {packet.valid ? "The required NLIP envelope fields passed validation." : "Check the Format, Subformat, Content, and any Submessages in the raw envelope."}
        </p>
      )}
    </Modal>
  );
}
