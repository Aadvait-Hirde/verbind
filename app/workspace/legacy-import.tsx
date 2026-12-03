"use client";

import { useEffect, useState } from "react";
import { studioDraftSchema, type StudioDraft } from "./model";
import { useWorkspace } from "./state";

type ImportData = { urls: string[]; drafts: StudioDraft[] };
const key = "verbind-workspace-v1";

function readOldWorkspace(): ImportData | undefined {
  const raw = localStorage.getItem(key);
  if (!raw) return;
  try {
    const previous = JSON.parse(raw);
    const urls = new Set<string>();
    if (Array.isArray(previous.sessions)) for (const session of previous.sessions) {
      if (!Array.isArray(session?.agents)) continue;
      for (const agent of session.agents) {
        if (agent?.source === "External" && typeof agent.url === "string" && /^(https|wss):\/\//.test(agent.url)) urls.add(agent.url);
      }
    }
    const drafts: StudioDraft[] = [];
    if (Array.isArray(previous.deployments)) for (const item of previous.deployments) {
      if (item?.updated === "Sample" || typeof item?.name !== "string") continue;
      const parsed = studioDraftSchema.safeParse({
        ...item, id: undefined, revision: undefined, referenceIds: [], provider: item.kind === "Hosted Agent" ? "SmolLM2" : undefined,
      });
      if (parsed.success) drafts.push(parsed.data);
    }
    if (urls.size || drafts.length) return { urls: [...urls].slice(0, 30), drafts: drafts.slice(0, 30) };
  } catch {}
}

export function LegacyImport() {
  const { command, session } = useWorkspace();
  const [data, setData] = useState<ImportData>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => { void Promise.resolve().then(() => setData(readOldWorkspace())); }, []);

  async function migrate() {
    if (!data) return;
    setPending(true);
    const remaining: ImportData = { urls: [], drafts: [] };
    for (const url of data.urls) {
      try { await command({ type: "agent.connect", sessionId: session.id, url }, { quiet: true }); } catch { remaining.urls.push(url); }
    }
    for (const config of data.drafts) {
      try { await command({ type: "studio.save", config }, { quiet: true }); } catch { remaining.drafts.push(config); }
    }
    const failures = remaining.urls.length + remaining.drafts.length;
    if (!failures) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ sessions: [{ agents: remaining.urls.map((url) => ({ source: "External", url })) }], deployments: remaining.drafts }));
    setData(failures ? remaining : undefined);
    setMessage(failures ? `${failures} items need attention. Eligible entries were imported.` : "Workspace entries imported.");
    setPending(false);
  }

  if (!data && !message) return null;
  return <section className="panel">
    <h2>Import browser workspace</h2>
    {data && <><p>{data.urls.length} saved endpoints and {data.drafts.length} Studio drafts are available from this browser.</p>
      <button className="button" disabled={pending || !session.id || session.ended} onClick={() => void migrate()}>{pending ? "Importing…" : "Import into this workspace"}</button></>}
    {message && <p role="status">{message}</p>}
  </section>;
}
