import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { WebSocketServer } from "ws";
import { decode, encode } from "cborg";
import { db } from "../db";
import { endpointAccessTokens, studioProjects, studioRevisions } from "../db/workspace";
import { envelopeSchema } from "../lib/verbind/contracts";
import { outboundJson, pinEndpoint, wireLimit } from "../lib/verbind/egress";
import { AppError, required } from "../lib/verbind/errors";
import { digest } from "../lib/verbind/identity";
import { validateEnvelope } from "../lib/verbind/protocol";
import { takeQuota } from "../lib/verbind/quotas";
import { expireRecords } from "../lib/verbind/retention";
import { runtimeMetrics } from "../lib/verbind/metrics";
import { gatewayQueue, modelQueue, queue, queueName } from "../lib/verbind/queue";
import { processRun } from "../lib/verbind/runs";
import { checkNlipSdk, closeSdk, sdkEnvelope } from "../lib/verbind/sdk";
import { currentRelease, executeRevision } from "../lib/verbind/studio";
import { startAmqpFixture, transitResponse } from "./transit";

const counters = new Map<string, { expires: number; count: number }>();
function limit(key: string, maximum: number) {
  const now = Date.now();
  let entry = counters.get(key);
  if (!entry || entry.expires <= now) {
    if (counters.size >= 4096) for (const [id, value] of counters) if (value.expires <= now) counters.delete(id);
    if (counters.size >= 4096) throw new AppError(429, "Endpoint capacity reached.");
    entry = { expires: now + 60_000, count: 0 };
    counters.set(key, entry);
  }
  if (++entry.count > maximum) throw new AppError(429, "Endpoint rate limit reached.");
}

function json(response: ServerResponse, status: number, payload: unknown) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  response.end(JSON.stringify(payload));
}

async function input(request: IncomingMessage) {
  if (!request.headers["content-type"]?.startsWith("application/json")) throw new AppError(415, "Use application/json.");
  if (Number(request.headers["content-length"] ?? 0) > wireLimit) throw new AppError(413, "The message exceeds the wire size limit.");
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > wireLimit) throw new AppError(413, "The message exceeds the wire size limit.");
    parts.push(part);
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")) as unknown; }
  catch { throw new AppError(400, "Invalid JSON request."); }
}

function internal(request: IncomingMessage) {
  const secret = process.env.VERBIND_RUNTIME_SECRET;
  const actual = request.headers.authorization ?? "";
  if (!secret || !timingSafeEqual(Buffer.from(digest(actual)), Buffer.from(digest(`Bearer ${secret}`)))) {
    throw new AppError(403, "Runtime authentication is required.");
  }
}

async function studioTest(request: IncomingMessage) {
  internal(request);
  const parsed = z.object({ id: z.uuid(), revision: z.number().int().positive(), envelope: envelopeSchema }).safeParse(await input(request));
  if (!parsed.success) throw new AppError(400, "Invalid Studio test.");
  const [project] = await db.select().from(studioProjects).where(eq(studioProjects.id, parsed.data.id));
  required(project);
  await takeQuota(`studio-test:${project.workspaceId}`, 20);
  const [revision] = await db.select().from(studioRevisions).where(and(eq(studioRevisions.projectId, project.id), eq(studioRevisions.version, parsed.data.revision)));
  required(revision);
  let references: string[] = [];
  const signal = AbortSignal.timeout(75_000);
  const envelope = await sdkEnvelope(parsed.data.envelope, signal);
  const output = await sdkEnvelope(await executeRevision(project, revision.config, envelope, signal, (context) => { references = context; }), signal);
  await db.update(studioRevisions).set({ testedAt: new Date() }).where(and(eq(studioRevisions.projectId, project.id), eq(studioRevisions.version, revision.version)));
  return { output, references };
}

async function discover(request: IncomingMessage) {
  internal(request);
  const parsed = z.object({ url: z.string().max(2000) }).safeParse(await input(request));
  if (!parsed.success) throw new AppError(400, "Invalid endpoint URL.");
  const operator = process.env.VERBIND_SELF_HOSTED === "1";
  let pinned: Awaited<ReturnType<typeof pinEndpoint>>;
  try { pinned = await pinEndpoint(parsed.data.url, operator); }
  catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(422, "The endpoint host could not be resolved.");
  }
  if (!["https:", "http:"].includes(pinned.url.protocol)) return { verified: false };
  try {
    const { data } = await outboundJson(pinned.url.href, { method: "GET", operator, signal: AbortSignal.timeout(3500) });
    const formats = data && typeof data === "object" && "formats" in data && Array.isArray(data.formats) ? data.formats : [];
    return { verified: true, formats };
  } catch { return { verified: false }; }
}

let inferenceSlots = 0;
async function publicEndpoint(request: IncomingMessage, slug: string) {
  const token = request.headers.authorization?.match(/^Bearer ([\w-]{40,})$/)?.[1];
  limit(`ip:${request.socket.remoteAddress}`, 120);
  if (!token) throw new AppError(401, "An endpoint token is required.");
  const [authorized] = await db.select({ id: studioProjects.id }).from(endpointAccessTokens)
    .innerJoin(studioProjects, eq(studioProjects.id, endpointAccessTokens.projectId)).where(and(
      eq(studioProjects.slug, slug), eq(endpointAccessTokens.digest, digest(token)), isNull(endpointAccessTokens.revokedAt),
    ));
  if (!authorized) throw new AppError(401, "The endpoint token is invalid or revoked.");
  await takeQuota(`studio-public:${authorized.id}`, 40);
  const { project, revision } = await currentRelease(authorized.id);
  if (request.method === "GET") return { name: project.name, formats: revision.config.formats, protocol: "ECMA-430", transport: "ECMA-431" };
  const signal = AbortSignal.timeout(75_000);
  const envelope = await sdkEnvelope(await input(request), signal);
  if (inferenceSlots >= 8) throw new AppError(429, "The endpoint runtime is busy.");
  inferenceSlots++;
  try {
    const output = await executeRevision(project, revision.config, envelope, signal);
    const tokens = envelope.Submessages?.filter(({ Format }) => Format === "token") ?? [];
    return await sdkEnvelope(tokens.length ? { ...output, Submessages: [...(output.Submessages ?? []), ...tokens] } : output, signal);
  } finally { inferenceSlots--; }
}

const health = { ready: false };
const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const isNlip = /^\/e\/[a-z0-9-]+\/nlip$/.test(url.pathname);
  try {
    if (request.method === "GET" && url.pathname === "/internal/metrics") {
      internal(request);
      json(response, 200, await runtimeMetrics());
      return;
    }
    if (url.pathname === "/healthz") { json(response, health.ready ? 200 : 503, health); return; }
    if (request.method === "POST" && url.pathname === "/internal/studio-test") { json(response, 200, await studioTest(request)); return; }
    if (request.method === "POST" && url.pathname === "/internal/discover") { json(response, 200, await discover(request)); return; }
    if (request.method === "POST" && url.pathname === "/internal/run") {
      internal(request);
      const parsed = z.object({ runId: z.uuid() }).safeParse(await input(request));
      if (!parsed.success) throw new AppError(400, "Invalid run ID.");
      void processRun(parsed.data.runId).catch(() => {});
      json(response, 202, { accepted: true });
      return;
    }
    if (isNlip && ["GET", "POST"].includes(request.method ?? "")) {
      json(response, 200, await publicEndpoint(request, url.pathname.split("/")[2]));
      return;
    }
    throw new AppError(404, "Endpoint not found.");
  } catch (error) {
    const status = error instanceof AppError ? error.status : 500;
    const message = error instanceof AppError ? error.message : "The runtime could not complete the request.";
    if (!(error instanceof AppError)) console.error("Verbind runtime error", error instanceof Error ? error.name : "UnknownError");
    json(response, status, isNlip ? { MessageType: "Error", Format: "text", Subformat: "English", Content: message } : { error: message });
  }
});

server.requestTimeout = 90_000;
server.headersTimeout = 10_000;
const sockets = new WebSocketServer({ noServer: true, maxPayload: wireLimit, perMessageDeflate: false });
server.on("upgrade", (request, socket, head) => {
  if (process.env.VERBIND_ENABLE_FIXTURES !== "1" || !/^\/demo\/transit\/nlip\/ws(?:\/text)?$/.test(request.url ?? "")) { socket.destroy(); return; }
  sockets.handleUpgrade(request, socket, head, (websocket) => {
    websocket.on("error", () => {});
    websocket.on("message", (data, binary) => {
      try {
        const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        const response = transitResponse(validateEnvelope(binary ? decode(bytes) : JSON.parse(bytes.toString("utf8"))));
        websocket.send(binary ? encode(response) : JSON.stringify(response), { binary });
      } catch { websocket.close(1007, "Invalid NLIP message"); }
    });
  });
});

async function main() {
  await checkNlipSdk();
  const boss = await queue();
  await boss.work<{ runId: string }>(queueName, { localConcurrency: 6, batchSize: 8, pollingIntervalSeconds: 0.5 }, async (jobs) => {
    await Promise.all(jobs.map((job) => processRun(job.data.runId)));
  });
  await boss.work<{ runId: string }>(gatewayQueue, { localConcurrency: 4, batchSize: 6, pollingIntervalSeconds: 0.5 }, async (jobs) => {
    await Promise.all(jobs.map((job) => processRun(job.data.runId)));
  });
  await boss.work<{ runId: string }>(modelQueue, { localConcurrency: 2, pollingIntervalSeconds: 0.5 }, async (jobs) => {
    for (const job of jobs) await processRun(job.data.runId);
  });
  if (process.env.VERBIND_ENABLE_FIXTURES === "1") startAmqpFixture();
  health.ready = true;
  function expire() { void expireRecords().catch((error) => console.error("Verbind cleanup failed", error instanceof Error ? error.name : "UnknownError")); }
  const maintenance = setInterval(expire, 10 * 60_000).unref();
  expire();
  server.listen(Number(process.env.VERBIND_RUNTIME_PORT ?? 8090), process.env.VERBIND_RUNTIME_HOST ?? "127.0.0.1", () => {
    console.log(`Verbind runtime ready on port ${process.env.VERBIND_RUNTIME_PORT ?? 8090}`);
  });

  function stop() {
    health.ready = false;
    clearInterval(maintenance);
    server.close();
    for (const socket of sockets.clients) socket.terminate();
    void boss.stop({ graceful: true, timeout: 8000 }).finally(async () => {
      closeSdk();
      const { closeDatabase } = await import("../db");
      await closeDatabase();
      process.exit(0);
    });
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
void main().catch((error) => { closeSdk(); console.error(error); process.exitCode = 1; });
