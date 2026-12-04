import { Graph, layout } from "@dagrejs/dagre";
import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import {
  agentEndpoints, canvasEdges, canvasNodes, capabilitySnapshots, deploymentReleases,
  studioProjects, studioRevisions, workSessions, workspaces, type StudioConfig,
} from "../../db/workspace";
import { plainText, type Agent, type Deployment, type Format } from "./contracts";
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

async function demoAgent(
  tx: Tx,
  actor: Actor,
  item: Pick<Agent, "name" | "description" | "url" | "transport" | "formats"> & { key: string; address?: string; studioProjectId?: string },
) {
  let [endpoint] = await tx.select().from(agentEndpoints).where(and(eq(agentEndpoints.workspaceId, actor.workspaceId), eq(agentEndpoints.catalogKey, item.key)));
  if (!endpoint) {
    [endpoint] = await tx.insert(agentEndpoints).values({
      workspaceId: actor.workspaceId,
      name: item.name,
      description: item.description,
      transport: item.transport,
      url: item.url,
      source: "Demo",
      catalogKey: item.key,
      studioProjectId: item.studioProjectId,
      binding: { address: item.address },
    }).returning();
    await tx.insert(capabilitySnapshots).values({
      endpointId: endpoint.id,
      formats: item.formats,
      origin: "Verified NLIP capability manifest",
      verified: true,
      expiresAt: new Date("2100-01-01"),
    });
  } else if (endpoint.name !== item.name || endpoint.description !== item.description || endpoint.url !== item.url) {
    [endpoint] = await tx.update(agentEndpoints).set({
      name: item.name,
      description: item.description,
      url: item.url,
    }).where(eq(agentEndpoints.id, endpoint.id)).returning();
  }
  return endpoint;
}

function deriveCommandId(base: string, suffix: string) {
  return `${base.slice(0, -2)}${suffix}`;
}

export async function startDemo(actor: Actor, commandId: string) {
  const airlineUrl = process.env.VERBIND_DEMO_AIRLINE_URL;
  const claimsUrl = process.env.VERBIND_DEMO_CLAIMS_URL;
  if (!airlineUrl || !claimsUrl) {
    throw new AppError(503, "The live travel demo is unavailable. You can review the sample receipt or connect your own endpoint.");
  }
  if (process.env.VERBIND_RUNTIME_URL) {
    const health = await fetch(new URL("/healthz", process.env.VERBIND_RUNTIME_URL), { signal: AbortSignal.timeout(2500), cache: "no-store" }).catch(() => null);
    if (!health?.ok) throw new AppError(503, "The travel demo runtime is offline. Try again when it is running.");
  }

  const fixtureOrigin = new URL(airlineUrl).origin;

  const state = await db.transaction(async (tx) => {
    await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, actor.workspaceId)).for("update");
    let [session] = await tx.select().from(workSessions).where(and(eq(workSessions.workspaceId, actor.workspaceId), eq(workSessions.demo, true), eq(workSessions.ended, false)));
    if (!session) {
      [session] = await tx.insert(workSessions).values({ workspaceId: actor.workspaceId, name: "SFO → Tokyo Disruption Recovery", demo: true }).returning();
    }

    // Column 1 — Live Disruption Telemetry & Ground Sources
    const united = await demoAgent(tx, actor, {
      key: "flight",
      name: "United Airlines",
      description: "Live flight status, mechanical delay receipts, and rebooking inventory",
      url: airlineUrl,
      transport: "HTTPS",
      formats: ["text", "structured"],
    });
    const faa = await demoAgent(tx, actor, {
      key: "faa",
      name: "FAA Airspace",
      description: "SFO ground delay programs, weather visibility, and terminal telemetry",
      url: `${fixtureOrigin}/faa/nlip`,
      transport: "HTTPS",
      formats: ["text", "structured", "location"],
    });
    const useAmqp = process.env.VERBIND_DEMO_TRANSIT_BINDING === "amqp" && process.env.VERBIND_SELF_HOSTED === "1" && process.env.VERBIND_AMQP_BROKER;
    const transitUrl = process.env.VERBIND_DEMO_TRANSIT_URL;
    const bart = useAmqp || transitUrl ? await demoAgent(tx, actor, {
      key: useAmqp ? "transit-amqp" : "transit-ws",
      name: "BART Transit",
      description: "Real-time SFO express rail routing, travel times, and station GPS pins",
      url: useAmqp ? "amqp://configured-broker/verbind.transit" : transitUrl!,
      transport: useAmqp ? "AMQP" : "WebSocket",
      address: useAmqp ? "/queue/verbind.transit" : undefined,
      formats: ["text", "structured", "location"],
    }) : undefined;

    // Column 2 — Vendor Recovery & Fulfillment Agents
    const claimsProject = await demoProject(tx, actor, "claims", "REST Gateway", "Allianz Travel Claims Gateway", {
      formats: ["structured", "binary"],
      method: "POST",
      target: claimsUrl,
      mappings: [
        { direction: "Request", source: "$.content.flight", destination: "$.flight" },
        { direction: "Request", source: "$.content.delayMinutes", destination: "$.delayMinutes" },
        { direction: "Response", source: "$.decision", destination: "$.content" },
        { direction: "Response", source: "$.attachments", destination: "$.Submessages" },
      ],
    });
    const allianz = await demoAgent(tx, actor, {
      key: "claims",
      name: "Allianz Travel",
      description: "Automated trip-delay adjudication with signed PDF claim determinations",
      url: `${publicRuntime()}/e/${claimsProject.slug}/nlip`,
      transport: "HTTPS",
      formats: ["text", "structured", "binary"],
      studioProjectId: claimsProject.id,
    });
    const hilton = await demoAgent(tx, actor, {
      key: "hilton",
      name: "Hilton Hotels",
      description: "Distressed-traveler suite holds and digital IROPS hotel vouchers",
      url: `${fixtureOrigin}/hilton/nlip`,
      transport: "HTTPS",
      formats: ["text", "structured", "binary"],
    });
    const uber = await demoAgent(tx, actor, {
      key: "uber",
      name: "Uber Business",
      description: "Corporate Black Car airport dispatch with curbside GPS pickup pins",
      url: `${fixtureOrigin}/uber/nlip`,
      transport: "HTTPS",
      formats: ["text", "structured", "location"],
    });

    // Column 3 — Settlement, Compliance & Executive Synthesis
    const stripe = await demoAgent(tx, actor, {
      key: "stripe",
      name: "Stripe Treasury",
      description: "Instant virtual card issuance and approved claim reimbursement settlement",
      url: `${fixtureOrigin}/stripe/nlip`,
      transport: "HTTPS",
      formats: ["text", "structured"],
    });
    const concur = await demoAgent(tx, actor, {
      key: "concur",
      name: "SAP Concur",
      description: "Corporate travel policy audit, receipt ingestion, and zero-cost reconciliation",
      url: `${fixtureOrigin}/concur/nlip`,
      transport: "HTTPS",
      formats: ["text", "structured", "binary"],
    });
    const conciergeUrl =
      process.env.VERBIND_DEMO_CONCIERGE_URL ||
      (publicRuntime().startsWith("https://")
        ? `${publicRuntime()}/concierge/nlip/`
        : `${fixtureOrigin}/concierge/nlip`);
    const concierge = await demoAgent(tx, actor, {
      key: "concierge",
      name: "OpenAI Concierge",
      description: "Independent official nlip_server (FastAPI / nlip_sdk) concierge for cross-vendor synthesis",
      url: conciergeUrl,
      transport: "HTTPS",
      formats: ["text", "structured"],
    });

    // Pre-wire realistic typed NLIP data routes across all 9 vendors
    const routePairs: [string, string, Format][] = [
      [united.id, allianz.id, "structured"],
      [united.id, hilton.id, "structured"],
      [faa.id, uber.id, "location"],
      ...(bart ? [[bart.id, hilton.id, "location"] as [string, string, Format]] : []),
      [allianz.id, stripe.id, "structured"],
      [allianz.id, concur.id, "binary"],
      [hilton.id, concur.id, "binary"],
      [uber.id, concur.id, "structured"],
      [stripe.id, concierge.id, "structured"],
      [concur.id, concierge.id, "structured"],
    ];

    // Compute the same clean Dagre LR layout used by the Arrange button as the default
    const demoNodes = [united, faa, ...(bart ? [bart] : []), allianz, hilton, uber, stripe, concur, concierge];
    const graphLayout = new Graph({ multigraph: true }).setGraph({ rankdir: "LR", ranksep: 112, nodesep: 44, marginx: 28, marginy: 28 });
    graphLayout.setDefaultEdgeLabel(() => ({}));
    for (const node of demoNodes) graphLayout.setNode(node.id, { width: 288, height: 230 });
    routePairs.forEach(([sourceId, destinationId], index) => {
      graphLayout.setEdge(sourceId, destinationId, {}, `e${index}`);
    });
    layout(graphLayout);

    for (const node of demoNodes) {
      const box = graphLayout.node(node.id);
      const pos = { x: Math.round(box.x - box.width / 2), y: Math.round(box.y - box.height / 2) };
      await connectEndpoint(tx, session.id, node, pos);
      await tx.insert(canvasNodes).values({ sessionId: session.id, endpointId: node.id, x: pos.x, y: pos.y })
        .onConflictDoUpdate({ target: [canvasNodes.sessionId, canvasNodes.endpointId], set: { x: pos.x, y: pos.y } });
    }
    await tx.update(workSessions).set({ viewport: null }).where(eq(workSessions.id, session.id));

    for (const [sourceId, destinationId, format] of routePairs) {
      await tx.insert(canvasEdges).values({
        sessionId: session.id,
        sourceId,
        destinationId,
        format,
      }).onConflictDoNothing();
    }

    return {
      sessionId: session.id,
      receiptId: united.id,
      destinationId: allianz.id,
      faaId: faa.id,
      transitId: bart?.id,
      hiltonId: hilton.id,
      uberId: uber.id,
      conciergeId: concierge.id,
    };
  });

  // Enqueue initial live NLIP exchanges in parallel so launch stays sub-second
  const secondaryRuns: [string | undefined, string, string][] = [
    [state.faaId, "a1", "Check active SFO ground delay program and Terminal G coordinates."],
    [state.transitId, "b2", "Find the fastest BART Express route from SFO International to Powell Street."],
    [state.hiltonId, "c3", "Hold a distressed-traveler king suite at Hilton SF Union Square for UA 837."],
    [state.uberId, "d4", "Dispatch an Uber Black from SFO Terminal G to Hilton SF Union Square."],
    [state.conciergeId, "e5", "Summarize the SFO to Tokyo disruption recovery options and next steps."],
  ];

  const [runId] = await Promise.all([
    createRun(actor, {
      sessionId: state.sessionId,
      endpointId: state.receiptId,
      commandId,
      envelope: plainText("Return the flight delay receipt for UA 837 (SFO to NRT)."),
    }),
    ...secondaryRuns
      .filter((entry): entry is [string, string, string] => Boolean(entry[0]))
      .map(([endpointId, suffix, prompt]) =>
        createRun(actor, {
          sessionId: state.sessionId,
          endpointId,
          commandId: deriveCommandId(commandId, suffix),
          envelope: plainText(prompt),
        }).catch(() => undefined),
      ),
  ]);

  return { sessionId: state.sessionId, runId, demo: { receiptId: state.receiptId, destinationId: state.destinationId } };
}
