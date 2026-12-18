import { sql } from 'drizzle-orm';
import { methodology as m } from '../../shared/methodology.ts';
import type { Db } from './client.ts';

/**
 * Only completed UTC days wholly outside the hot window are eligible. Anchor the window at the newest
 * snapshot so an outage doesn't thin the most recent evidence. Ignore snapshots whose states were already
 * pruned and select one whole snapshot per day, newest by observation time, then ID.
 */
export const dailyHistoryCandidates = sql`
  with latest as (
    select s.as_of from snapshots s
    where exists (select 1 from token_states ts where ts.snapshot_id = s.id)
    order by s.as_of desc limit 1
  ), ranked as (
    select s.id, row_number() over (
      partition by (s.as_of at time zone 'UTC')::date order by s.as_of desc, s.id desc
    ) as rank
    from snapshots s
    where s.as_of >= now() - make_interval(days => ${m.history.days})
      and s.as_of < date_trunc('day', (select as_of from latest) at time zone 'UTC'
        - make_interval(hours => ${m.history.hostedHotHours})) at time zone 'UTC'
      and exists (select 1 from token_states ts where ts.snapshot_id = s.id)
  )
  select id from ranked where rank > 1`;

export async function pruneHistory(database: Db, hosted: boolean, daily: boolean) {
  await database.execute(sql`delete from token_states where as_of < now() - make_interval(days => ${m.history.days})`);
  if (!hosted) {
    // PGlite has no autovacuum.
    await database.execute(sql`analyze token_states`);
    return;
  }
  if (daily) {
    await database.execute(sql`delete from token_states where snapshot_id in (${dailyHistoryCandidates})`);
  }
  // Preserve the newest snapshot even if it alone exceeds the emergency row cap.
  await database.execute(sql`
    delete from token_states where snapshot_id < (
      select min(snapshot_id) from (
        select snapshot_id, sum(count(*)) over (order by snapshot_id desc) as kept,
          row_number() over (order by snapshot_id desc) as newest
        from token_states group by snapshot_id
      ) retained where kept <= ${m.history.hostedRows} or newest = 1)`);
}
