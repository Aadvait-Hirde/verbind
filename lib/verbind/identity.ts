import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { credentialVersions, workSessions, workspaceLogos, workspaceMembers, workspaces } from "../../db/workspace";
import { auth } from "../../utils/auth";
import { workspaceHeader, type WorkspaceSummary } from "./contracts";
import { AppError } from "./errors";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Actor = { workspaceId: string; id: string; guest: boolean };
export const guestCookie = "verbind-guest";
export const digest = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

export async function authenticate(headers: Headers, requested = headers.get(workspaceHeader)): Promise<Actor | null> {
  if (requested && !z.uuid().safeParse(requested).success) throw new AppError(404, "Workspace not found.");
  const session = await auth.api.getSession({ headers });
  if (session) {
    const userId = session.user.id;
    const scope = and(eq(workspaceMembers.userId, userId), requested ? eq(workspaceMembers.workspaceId, requested) : undefined);
    const findMember = (query: Tx | typeof db) => query.select({ workspaceId: workspaceMembers.workspaceId }).from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId)).where(scope).orderBy(asc(workspaces.createdAt), asc(workspaces.id)).limit(1);
    const [current] = await findMember(db);
    if (current) return { workspaceId: current.workspaceId, id: userId, guest: false };
    if (requested) throw new AppError(404, "Workspace not found.");
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
      let [member] = await findMember(tx);
      if (!member) {
        const [workspace] = await tx.insert(workspaces).values({ name: "Workspace" }).returning();
        [member] = await tx.insert(workspaceMembers).values({ workspaceId: workspace.id, userId }).returning();
        await tx.insert(workSessions).values({ name: "New Session", workspaceId: workspace.id });
      }
      return { workspaceId: member.workspaceId, id: userId, guest: false };
    });
  }
  const cookie = headers.get("cookie")?.split(";").map((value) => value.trim()).find((value) => value.startsWith(guestCookie + "="));
  const token = cookie?.slice(guestCookie.length + 1);
  if (!token || !/^[\w-]{40,64}$/.test(token)) return null;
  const [workspace] = await db.select().from(workspaces).where(and(eq(workspaces.guestDigest, digest(token)), gt(workspaces.expiresAt, new Date())));
  if (workspace && requested && workspace.id !== requested) throw new AppError(404, "Workspace not found.");
  return workspace ? { workspaceId: workspace.id, id: "guest", guest: true } : null;
}

export async function listWorkspaces(actor: Actor): Promise<WorkspaceSummary[]> {
  const details = {
    id: workspaces.id, name: workspaces.name, kind: workspaces.kind, description: workspaces.description,
    configuredAt: workspaces.configuredAt, logo: workspaceLogos.digest,
  };
  const rows = actor.guest
    ? await db.select({ ...details, role: sql<"member">`'member'` }).from(workspaces)
      .leftJoin(workspaceLogos, eq(workspaces.id, workspaceLogos.workspaceId)).where(eq(workspaces.id, actor.workspaceId))
    : await db.select({ ...details, role: workspaceMembers.role }).from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id)).leftJoin(workspaceLogos, eq(workspaces.id, workspaceLogos.workspaceId))
      .where(eq(workspaceMembers.userId, actor.id)).orderBy(asc(workspaces.createdAt), asc(workspaces.id));
  return rows.map(({ configuredAt, logo, ...space }) => ({ ...space, configured: Boolean(configuredAt),
    ...(logo ? { logoUrl: `/api/v1/workspaces/${space.id}/logo?v=${logo.slice(0, 16)}` } : {}),
  }));
}

export async function createGuest() {
  const token = randomBytes(32).toString("base64url");
  const [workspace] = await db.insert(workspaces).values({
    name: "Travel Demo", guestDigest: digest(token), expiresAt: new Date(Date.now() + 7_200_000),
  }).returning();
  return { actor: { workspaceId: workspace.id, id: "guest", guest: true }, token };
}

const currentVersion = () => process.env.VERBIND_KEY_VERSION ?? "1";

function key(version: string) {
  const encoded = process.env[`VERBIND_ENCRYPTION_KEY_${version}`];
  const bytes = encoded ? Buffer.from(encoded, "base64") : Buffer.alloc(0);
  if (bytes.length !== 32) throw new AppError(503, "Credential encryption is unavailable. Set a 32-byte encryption key in the runtime.");
  return bytes;
}

export function seal(value: string, scope: string) {
  const version = currentVersion();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(version), iv);
  cipher.setAAD(Buffer.from(scope));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [version, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function openSecret(value: string, scope: string) {
  const [version, iv, tag, data] = value.split(".");
  const decipher = createDecipheriv("aes-256-gcm", key(version), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(scope));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

export async function saveCredential(tx: Tx, actor: Actor, endpointUrl: string, token?: string, header?: string) {
  if (actor.guest) throw new AppError(403, "Sign in to save credentials.");
  const scope = and(eq(credentialVersions.workspaceId, actor.workspaceId), eq(credentialVersions.endpointUrl, endpointUrl), isNull(credentialVersions.retiredAt));
  await tx.update(credentialVersions).set({ retiredAt: new Date() }).where(scope);
  if (token) {
    const name = header?.trim().toLowerCase() ?? "authorization";
    if (!/^(?:authorization|x-[a-z0-9-]{1,60})$/.test(name) || /[\r\n]/.test(token)) throw new AppError(400, "Enter a valid bearer token or X- header credential.");
    await tx.insert(credentialVersions).values({
      workspaceId: actor.workspaceId, endpointUrl, header: name, kind: name === "authorization" ? "bearer" : "api-key",
      ciphertext: seal(token, `${actor.workspaceId}:${endpointUrl}`), keyVersion: currentVersion(),
    });
  }
}

export async function credentialHeaders(workspaceId: string, endpointUrl: string): Promise<Record<string, string>> {
  const [credential] = await db.select().from(credentialVersions).where(and(
    eq(credentialVersions.workspaceId, workspaceId), eq(credentialVersions.endpointUrl, endpointUrl), isNull(credentialVersions.retiredAt),
  ));
  if (!credential) return {};
  const value = openSecret(credential.ciphertext, `${workspaceId}:${endpointUrl}`);
  return { [credential.header]: credential.kind === "bearer" ? `Bearer ${value}` : value };
}
