import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { workspaceLogos, workspaceMembers, workSessions, workspaces } from "../../db/workspace";
import { workspaceLogoLimit, type Command } from "./contracts";
import { AppError } from "./errors";
import { digest, type Actor } from "./identity";

type Setup = Extract<Command, { type: "workspace.configure" }>;

function checkedLogo(logo: NonNullable<Setup["logo"]>) {
  const bytes = Buffer.from(logo.data, "base64");
  const matches = {
    "image/png": () => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/jpeg": () => bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])),
    "image/webp": () => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
  };
  if (bytes.length > workspaceLogoLimit) throw new AppError(413, "Workspace logos are limited to 1 MiB.");
  if (!matches[logo.mime]()) throw new AppError(422, "Choose a PNG, JPG, or WebP logo.");
  return { mime: logo.mime, digest: digest(bytes), bytes };
}

export async function configureWorkspace(actor: Actor, command: Setup) {
  if (actor.guest) throw new AppError(403, "Sign in to create or edit a workspace.");
  const logo = command.logo ? checkedLogo(command.logo) : command.logo;
  const values = { name: command.name, description: command.description, kind: command.kind, configuredAt: new Date() };
  return db.transaction(async (tx) => {
    const workspaceId = command.mode === "new" ? command.commandId : actor.workspaceId;
    if (command.mode === "new") {
      const [created] = await tx.insert(workspaces).values({ id: workspaceId, ...values }).onConflictDoNothing().returning({ id: workspaces.id });
      if (created) {
        await tx.insert(workspaceMembers).values({ workspaceId, userId: actor.id, role: "owner" });
        await tx.insert(workSessions).values({ workspaceId, name: "New Session" });
      } else {
        const [existing] = await tx.select().from(workspaceMembers).where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, actor.id)));
        if (existing?.role !== "owner") throw new AppError(409, "This workspace could not be created. Try again.");
        return { workspaceId };
      }
    } else {
      const [workspace] = await tx.select({ configuredAt: workspaces.configuredAt }).from(workspaces)
        .innerJoin(workspaceMembers, eq(workspaces.id, workspaceMembers.workspaceId))
        .where(and(eq(workspaces.id, workspaceId), eq(workspaceMembers.userId, actor.id), eq(workspaceMembers.role, "owner")))
        .for("update", { of: workspaces });
      if (!workspace) throw new AppError(403, "Only a workspace owner can edit its details.");
      if (command.mode === "initial" && workspace.configuredAt) return { workspaceId };
      await tx.update(workspaces).set(values).where(eq(workspaces.id, workspaceId));
    }
    if (logo) await tx.insert(workspaceLogos).values({ workspaceId, ...logo }).onConflictDoUpdate({ target: workspaceLogos.workspaceId, set: logo });
    if (logo === null) await tx.delete(workspaceLogos).where(eq(workspaceLogos.workspaceId, workspaceId));
    return { workspaceId };
  });
}
