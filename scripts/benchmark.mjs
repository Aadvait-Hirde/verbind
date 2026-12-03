import { randomUUID } from "node:crypto";
import { arch, cpus, platform, totalmem } from "node:os";
import { performance } from "node:perf_hooks";

const app = process.env.VERBIND_SMOKE_URL ?? "http://localhost:3000";
const direct = process.env.VERBIND_BENCH_AGENT ?? "http://localhost:8091/airline/nlip";
const origin = new URL(app).origin;
const sessions = Number(process.env.VERBIND_BENCH_SESSIONS ?? 20);
const envelope = { Format: "text", Subformat: "English", Content: "Return the flight delay receipt for VD 2611." };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
if (!Number.isInteger(sessions) || sessions < 1 || sessions > 100) throw new Error("Use between 1 and 100 sessions on an isolated stack.");

async function cli() {
  const start = performance.now();
  const r = await fetch(direct, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(envelope) });
  if (!r.ok) throw new Error(`CLI benchmark HTTP ${r.status}`);
  await r.json();
  return Math.round(performance.now() - start);
}

async function workflow() {
  const start = performance.now();
  const response = await fetch(`${app}/api/v1/workspace`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "demo", commandId: randomUUID() }) });
  if (!response.ok) throw new Error(`Demo benchmark HTTP ${response.status}`);
  const { sessionId, runId } = await response.json();
  const cookie = response.headers.getSetCookie()[0]?.split(";")[0];
  for (let attempt = 0; attempt < 300; attempt++) {
    const state = await fetch(`${app}/api/v1/workspace?session=${sessionId}`, { headers: { Cookie: cookie } }).then((item) => item.json());
    const session = state.sessions?.find(({ id }) => id === sessionId);
    if (session?.results.some((result) => result.runId === runId)) {
      const queued = session.activity.find((event) => event.runId === runId && event.title === "Request queued");
      const sending = session.activity.find((event) => event.runId === runId && event.title === "Sending request");
      return { wallMs: Math.round(performance.now() - start), queueMs: Date.parse(sending.time) - Date.parse(queued.time) };
    }
    await sleep(250);
  }
  throw new Error("Benchmark run timed out.");
}

const p95 = (values) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1];
await cli();
await workflow();
const directMs = await Promise.all(Array.from({ length: sessions }, cli));
const workspace = await Promise.all(Array.from({ length: sessions }, workflow));
console.log(JSON.stringify({
  hardware: { platform: platform(), arch: arch(), cpu: cpus()[0]?.model, cores: cpus().length, memoryBytes: totalmem() },
  sessions, methodology: "Warm run. Direct HTTP to the same agent and isolated Verbind demo sessions, measured separately. Workspace total includes provisioning and polling.",
  directMs, workspace, p95: { directMs: p95(directMs), workspaceMs: p95(workspace.map((run) => run.wallMs)), queueMs: p95(workspace.map((run) => run.queueMs)) },
}, null, 2));
