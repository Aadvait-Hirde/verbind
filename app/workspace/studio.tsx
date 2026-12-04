"use client";

import { Braces, FileText, Globe, Plus, Sparkles, Trash2, UploadCloud, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { applyMappings } from "@/lib/verbind/mapping";
import { FileDrop } from "../design-system/file-drop";
import { Button, ConfirmDialog, Field, Select, StatusBadge } from "../design-system/primitives";
import { uploadReference } from "./api";
import { envelopeSchema, plainText, type Deployment, type Format, type Mapping, type StudioDraft } from "./model";
import { useWorkspace } from "./state";
import { Code, CopyButton } from "./ui";

const options = ["Hosted Agent", "REST Gateway"] as const;

export function Studio({
  initial,
  onSaved,
  onDeleted,
}: {
  initial?: Deployment;
  onSaved?: (item: Deployment) => void;
  onDeleted?: () => void;
}) {
  const { workspace } = useWorkspace();
  const [selectedDraftId, setSelectedDraftId] = useState<string>(initial?.id ?? "");
  const activeDraft = initial ?? workspace.deployments.find((d) => d.id === selectedDraftId);
  const [kind, setKind] = useState<Deployment["kind"]>(activeDraft?.kind ?? "Hosted Agent");
  const effectiveKind = activeDraft?.kind ?? kind;
  const existingProjects = workspace.deployments;

  return (
    <>
      <div className="page-heading">
        <h1>{initial ? "Edit Configuration" : "Endpoint Studio"}</h1>
      </div>

      {!initial && existingProjects.length > 0 && (
        <div className="studio-drafts-bar">
          <span>Projects:</span>
          <Button
            size="small"
            kind={!selectedDraftId ? "primary" : "secondary"}
            onClick={() => setSelectedDraftId("")}
          >
            <Plus size={13} /> New Draft
          </Button>
          {existingProjects.slice(0, 8).map((item) => (
            <Button
              key={item.id}
              size="small"
              kind={selectedDraftId === item.id ? "primary" : "secondary"}
              onClick={() => setSelectedDraftId(item.id)}
            >
              {item.name}
            </Button>
          ))}
        </div>
      )}

      {!activeDraft && (
        <div className="tabs">
          {options.map((item) => (
            <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>{item}</button>
          ))}
        </div>
      )}

      <StudioForm
        key={`${activeDraft?.id ?? "new"}:${effectiveKind}`}
        initial={activeDraft}
        kind={effectiveKind}
        onSaved={(savedItem) => {
          if (!initial) setSelectedDraftId(savedItem.id);
          onSaved?.(savedItem);
        }}
        onDeleted={() => {
          if (!initial) setSelectedDraftId("");
          onDeleted?.();
        }}
      />
    </>
  );
}

function StudioForm({
  initial,
  kind,
  onSaved,
  onDeleted,
}: {
  initial?: Deployment;
  kind: Deployment["kind"];
  onSaved?: (item: Deployment) => void;
  onDeleted?: () => void;
}) {
  const { command, workspace } = useWorkspace();
  const hosted = kind === "Hosted Agent";
  const [draft, setDraft] = useState<StudioDraft>(
    initial
      ? {
          ...initial,
          provider: initial.provider === "Qwen2.5" ? "Qwen2.5" : "SmolLM2",
          method: initial.method as StudioDraft["method"],
        }
      : {
          name: "",
          kind,
          formats: hosted ? ["text", "structured"] : ["structured"],
          provider: hosted ? "SmolLM2" : undefined,
          method: hosted ? undefined : "POST",
          mappings: [],
        },
  );
  const [saved, setSaved] = useState<Deployment | undefined>(initial);
  const [dirty, setDirty] = useState(!initial);
  const [schema, setSchema] = useState(initial?.outputSchema ? JSON.stringify(initial.outputSchema, null, 2) : "");
  const [referenceNames, setReferenceNames] = useState<Record<string, string>>({});
  const [sample, setSample] = useState("");
  const [sampleResponse, setSampleResponse] = useState("");
  const [result, setResult] = useState<unknown>();
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const uploadPending = useRef(false);
  const mappings = draft.mappings ?? [];

  function edit(patch: Partial<StudioDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setDirty(true);
    setStatus("");
    setError("");
  }

  async function addReferences(files: File[]) {
    if (!files.length || busy || uploadPending.current || workspace.guest) return;
    if (files.length + (draft.referenceIds?.length ?? 0) > 10) {
      setError("A draft can have up to 10 reference files.");
      return;
    }
    if (files.some((file) => !["application/pdf", "text/plain"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setError("Choose PDF or plain text files up to 5 MiB each.");
      return;
    }
    uploadPending.current = true;
    setUploading(true);
    setError("");
    try {
      for (const file of files) {
        const uploaded = await uploadReference(file);
        setReferenceNames((current) => ({ ...current, [uploaded.id]: uploaded.name }));
        setDraft((current) => ({ ...current, referenceIds: [...(current.referenceIds ?? []), uploaded.id] }));
        setDirty(true);
        setStatus("");
      }
      toast.success("Reference uploaded");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The reference could not be uploaded.");
    } finally {
      uploadPending.current = false;
      setUploading(false);
    }
  }

  async function save() {
    if (!dirty && saved) return saved;
    if (!draft.formats.length) throw new Error("Choose at least one supported format.");
    let outputSchema: StudioDraft["outputSchema"];
    if (hosted && schema.trim()) {
      try { outputSchema = JSON.parse(schema); } catch { throw new Error("The output schema is not valid JSON."); }
      if (!outputSchema || typeof outputSchema !== "object" || Array.isArray(outputSchema)) throw new Error("The output schema must be a JSON object.");
    }
    const response = await command({
      type: "studio.save",
      config: { ...draft, id: saved?.id, revision: saved?.revision, ...(hosted ? { outputSchema } : {}) },
    }, { quiet: true });
    if (!response.deployment) throw new Error("The runtime did not return a draft revision.");
    setSaved(response.deployment);
    setDirty(false);
    setStatus(`Saved revision ${response.deployment.revision}.`);
    onSaved?.(response.deployment);
    return response.deployment;
  }

  function readEnvelope() {
    if (!sample.trim()) throw new Error(hosted ? "Enter a message for the live test." : "Enter a JSON test request.");
    if (hosted && !sample.trim().startsWith("{")) return plainText(sample.trim());
    let json: unknown;
    try { json = JSON.parse(sample); } catch { throw new Error("The test request is not valid JSON."); }
    const envelope = envelopeSchema.safeParse(json);
    return envelope.success ? envelope.data : { Format: "structured" as const, Subformat: "json", Content: json };
  }

  async function action(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const operation = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? "save";
    setBusy(true);
    setError("");
    try {
      const project = await save();
      if (!project.revision) throw new Error("Save the draft before testing.");
      if (operation === "save") {
        toast.success("Draft saved");
      }
      if (operation === "test") {
        const response = await command({ type: "studio.test", id: project.id, revision: project.revision, envelope: readEnvelope() }, { quiet: true });
        setResult(response.references?.length ? { envelope: response.output, references: response.references } : response.output);
        setSaved({ ...project, tested: true });
        setStatus("Live test passed. This revision is ready to publish.");
        toast.success("Live test passed");
      }
      if (operation === "publish") {
        const response = await command({ type: "studio.publish", id: project.id, revision: project.revision }, { quiet: true });
        setToken(response.token ?? "");
        setStatus("Published. Open Deployments to manage this endpoint.");
        toast.success("Endpoint published");
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The Studio operation failed.");
    } finally {
      setBusy(false);
    }
  }

  function mappingPreview() {
    setError("");
    try {
      const input = readEnvelope();
      const request = applyMappings({ content: input.Content, envelope: input }, mappings.filter(({ direction }) => direction === "Request"));
      const response = sampleResponse.trim() ? applyMappings(JSON.parse(sampleResponse), mappings.filter(({ direction }) => direction === "Response")) : undefined;
      setResult({ request, ...(response === undefined ? {} : { response }) });
      setStatus("Mapping preview using the supplied test data.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The mapping preview failed.");
    }
  }

  async function deleteProject() {
    if (!saved) return;
    setBusy(true);
    setDeleteError("");
    try {
      await command({ type: "studio.delete", id: saved.id }, { quiet: true });
      toast.success(`Deleted ${saved.name}`);
      setConfirmDelete(false);
      onDeleted?.();
    } catch (problem) {
      setDeleteError(problem instanceof Error ? problem.message : "Could not delete project.");
    } finally {
      setBusy(false);
    }
  }

  function insertSample() {
    if (hosted) {
      setSample("Summarize the key policy conditions and return a structured JSON answer.");
    } else {
      setSample(JSON.stringify({ Format: "structured", Subformat: "json", Content: { query: "status", referenceId: "ORD-1042" } }, null, 2));
    }
  }

  const availableFormats: Format[] = hosted ? ["text", "structured"] : ["text", "structured", "binary", "location", "generic"];

  return (
    <div className="content-split studio-grid">
      <form className="panel stack-form studio-form" onSubmit={action}>
        <h2>{hosted ? "Agent Configuration" : "Gateway Configuration"}</h2>
        <div className="form-columns">
          <Field label={hosted ? "Agent name" : "Gateway name"}>
            <input required maxLength={120} value={draft.name} onChange={(event) => edit({ name: event.target.value })} />
          </Field>
          {hosted ? (
            <Field label="Model">
              <Select
                ariaLabel="Model"
                value={draft.provider ?? "SmolLM2"}
                fullWidth
                options={[
                  { value: "SmolLM2", label: "SmolLM2" },
                  { value: "Qwen2.5", label: "Qwen2.5" },
                ]}
                onChange={(next) => edit({ provider: next as StudioDraft["provider"] })}
              />
            </Field>
          ) : (
            <Field label="HTTP method">
              <Select
                ariaLabel="HTTP method"
                value={draft.method ?? "POST"}
                fullWidth
                options={[
                  { value: "POST", label: "POST" },
                  { value: "GET", label: "GET" },
                  { value: "PUT", label: "PUT" },
                  { value: "PATCH", label: "PATCH" },
                ]}
                onChange={(next) => edit({ method: next as StudioDraft["method"] })}
              />
            </Field>
          )}
        </div>

        {hosted ? (
          <>
            <Field label="System instructions">
              <textarea required rows={4} value={draft.instructions ?? ""} onChange={(event) => edit({ instructions: event.target.value })} />
            </Field>
            <FileDrop
              label="Reference data"
              hint="PDF or plain text · up to 5 MiB each"
              accept="text/plain,application/pdf,.txt,.pdf"
              multiple
              disabled={busy || workspace.guest || (draft.referenceIds?.length ?? 0) >= 10}
              busy={uploading}
              onFiles={(files) => void addReferences(files)}
            />
            {Boolean(draft.referenceIds?.length) && (
              <ul className="line-list studio-reference-list" aria-label="Attached reference files">
                {draft.referenceIds?.map((id) => (
                  <li key={id}>
                    <span>
                      <FileText size={15} aria-hidden="true" />
                      {referenceNames[id] ?? initial?.referenceFiles?.find((file) => file.id === id)?.name ?? `Reference ${id.slice(0, 8)}`}
                    </span>
                    <Button size="small" disabled={busy || uploading} onClick={() => edit({ referenceIds: draft.referenceIds?.filter((item) => item !== id) })}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <label className="field-label">
              Output JSON Schema (optional)
              <textarea rows={3} value={schema} onChange={(event) => { setSchema(event.target.value); setDirty(true); }} />
            </label>
          </>
        ) : (
          <>
            <label className="field-label">
              Target Webhook URL
              <input type="url" required value={draft.target ?? ""} onChange={(event) => edit({ target: event.target.value })} />
            </label>
            <fieldset className="mapping-editor">
              <legend>Map payload fields</legend>
              {mappings.map((mapping, index) => (
                <div key={index} className="mapping-row">
                  <Select
                    ariaLabel={`Mapping ${index + 1} direction`}
                    size="small"
                    fullWidth
                    value={mapping.direction}
                    options={[
                      { value: "Request", label: "Request" },
                      { value: "Response", label: "Response" },
                    ]}
                    onChange={(next) => edit({ mappings: mappings.map((entry, position) => (position === index ? { ...entry, direction: next as Mapping["direction"] } : entry)) })}
                  />
                  <input
                    required
                    aria-label={`Mapping ${index + 1} source path`}
                    value={mapping.source}
                    onChange={(event) => edit({ mappings: mappings.map((entry, position) => (position === index ? { ...entry, source: event.target.value } : entry)) })}
                  />
                  <input
                    required
                    aria-label={`Mapping ${index + 1} destination path`}
                    value={mapping.destination}
                    onChange={(event) => edit({ mappings: mappings.map((entry, position) => (position === index ? { ...entry, destination: event.target.value } : entry)) })}
                  />
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Remove mapping ${index + 1}`}
                    onClick={() => edit({ mappings: mappings.filter((_, position) => position !== index) })}
                  >
                    <X />
                  </button>
                </div>
              ))}
              <Button size="small" onClick={() => edit({ mappings: [...mappings, { direction: "Request", source: "$.content.", destination: "$." }] })}>
                <Plus /> Add Mapping
              </Button>
            </fieldset>
          </>
        )}

        <fieldset className="format-field">
          <legend>Supported Formats</legend>
          <div className="tag-list">
            {availableFormats.map((format) => (
              <label key={format}>
                <input
                  type="checkbox"
                  checked={draft.formats.includes(format)}
                  onChange={() => edit({ formats: draft.formats.includes(format) ? draft.formats.filter((item) => item !== format) : [...draft.formats, format] })}
                />
                <span>{format}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field-label">
          <div className="row-between">
            <span>{hosted ? "Test message or NLIP envelope" : "Test request (JSON)"}</span>
            <Button size="small" kind="quiet" onClick={insertSample}><Sparkles size={13} /> Insert Sample</Button>
          </div>
          <textarea rows={3} value={sample} onChange={(event) => setSample(event.target.value)} />
        </div>

        {!hosted && (
          <label className="field-label">
            Sample webhook response (optional)
            <textarea rows={3} value={sampleResponse} onChange={(event) => setSampleResponse(event.target.value)} />
          </label>
        )}

        {result !== undefined && <section><h3 className="detail-heading">Test Result</h3><Code value={result} /></section>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {status && <p className="success-text" role="status">{status}</p>}
        {token && (
          <section className="info-block">
            <strong>Endpoint token · shown once</strong>
            <Code value={token} />
            <CopyButton value={token} label="Copy token" />
          </section>
        )}

        <div className="dialog-actions split-actions">
          <div>
            {saved && !workspace.guest && (
              <Button kind="danger-quiet" disabled={busy} onClick={() => { setDeleteError(""); setConfirmDelete(true); }}>
                <Trash2 size={14} /> Delete
              </Button>
            )}
          </div>
          <div>
            {!hosted && <Button onClick={mappingPreview}><Braces /> Preview Mapping</Button>}
            <Button type="submit" value="save" disabled={busy || uploading || workspace.guest}>Save Draft</Button>
            <Button type="submit" value="test" disabled={busy || uploading || workspace.guest}>{busy ? "Running…" : "Run Live Test"}</Button>
            <Button type="submit" kind="primary" value="publish" disabled={busy || uploading || dirty || !saved?.tested || workspace.guest}>
              <UploadCloud /> Publish
            </Button>
          </div>
        </div>
      </form>

      <aside className="panel aside-note studio-preview">
        <h2><Globe size={22} />{draft.name || kind}</h2>
        <p>{hosted ? "Publish a model-backed NLIP endpoint with reference data and structured output." : "Translate NLIP requests and responses at a configured webhook."}</p>
        <StatusBadge>{dirty ? "Draft" : saved?.tested ? "Tested" : "Saved"}</StatusBadge>
        {hosted && workspace.modelAvailable === false && (
          <p className="field-hint" style={{ marginTop: 12 }}>
            Local model runtime (`VERBIND_MODEL_URL`) is not connected. Drafts can be saved; connect an OpenAI-compatible inference server to run live hosted tests.
          </p>
        )}
      </aside>

      {confirmDelete && saved && (
        <ConfirmDialog
          title={`Delete ${saved.name}?`}
          description="This permanently deletes the Studio project, its draft revisions, and any published endpoint."
          confirmLabel="Delete project"
          danger
          pending={busy}
          error={deleteError}
          onConfirm={() => void deleteProject()}
          onClose={() => { if (!busy) setConfirmDelete(false); }}
        />
      )}
    </div>
  );
}
