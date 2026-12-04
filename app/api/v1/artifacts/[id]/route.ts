import { extractText } from "unpdf";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { artifacts } from "@/db/workspace";
import { authenticate } from "@/lib/verbind/identity";
import { artifactResponse, getArtifact, readArtifact } from "@/lib/verbind/storage";
import { AppError, errorResponse } from "@/lib/verbind/errors";

export async function GET(request: Request, context: RouteContext<"/api/v1/artifacts/[id]">) {
  try {
    const { id } = await context.params;
    if (!z.uuid().safeParse(id).success) throw new AppError(404, "Artifact not found.");
    const [owner] = await db.select({ workspaceId: artifacts.workspaceId }).from(artifacts).where(eq(artifacts.id, id));
    if (!owner || !await authenticate(request.headers, owner.workspaceId)) throw new AppError(404, "Artifact not found.");
    const { workspaceId } = owner;
    const parameters = new URL(request.url).searchParams;
    if (parameters.has("text")) {
      const artifact = await getArtifact(workspaceId, id);
      if (artifact.mime !== "application/pdf") throw new AppError(415, "PDF text preview is unavailable for this artifact.");
      const bytes = await readArtifact(workspaceId, id);
      try {
        const { text } = await extractText(Uint8Array.from(bytes), { mergePages: true });
        return Response.json({ text: text.slice(0, 30_000) }, { headers: { "Cache-Control": "private, no-store" } });
      } catch { throw new AppError(422, "The PDF text could not be extracted."); }
    }
    return await artifactResponse(workspaceId, id, parameters.has("download"));
  } catch (error) { return errorResponse(error); }
}
