"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ExternalLink, FileText, KeyRound, Loader2, RefreshCw, Send, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FileDrop } from "../../design-system/file-drop";
import { Button, Field, FormatTag, IconButton, Select, StatusBadge } from "../../design-system/primitives";
import { waitForRun } from "../api";
import { fileMessage, RenderPart } from "../artifacts";
import { formatTime, plainText, type Agent, type Envelope, type Format, type Result } from "../model";
import { useWorkspace } from "../state";
import { AgentIcon, Code, CopyButton, toTitleCase } from "../ui";

export type InspectorTab = "run" | "results" | "config" | "packets";

function draftKey(sessionId: string, agentId: string) {
  return `verbind-composer:${sessionId}:${agentId}`;
}

function readDraft(sessionId: string, agentId: string): { format?: Format; body?: string } {
  try {
    const raw = window.sessionStorage.getItem(draftKey(sessionId, agentId));
    return raw ? (JSON.parse(raw) as { format?: Format; body?: string }) : {};
  } catch {
    return {};
  }
}

export function NodeInspectorDrawer({
  agent,
  initialTab = "run",
  onClose,
  onRoute,
  onDisconnect,
}: {
  agent: Agent;
  initialTab?: InspectorTab;
  onClose: () => void;
  onRoute: (result: Result, position: number) => void;
  onDisconnect: (agent: Agent) => void;
}) {
  const { session, workspace, command } = useWorkspace();
  const [tab, setTab] = useState<InspectorTab>(initialTab);
  const agentResults = session.results.filter((r) => r.endpointId === agent.id);
  const agentRunIds = new Set(session.runs.filter((r) => r.endpointId === agent.id).map((r) => r.id));
  const agentPackets = session.packets.filter((p) => p.runId && agentRunIds.has(p.runId));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.aside
      className="node-drawer"
      aria-label={`${agent.name} inspector`}
      initial={{ x: 28, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="node-drawer-header">
        <div className="agent-inline grow">
          <AgentIcon name={agent.name} size={20} />
          <div className="node-drawer-title">
            <h2>{agent.name}</h2>
          </div>
        </div>
        <IconButton size="small" onClick={onClose} aria-label="Close inspector"><X /></IconButton>
      </header>

      <div className="tabs inline-tabs node-drawer-tabs" role="tablist">
        {(["run", "results", "config", "packets"] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            onClick={() => setTab(item)}
          >
            {item === "run" ? "Run"
              : item === "results" ? `Results${agentResults.length ? ` (${agentResults.length})` : ""}`
                : item === "config" ? "Config"
                  : `Packets${agentPackets.length ? ` (${agentPackets.length})` : ""}`}
          </button>
        ))}
      </div>

      <div className="node-drawer-body">
        <AnimatePresence mode="wait" initial={false}>
          {tab === "run" && (
            <motion.div
              key="run"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <RunComposer
                key={`${session.id}:${agent.id}`}
                agent={agent}
                onResult={() => setTab("results")}
              />
            </motion.div>
          )}
          {tab === "results" && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <ResultsPane results={agentResults} onRoute={onRoute} onRun={() => setTab("run")} />
            </motion.div>
          )}
          {tab === "config" && (
            <motion.div
              key="config"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <ConfigPane
                key={agent.id}
                agent={agent}
                guest={workspace.guest}
                hasCredential={workspace.credentialUrls.includes(agent.url)}
                onSave={(patch) => command({ type: "agent.update", endpointId: agent.id, ...patch }, { quiet: true })}
                onDiscover={() => command({ type: "agent.discover", endpointId: agent.id }, { quiet: true })}
                onSaveCredential={(token, header) => command({ type: "credential.set", url: agent.url, token, header }, { quiet: true })}
                onDisconnect={() => { onDisconnect(agent); onClose(); }}
              />
            </motion.div>
          )}
          {tab === "packets" && (
            <motion.div
              key="packets"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {agentPackets.length ? (
                <div className="drawer-packet-list">
                  {agentPackets.slice(0, 20).map((packet) => (
                    <details key={packet.id} className="drawer-packet">
                      <summary>
                        <span className="mono">{packet.direction}</span>
                        <span className="drawer-packet-route">{packet.route}</span>
                        <span className="mono muted">{packet.elapsed !== undefined ? `${packet.elapsed} ms` : formatTime(packet.time)}</span>
                        <StatusBadge>{packet.valid ? "Valid" : "Schema warning"}</StatusBadge>
                      </summary>
                      <div className="drawer-packet-content">
                        <Code value={packet.envelope} />
                        <div className="row-between">
                          <CopyButton value={JSON.stringify(packet.envelope, null, 2)} />
                          {packet.runId && (
                            <Link href={`/workspace/wire?run=${packet.runId}`} className="button button-small button-quiet">
                              Open in Wire Inspector <ExternalLink size={13} aria-hidden="true" />
                            </Link>
                          )}
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
              ) : (
                <p className="muted">No packets captured for this agent yet. Send a request in the Run tab.</p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}

function RunComposer({ agent, onResult }: { agent: Agent; onResult: () => void }) {
  const { session, command, perform, workspace } = useWorkspace();
  const shareable: Format[] = agent.formats.filter((entry) => entry !== "token");
  const initialDraft = readDraft(session.id, agent.id);
  const [format, setFormat] = useState<Format>(
    initialDraft.format && shareable.includes(initialDraft.format) ? initialDraft.format : (shareable[0] ?? "text"),
  );
  const [body, setBody] = useState(initialDraft.body ?? "");
  const [file, setFile] = useState<File>();
  const [shareIdentity, setShareIdentity] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const runIdRef = useRef("");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(draftKey(session.id, agent.id), JSON.stringify({ format, body }));
    } catch {}
  }, [session.id, agent.id, format, body]);

  const policies = workspace.policies;
  const blockedReason =
    (shareIdentity && policies.identity === "deny" && "Identity sharing is blocked in Settings → Consent Rules.") ||
    (format === "location" && policies.location === "deny" && "Sharing location is blocked in Settings → Consent Rules.") ||
    ((format === "binary" || Boolean(file)) && policies.binary === "deny" && "Sharing files is blocked in Settings → Consent Rules.") ||
    "";
  const sensitive =
    (shareIdentity && policies.identity === "ask") ||
    (format === "location" && policies.location === "ask") ||
    ((format === "binary" || Boolean(file)) && policies.binary === "ask");

  async function send(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    controller.current = new AbortController();
    try {
      if (sensitive && !confirmed) throw new Error("Confirm the sensitive data you are sharing.");
      let envelope: Envelope;
      if (format === "binary") {
        if (!file) throw new Error("Choose an attachment.");
        envelope = await fileMessage(file, file.type || "application/octet-stream", file.name);
      } else {
        let content: unknown = body;
        if (format === "structured" || format === "location") {
          try { content = JSON.parse(body); } catch { throw new Error(`Enter the ${format} message as valid JSON.`); }
        }
        envelope = format === "text" ? plainText(body) : {
          Format: format,
          Subformat: format === "structured" ? "json" : format === "location" ? "GPS" : "generic",
          Content: content,
        };
        if (file) envelope.Submessages = [await fileMessage(file, file.type || "application/octet-stream", file.name)];
      }
      const created = await command({
        type: "run.create",
        sessionId: session.id,
        endpointId: agent.id,
        commandId: crypto.randomUUID(),
        envelope,
        confirmedSensitive: confirmed,
        shareIdentity,
      }, { quiet: true });
      if (!created.runId) throw new Error("The runtime did not return a run ID.");
      runIdRef.current = created.runId;
      await waitForRun(session.id, created.runId, controller.current.signal);
      toast.success(`Response received from ${agent.name}`);
      onResult();
    } catch (problem) {
      if (!controller.current.signal.aborted) {
        setError(problem instanceof Error ? problem.message : "The request failed.");
      }
    } finally {
      setPending(false);
    }
  }

  function cancelRun() {
    controller.current?.abort();
    if (runIdRef.current) perform({ type: "run.cancel", sessionId: session.id, runId: runIdRef.current });
    setPending(false);
  }

  return (
    <form className="stack-form" onSubmit={send}>
      <Field label="Format">
        <Select
          ariaLabel="Message format"
          value={format}
          fullWidth
          options={shareable.map((entry) => ({ value: entry, label: toTitleCase(entry) }))}
          onChange={(next) => { setFormat(next as Format); setConfirmed(false); }}
        />
      </Field>
      {format !== "binary" && (
        <Field label="Message">
          <textarea
            rows={6}
            required
            value={body}
            onChange={(event) => { setBody(event.target.value); setConfirmed(false); }}
            placeholder={
              format === "location" ? '{"latitude": 37.78, "longitude": -122.41}'
                : format === "structured" ? '{"query": "..."}'
                  : `Ask ${agent.name}…`
            }
          />
        </Field>
      )}
      {agent.formats.includes("binary") && (
        file ? (
          <div className="field-label">
            <span>Attach File</span>
            <div className="attached-file-pill">
              <FileText size={15} aria-hidden="true" />
              <div className="attached-file-copy">
                <strong>{file.name}</strong>
                <small>{Math.max(1, Math.ceil(file.size / 1024))} KB</small>
              </div>
              <IconButton size="small" aria-label="Remove attachment" onClick={() => { setFile(undefined); setConfirmed(false); }}>
                <X size={14} />
              </IconButton>
            </div>
          </div>
        ) : (
          <FileDrop
            label="Attach File"
            hint="PDF, image, audio, or document · up to 3.5 MB"
            accept=".pdf,image/*,audio/*,.txt,.json,.csv"
            disabled={pending}
            onFiles={(files) => { setFile(files[0]); setConfirmed(false); }}
          />
        )
      )}
      {workspace.profile.name && (
        <label className="drawer-checkbox">
          <input type="checkbox" checked={shareIdentity} onChange={(event) => { setShareIdentity(event.target.checked); setConfirmed(false); }} />
          <span>Include saved identity ({workspace.profile.name})</span>
        </label>
      )}
      {sensitive && (
        <label className="drawer-checkbox">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>Confirm sharing {shareIdentity ? `${workspace.profile.name}, ${workspace.profile.organization}, ${workspace.profile.email}` : "this attachment or location"} with {agent.name}</span>
        </label>
      )}
      {blockedReason && <p className="form-error" role="alert">{blockedReason}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        {pending && <Button onClick={cancelRun}>Cancel</Button>}
        <Button type="submit" kind="primary" disabled={pending || Boolean(blockedReason)}>
          {pending ? <><Loader2 size={14} className="node-spinner" /> Waiting…</> : <><Send size={14} /> Send Request</>}
        </Button>
      </div>
    </form>
  );
}

function ResultsPane({ results, onRoute, onRun }: { results: Result[]; onRoute: (result: Result, position: number) => void; onRun: () => void }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [partIndex, setPartIndex] = useState(0);
  const [raw, setRaw] = useState(false);

  if (!results.length) {
    return (
      <div className="drawer-empty">
        <p className="muted">No results from this agent in this session yet.</p>
        <Button kind="primary" size="small" onClick={onRun}>Send a Request <ArrowRight size={14} /></Button>
      </div>
    );
  }

  const result = results[Math.min(selectedIndex, results.length - 1)];
  const activePart = result.parts[Math.min(partIndex, result.parts.length - 1)];
  const [first, ...remaining] = result.parts;
  const rawEnvelope = { ...first, ...(result.type ? { MessageType: result.type } : {}), ...(remaining.length ? { Submessages: remaining } : {}) };

  return (
    <div className="stack-form">
      {results.length > 1 && (
        <Field label="Response History">
          <Select
            ariaLabel="Response history"
            value={String(selectedIndex)}
            fullWidth
            options={results.map((item, idx) => ({
              value: String(idx),
              label: `${idx === 0 ? "Latest — " : `#${results.length - idx} — `}${toTitleCase(item.parts[0]?.Label ?? item.parts[0]?.Format ?? "Result")}`,
            }))}
            onChange={(next) => { setSelectedIndex(Number(next)); setPartIndex(0); }}
          />
        </Field>
      )}

      <div className="row-between">
        <div className="segmented-control">
          <button type="button" aria-pressed={!raw} onClick={() => setRaw(false)}>Rendered</button>
          <button type="button" aria-pressed={raw} onClick={() => setRaw(true)}>Raw NLIP</button>
        </div>
        <Button
          kind="primary"
          size="small"
          disabled={!activePart || activePart.Format === "token"}
          onClick={() => onRoute(result, Math.min(partIndex, result.parts.length - 1))}
        >
          Route Part
        </Button>
      </div>

      {raw ? (
        <>
          <Code value={rawEnvelope} />
          <CopyButton value={JSON.stringify(rawEnvelope, null, 2)} />
        </>
      ) : (
        <>
          {result.parts.length > 1 && (
            <div className="drawer-part-pills">
              {result.parts.map((part, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="button button-small"
                  aria-pressed={idx === partIndex}
                  onClick={() => setPartIndex(idx)}
                >
                  {part.Label ?? `${part.Format} / ${part.Subformat}`}
                </button>
              ))}
            </div>
          )}
          {activePart && <RenderPart part={activePart} />}
        </>
      )}
    </div>
  );
}

function ConfigPane({
  agent,
  guest,
  hasCredential,
  onSave,
  onDiscover,
  onSaveCredential,
  onDisconnect,
}: {
  agent: Agent;
  guest: boolean;
  hasCredential: boolean;
  onSave: (patch: { name: string; description: string }) => Promise<unknown>;
  onDiscover: () => Promise<unknown>;
  onSaveCredential: (token?: string, header?: string) => Promise<unknown>;
  onDisconnect: () => void;
}) {
  const [name, setName] = useState(agent.name);
  const [description, setDescription] = useState(agent.description);
  const [saving, setSaving] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [credOpen, setCredOpen] = useState(false);
  const [token, setToken] = useState("");
  const [header, setHeader] = useState("");
  const [error, setError] = useState("");
  const editable = !guest && agent.source === "External";

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ name: name.trim(), description: description.trim() });
      toast.success("Endpoint updated");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update endpoint.");
    } finally {
      setSaving(false);
    }
  }

  async function refreshDiscovery() {
    setDiscovering(true);
    setError("");
    try {
      await onDiscover();
      toast.success("Capabilities refreshed");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Capability refresh failed.");
    } finally {
      setDiscovering(false);
    }
  }

  async function saveCred(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSaveCredential(token.trim() || undefined, header.trim() || undefined);
      setToken("");
      setHeader("");
      setCredOpen(false);
      toast.success(token.trim() ? "Credential saved" : "Credential removed");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update credential.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack-form">
      <div className="field-label">
        <span>Endpoint URL</span>
        <span className="value-block mono">{agent.url}</span>
        <div><CopyButton value={agent.url} label="Copy URL" /></div>
      </div>

      <dl className="details-list">
        <div><dt>Transport</dt><dd>{agent.transport} · {agent.transport === "AMQP" ? "ECMA-433" : agent.transport === "HTTPS" ? "ECMA-431" : "ECMA-432"}</dd></div>
        <div><dt>Capabilities</dt><dd>{agent.capabilitySource ?? "Baseline text"}</dd></div>
        <div><dt>Authentication</dt><dd>{hasCredential ? "Stored credential" : "Anonymous"}</dd></div>
        <div><dt>Status</dt><dd>{agent.status ?? "Ready"}</dd></div>
      </dl>

      <div>
        <div className="row-between">
          <h3 className="detail-heading">Declared Formats</h3>
          {editable && (
            <Button size="small" kind="quiet" disabled={discovering} onClick={() => void refreshDiscovery()}>
              <RefreshCw size={13} className={discovering ? "node-spinner" : undefined} /> Refresh
            </Button>
          )}
        </div>
        <div className="tag-list">{agent.formats.map((format) => <FormatTag key={format} format={format} />)}</div>
      </div>

      {editable && (
        <form className="stack-form drawer-divider" onSubmit={saveProfile}>
          <Field label="Display name"><input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Description"><textarea rows={2} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          <div className="dialog-actions">
            <Button type="submit" size="small" kind="primary" disabled={saving || (name === agent.name && description === agent.description)}>
              {saving ? "Saving…" : "Save Details"}
            </Button>
          </div>
        </form>
      )}

      {!guest && (
        <div className="drawer-divider">
          {!credOpen ? (
            <Button size="small" onClick={() => setCredOpen(true)}>
              <KeyRound size={14} /> {hasCredential ? "Update Credential" : "Add Credential"}
            </Button>
          ) : (
            <form className="stack-form" onSubmit={saveCred}>
              <Field label="Bearer token or API key"><input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Leave empty to remove" /></Field>
              <Field label="Custom X- header (optional)"><input value={header} placeholder="X-API-Key" onChange={(event) => setHeader(event.target.value)} /></Field>
              <div className="dialog-actions">
                <Button size="small" onClick={() => setCredOpen(false)}>Cancel</Button>
                <Button type="submit" size="small" kind="primary" disabled={saving}>Save</Button>
              </div>
            </form>
          )}
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="drawer-divider">
        <Button kind="danger-quiet" size="small" wide onClick={onDisconnect}>
          <Trash2 size={14} /> Remove from Canvas
        </Button>
      </div>
    </div>
  );
}
