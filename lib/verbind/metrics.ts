import { sql } from "drizzle-orm";
import { db } from "../../db";

export async function runtimeMetrics() {
  const [queue, timings] = await Promise.all([
    db.execute(sql`select status, count(*)::int as count,
      extract(epoch from (now() - min(created_at)))::int as oldest_seconds
      from runs where status in ('queued','sending','cancelling') group by status`),
    db.execute(sql`select count(*)::int as attempts,
      percentile_cont(0.95) within group (order by extract(epoch from (a.started_at - r.created_at))*1000) as queue_p95_ms,
      percentile_cont(0.95) within group (order by extract(epoch from (a.finished_at - a.started_at))*1000) as run_p95_ms
      from run_attempts a join runs r on r.id = a.run_id where a.started_at > now() - interval '15 minutes'`),
  ]);
  return { queue, lastFifteenMinutes: timings[0] ?? null };
}
