"use client";

import { useState } from "react";
import { loadHistory } from "./api";

export function useOlderRecords<T extends { id: string }>(
  sessionId: string, kind: "events" | "packets", live: T[], cursor?: string, runId?: string | null,
) {
  const key = `${sessionId}:${kind}:${runId ?? ""}`;
  const [older, setOlder] = useState<{ key: string; values: T[]; next: string | null }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const retained = older?.key === key ? older : undefined;
  const entries = [...new Map([...live, ...(retained?.values ?? [])].map((row) => [row.id, row])).values()];
  const next = retained ? retained.next : cursor;
  async function load() {
    setPending(true);
    setError("");
    try {
      const page = await loadHistory<T>(sessionId, kind, next === "*" ? null : next, runId);
      setOlder({ key, values: [...(retained?.values ?? []), ...page.entries], next: page.next });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Older records could not be loaded.");
    } finally { setPending(false); }
  }
  return { entries, next, pending, error, load };
}
