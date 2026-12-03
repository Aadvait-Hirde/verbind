import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "../../db";
import { artifacts, packetRecords, quotaBuckets, studioRevisions, workspaces } from "../../db/workspace";

export async function expireRecords() {
  const now = Date.now();
  const cutoff = new Date(now - 30 * 86_400_000);
  await db.delete(quotaBuckets).where(lt(quotaBuckets.minute, new Date(now - 15 * 60_000)));
  await db.update(packetRecords).set({ envelope: null, headers: null }).where(and(lt(packetRecords.createdAt, cutoff), isNotNull(packetRecords.envelope)));
  const expiredGuests = await db.select({ id: workspaces.id }).from(workspaces).where(lt(workspaces.expiresAt, new Date(now))).limit(100);
  const obsolete = await db.select().from(artifacts).where(sql`${artifacts.createdAt} < ${cutoff.toISOString()}::timestamptz
    and not exists (select 1 from ${studioRevisions} where coalesce(${studioRevisions.config}->'referenceIds', '[]'::jsonb) ? ${artifacts.id}::text)`).limit(100);
  for (const artifact of obsolete) await removeArtifact(artifact);
  if (expiredGuests.length) {
    const ids = expiredGuests.map(({ id }) => id);
    const guestFiles = await db.select().from(artifacts).where(inArray(artifacts.workspaceId, ids));
    for (const artifact of guestFiles) await removeArtifact(artifact);
    await db.delete(workspaces).where(inArray(workspaces.id, ids));
  }
}

async function removeArtifact(artifact: typeof artifacts.$inferSelect) {
  if (process.env.VERBIND_ARTIFACT_DIR) {
    try { await unlink(join(process.env.VERBIND_ARTIFACT_DIR, artifact.storageKey)); }
    catch (error) { if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error; }
  } else {
    const bucket = process.env.VERBIND_S3_BUCKET;
    if (!bucket) throw new Error("Artifact storage is not configured.");
    const client = new S3Client({ region: process.env.VERBIND_S3_REGION ?? "us-east-1", endpoint: process.env.VERBIND_S3_ENDPOINT, forcePathStyle: true });
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: artifact.storageKey }));
  }
  await db.delete(artifacts).where(eq(artifacts.id, artifact.id));
}
