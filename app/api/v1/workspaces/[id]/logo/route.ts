import { eq } from "drizzle-orm";
import { db } from "@/db";
import { workspaceLogos } from "@/db/workspace";
import { AppError, errorResponse, required } from "@/lib/verbind/errors";
import { authenticate } from "@/lib/verbind/identity";

export async function GET(request: Request, { params }: RouteContext<"/api/v1/workspaces/[id]/logo">) {
  try {
    const { id } = await params;
    const actor = await authenticate(request.headers, id);
    if (!actor) throw new AppError(404, "Workspace logo not found.");
    const [row] = await db.select().from(workspaceLogos).where(eq(workspaceLogos.workspaceId, actor.workspaceId));
    const logo = required(row, "Workspace logo not found.");
    return new Response(new Uint8Array(logo.bytes), { headers: {
      "Content-Type": logo.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return errorResponse(error); }
}
