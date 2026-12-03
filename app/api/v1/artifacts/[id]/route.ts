import { extractText } from "unpdf";
import { z } from "zod";
import { authenticate } from "@/lib/verbind/identity";
import { artifactResponse, getArtifact, readArtifact } from "@/lib/verbind/storage";
import { AppError, errorResponse } from "@/lib/verbind/errors";

export async function GET(request: Request, context: RouteContext<"/api/v1/artifacts/[id]">) {
  try {
    const actor = await authenticate(request.headers);
    if (!actor) throw new AppError(401, "Sign in to view the artifact.");
    const { id } = await context.params;
    if (!z.uuid().safeParse(id).success) throw new AppError(404, "Artifact not found.");
    const parameters = new URL(request.url).searchParams;
    if (parameters.has("text")) {
      const artifact = await getArtifact(actor.workspaceId, id);
      if (artifact.mime !== "application/pdf") throw new AppError(415, "PDF text preview is unavailable for this artifact.");
      const bytes = await readArtifact(actor.workspaceId, id);
      try {
        const { text } = await extractText(Uint8Array.from(bytes), { mergePages: true });
        return Response.json({ text: text.slice(0, 30_000) }, { headers: { "Cache-Control": "private, no-store" } });
      } catch { throw new AppError(422, "The PDF text could not be extracted."); }
    }
    return await artifactResponse(actor.workspaceId, id, parameters.has("download"));
  } catch (error) { return errorResponse(error); }
}
