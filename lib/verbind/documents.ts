import { and, eq, inArray, sql } from "drizzle-orm";
import { extractText } from "unpdf";
import { db } from "../../db";
import { artifacts, artifactSections } from "../../db/workspace";
import { AppError } from "./errors";

// Extraction runs before the file is stored, so an unreadable upload leaves nothing behind.
export async function referenceSections(mime: string, contents: Uint8Array) {
  let text: string;
  try {
    text = mime === "application/pdf" ? (await extractText(Uint8Array.from(contents), { mergePages: true })).text : Buffer.from(contents).toString("utf8");
  } catch { throw new AppError(422, "Text could not be extracted from the reference document."); }
  // PostgreSQL text columns cannot hold NUL characters.
  const sections = text.replaceAll("\u0000", "").trim().slice(0, 100_000).match(/[\s\S]{1,1000}/g) ?? [];
  if (!sections.length) throw new AppError(422, "The reference document contains no readable text.");
  return sections;
}

export async function indexReference(id: string, sections: string[]) {
  await db.insert(artifactSections).values(sections.map((body, position) => ({ artifactId: id, position, body }))).onConflictDoNothing();
}

export async function referenceContext(workspaceId: string, ids: string[], query: string) {
  if (!ids.length) return [];
  const words = [...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])].slice(0, 24);
  const expression = sql`to_tsquery('simple', ${words.join(" | ")})`;
  const vector = sql`to_tsvector('simple', ${artifactSections.body})`;
  const ranked = sql<number>`ts_rank_cd(${vector}, ${expression})`;
  const scope = and(eq(artifacts.workspaceId, workspaceId), inArray(artifacts.id, ids));
  const select = () => db.select({ body: artifactSections.body, name: artifacts.name }).from(artifactSections)
    .innerJoin(artifacts, eq(artifacts.id, artifactSections.artifactId));
  let rows = words.length ? await select().where(and(scope, sql`${vector} @@ ${expression}`))
    .orderBy(sql`${ranked} desc`, artifactSections.position).limit(4) : [];
  if (!rows.length) rows = await select().where(scope).orderBy(artifactSections.position).limit(4);
  return rows.map(({ name, body }) => `[${name}] ${body}`);
}
