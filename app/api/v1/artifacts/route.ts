import { indexReference, referenceSections } from "@/lib/verbind/documents";
import { authenticate } from "@/lib/verbind/identity";
import { storeArtifact } from "@/lib/verbind/storage";
import { AppError, errorResponse } from "@/lib/verbind/errors";
import { boundedBody } from "@/lib/verbind/request-body";

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin && origin !== process.env.BETTER_AUTH_URL) throw new AppError(403, "The request origin is not allowed.");
    const actor = await authenticate(request.headers);
    if (!actor || actor.guest) throw new AppError(403, "Sign in to upload reference documents.");
    const body = await boundedBody(request, 5_350_000, "Reference documents are limited to 5 MiB.");
    let data: FormData;
    try { data = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData(); }
    catch { throw new AppError(400, "Send a multipart reference document."); }
    const file = data.get("file");
    if (!(file instanceof File)) throw new AppError(400, "Choose a reference document.");
    if (!["application/pdf", "text/plain"].includes(file.type)) throw new AppError(400, "Upload a PDF or plain text reference document.");
    const dataBytes = new Uint8Array(await file.arrayBuffer());
    const sections = await referenceSections(file.type, dataBytes);
    const artifact = await storeArtifact(actor.workspaceId, dataBytes, file.name, file.type);
    await indexReference(artifact.id, sections);
    return Response.json({ id: artifact.id, name: artifact.name }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
