import { and, eq, sql } from "drizzle-orm";
import { agentConnections, agentEndpoints, sessionEvents, workSessions } from "../../db/workspace";
import { type Actor, type Tx } from "./identity";
import { AppError, required } from "./errors";

export async function lockSession(tx: Tx, actor: Actor, sessionId: string, allowEnded = false) {
  const [session] = await tx.select().from(workSessions).where(and(eq(workSessions.id, sessionId), eq(workSessions.workspaceId, actor.workspaceId))).for("update");
  if (!session) throw new AppError(404, "Session not found.");
  if (session.ended && !allowEnded) throw new AppError(409, "This session has ended.");
  return session;
}

export async function connectedEndpoint(tx: Tx, sessionId: string, endpointId: string) {
  const [row] = await tx.select({ endpoint: agentEndpoints, connection: agentConnections })
    .from(agentConnections).innerJoin(agentEndpoints, eq(agentEndpoints.id, agentConnections.endpointId))
    .where(and(eq(agentConnections.sessionId, sessionId), eq(agentConnections.endpointId, endpointId)));
  if (!row || row.connection.status === "disconnected") throw new AppError(409, "Connect the agent before sending.");
  return row;
}

export async function addEvent(tx: Tx, sessionId: string, event: {
  type: string; title: string; detail?: string; status?: string; runId?: string;
}) {
  const [session] = await tx.update(workSessions).set({ eventSequence: sql`${workSessions.eventSequence} + 1` }).where(eq(workSessions.id, sessionId)).returning({ sequence: workSessions.eventSequence });
  await tx.insert(sessionEvents).values({ ...event, sessionId, sequence: required(session).sequence });
}
