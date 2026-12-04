"use client";

import { FileJson, Globe, X } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FileDrop } from "../design-system/file-drop";
import { IconButton, Select } from "../design-system/primitives";
import { formatSchema, type Format } from "./model";
import { useWorkspace } from "./state";
import { Modal } from "./ui";

export function ConnectDialog() {
  const { session, command, setConnectOpen, endpointDraft, setEndpointDraft } = useWorkspace();
  const [method, setMethod] = useState<"url" | "manifest">("url");
  const [url, setUrl] = useState(endpointDraft);
  const [file, setFile] = useState<File>();
  const [token, setToken] = useState("");
  const [transport, setTransport] = useState("auto");
  const [textFrames, setTextFrames] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function close() { setConnectOpen(false); setEndpointDraft(""); }

  const webSocket = /^wss?:/i.test(url.trim());
  const amqp = method === "url" && transport === "amqp";

  async function connect(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      let target = url.trim();
      let manifest: { formats: Format[]; address?: string; name?: string; description?: string; textFrames?: boolean } = {
        formats: [], textFrames: (webSocket && textFrames) || undefined,
      };
      if (method === "manifest") {
        if (!file || file.size > 128 * 1024) throw new Error("Choose a JSON manifest under 128 KB.");
        let data: Record<string, unknown>;
        try { data = JSON.parse(await file.text()); } catch { throw new Error("The manifest is not valid JSON."); }
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("The manifest must be a JSON object.");
        const endpoint = data.endpoint ?? data.url;
        if (typeof endpoint !== "string" || !endpoint.trim()) throw new Error("The manifest is missing its endpoint URL.");
        target = endpoint.trim();
        manifest = {
          name: typeof data.name === "string" ? data.name : undefined, description: typeof data.description === "string" ? data.description : undefined,
          address: typeof data.address === "string" ? data.address : undefined, textFrames: typeof data.textFrames === "boolean" ? data.textFrames : undefined,
          formats: Array.isArray(data.formats) ? data.formats.filter((value: unknown) => formatSchema.safeParse(value).success) : [],
        };
      } else if (amqp) {
        manifest.address = target;
        target = "amqp://configured-broker";
      }
      await command({ type: "agent.connect", sessionId: session.id, url: target, manifest, token: (!amqp && token.trim()) || undefined }, { quiet: true });
      close();
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The endpoint could not be added."); }
    finally { setPending(false); }
  }

  return <Modal title="Connect an Agent" className="connect-dialog" onClose={close}>
    <div className="tabs inline-tabs" aria-label="Endpoint input"><button aria-pressed={method === "url"} onClick={() => setMethod("url")}>Endpoint URL</button><button aria-pressed={method === "manifest"} onClick={() => setMethod("manifest")}>Manifest</button></div>
    <form className="stack-form" onSubmit={connect}>
      {method === "url" ? <>
        <div className="field-label">
          <span>Transport Binding</span>
          <Select
            ariaLabel="Transport binding"
            value={transport}
            fullWidth
            options={[
              { value: "auto", label: "Auto-Detect From URL" },
              { value: "amqp", label: "AMQP 1.0 · Self-Hosted" },
            ]}
            onChange={setTransport}
          />
        </div>
        <label className="field-label">{transport === "amqp" ? "AMQP address" : "Endpoint URL"}<span className="field-icon"><Globe size={16} /><input value={url} required onChange={(event) => setUrl(event.target.value)} placeholder={transport === "amqp" ? "verbind.transit" : "https://agent.example/nlip"} /></span></label>
      </> : file ? (
        <div className="field-label">
          <span>Agent Manifest</span>
          <div className="attached-file-pill">
            <FileJson size={15} aria-hidden="true" />
            <div className="attached-file-copy">
              <strong>{file.name}</strong>
              <small>{Math.max(1, Math.ceil(file.size / 1024))} KB</small>
            </div>
            <IconButton size="small" aria-label="Remove manifest" onClick={() => setFile(undefined)}><X size={14} /></IconButton>
          </div>
        </div>
      ) : (
        <FileDrop
          label="Agent Manifest"
          hint="NLIP JSON manifest · up to 128 KB"
          accept=".json,application/json"
          disabled={pending}
          onFiles={(files) => setFile(files[0])}
        />
      )}
      {method === "url" && !amqp && webSocket && <label><input type="checkbox" checked={textFrames} onChange={(event) => setTextFrames(event.target.checked)} /> Use JSON text frames</label>}
      {!amqp && <label className="field-label">Bearer token (optional)<input type="password" value={token} autoComplete="off" onChange={(event) => setToken(event.target.value)} /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions split-actions"><Link href="/workspace/directory" className="button button-quiet" onClick={close}>Browse Directory</Link><button className="button button-primary" disabled={pending}>{pending ? "Checking endpoint…" : "Connect"}</button></div>
    </form>
  </Modal>;
}
