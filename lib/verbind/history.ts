import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { packetRecords, runs, sessionEvents, workSessions } from "../../db/workspace";
import type { Activity, Packet } from "./contracts";
import type { Actor } from "./identity";
import { AppError } from "./errors";

// Postgres keeps microseconds, while cursors travel as JavaScript dates with millisecond precision.
// Ordering and comparing on the truncated value keeps every page boundary exact.
const packetTime = sql`date_trunc('milliseconds', ${packetRecords.createdAt})`;
export const packetOrder = [desc(packetTime), desc(packetRecords.id)] as const;

export async function history(actor: Actor, sessionId: string, kind: "events" | "packets", cursor?: string | null, runId?: string | null) {
  const [session] = await db.select({ id: workSessions.id }).from(workSessions).where(and(eq(workSessions.id, sessionId), eq(workSessions.workspaceId, actor.workspaceId)));
  if (!session) throw new AppError(404, "Session not found.");
  if (kind === "events") {
    const sequence = cursor ? Number(cursor) : Number.MAX_SAFE_INTEGER;
    if (!Number.isSafeInteger(sequence) || sequence < 1) throw new AppError(400, "Invalid event cursor.");
    const rows = await db.select().from(sessionEvents).where(and(eq(sessionEvents.sessionId, sessionId), cursor ? lt(sessionEvents.sequence, sequence) : undefined))
      .orderBy(desc(sessionEvents.sequence)).limit(101);
    const entries: Activity[] = rows.slice(0, 100).map((event) => ({ id: String(event.sequence), time: event.createdAt.toISOString(),
      title: event.title, detail: event.detail, status: event.status, runId: event.runId ?? undefined }));
    return { entries, next: rows.length > 100 ? String(rows[99].sequence) : null };
  }
  const [time, id] = cursor?.split("|") ?? [];
  if (cursor && (!time || !z.uuid().safeParse(id).success || !Number.isFinite(Date.parse(time)))) throw new AppError(400, "Invalid packet cursor.");
  if (runId && !z.uuid().safeParse(runId).success) throw new AppError(400, "Invalid run ID.");
  const at = time && id ? new Date(time).toISOString() : undefined;
  const rows = await db.select({ packet: packetRecords }).from(packetRecords).innerJoin(runs, eq(runs.id, packetRecords.runId))
    .where(and(eq(runs.sessionId, sessionId), runId ? eq(runs.id, runId) : undefined, at ? or(
      sql`${packetTime} < ${at}::timestamptz`, and(sql`${packetTime} = ${at}::timestamptz`, lt(packetRecords.id, id)),
    ) : undefined)).orderBy(...packetOrder).limit(101);
  const entries: Packet[] = rows.slice(0, 100).map(({ packet }) => ({
    id: packet.id, direction: packet.direction, time: packet.createdAt.toISOString(), runId: packet.runId,
    transport: packet.transport as Packet["transport"], route: packet.route, envelope: packet.envelope,
    size: packet.size, valid: packet.valid, elapsed: packet.elapsed ?? undefined, headers: packet.headers ?? undefined,
  }));
  const last = rows[99]?.packet;
  return { entries, next: rows.length > 100 ? `${last.createdAt.toISOString()}|${last.id}` : null };
}
