import { eq, sql } from "drizzle-orm";
import { fromDrizzle, PgBoss } from "pg-boss";
import { agentEndpoints, runs, studioProjects } from "../../db/workspace";
import type { Tx } from "./identity";

export const queueName = "nlip-runs";
export const gatewayQueue = "nlip-gateway-runs";
export const modelQueue = "nlip-model-runs";
let instance: Promise<PgBoss> | undefined;

export function queue() {
  instance ??= (async () => {
    const boss = new PgBoss({ connectionString: process.env.DATABASE_URL, max: 4 });
    boss.on("error", (error) => console.error("Verbind queue error", error.name));
    await boss.start();
    for (const name of [queueName, gatewayQueue, modelQueue]) await boss.createQueue(name, { retryLimit: 3, retryDelay: 3, expireInSeconds: 120 });
    return boss;
  })().catch((error) => { instance = undefined; throw error; });
  return instance;
}

export async function enqueue(tx: Tx, boss: PgBoss, runId: string, delaySeconds = 0) {
  const [result] = await tx.select({ kind: studioProjects.kind }).from(runs)
    .innerJoin(agentEndpoints, eq(runs.endpointId, agentEndpoints.id))
    .leftJoin(studioProjects, eq(agentEndpoints.studioProjectId, studioProjects.id)).where(eq(runs.id, runId));
  const name = result?.kind === "Hosted Agent" ? modelQueue : result?.kind === "REST Gateway" ? gatewayQueue : queueName;
  await boss.send(name, { runId }, { db: fromDrizzle(tx, sql), startAfter: delaySeconds });
}

export function wakeRuntime(runId: string) {
  const base = process.env.VERBIND_RUNTIME_URL;
  const secret = process.env.VERBIND_RUNTIME_SECRET;
  if (!base || !secret) return;
  void fetch(new URL("/internal/run", base), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ runId }),
    signal: AbortSignal.timeout(1500),
    cache: "no-store",
  }).catch(() => {});
}
