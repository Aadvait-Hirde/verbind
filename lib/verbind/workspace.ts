import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  agentConnections, agentEndpoints, artifacts, canvasEdges, canvasNodes, capabilitySnapshots, consentGrants, credentialVersions,
  deploymentReleases, identityProfiles, nlipMessages, packetRecords, runs, sessionEvents,
  studioProjects, studioRevisions, transferProposals, workSessions, workspaceMembers, workspaces,
} from "../../db/workspace";
import { defaultConsentPolicies, emptyProfile, emptySession, formatSchema, type Agent, type Command, type CommandResult, type ConsentPolicies, type Transport, type Workspace, type WorkspaceSession } from "./contracts";
import { endpointUrl } from "./egress";
import { AppError, required, runtimeFailure } from "./errors";
import { listWorkspaces, saveCredential, type Actor, type Tx } from "./identity";
import { packetOrder } from "./history";
import { closeSocket } from "./protocol";
import { createRun } from "./runs";
import { addEvent, connectedEndpoint, lockSession } from "./session";
import { displayPartsMap } from "./storage";
import { projectView, studioCommand } from "./studio";
import { decideTransfer, proposalView, requestProposal } from "./transfers";
import { startDemo } from "./demo";
import { configureWorkspace } from "./workspace-setup";

const capabilityLifetime = 7 * 24 * 60 * 60 * 1000;
const toTime = (date: Date) => date.toISOString();

export async function latestCapability(endpointId: string, query: Tx | typeof db = db) {
  const [capability] = await query.select().from(capabilitySnapshots).where(eq(capabilitySnapshots.endpointId, endpointId)).orderBy(desc(capabilitySnapshots.createdAt), desc(capabilitySnapshots.id)).limit(1);
  return capability && capability.expiresAt > new Date() ? capability : undefined;
}

function agentView(endpoint: typeof agentEndpoints.$inferSelect, capability?: typeof capabilitySnapshots.$inferSelect, status?: string): Agent {
  return { id: endpoint.id, name: endpoint.name, url: endpoint.url, transport: endpoint.transport,
    source: endpoint.source, description: endpoint.description, formats: capability?.formats ?? ["text"],
    capabilitySource: capability?.origin ?? "Baseline text", capabilityVerified: capability?.verified ?? false,
    capabilityExpiry: capability?.expiresAt.toISOString(), status, catalogKey: endpoint.catalogKey ?? undefined,
  };
}

export async function workspaceSnapshot(actor: Actor, requested?: string | null): Promise<Workspace> {
  const [sessions, endpoints, projects, profiles, credentials, activeGrants, spaces, connCounts, runCounts, workspaceRow] = await Promise.all([
    db.select().from(workSessions).where(eq(workSessions.workspaceId, actor.workspaceId)).orderBy(desc(workSessions.createdAt)).limit(100),
    db.select().from(agentEndpoints).where(eq(agentEndpoints.workspaceId, actor.workspaceId)).orderBy(desc(agentEndpoints.createdAt)).limit(100),
    db.select().from(studioProjects).where(and(eq(studioProjects.workspaceId, actor.workspaceId), sql`${studioProjects.slug} not like 'demo-%'`)).orderBy(desc(studioProjects.updatedAt)).limit(100),
    db.select().from(identityProfiles).where(eq(identityProfiles.workspaceId, actor.workspaceId)),
    db.select({ endpointUrl: credentialVersions.endpointUrl }).from(credentialVersions).where(and(eq(credentialVersions.workspaceId, actor.workspaceId), isNull(credentialVersions.retiredAt))),
    db.select({ id: consentGrants.id, sessionId: consentGrants.sessionId, title: consentGrants.title, destination: agentEndpoints.name })
      .from(consentGrants).innerJoin(workSessions, eq(workSessions.id, consentGrants.sessionId))
      .leftJoin(agentEndpoints, eq(agentEndpoints.id, consentGrants.destinationId))
      .where(and(eq(workSessions.workspaceId, actor.workspaceId), isNull(consentGrants.revokedAt)))
      .orderBy(desc(consentGrants.createdAt)).limit(200),
    listWorkspaces(actor),
    db.select({ sessionId: agentConnections.sessionId, count: sql<number>`count(*)::int` })
      .from(agentConnections).where(and(eq(agentConnections.workspaceId, actor.workspaceId), ne(agentConnections.status, "disconnected")))
      .groupBy(agentConnections.sessionId),
    db.select({ sessionId: runs.sessionId, count: sql<number>`count(*)::int` })
      .from(runs).innerJoin(workSessions, eq(workSessions.id, runs.sessionId))
      .where(eq(workSessions.workspaceId, actor.workspaceId)).groupBy(runs.sessionId),
    db.select({ consentPolicies: workspaces.consentPolicies }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).limit(1)
      .catch(() => [{ consentPolicies: defaultConsentPolicies }]),
  ]);
  const agentCountBySession = new Map(connCounts.map(({ sessionId, count }) => [sessionId, count]));
  const runCountBySession = new Map(runCounts.map(({ sessionId, count }) => [sessionId, count]));
  const grantsBySession = new Map<string, WorkspaceSession["grants"]>();
  for (const { sessionId, destination, ...grant } of activeGrants) {
    grantsBySession.set(sessionId, [...(grantsBySession.get(sessionId) ?? []), { ...grant, destination: destination ?? "Disconnected agent" }]);
  }
  let selected = sessions.find(({ id }) => id === requested) ?? sessions[0];
  if (requested && !sessions.some(({ id }) => id === requested)) {
    const [found] = await db.select().from(workSessions).where(and(eq(workSessions.id, requested), eq(workSessions.workspaceId, actor.workspaceId)));
    if (found) {
      selected = found;
      sessions.push(found);
    }
  }
  const snapshots = endpoints.length ? await db.selectDistinctOn([capabilitySnapshots.endpointId]).from(capabilitySnapshots)
    .where(inArray(capabilitySnapshots.endpointId, endpoints.map(({ id }) => id)))
    .orderBy(capabilitySnapshots.endpointId, desc(capabilitySnapshots.createdAt), desc(capabilitySnapshots.id)) : [];
  const capabilityByEndpoint = new Map(snapshots.filter((snapshot) => snapshot.expiresAt > new Date()).map((snapshot) => [snapshot.endpointId, snapshot]));
  const [directoryDetails, deployments, detail] = await Promise.all([
    Promise.resolve(endpoints.map((endpoint) => agentView(endpoint, capabilityByEndpoint.get(endpoint.id)))),
    Promise.all(projects.map(async (project) => {
      const [[revision], releases] = await Promise.all([
        db.select().from(studioRevisions).where(and(eq(studioRevisions.projectId, project.id), eq(studioRevisions.version, project.currentRevision))),
        db.select().from(deploymentReleases).where(eq(deploymentReleases.projectId, project.id)).orderBy(desc(deploymentReleases.number)).limit(25),
      ]);
      const view = projectView(project, required(revision), releases);
      const referenceFiles = view.referenceIds?.length ? await db.select({ id: artifacts.id, name: artifacts.name }).from(artifacts)
        .where(and(eq(artifacts.workspaceId, actor.workspaceId), inArray(artifacts.id, view.referenceIds))) : undefined;
      return { ...view, referenceFiles };
    })),
    selected ? sessionDetail(selected, capabilityByEndpoint) : Promise.resolve(undefined),
  ]);
  const policies: ConsentPolicies = { ...defaultConsentPolicies, ...(workspaceRow[0]?.consentPolicies ?? {}) };
  return { id: actor.workspaceId, activeId: selected?.id ?? "", profile: profiles[0] ?? emptyProfile, deployments,
    guest: actor.guest, directory: directoryDetails, credentialUrls: credentials.map(({ endpointUrl }) => endpointUrl), spaces,
    policies, modelAvailable: Boolean(process.env.VERBIND_MODEL_URL),
    sessions: sessions.map((row) => row.id === selected?.id && detail ? {
      ...detail, agentCount: detail.agents.length, runCount: runCountBySession.get(row.id) ?? detail.runs.length,
    } : {
      ...emptySession(row.id, row.name), ended: row.ended, demo: row.demo, sequence: row.eventSequence,
      grants: grantsBySession.get(row.id) ?? [],
      agentCount: agentCountBySession.get(row.id) ?? 0,
      runCount: runCountBySession.get(row.id) ?? 0,
    }),
  };
}

async function sessionDetail(session: typeof workSessions.$inferSelect, capabilities: Map<string, typeof capabilitySnapshots.$inferSelect>): Promise<WorkspaceSession> {
  const scope = eq(runs.sessionId, session.id);
  const [connected, nodes, edges, proposals, grants, messages, events, packets, runList] = await Promise.all([
    db.select().from(agentConnections).innerJoin(agentEndpoints, eq(agentConnections.endpointId, agentEndpoints.id))
      .where(and(eq(agentConnections.sessionId, session.id), ne(agentConnections.status, "disconnected"))),
    db.select().from(canvasNodes).where(eq(canvasNodes.sessionId, session.id)),
    db.select().from(canvasEdges).where(eq(canvasEdges.sessionId, session.id)),
    db.select().from(transferProposals).where(eq(transferProposals.sessionId, session.id)).orderBy(desc(transferProposals.createdAt)).limit(100),
    db.select().from(consentGrants).where(and(eq(consentGrants.sessionId, session.id), isNull(consentGrants.revokedAt))),
    db.select({ id: nlipMessages.id, runId: runs.id, endpointId: runs.endpointId, type: nlipMessages.messageType })
      .from(nlipMessages).innerJoin(runs, eq(runs.id, nlipMessages.runId))
      .where(and(scope, eq(nlipMessages.direction, "RES"))).orderBy(desc(nlipMessages.createdAt)).limit(60),
    db.select().from(sessionEvents).where(eq(sessionEvents.sessionId, session.id)).orderBy(desc(sessionEvents.sequence)).limit(100),
    db.select({ packet: packetRecords }).from(packetRecords).innerJoin(runs, eq(runs.id, packetRecords.runId))
      .where(scope).orderBy(...packetOrder).limit(150),
    db.select({ id: runs.id, endpointId: runs.endpointId, status: runs.status, error: runs.error }).from(runs).where(scope).orderBy(desc(runs.createdAt)).limit(100),
  ]);
  const partsByMessage = await displayPartsMap(messages.map(({ id }) => id));
  const agents = connected.map(({ agent_endpoints: endpoint, agent_connections: connection }) => agentView(endpoint, capabilities.get(endpoint.id), connection.status));
  return {
    id: session.id, name: session.name, demo: session.demo, ended: session.ended, sequence: session.eventSequence,
    graphRevision: session.graphRevision, capturePaused: session.capturePaused, viewport: session.viewport ?? undefined, agents, nodes: nodes.filter((node) => agents.some(({ id }) => id === node.endpointId)), edges,
    activity: events.map((event) => ({ id: String(event.sequence), time: toTime(event.createdAt), title: event.title, detail: event.detail, status: event.status, runId: event.runId ?? undefined })),
    packets: packets.map(({ packet }) => ({ id: packet.id, runId: packet.runId, direction: packet.direction, time: toTime(packet.createdAt),
      transport: packet.transport as Transport, route: packet.route, size: packet.size, valid: packet.valid, envelope: packet.envelope,
      elapsed: packet.elapsed ?? undefined, headers: packet.headers ?? undefined })),
    grants: grants.map((grant) => ({ id: grant.id, title: grant.title, destination: agents.find(({ id }) => id === grant.destinationId)?.name ?? "Disconnected agent" })),
    proposals: proposals.map((proposal) => proposalView(proposal, grants.some((grant) => grant.sourceId === proposal.sourceId &&
      grant.destinationId === proposal.destinationId && grant.scope === proposal.scope))),
    results: messages.map(({ type, ...message }) => ({ ...message, type: type ?? undefined, parts: partsByMessage.get(message.id) ?? [] })),
    runs: runList,
  };
}

export async function connectEndpoint(tx: Tx, sessionId: string, endpoint: typeof agentEndpoints.$inferSelect, position?: { x: number; y: number }) {
  const [existing] = await tx.select().from(agentConnections).where(and(eq(agentConnections.sessionId, sessionId), eq(agentConnections.endpointId, endpoint.id)));
  if (existing && existing.status !== "disconnected") return;
  await tx.insert(agentConnections).values({ sessionId, endpointId: endpoint.id, workspaceId: endpoint.workspaceId }).onConflictDoUpdate({
    target: [agentConnections.sessionId, agentConnections.endpointId],
    set: { status: "ready", generation: sql`${agentConnections.generation} + 1`, peerTokens: null },
  });
  const current = await tx.select({ id: canvasNodes.endpointId }).from(canvasNodes).where(eq(canvasNodes.sessionId, sessionId));
  const count = current.length;
  const x = position ? Math.round(position.x) : 40 + (count % 3) * 380;
  const y = position ? Math.round(position.y) : 90 + Math.floor(count / 3) * 250;
  if (position) {
    await tx.insert(canvasNodes).values({ sessionId, endpointId: endpoint.id, x, y })
      .onConflictDoUpdate({ target: [canvasNodes.sessionId, canvasNodes.endpointId], set: { x, y } });
  } else {
    await tx.insert(canvasNodes).values({ sessionId, endpointId: endpoint.id, x, y }).onConflictDoNothing();
  }
  await tx.update(workSessions).set({ graphRevision: sql`${workSessions.graphRevision} + 1` }).where(eq(workSessions.id, sessionId));
  await addEvent(tx, sessionId, { type: "agent.connected", title: "Endpoint added", detail: endpoint.name, status: "Ready" });
}

export async function executeCommand(actor: Actor, command: Command): Promise<CommandResult> {
  if (command.type === "workspace.configure") return configureWorkspace(actor, command);
  if (command.type === "workspace.delete") return deleteWorkspace(actor, command.workspaceId);
  if (command.type === "workspace.policies") {
    if (actor.guest) throw new AppError(403, "Sign in to update consent policies.");
    await db.update(workspaces).set({ consentPolicies: command.policies }).where(eq(workspaces.id, actor.workspaceId));
    return {};
  }
  if (command.type === "demo") return startDemo(actor, command.commandId);
  if (command.type === "run.create") return { runId: await createRun(actor, command) };
  if (command.type === "transfer.propose") return { proposal: await requestProposal(actor, command) };
  if (command.type === "transfer.decide") return decideTransfer(actor, command);
  if (command.type.startsWith("studio.")) return studioCommand(actor, command as Extract<Command, { type: `studio.${string}` }>);
  if (command.type === "agent.update") return updateAgent(actor, command);
  if (command.type === "agent.delete") return deleteAgent(actor, command.endpointId);
  if (command.type === "agent.discover") return refreshAgentDiscovery(actor, command.endpointId);
  if (command.type === "profile.save") {
    if (actor.guest) throw new AppError(403, "Sign in to save a profile.");
    await db.insert(identityProfiles).values({ workspaceId: actor.workspaceId, ...command.profile })
      .onConflictDoUpdate({ target: identityProfiles.workspaceId, set: command.profile });
    return {};
  }
  if (command.type === "credential.set") {
    const url = endpointUrl(command.url, process.env.VERBIND_SELF_HOSTED === "1");
    await db.transaction((tx) => saveCredential(tx, actor, url.href, command.token, command.header));
    return {};
  }
  if (command.type === "session.create") {
    if (actor.guest) throw new AppError(403, "Sign in to create a workspace session.");
    const [session] = await db.insert(workSessions).values({ workspaceId: actor.workspaceId, name: command.name ?? "New Session" }).returning();
    return { sessionId: session.id };
  }
  if (command.type === "session.delete") return deleteSession(actor, command.sessionId);
  if (!("sessionId" in command)) throw new AppError(400, "Unsupported command.");
  const discovery = command.type === "agent.connect" && command.url && !actor.guest
    ? await discover(command.url, command.manifest?.address, command.manifest?.formats, command.manifest?.textFrames) : undefined;
  return db.transaction(async (tx) => {
    const session = await lockSession(tx, actor, command.sessionId, command.type === "session.end" || command.type === "session.rename");
    let createdId: string | undefined;
    if (command.type === "agent.connect") {
      let endpoint: typeof agentEndpoints.$inferSelect | undefined;
      if (command.endpointId) {
        [endpoint] = await tx.select().from(agentEndpoints).where(and(eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.id, command.endpointId)));
      } else if (discovery) {
        [endpoint] = await tx.insert(agentEndpoints).values({
          workspaceId: actor.workspaceId, name: command.manifest?.name ?? discovery.name,
          description: command.manifest?.description ?? "External NLIP endpoint", url: discovery.url, source: "External",
          transport: discovery.transport, binding: { address: command.manifest?.address, textFrames: command.manifest?.textFrames },
        }).onConflictDoNothing().returning();
        if (!endpoint) [endpoint] = await tx.select().from(agentEndpoints).where(and(eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.url, discovery.url)));
        if (endpoint?.source === "External") await tx.insert(capabilitySnapshots).values({
          endpointId: endpoint.id, formats: discovery.formats, origin: discovery.origin, verified: discovery.verified,
          expiresAt: new Date(Date.now() + capabilityLifetime),
        });
      }
      if (actor.guest && endpoint?.source !== "Demo" && !(endpoint?.studioProjectId && endpoint.catalogKey)) throw new AppError(403, "Guest sessions use the travel demo endpoints.");
      if (endpoint?.studioProjectId) {
        const [project] = await tx.select().from(studioProjects).where(eq(studioProjects.id, endpoint.studioProjectId));
        if (!project?.activeRelease || project.paused) throw new AppError(409, "This deployment is unavailable.");
      }
      const targetEndpoint = required(endpoint);
      if (command.token) await saveCredential(tx, actor, targetEndpoint.url, command.token);
      const pos = command.x !== undefined && command.y !== undefined ? { x: command.x, y: command.y } : undefined;
      await connectEndpoint(tx, session.id, targetEndpoint, pos);
      createdId = targetEndpoint.id;
    } else if (command.type === "session.rename") {
      await tx.update(workSessions).set({ name: command.name }).where(eq(workSessions.id, session.id));
    } else if (command.type === "agent.disconnect") {
      const { connection } = await connectedEndpoint(tx, session.id, command.endpointId);
      await tx.update(agentConnections).set({ status: "disconnected", peerTokens: null, generation: connection.generation + 1 }).where(and(
        eq(agentConnections.sessionId, session.id), eq(agentConnections.endpointId, command.endpointId)));
      await tx.update(consentGrants).set({ revokedAt: new Date() }).where(and(eq(consentGrants.sessionId, session.id), or(
        eq(consentGrants.sourceId, command.endpointId), eq(consentGrants.destinationId, command.endpointId))));
      await tx.delete(canvasEdges).where(and(eq(canvasEdges.sessionId, session.id), or(
        eq(canvasEdges.sourceId, command.endpointId), eq(canvasEdges.destinationId, command.endpointId))));
      await tx.update(transferProposals).set({ status: "revoked" }).where(and(eq(transferProposals.sessionId, session.id),
        inArray(transferProposals.status, ["queued", "pending"]), or(eq(transferProposals.sourceId, command.endpointId), eq(transferProposals.destinationId, command.endpointId))));
      await tx.update(workSessions).set({ graphRevision: session.graphRevision + 1 }).where(eq(workSessions.id, session.id));
      closeSocket(`${session.id}:${command.endpointId}:${connection.generation}`);
    } else if (command.type === "session.end") {
      if (session.ended) return {};
      await tx.update(workSessions).set({ ended: true }).where(eq(workSessions.id, session.id));
      await tx.update(consentGrants).set({ revokedAt: new Date() }).where(and(eq(consentGrants.sessionId, session.id), isNull(consentGrants.revokedAt)));
      await tx.update(runs).set({ status: "cancelled", finishedAt: new Date() }).where(and(eq(runs.sessionId, session.id), eq(runs.status, "queued")));
      await tx.update(runs).set({ status: "cancelling" }).where(and(eq(runs.sessionId, session.id), eq(runs.status, "sending")));
      await tx.update(transferProposals).set({ status: "revoked" }).where(and(eq(transferProposals.sessionId, session.id), inArray(transferProposals.status, ["queued", "pending"])));
    } else if (command.type === "canvas.viewport") {
      await tx.update(workSessions).set({ viewport: command.viewport }).where(eq(workSessions.id, session.id));
      return {};
    } else if (command.type === "capture.set") {
      await tx.update(workSessions).set({ capturePaused: command.paused }).where(eq(workSessions.id, session.id));
    } else if (command.type === "run.cancel") {
      await tx.update(runs).set({ status: sql`case when ${runs.status} = 'queued' then 'cancelled' else 'cancelling' end` })
        .where(and(eq(runs.sessionId, session.id), eq(runs.id, command.runId), inArray(runs.status, ["queued", "sending"])));
    } else if (command.type === "grant.revoke") {
      const [grant] = await tx.update(consentGrants).set({ revokedAt: new Date() }).where(and(eq(consentGrants.id, command.grantId), eq(consentGrants.sessionId, session.id))).returning();
      required(grant, "Grant not found.");
    } else {
      if (command.revision !== session.graphRevision) throw new AppError(409, "The canvas changed. Reload the graph before editing.");
      if (command.type === "node.move") {
        await connectedEndpoint(tx, session.id, command.endpointId);
        await tx.update(canvasNodes).set({ x: Math.round(command.x), y: Math.round(command.y) })
          .where(and(eq(canvasNodes.sessionId, session.id), eq(canvasNodes.endpointId, command.endpointId)));
      } else if (command.type === "canvas.layout") {
        await savePositions(tx, session.id, command.positions);
      } else if (command.type === "route.create") {
        if (command.sourceId === command.destinationId || command.format === "token") throw new AppError(422, "Choose two different agents and a shareable format.");
        await connectedEndpoint(tx, session.id, command.sourceId);
        await connectedEndpoint(tx, session.id, command.destinationId);
        for (const id of [command.sourceId, command.destinationId]) {
          const capability = await latestCapability(id, tx);
          if (!(capability?.formats ?? ["text"]).includes(command.format)) throw new AppError(422, "The selected ports do not share this NLIP format.");
        }
        await tx.insert(canvasEdges).values({ sessionId: session.id, sourceId: command.sourceId, destinationId: command.destinationId, format: command.format }).onConflictDoNothing();
      } else if (command.type === "route.remove") {
        const [edge] = await tx.select().from(canvasEdges).where(and(eq(canvasEdges.sessionId, session.id), eq(canvasEdges.id, command.edgeId)));
        required(edge);
        await tx.update(transferProposals).set({ status: "revoked" }).where(and(eq(transferProposals.edgeId, edge.id), inArray(transferProposals.status, ["queued", "pending"])));
        await tx.update(consentGrants).set({ revokedAt: new Date() }).where(and(
          eq(consentGrants.sessionId, session.id), eq(consentGrants.sourceId, edge.sourceId), eq(consentGrants.destinationId, edge.destinationId), isNull(consentGrants.revokedAt)));
        await tx.delete(canvasEdges).where(eq(canvasEdges.id, edge.id));
      }
      await tx.update(workSessions).set({ graphRevision: session.graphRevision + 1 }).where(eq(workSessions.id, session.id));
    }
    await addEvent(tx, session.id, { type: command.type, title: ({
      "agent.connect": "Endpoint saved", "agent.disconnect": "Agent disconnected", "session.end": "Session ended", "session.rename": "Session renamed",
      "capture.set": "Packet capture updated", "run.cancel": "Cancellation requested", "grant.revoke": "Session grant revoked",
      "node.move": "Canvas position saved", "canvas.layout": "Canvas positions saved", "route.create": "Route created", "route.remove": "Route removed",
    } as Record<string, string>)[command.type] ?? "Workspace changed" });
    return createdId ? { id: createdId } : {};
  });
}

async function savePositions(tx: Tx, sessionId: string, positions: { endpointId: string; x: number; y: number }[]) {
  const ids = positions.map(({ endpointId }) => endpointId);
  const connected = await tx.select({ id: agentConnections.endpointId }).from(agentConnections).where(and(
    eq(agentConnections.sessionId, sessionId), inArray(agentConnections.endpointId, ids), ne(agentConnections.status, "disconnected"),
  ));
  if (connected.length !== positions.length) throw new AppError(409, "The agents on the canvas changed. Try again.");
  const coordinate = (axis: "x" | "y") => sql`case ${canvasNodes.endpointId} ${sql.join(positions.map((position) =>
    sql`when ${position.endpointId}::uuid then ${Math.round(position[axis])}::integer`), sql` `)} else ${canvasNodes[axis]} end`;
  await tx.update(canvasNodes).set({ x: coordinate("x"), y: coordinate("y") }).where(and(
    eq(canvasNodes.sessionId, sessionId), inArray(canvasNodes.endpointId, ids),
  ));
}

async function updateAgent(actor: Actor, command: Extract<Command, { type: "agent.update" }>): Promise<CommandResult> {
  if (actor.guest) throw new AppError(403, "Sign in to edit endpoints.");
  return db.transaction(async (tx) => {
    const [endpoint] = await tx.select().from(agentEndpoints).where(and(
      eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.id, command.endpointId),
    )).for("update");
    required(endpoint, "Endpoint not found.");
    await tx.update(agentEndpoints).set({
      name: command.name,
      ...(command.description !== undefined ? { description: command.description } : {}),
    }).where(eq(agentEndpoints.id, endpoint.id));
    if (command.formats && endpoint.source === "External") {
      await tx.insert(capabilitySnapshots).values({
        endpointId: endpoint.id, formats: [...new Set(command.formats)], origin: "Manual configuration",
        verified: false, expiresAt: new Date(Date.now() + capabilityLifetime),
      });
    }
    return { id: endpoint.id };
  });
}

async function deleteAgent(actor: Actor, endpointId: string): Promise<CommandResult> {
  if (actor.guest) throw new AppError(403, "Sign in to remove endpoints.");
  return db.transaction(async (tx) => {
    const [endpoint] = await tx.select().from(agentEndpoints).where(and(
      eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.id, endpointId),
    )).for("update");
    required(endpoint, "Endpoint not found.");
    if (endpoint.studioProjectId) throw new AppError(409, "Delete published Studio endpoints from Deployments or Endpoint Studio.");
    const [inFlight] = await tx.select({ id: runs.id }).from(runs).where(and(
      eq(runs.endpointId, endpoint.id), inArray(runs.status, ["sending", "cancelling"]),
    )).limit(1);
    if (inFlight) throw new AppError(409, "Wait for in-flight requests to this endpoint to settle before deleting it.");
    await tx.delete(agentEndpoints).where(eq(agentEndpoints.id, endpoint.id));
    return { id: endpoint.id };
  });
}

async function refreshAgentDiscovery(actor: Actor, endpointId: string): Promise<CommandResult> {
  if (actor.guest) throw new AppError(403, "Sign in to refresh endpoint capabilities.");
  const [endpoint] = await db.select().from(agentEndpoints).where(and(
    eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.id, endpointId),
  ));
  required(endpoint, "Endpoint not found.");
  if (endpoint.source !== "External") return { id: endpoint.id };
  const current = await latestCapability(endpoint.id);
  const refreshed = await discover(endpoint.url, endpoint.binding.address, current?.formats, endpoint.binding.textFrames);
  await db.insert(capabilitySnapshots).values({
    endpointId: endpoint.id, formats: refreshed.formats, origin: refreshed.origin, verified: refreshed.verified,
    expiresAt: new Date(Date.now() + capabilityLifetime),
  });
  return { id: endpoint.id };
}

async function deleteWorkspace(actor: Actor, workspaceId: string): Promise<CommandResult> {
  if (actor.guest) throw new AppError(403, "Sign in to manage workspaces.");
  return db.transaction(async (tx) => {
    const spaces = await tx.select({ workspaceId: workspaceMembers.workspaceId, role: workspaceMembers.role })
      .from(workspaceMembers).where(eq(workspaceMembers.userId, actor.id));
    const target = spaces.find((row) => row.workspaceId === workspaceId);
    if (!target) throw new AppError(404, "Workspace not found.");
    if (target.role !== "owner") throw new AppError(403, "Only a workspace owner can delete a workspace.");
    if (spaces.length <= 1) throw new AppError(409, "You cannot delete your only workspace.");
    const [inFlight] = await tx.select({ id: runs.id }).from(runs)
      .innerJoin(workSessions, eq(workSessions.id, runs.sessionId))
      .where(and(eq(workSessions.workspaceId, workspaceId), inArray(runs.status, ["sending", "cancelling"]))).limit(1);
    if (inFlight) throw new AppError(409, "Wait for in-flight requests to finish before deleting this workspace.");
    await tx.delete(workspaces).where(eq(workspaces.id, workspaceId));
    const next = spaces.find((row) => row.workspaceId !== workspaceId);
    return { workspaceId: next?.workspaceId };
  });
}

async function deleteSession(actor: Actor, sessionId: string): Promise<CommandResult> {
  return db.transaction(async (tx) => {
    await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).for("update");
    const session = await lockSession(tx, actor, sessionId, true);
    if (!actor.guest) {
      const [member] = await tx.select({ role: workspaceMembers.role }).from(workspaceMembers).where(and(
        eq(workspaceMembers.workspaceId, actor.workspaceId), eq(workspaceMembers.userId, actor.id),
      ));
      if (member?.role !== "owner") throw new AppError(403, "Only a workspace owner can delete sessions.");
    }
    const [inFlight] = await tx.select({ id: runs.id }).from(runs).where(and(
      eq(runs.sessionId, session.id), inArray(runs.status, ["sending", "cancelling"]),
    )).limit(1);
    if (inFlight) throw new AppError(409, "Wait for the in-flight request to finish or cancel before deleting this session.");
    await tx.delete(workSessions).where(eq(workSessions.id, session.id));
    let [next] = await tx.select({ id: workSessions.id }).from(workSessions).where(eq(workSessions.workspaceId, actor.workspaceId))
      .orderBy(asc(workSessions.ended), desc(workSessions.createdAt)).limit(1);
    if (!next && !actor.guest) [next] = await tx.insert(workSessions).values({ workspaceId: actor.workspaceId, name: "New Session" }).returning({ id: workSessions.id });
    return { sessionId: next?.id };
  });
}

async function discover(value: string, address?: string, declared?: Agent["formats"], textFrames?: boolean) {
  if (address && process.env.VERBIND_SELF_HOSTED === "1" && process.env.VERBIND_AMQP_BROKER) {
    const allowed = (process.env.VERBIND_AMQP_ADDRESSES ?? "").split(",").map((item) => item.trim());
    if (!allowed.includes(address)) throw new AppError(403, "This broker address is not enabled by the self-host operator.");
    return { url: `amqp://configured-broker/${encodeURIComponent(address)}${textFrames ? "/text" : ""}`, name: address, transport: "AMQP" as const,
      formats: declared?.length ? declared : ["text" as const], origin: "Operator broker", verified: false };
  }
  const url = endpointUrl(value, process.env.VERBIND_SELF_HOSTED === "1");
  let formats: Agent["formats"] = declared?.length ? declared : ["text"];
  let origin = declared?.length ? "Imported manifest" : "Baseline text";
  let verified = false;
  if (process.env.VERBIND_RUNTIME_SECRET) {
    const internal = process.env.VERBIND_RUNTIME_URL ?? "http://127.0.0.1:8090";
    let response: Response;
    try {
      response = await fetch(new URL("/internal/discover", internal), {
        method: "POST", headers: { Authorization: `Bearer ${process.env.VERBIND_RUNTIME_SECRET}`, "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.href }), signal: AbortSignal.timeout(6500),
      });
    } catch { throw new AppError(503, "The endpoint discovery runtime is unavailable."); }
    const data = await response.json().catch(() => ({})) as { formats?: unknown[]; verified?: boolean; error?: string };
    if (!response.ok) throw runtimeFailure(response.status, data.error, "The endpoint does not meet the runtime connection policy.");
    if (data.verified) verified = true;
    const discovered = data.formats?.flatMap((format) => {
      const result = formatSchema.safeParse(format);
      return result.success ? [result.data] : [];
    });
    if (discovered?.length) { formats = discovered; origin = "Endpoint capability response"; }
  }
  return { url: url.href, name: url.hostname, transport: url.protocol.startsWith("ws") ? "WebSocket" as const : "HTTPS" as const,
    formats, origin, verified };
}
