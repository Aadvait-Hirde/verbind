import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentEndpoints, capabilitySnapshots, deploymentReleases, studioProjects, studioRevisions, workSessions, workspaces, type StudioConfig } from "../../db/workspace";
import { plainText, type Agent, type Deployment } from "./contracts";
import { AppError } from "./errors";
import { type Actor, type Tx } from "./identity";
import { createRun } from "./runs";
import { publicRuntime } from "./studio";
import { connectEndpoint } from "./workspace";

async function demoProject(tx: Tx, actor: Actor, key: string, kind: Deployment["kind"], name: string, config: StudioConfig) {
  const slug = `demo-${key}-${actor.workspaceId}`;
  let [project] = await tx.select().from(studioProjects).where(eq(studioProjects.slug, slug));
  if (!project) {
    [project] = await tx.insert(studioProjects).values({ workspaceId: actor.workspaceId, slug, name, kind, activeRelease: 1 }).returning();
    await tx.insert(studioRevisions).values({ projectId: project.id, version: 1, config });
    await tx.insert(deploymentReleases).values({ projectId: project.id, number: 1, revision: 1 });
  }
  return project;
}

async function demoAgent(tx: Tx, actor: Actor, item: Pick<Agent, "name" | "description" | "url" | "transport" | "formats"> & { key: string; address?: string; studioProjectId?: string }) {
  let [endpoint] = await tx.select().from(agentEndpoints).where(and(eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.catalogKey, item.key)));
  if (!endpoint) {
    [endpoint] = await tx.insert(agentEndpoints).values({
      workspaceId: actor.workspaceId, name: item.name, description: item.description, transport: item.transport,
      url: item.url, source: "Demo", catalogKey: item.key, studioProjectId: item.studioProjectId,
      binding: { address: item.address },
    }).returning();
    await tx.insert(capabilitySnapshots).values({ endpointId: endpoint.id, formats: item.formats, origin: "Bundled demo configuration", verified: false, expiresAt: new Date("2100-01-01") });
  }
  return endpoint;
}

export async function startDemo(actor: Actor, commandId: string) {
  const airlineUrl = process.env.VERBIND_DEMO_AIRLINE_URL;
  const claimsUrl = process.env.VERBIND_DEMO_CLAIMS_URL;
  if (!airlineUrl || !claimsUrl) throw new AppError(503, "The live travel demo is unavailable. You can review the sample receipt or connect your own endpoint.");
  if (process.env.VERBIND_RUNTIME_URL) {
    const health = await fetch(new URL("/healthz", process.env.VERBIND_RUNTIME_URL), { signal: AbortSignal.timeout(2500), cache: "no-store" }).catch(() => null);
    if (!health?.ok) throw new AppError(503, "The travel demo runtime is offline. Try again when it is running.");
  }
  const state = await db.transaction(async (tx) => {
    await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).for("update");
    let [session] = await tx.select().from(workSessions).where(and(eq(workSessions.workspaceId, actor.workspaceId), eq(workSessions.demo, true), eq(workSessions.ended, false)));
    if (!session) [session] = await tx.insert(workSessions).values({ workspaceId: actor.workspaceId, name: "Travel Disruption", demo: true }).returning();
    const airline = await demoAgent(tx, actor, { key: "flight", name: "Airline Ops", description: "Flight information and delay receipts", url: airlineUrl, transport: "HTTPS", formats: ["text", "structured"] });
    const claims = await demoProject(tx, actor, "claims", "REST Gateway", "Demo Travel Claims", {
      formats: ["structured", "binary"], method: "POST", target: claimsUrl,
      mappings: [
        { direction: "Request", source: "$.content.flight", destination: "$.flight" },
        { direction: "Request", source: "$.content.delayMinutes", destination: "$.delayMinutes" },
        { direction: "Response", source: "$.decision", destination: "$.content" },
        { direction: "Response", source: "$.attachments", destination: "$.Submessages" },
      ],
    });
    const destination = await demoAgent(tx, actor, { key: "claims", name: "Travel Claims", description: "Delay eligibility and a claim decision", url: `${publicRuntime()}/e/${claims.slug}/nlip`, transport: "HTTPS", formats: ["text", "structured", "binary"], studioProjectId: claims.id });
    await connectEndpoint(tx, session.id, airline);
    const useAmqp = process.env.VERBIND_DEMO_TRANSIT_BINDING === "amqp" && process.env.VERBIND_SELF_HOSTED === "1" && process.env.VERBIND_AMQP_BROKER;
    const transitUrl = process.env.VERBIND_DEMO_TRANSIT_URL;
    const transit = useAmqp || transitUrl ? await demoAgent(tx, actor, {
      key: useAmqp ? "transit-amqp" : "transit-ws", name: "Metro Transit", description: "Transit routes and trip duration",
      url: useAmqp ? "amqp://configured-broker/verbind.transit" : transitUrl!, transport: useAmqp ? "AMQP" : "WebSocket",
      address: useAmqp ? "/queue/verbind.transit" : undefined, formats: ["text", "structured", "location"],
    }) : undefined;
    if (transit) await connectEndpoint(tx, session.id, transit);
    await connectEndpoint(tx, session.id, destination);
    if (process.env.VERBIND_MODEL_URL) {
      const project = await demoProject(tx, actor, "briefing", "Hosted Agent", "Demo Traveler Briefing", {
        formats: ["structured", "text"], provider: "SmolLM2",
        instructions: "Summarize the input for the traveler in two short sentences. Report the stated outcome and the next useful step. Do not invent facts.",
      });
      const briefing = await demoAgent(tx, actor, { key: "briefing", name: "Traveler Briefing", description: "A local model summarizes approved trip data", url: `${publicRuntime()}/e/${project.slug}/nlip`, transport: "HTTPS", formats: ["text", "structured"], studioProjectId: project.id });
      await connectEndpoint(tx, session.id, briefing);
    }
    return { sessionId: session.id, receiptId: airline.id, destinationId: destination.id, transitId: transit?.id };
  });
  const runId = await createRun(actor, { sessionId: state.sessionId, endpointId: state.receiptId, commandId, envelope: plainText("Return the flight delay receipt for VD 2611.") });
  if (state.transitId) await createRun(actor, { sessionId: state.sessionId, endpointId: state.transitId,
    commandId: `${commandId.slice(0, -1)}${commandId.endsWith("0") ? "1" : "0"}`, envelope: plainText("Find a transit route from SFO to Powell Street."),
  });
  return { sessionId: state.sessionId, runId, demo: { receiptId: state.receiptId, destinationId: state.destinationId } };
}
