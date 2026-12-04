import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "../../db";
import {
  agentConnections, identityProfiles, nlipMessages, packetRecords, runAttempts, runs, studioProjects, transferProposals, transfers, workSessions, workspaces,
} from "../../db/workspace";
import { defaultConsentPolicies, type Command, type Envelope, type Message } from "./contracts";
import { AppError, required } from "./errors";
import { credentialHeaders, openSecret, seal, type Actor } from "./identity";
import { exchange, mapParts, scrubEnvelope, scrubValue, validateEnvelope } from "./protocol";
import { takeQuota } from "./quotas";
import { enqueue, queue, wakeRuntime } from "./queue";
import { addEvent, connectedEndpoint, lockSession } from "./session";
import { sdkEnvelope } from "./sdk";
import { insertMessage, prepareParts, readArtifact, readMessage } from "./storage";
import { currentRelease, executeRevision } from "./studio";
import { assertDispatchConsent } from "./transfers";

type StartRun = Omit<Extract<Command, { type: "run.create" }>, "type">;
const activeRuns = new Set<string>();
const STALE_SENDING_MS = 120_000;

export async function createRun(actor: Actor, command: StartRun) {
  let envelope = validateEnvelope(command.envelope);
  const parts = [envelope, ...(envelope.Submessages ?? [])];
  if (parts.some(({ Format }) => Format === "token")) throw new AppError(422, "Credentials and conversation tokens are managed per agent connection.");
  const [wsRow] = await db.select({ consentPolicies: workspaces.consentPolicies }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).limit(1)
    .catch(() => [{ consentPolicies: defaultConsentPolicies }]);
  const policies = { ...defaultConsentPolicies, ...(wsRow?.consentPolicies ?? {}) };
  const hasLocation = parts.some(({ Format }) => Format === "location");
  const hasBinary = parts.some(({ Format }) => Format === "binary");
  if (command.shareIdentity && policies.identity === "deny") throw new AppError(403, "Sharing your identity card is blocked by your workspace consent rules.");
  if (hasLocation && policies.location === "deny") throw new AppError(403, "Sharing precise location is blocked by your workspace consent rules.");
  if (hasBinary && policies.binary === "deny") throw new AppError(403, "Sharing local media or files is blocked by your workspace consent rules.");
  const needsConfirmation =
    (command.shareIdentity && policies.identity === "ask") ||
    (hasLocation && policies.location === "ask") ||
    (hasBinary && policies.binary === "ask");
  if (needsConfirmation && !command.confirmedSensitive) {
    throw new AppError(422, "Review and confirm the sensitive data before sending.");
  }
  if (command.shareIdentity) {
    const [profile] = await db.select().from(identityProfiles).where(eq(identityProfiles.workspaceId, actor.workspaceId));
    if (!profile) throw new AppError(422, "Save an identity profile before sharing it.");
    envelope = { ...envelope, Submessages: [...(envelope.Submessages ?? []), {
      Format: "structured", Subformat: "json", Label: "Identity", Content: { name: profile.name, organization: profile.organization, email: profile.email },
    }] };
  }
  const boss = await queue();
  const [previous] = await db.select({ id: runs.id }).from(runs).innerJoin(workSessions, eq(runs.sessionId, workSessions.id))
    .where(and(eq(runs.sessionId, command.sessionId), eq(runs.commandId, command.commandId), eq(workSessions.workspaceId, actor.workspaceId)));
  if (previous) return previous.id;
  await takeQuota(`workspace-run:${actor.workspaceId}`, actor.guest ? 20 : 90);
  const prepared = await prepareParts(actor.workspaceId, envelope);
  const runId = await db.transaction(async (tx) => {
    const session = await lockSession(tx, actor, command.sessionId);
    const { endpoint } = await connectedEndpoint(tx, session.id, command.endpointId);
    const active = await tx.select({ id: runs.id }).from(runs).where(and(eq(runs.sessionId, session.id), inArray(runs.status, ["queued", "sending"]))).limit(12);
    if (active.length >= (actor.guest ? 8 : 12)) throw new AppError(429, "Wait for an active request to finish.");
    const [run] = await tx.insert(runs).values({ sessionId: session.id, endpointId: endpoint.id, commandId: command.commandId }).onConflictDoNothing().returning();
    if (!run) {
      const [duplicate] = await tx.select().from(runs).where(and(eq(runs.sessionId, session.id), eq(runs.commandId, command.commandId)));
      return required(duplicate).id;
    }
    await insertMessage(tx, run.id, "REQ", envelope, prepared);
    await addEvent(tx, session.id, { type: "run.queued", title: "Request queued", detail: endpoint.name, status: "Queued", runId: run.id });
    await enqueue(tx, boss, run.id);
    return run.id;
  });
  wakeRuntime(runId);
  return runId;
}

async function claimRun(runId: string) {
  const [entry] = await db.select({ run: runs, session: workSessions }).from(runs).innerJoin(workSessions, eq(runs.sessionId, workSessions.id)).where(eq(runs.id, runId));
  if (!entry) return null;
  const boss = await queue();
  return db.transaction(async (tx) => {
    const session = await lockSession(tx, { id: "runtime", workspaceId: entry.session.workspaceId, guest: false }, entry.session.id, true);
    const [run] = await tx.select().from(runs).where(eq(runs.id, runId)).for("update");
    if (!run || !["queued", "sending", "cancelling"].includes(run.status)) return null;
    if (run.status !== "queued") {
      if (run.status === "sending") {
        const [attempt] = await tx.select({ startedAt: runAttempts.startedAt }).from(runAttempts).where(eq(runAttempts.runId, run.id)).limit(1);
        const ageMs = attempt ? Date.now() - attempt.startedAt.getTime() : 0;
        if (ageMs < STALE_SENDING_MS) return null;
      }
      await tx.update(runs).set({ status: "delivery_unknown", error: "The worker stopped before confirming delivery.", finishedAt: new Date() }).where(eq(runs.id, run.id));
      await addEvent(tx, session.id, { type: "run.finished", title: "Delivery unknown", status: "Delivery unknown", runId });
      return null;
    }
    try {
      if (session.ended) throw new AppError(409, "The session ended.");
      const { endpoint, connection } = await connectedEndpoint(tx, session.id, run.endpointId);
      const [active] = await tx.select({ id: runs.id }).from(runs).where(and(
        eq(runs.sessionId, session.id), eq(runs.endpointId, endpoint.id), ne(runs.id, runId), inArray(runs.status, ["sending", "cancelling"]),
      )).limit(1);
      if (active) { await enqueue(tx, boss, runId, 1); return null; }
      const proposal = await assertDispatchConsent(tx, run, endpoint);
      let release: number | null = null;
      if (endpoint.studioProjectId) {
        const [studio] = await tx.select().from(studioProjects).where(eq(studioProjects.id, endpoint.studioProjectId));
        if (!studio?.activeRelease || studio.paused) throw new AppError(409, "The requested deployment is unavailable.");
        release = studio.activeRelease;
      }
      await tx.update(runs).set({ status: "sending", release }).where(eq(runs.id, runId));
      await tx.insert(runAttempts).values({ runId });
      if (proposal) await tx.update(transferProposals).set({ status: "sending" }).where(eq(transferProposals.id, proposal.id));
      await addEvent(tx, session.id, { type: "run.sending", title: "Sending request", detail: endpoint.name, status: "Sending", runId });
      return { session, run, endpoint, connection, proposal, release };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      await tx.update(runs).set({ status: "failed", error: error.message, finishedAt: new Date() }).where(eq(runs.id, runId));
      const [transfer] = await tx.select().from(transfers).where(eq(transfers.runId, runId));
      if (transfer) await tx.update(transferProposals).set({ status: "failed" }).where(eq(transferProposals.id, transfer.proposalId));
      await addEvent(tx, session.id, { type: "run.blocked", title: "Request blocked", detail: error.message, status: "Failed", runId });
      return null;
    }
  });
}

export async function processRun(runId: string) {
  if (activeRuns.has(runId)) return;
  activeRuns.add(runId);
  try {
    await executeRun(runId);
  } finally {
    activeRuns.delete(runId);
  }
}

async function executeRun(runId: string) {
  const job = await claimRun(runId);
  if (!job) return;
  const { session, run, endpoint, proposal, connection, release } = job;
  const controller = new AbortController();
  const watcher = setInterval(async () => {
    try {
      const [current] = await db.select({ status: runs.status }).from(runs).where(eq(runs.id, runId));
      if (current?.status === "cancelling") controller.abort();
    } catch {}
  }, 500).unref();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(endpoint.studioProjectId ? 75_000 : 20_000)]);
  const start = Date.now();
  let attempted = false;
  try {
    let envelope: Envelope;
    if (proposal) {
      envelope = proposal.payload;
      if (envelope.Format === "binary") {
        const source = envelope.Content as { artifactId: string };
        envelope = { ...envelope, Content: Buffer.from(await readArtifact(session.workspaceId, source.artifactId)).toString("base64") };
      }
      const parts = await prepareParts(session.workspaceId, envelope);
      await db.transaction((tx) => insertMessage(tx, runId, "REQ", envelope, parts));
    } else {
      const [request] = await db.select().from(nlipMessages).where(and(eq(nlipMessages.runId, runId), eq(nlipMessages.direction, "REQ")));
      envelope = await readMessage(session.workspaceId, required(request).id, request.messageType);
    }
    const key = `${session.id}:${endpoint.id}:${connection.generation}`;
    let tokens: Message[] = connection.peerTokens ? JSON.parse(openSecret(connection.peerTokens, key)) : [];
    const correlator = tokens.find(({ Subformat }) => Subformat === "conversation_verbind");
    if (!correlator && !endpoint.studioProjectId && (process.env.VERBIND_KEY_VERSION || process.env.VERBIND_ENCRYPTION_KEY_1)) {
      tokens = [...tokens, { Format: "token", Subformat: "conversation_verbind", Content: crypto.randomUUID() }];
    }
    const outbound = await sdkEnvelope(tokens.length ? { ...envelope, Submessages: [...(envelope.Submessages ?? []), ...tokens] } : envelope, signal);
    const headers = await credentialHeaders(session.workspaceId, endpoint.url);
    const secrets = [...Object.values(headers), ...Object.values(headers).map((value) => value.replace(/^Bearer /, "")), ...tokens.map(({ Content }) => String(Content))];
    const route = `${run.sourceLabel} → ${endpoint.name}`;
    const [capture] = await db.select({ paused: workSessions.capturePaused }).from(workSessions).where(eq(workSessions.id, session.id));
    if (!capture?.paused) await db.insert(packetRecords).values({
      runId, direction: "REQ", route, transport: endpoint.transport, size: Buffer.byteLength(JSON.stringify(outbound)),
      valid: true, envelope: scrubEnvelope(outbound, secrets),
    });
    await db.transaction(async (tx) => {
      await lockSession(tx, { id: "runtime", workspaceId: session.workspaceId, guest: false }, session.id);
      const { connection: current } = await connectedEndpoint(tx, session.id, endpoint.id);
      if (current.generation !== connection.generation) throw new AppError(409, "The agent connection changed before dispatch.");
      const [latest] = await tx.select({ status: runs.status }).from(runs).where(eq(runs.id, runId));
      if (latest?.status !== "sending") throw new AppError(409, "The request was cancelled before dispatch.");
      await assertDispatchConsent(tx, run, endpoint, true);
    });
    signal.throwIfAborted();
    attempted = true;
    let incoming: unknown;
    let size: number;
    let responseHeaders: Record<string, string> | undefined;
    if (endpoint.studioProjectId) {
      const deployed = await currentRelease(endpoint.studioProjectId, release);
      incoming = await executeRevision(deployed.project, deployed.revision.config, outbound, signal);
      size = Buffer.byteLength(JSON.stringify(incoming));
    } else {
      const outcome = await exchange(endpoint, outbound, headers, signal, key);
      incoming = outcome.data;
      size = outcome.size;
      responseHeaders = outcome.headers;
    }
    let result: Envelope;
    try { result = await sdkEnvelope(incoming, signal); }
    catch (error) {
      if (!capture?.paused) await db.insert(packetRecords).values({
        runId, direction: "RES", route: `${endpoint.name} → Client`, transport: endpoint.transport,
        size, elapsed: Date.now() - start, valid: false, headers: responseHeaders, envelope: { error: "The peer returned a malformed envelope." },
      });
      throw error;
    }
    const echoed = result.Submessages?.filter((part) => part.Format === "token") ?? [];
    const peerTokens = [...new Map([...tokens, ...echoed].map((part) => [part.Subformat, part])).values()].slice(0, 12);
    const resultSecrets = [...secrets, ...echoed.map(({ Content }) => String(Content))];
    const safe = mapParts({ ...result, Submessages: result.Submessages?.filter((part) => part.Format !== "token") }, (part) => ({
      ...part, Content: part.Format === "token" ? "[redacted]" : part.Format === "binary" ? part.Content : scrubValue(part.Content, resultSecrets),
    }));
    const parts = await prepareParts(session.workspaceId, safe);
    const tokenCipher = peerTokens.length && (process.env.VERBIND_KEY_VERSION || process.env.VERBIND_ENCRYPTION_KEY_1) ? seal(JSON.stringify(peerTokens), key) : null;
    await db.transaction(async (tx) => {
      await lockSession(tx, { id: "runtime", workspaceId: session.workspaceId, guest: false }, session.id, true);
      await insertMessage(tx, runId, "RES", safe, parts);
      await tx.update(runs).set({ status: "succeeded", finishedAt: new Date() }).where(eq(runs.id, runId));
      await tx.update(runAttempts).set({ finishedAt: new Date(), outcome: "succeeded" }).where(eq(runAttempts.runId, runId));
      await tx.update(agentConnections).set({ status: "connected", peerTokens: tokenCipher }).where(and(
        eq(agentConnections.sessionId, session.id), eq(agentConnections.endpointId, endpoint.id), eq(agentConnections.generation, connection.generation), ne(agentConnections.status, "disconnected"),
      ));
      if (proposal) await tx.update(transferProposals).set({ status: "delivered" }).where(eq(transferProposals.id, proposal.id));
      await addEvent(tx, session.id, {
        type: "run.finished", title: proposal ? "Transfer delivered" : "Response received", detail: endpoint.name, status: "Valid", runId,
      });
      if (!capture?.paused) await tx.insert(packetRecords).values({
        runId, direction: "RES", route: `${endpoint.name} → Client`, transport: endpoint.transport, size,
        elapsed: Date.now() - start, valid: true, headers: responseHeaders, envelope: scrubEnvelope(result, [...secrets, ...echoed.map(({ Content }) => String(Content))]),
      });
    });
  } catch (error) {
    const unknown = attempted && !(error instanceof AppError);
    const status = unknown ? "delivery_unknown" : controller.signal.aborted ? "cancelled" : "failed";
    const note = error instanceof AppError ? error.message : unknown ? "The connection ended before delivery could be confirmed." : "The request could not be started.";
    await db.transaction(async (tx) => {
      const [updated] = await tx.update(runs).set({ status, error: note, finishedAt: new Date() }).where(and(eq(runs.id, runId), ne(runs.status, "succeeded"))).returning();
      if (!updated) return;
      await tx.update(runAttempts).set({ finishedAt: new Date(), outcome: status }).where(eq(runAttempts.runId, runId));
      if (proposal) await tx.update(transferProposals).set({ status }).where(eq(transferProposals.id, proposal.id));
      await addEvent(tx, session.id, { type: "run.finished", title: unknown ? "Delivery unknown" : "Request failed", detail: note, status: unknown ? "Delivery unknown" : "Failed", runId });
    });
  } finally { clearInterval(watcher); }
}
