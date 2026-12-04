import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { artifacts, messageParts, nlipMessages } from "../../db/workspace";
import { type DisplayPart, type Envelope, type Message } from "./contracts";
import { AppError, required } from "./errors";
import { digest, type Tx } from "./identity";

const maxArtifact = 5 * 1024 * 1024;
const client = () => new S3Client({ region: process.env.VERBIND_S3_REGION ?? "us-east-1", endpoint: process.env.VERBIND_S3_ENDPOINT, forcePathStyle: true });
const bucket = () => {
  if (!process.env.VERBIND_S3_BUCKET) throw new AppError(503, "Artifact storage is not configured.");
  return process.env.VERBIND_S3_BUCKET;
};
const fileNames: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "application/pdf": "pdf", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/ogg": "ogg", "text/plain": "txt",
};

export function safeMime(value: string) {
  const mime = value.toLowerCase().split(";")[0].replace("/.", "/");
  const mapped = ({ "generic/pdf": "application/pdf", "audio/mp3": "audio/mpeg", "generic/txt": "text/plain" } as Record<string, string>)[mime] ?? mime;
  return fileNames[mapped] ? mapped : "application/octet-stream";
}

export async function storeArtifact(workspaceId: string, data: Uint8Array, name: string, mime: string) {
  if (data.byteLength > maxArtifact) throw new AppError(413, "Artifacts are limited to 5 MiB.");
  const id = randomUUID();
  const storageKey = `${workspaceId}/${id}`;
  const safeName = name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  const mediaType = safeMime(mime);
  if (process.env.VERBIND_ARTIFACT_DIR) {
    const directory = join(process.env.VERBIND_ARTIFACT_DIR, workspaceId);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(join(directory, id), data, { mode: 0o600, flag: "wx" });
  } else {
    await client().send(new PutObjectCommand({ Bucket: bucket(), Key: storageKey, Body: data, ContentType: mediaType }));
  }
  const [artifact] = await db.insert(artifacts).values({ id, workspaceId, storageKey, name: safeName || id, mime: mediaType, size: data.byteLength, digest: digest(data) }).returning();
  return artifact;
}

export async function getArtifact(workspaceId: string, id: string) {
  const [artifact] = await db.select().from(artifacts).where(and(eq(artifacts.id, id), eq(artifacts.workspaceId, workspaceId)));
  return required(artifact, "Artifact not found.");
}

export async function readArtifact(workspaceId: string, id: string) {
  const artifact = await getArtifact(workspaceId, id);
  if (process.env.VERBIND_ARTIFACT_DIR) return readFile(join(process.env.VERBIND_ARTIFACT_DIR, artifact.storageKey));
  const response = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: artifact.storageKey }));
  return required(response.Body, "Artifact data was removed.").transformToByteArray();
}

export async function artifactResponse(workspaceId: string, id: string, download: boolean) {
  const artifact = await getArtifact(workspaceId, id);
  const attachment = download || artifact.mime === "application/octet-stream";
  const disposition = `${attachment ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(artifact.name)}`;
  if (process.env.VERBIND_PUBLIC_S3_ENDPOINT && !process.env.VERBIND_ARTIFACT_DIR) {
    const signingClient = new S3Client({ region: process.env.VERBIND_S3_REGION ?? "us-east-1", endpoint: process.env.VERBIND_PUBLIC_S3_ENDPOINT, forcePathStyle: true });
    const url = await getSignedUrl(signingClient, new GetObjectCommand({ Bucket: bucket(), Key: artifact.storageKey, ResponseContentDisposition: disposition, ResponseContentType: artifact.mime }), { expiresIn: 60 });
    return Response.redirect(url, 302);
  }
  return new Response(Uint8Array.from(await readArtifact(workspaceId, id)), {
    headers: { "Content-Type": artifact.mime, "Content-Disposition": disposition, "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
}

export async function prepareParts(workspaceId: string, envelope: Envelope) {
  return Promise.all([envelope, ...(envelope.Submessages ?? [])].map(async (part, position) => {
    let artifactId: string | undefined;
    if (part.Format === "binary") {
      const data = Buffer.from(String(part.Content), "base64");
      const mime = safeMime(part.Subformat);
      const artifact = await storeArtifact(workspaceId, data, part.Label || `attachment.${fileNames[mime] ?? "bin"}`, mime);
      artifactId = artifact.id;
    }
    return { position, format: part.Format, subformat: part.Subformat, label: part.Label,
      content: artifactId ? null : part.Format === "token" ? "[redacted]" : part.Content, artifactId };
  }));
}

export async function insertMessage(tx: Tx, runId: string, direction: "REQ" | "RES", envelope: Envelope, parts: Awaited<ReturnType<typeof prepareParts>>) {
  const [message] = await tx.insert(nlipMessages).values({ runId, direction, messageType: envelope.MessageType }).returning();
  await tx.insert(messageParts).values(parts.map((part) => ({ ...part, messageId: message.id })));
  return message.id;
}

export async function displayParts(messageId: string): Promise<DisplayPart[]> {
  const parts = await db.select().from(messageParts).leftJoin(artifacts, eq(messageParts.artifactId, artifacts.id))
    .where(eq(messageParts.messageId, messageId)).orderBy(messageParts.position);
  return parts.map(({ message_parts: part, artifacts: artifact }) => ({
    Format: part.format, Subformat: part.subformat, Label: part.label ?? undefined, Content: part.content,
    ...(artifact ? { artifact: { id: artifact.id, name: artifact.name, mime: artifact.mime, size: artifact.size } } : {}),
  }));
}

export async function displayPartsMap(messageIds: string[]): Promise<Map<string, DisplayPart[]>> {
  const grouped = new Map<string, DisplayPart[]>();
  if (!messageIds.length) return grouped;
  const rows = await db.select().from(messageParts).leftJoin(artifacts, eq(messageParts.artifactId, artifacts.id))
    .where(inArray(messageParts.messageId, messageIds))
    .orderBy(messageParts.messageId, messageParts.position);
  for (const { message_parts: part, artifacts: artifact } of rows) {
    const item: DisplayPart = {
      Format: part.format,
      Subformat: part.subformat,
      Label: part.label ?? undefined,
      Content: part.content,
      ...(artifact ? { artifact: { id: artifact.id, name: artifact.name, mime: artifact.mime, size: artifact.size } } : {}),
    };
    const list = grouped.get(part.messageId);
    if (list) list.push(item);
    else grouped.set(part.messageId, [item]);
  }
  return grouped;
}

export async function readMessage(workspaceId: string, messageId: string, type?: string | null): Promise<Envelope> {
  const parts = await displayParts(messageId);
  const [head, ...rest] = await Promise.all(parts.map(async ({ artifact, ...part }): Promise<Message> => ({
    ...part, Content: artifact ? Buffer.from(await readArtifact(workspaceId, artifact.id)).toString("base64") : part.Content,
  })));
  return { ...required(head), ...(type ? { MessageType: type } : {}), ...(rest.length ? { Submessages: rest } : {}) };
}
