import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "../../db";
import { agentEndpoints, canvasEdges, capabilitySnapshots, consentDecisions, consentGrants, messageParts, nlipMessages, runs, transferProposals, transfers, workspaces } from "../../db/workspace";
import { defaultConsentPolicies, type Command, type Envelope, type Proposal } from "./contracts";
import { AppError, required } from "./errors";
import { digest, type Actor, type Tx } from "./identity";
import { enqueue, queue, wakeRuntime } from "./queue";
import { addEvent, connectedEndpoint, lockSession } from "./session";
import { fieldPath } from "./mapping";

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  return JSON.stringify(value);
}

function shape(value: unknown): unknown {
  if (value === null) return "null";
  if (Array.isArray(value)) return [...new Set(value.map((entry) => canonical(shape(entry))))].sort();
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, shape(entry)]));
  return typeof value;
}

async function matchingGrant(tx: Tx, proposal: typeof transferProposals.$inferSelect) {
  const [grant] = await tx.select().from(consentGrants).where(and(
    eq(consentGrants.sessionId, proposal.sessionId), eq(consentGrants.sourceId, proposal.sourceId),
    eq(consentGrants.destinationId, proposal.destinationId), eq(consentGrants.scope, proposal.scope), isNull(consentGrants.revokedAt),
  ));
  return grant;
}

export const proposalView = (proposal: typeof transferProposals.$inferSelect, covered = false): Proposal => ({
  id: proposal.id, sourceMessageId: proposal.sourceMessageId, sourceId: proposal.sourceId, destinationId: proposal.destinationId,
  edgeId: proposal.edgeId, status: proposal.status, digest: proposal.digest, payload: proposal.payload, covered,
});

export async function prepareProposal(tx: Tx, options: {
  sessionId: string; messageId: string; destinationId: string; position: number; edgeId?: string; fields?: string[];
}) {
  const { sessionId, messageId, destinationId, position, edgeId, fields } = options;
  const [record] = await tx.select({ run: runs, part: messageParts }).from(nlipMessages)
    .innerJoin(runs, eq(runs.id, nlipMessages.runId)).innerJoin(messageParts, eq(messageParts.messageId, nlipMessages.id))
    .where(and(eq(nlipMessages.id, messageId), eq(runs.sessionId, sessionId), eq(nlipMessages.direction, "RES"), eq(messageParts.position, position)));
  if (!record) throw new AppError(404, "Result not found in this session.");
  const sourceId = record.run.endpointId;
  if (sourceId === destinationId || record.part.format === "token") throw new AppError(422, "Choose another agent and a shareable result.");
  const { endpoint: destination } = await connectedEndpoint(tx, sessionId, destinationId);
  await connectedEndpoint(tx, sessionId, sourceId);
  const part = record.part;
  const [capability] = await tx.select({ formats: capabilitySnapshots.formats }).from(capabilitySnapshots).where(and(
    eq(capabilitySnapshots.endpointId, destinationId), gt(capabilitySnapshots.expiresAt, new Date()),
  )).orderBy(desc(capabilitySnapshots.createdAt)).limit(1);
  if (!(capability?.formats ?? ["text"]).includes(part.format)) throw new AppError(422, "The destination does not declare support for this format.");
  let content: unknown = part.artifactId ? { artifactId: part.artifactId } : part.content;
  if (fields?.length) {
    if (part.format !== "structured") throw new AppError(422, "Field selection requires a structured result.");
    const selected: Record<string, unknown> = {};
    for (const field of [...new Set(fields)].sort()) {
      const parts = fieldPath(field);
      if (parts.length !== 1) throw new AppError(422, "Select top-level fields from this result.");
      const name = parts[0];
      if (!content || typeof content !== "object" || !Object.hasOwn(content, name)) throw new AppError(422, "One of the selected fields is missing.");
      selected[name] = (content as Record<string, unknown>)[name];
    }
    content = selected;
  }
  const payload: Envelope = { Format: part.format, Subformat: part.subformat, Content: content, ...(part.label ? { Label: part.label } : {}) };
  const hash = digest(canonical({ sourceMessageId: messageId, destination: destination.url, payload }));
  const scope = digest(canonical({ format: part.format, subformat: part.subformat, shape: shape(content), destination: destination.url }));
  const [saved] = await tx.insert(transferProposals).values({
    sessionId, edgeId, sourceMessageId: messageId, sourceId, destinationId, payload, digest: hash, scope, destinationUrl: destination.url,
  }).onConflictDoNothing().returning();
  if (saved) {
    if (edgeId) await addEvent(tx, sessionId, { type: "transfer.suggested", title: "Transfer available", detail: destination.name, status: "Pending" });
    return proposalView(saved, Boolean(await matchingGrant(tx, saved)));
  }
  const [existing] = await tx.select().from(transferProposals).where(and(
    eq(transferProposals.sessionId, sessionId), eq(transferProposals.sourceMessageId, messageId),
    eq(transferProposals.destinationId, destinationId), eq(transferProposals.digest, hash),
  ));
  return proposalView(required(existing), Boolean(await matchingGrant(tx, existing)));
}

export async function requestProposal(actor: Actor, command: Extract<Command, { type: "transfer.propose" }>) {
  const [wsRow] = await db.select({ consentPolicies: workspaces.consentPolicies }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).limit(1)
    .catch(() => [{ consentPolicies: defaultConsentPolicies }]);
  const policies = { ...defaultConsentPolicies, ...(wsRow?.consentPolicies ?? {}) };
  if (policies.transfer === "deny") throw new AppError(403, "Cross-agent transfers are blocked by your workspace consent rules.");
  return db.transaction(async (tx) => {
    await lockSession(tx, actor, command.sessionId);
    return prepareProposal(tx, command);
  });
}

export async function decideTransfer(actor: Actor, command: Extract<Command, { type: "transfer.decide" }>) {
  if (command.decision !== "deny") {
    const [wsRow] = await db.select({ consentPolicies: workspaces.consentPolicies }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).limit(1)
      .catch(() => [{ consentPolicies: defaultConsentPolicies }]);
    const policies = { ...defaultConsentPolicies, ...(wsRow?.consentPolicies ?? {}) };
    if (policies.transfer === "deny") throw new AppError(403, "Cross-agent transfers are blocked by your workspace consent rules.");
  }
  const boss = command.decision === "deny" ? null : await queue();
  const outcome = await db.transaction(async (tx) => {
    const session = await lockSession(tx, actor, command.sessionId);
    const [proposal] = await tx.select().from(transferProposals).where(and(
      eq(transferProposals.sessionId, session.id), eq(transferProposals.id, command.proposalId),
    )).for("update");
    required(proposal);
    if (proposal.digest !== command.digest) throw new AppError(409, "The payload changed. Review it again.");
    const [previous] = await tx.select().from(consentDecisions).where(eq(consentDecisions.proposalId, proposal.id));
    if (previous) {
      if (previous.decision !== command.decision) throw new AppError(409, "A decision was already recorded.");
      const [transfer] = await tx.select().from(transfers).where(eq(transfers.proposalId, proposal.id));
      return { id: proposal.id, runId: transfer?.runId };
    }
    if (proposal.status !== "pending") throw new AppError(409, "The transfer is no longer available.");
    const { endpoint: target } = await connectedEndpoint(tx, session.id, proposal.destinationId);
    const { endpoint: source } = await connectedEndpoint(tx, session.id, proposal.sourceId);
    if (target.url !== proposal.destinationUrl) throw new AppError(409, "Review the transfer again. The destination changed.");
    const detail = `${source.name} → ${target.name}`;
    if (command.decision === "deny") {
      await tx.insert(consentDecisions).values({ proposalId: proposal.id, decision: command.decision, actor: actor.id });
      await tx.update(transferProposals).set({ status: "denied" }).where(eq(transferProposals.id, proposal.id));
      await addEvent(tx, session.id, { type: "transfer.denied", title: "Transfer denied", detail, status: "Denied" });
      return { id: proposal.id };
    }
    let grant = command.decision === "once" ? undefined : await matchingGrant(tx, proposal);
    if (!grant && command.decision === "session") {
      [grant] = await tx.insert(consentGrants).values({
        sessionId: session.id, sourceId: proposal.sourceId, destinationId: proposal.destinationId, scope: proposal.scope,
        title: proposal.payload.Label ?? proposal.payload.Subformat,
      }).returning();
    }
    if (!grant && command.decision === "grant") throw new AppError(409, "The session grant is no longer active.");
    await tx.insert(consentDecisions).values({ proposalId: proposal.id, decision: command.decision, actor: actor.id, grantId: grant?.id });
    const [run] = await tx.insert(runs).values({ sessionId: session.id, endpointId: target.id, commandId: proposal.id, sourceLabel: source.name }).returning();
    await tx.insert(transfers).values({ proposalId: proposal.id, runId: run.id });
    await tx.update(transferProposals).set({ status: "queued" }).where(eq(transferProposals.id, proposal.id));
    await addEvent(tx, session.id, { type: "transfer.approved", title: "Transfer approved", detail, status: grant ? "Allowed for session" : "Allowed once", runId: run.id });
    await enqueue(tx, required(boss), run.id);
    return { id: proposal.id, runId: run.id };
  });
  if (outcome.runId) wakeRuntime(outcome.runId);
  return outcome;
}

export async function assertDispatchConsent(tx: Tx, run: typeof runs.$inferSelect, endpoint: typeof agentEndpoints.$inferSelect, sending = false) {
  const [receipt] = await tx.select({ proposal: transferProposals, decision: consentDecisions })
    .from(transfers).innerJoin(transferProposals, eq(transfers.proposalId, transferProposals.id))
    .innerJoin(consentDecisions, eq(consentDecisions.proposalId, transferProposals.id))
    .where(eq(transfers.runId, run.id));
  if (!receipt) return null;
  const { proposal, decision } = receipt;
  if (proposal.status !== (sending ? "sending" : "queued") || decision.decision === "deny" || proposal.destinationUrl !== endpoint.url ||
      digest(canonical({ sourceMessageId: proposal.sourceMessageId, destination: endpoint.url, payload: proposal.payload })) !== proposal.digest) {
    throw new AppError(409, "The approved transfer is no longer valid.");
  }
  await connectedEndpoint(tx, run.sessionId, proposal.sourceId);
  if (proposal.edgeId) {
    const [edge] = await tx.select().from(canvasEdges).where(eq(canvasEdges.id, proposal.edgeId));
    if (!edge) throw new AppError(409, "The route was removed.");
  }
  if (decision.grantId) {
    const [grant] = await tx.select().from(consentGrants).where(and(eq(consentGrants.id, decision.grantId), isNull(consentGrants.revokedAt)));
    if (!grant) throw new AppError(409, "The session grant was revoked.");
  }
  return proposal;
}
