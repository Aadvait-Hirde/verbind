import { sql } from "drizzle-orm";
import { db } from "../../db";
import { quotaBuckets } from "../../db/workspace";
import { AppError } from "./errors";

export async function takeQuota(key: string, maximum: number) {
  const minute = new Date(Math.floor(Date.now() / 60_000) * 60_000);
  const [row] = await db.insert(quotaBuckets).values({ key, minute }).onConflictDoUpdate({
    target: [quotaBuckets.key, quotaBuckets.minute],
    set: { count: sql`${quotaBuckets.count} + 1` },
    setWhere: sql`${quotaBuckets.count} < ${maximum}`,
  }).returning({ count: quotaBuckets.count });
  if (!row) throw new AppError(429, "The request limit was reached. Try again in a minute.");
}
