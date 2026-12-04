"use client";

import { ArrowRight, Building2, CircleUserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Brand } from "../_components/brand";
import { Button, ButtonLink, Field, Icon, WorkspaceMark } from "../design-system/primitives";
import { FileDrop } from "../design-system/file-drop";
import { fileMessage } from "../workspace/artifacts";
import { workspaceLogoLimit, type WorkspaceSummary } from "../workspace/model";
import { WorkspaceProvider, useWorkspace } from "../workspace/state";

export type SetupMode = "initial" | "new" | "edit";
const logoTypes = ["image/png", "image/jpeg", "image/webp"] as const;
type LogoChoice = { file: File; mime: typeof logoTypes[number]; url: string };
const workspaceOptions = [
  { kind: "personal", title: "Personal", icon: CircleUserRound, description: "A workspace for your own agents and sessions." },
  { kind: "organization", title: "Organization", icon: Building2, description: "A workspace with its own organization name and branding." },
] as const;

export function WorkspaceSetup({ mode }: { mode: SetupMode }) {
  return <WorkspaceProvider><SetupScreen mode={mode} /></WorkspaceProvider>;
}

function SetupScreen({ mode }: { mode: SetupMode }) {
  const { workspace, user, loading, authPending, error } = useWorkspace();
  const space = workspace.spaces.find(({ id }) => id === workspace.id);
  const title = mode === "edit" ? "Workspace settings" : "Set up your workspace";
  return <main className="setup-page"><header className="demo-header"><Brand />
    <ButtonLink href="/workspace">{mode === "edit" ? "Back to Workbench" : "Skip to Workbench"}</ButtonLink>
  </header><section className="setup-content" aria-labelledby="setup-title">
      <h1 id="setup-title">{title}</h1>
      {loading || authPending ? <p role="status">Loading workspace…</p>
        : error ? <p className="form-error" role="alert">{error}</p>
        : !user || workspace.guest ? <><p>Sign in to create a workspace for your agents.</p><ButtonLink kind="primary" href="/sign-in">Sign in</ButtonLink></>
        : mode === "initial" && space?.configured ? <><p>Your workspace is ready.</p><ButtonLink kind="primary" href="/workspace">Open Workbench <Icon glyph={ArrowRight} /></ButtonLink></>
        : mode === "edit" && space?.role !== "owner" ? <p className="form-error" role="alert">Only the workspace owner can edit its details.</p>
        : <SetupForm key={space?.id ?? mode} mode={mode} workspace={space} />}
  </section></main>;
}

function SetupForm({ mode, workspace }: { mode: SetupMode; workspace?: WorkspaceSummary }) {
  const router = useRouter();
  const { command } = useWorkspace();
  const [kind, setKind] = useState<WorkspaceSummary["kind"]>(mode === "new" ? "personal" : workspace?.kind ?? "personal");
  const [name, setName] = useState(mode === "edit" ? workspace?.name ?? "" : "");
  const [description, setDescription] = useState(mode === "edit" ? workspace?.description ?? "" : "");
  const [logo, setLogo] = useState<LogoChoice | null>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const commandId = useRef("");

  useEffect(() => {
    if (logo) return () => URL.revokeObjectURL(logo.url);
  }, [logo]);

  function chooseLogo(files: File[]) {
    const selected = files[0];
    const mime = logoTypes.find((type) => type === selected?.type);
    if (!selected || files.length !== 1 || !mime || selected.size > workspaceLogoLimit) {
      setError("Choose one PNG, JPG, or WebP logo up to 1 MiB.");
      return;
    }
    setError("");
    setLogo({ file: selected, mime, url: URL.createObjectURL(selected) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const upload = logo && await fileMessage(logo.file, logo.mime, logo.file.name);
      commandId.current ||= crypto.randomUUID();
      await command({ type: "workspace.configure", mode, commandId: commandId.current, kind, name, description,
        logo: logo && upload ? { mime: logo.mime, data: upload.Content } : logo === null ? null : undefined,
      }, { quiet: true });
      router.push("/workspace");
    } catch (problem) { setError(problem instanceof Error ? problem.message : "The workspace could not be saved."); }
    finally { setSaving(false); }
  }

  const logoUrl = logo === null ? undefined : logo?.url ?? (mode === "edit" ? workspace?.logoUrl : undefined);
  return <form className="panel stack-form setup-form" onSubmit={submit}>
    <fieldset className="setup-kinds"><legend>Workspace type</legend>
      <div className="form-columns">{workspaceOptions.map(({ kind: value, title, icon, description }) => <label key={value} className="setup-choice">
        <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
        <Icon glyph={icon} size={22} /><strong>{title}</strong><span>{description}</span>
      </label>)}</div>
    </fieldset>
    <Field label={kind === "organization" ? "Organization name" : "Workspace name"}><input required maxLength={80} autoComplete="organization" value={name} onChange={(event) => setName(event.target.value)} /></Field>
    <Field label="Description (optional)"><textarea rows={2} maxLength={280} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
    <FileDrop label="Workspace logo (optional)" hint="PNG, JPG, or WebP · up to 1 MiB" accept={logoTypes.join(",")} disabled={saving} onFiles={chooseLogo} />
    {logoUrl && <div className="setup-logo-preview"><WorkspaceMark logoUrl={logoUrl} /><span>{logo?.file.name ?? "Current logo"}</span><Button size="small" onClick={() => setLogo(null)}>Remove</Button></div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="dialog-actions"><Button type="submit" kind="primary" disabled={saving}>{saving ? "Saving…" : mode === "edit" ? "Save changes" : "Create workspace"}<Icon glyph={ArrowRight} /></Button></div>
  </form>;
}
