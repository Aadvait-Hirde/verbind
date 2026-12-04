import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { nlipMessages, runs, workSessions } from "@/db/workspace";
import { commandSchema } from "@/lib/verbind/contracts";
import { history } from "@/lib/verbind/history";
import { AppError, errorResponse } from "@/lib/verbind/errors";
import { authenticate, createGuest, guestCookie } from "@/lib/verbind/identity";
import { takeQuota } from "@/lib/verbind/quotas";
import { boundedBody } from "@/lib/verbind/request-body";
import { displayParts } from "@/lib/verbind/storage";
import { executeCommand, workspaceSnapshot } from "@/lib/verbind/workspace";

export async function GET(request: Request) {
  try {
    const actor = await authenticate(request.headers);
    if (!actor) throw new AppError(401, "Sign in or start the travel demo.");
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("session");
    const after = searchParams.get("after");
    const panel = searchParams.get("history");
    const runStatusId = searchParams.get("runStatus");
    if (sessionId && !z.uuid().safeParse(sessionId).success) throw new AppError(400, "Invalid session ID.");
    if (runStatusId) {
      if (!z.uuid().safeParse(runStatusId).success) throw new AppError(400, "Invalid run ID.");
      const [row] = await db.select({ id: runs.id, status: runs.status, error: runs.error, endpointId: runs.endpointId })
        .from(runs).innerJoin(workSessions, eq(workSessions.id, runs.sessionId))
        .where(and(eq(runs.id, runStatusId), eq(workSessions.workspaceId, actor.workspaceId)))
        .limit(1);
      if (!row) return Response.json({ status: "missing" }, { headers: { "Cache-Control": "no-store" } });
      if (row.status === "succeeded") {
        const [message] = await db.select({ id: nlipMessages.id, type: nlipMessages.messageType })
          .from(nlipMessages).where(and(eq(nlipMessages.runId, row.id), eq(nlipMessages.direction, "RES"))).limit(1);
        const result = message ? {
          id: message.id, runId: row.id, endpointId: row.endpointId,
          type: message.type ?? undefined, parts: await displayParts(message.id),
        } : undefined;
        return Response.json({ status: row.status, result }, { headers: { "Cache-Control": "no-store" } });
      }
      return Response.json({ status: row.status, error: row.error }, { headers: { "Cache-Control": "no-store" } });
    }
    if (sessionId && (panel === "events" || panel === "packets")) return Response.json(
      await history(actor, sessionId, panel, searchParams.get("before"), searchParams.get("run")), { headers: { "Cache-Control": "no-store" } },
    );
    if (sessionId && after !== null) {
      const [row] = await db.select({ sequence: workSessions.eventSequence }).from(workSessions).where(and(eq(workSessions.id, sessionId), eq(workSessions.workspaceId, actor.workspaceId)));
      if (row && row.sequence === Number(after)) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(await workspaceSnapshot(actor, sessionId), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AppError(415, "Send a JSON command.");
    const origin = request.headers.get("origin");
    const url = new URL(request.url);
    if (origin && origin !== url.origin && origin !== process.env.BETTER_AUTH_URL) throw new AppError(403, "The request origin is not allowed.");
    const raw = await boundedBody(request, 8 * 1024 * 1024, "This request exceeds the size limit.");
    let input: unknown;
    try { input = JSON.parse(raw.toString("utf8")); } catch { throw new AppError(400, "The command is not valid JSON."); }
    const parsed = commandSchema.safeParse(input);
    if (!parsed.success) throw new AppError(400, parsed.error.issues[0]?.message ?? "Invalid command.");
    let actor = await authenticate(request.headers);
    let token: string | undefined;
    if (!actor && parsed.data.type === "demo") {
      await takeQuota("guest-demo", 120);
      const guest = await createGuest();
      ({ actor, token } = guest);
    }
    if (!actor) throw new AppError(401, "Sign in to use the workspace.");
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (token) headers.set("Set-Cookie", `${guestCookie}=${token}; Path=/; Max-Age=7200; HttpOnly; SameSite=Lax${url.protocol === "https:" ? "; Secure" : ""}`);
    try {
      const result = await executeCommand(actor, parsed.data);
      return Response.json(result, { status: result.runId ? 202 : 200, headers });
    } catch (error) {
      const response = errorResponse(error);
      if (token) response.headers.set("Set-Cookie", headers.get("Set-Cookie")!);
      return response;
    }
  } catch (error) { return errorResponse(error); }
}
