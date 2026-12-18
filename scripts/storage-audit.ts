// Read-only measurements. For PGlite, set PGLITE_DIR to a copy made while the owner was stopped.
import { sql } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as embedded } from 'drizzle-orm/pglite';
import { drizzle as hosted } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { lockDirectory } from '../server/db/client.ts';
import { dailyHistoryCandidates } from '../server/db/history.ts';

const url = process.env.DATABASE_URL?.trim();
const directory = process.env.PGLITE_DIR?.trim();
if (!url && !directory) throw new Error('Set DATABASE_URL or PGLITE_DIR to a stopped database copy.');
const release = !url && directory ? lockDirectory(directory) : undefined;
const pool = url ? new pg.Pool({ connectionString: url, max: 1,
  ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: true } }) : undefined;
const local = !pool && directory ? new PGlite(directory) : undefined;
const database = pool ? hosted(pool) : embedded(local!);

try {
  const { rows: sizes } = await database.execute(sql`
    select relname, pg_total_relation_size(oid)::float8 as bytes
    from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by bytes desc`);
  const { rows: coverage } = await database.execute(sql`
    with candidates as (${dailyHistoryCandidates})
    select count(*)::int as states, count(distinct snapshot_id)::int as snapshots,
      count(*) filter (where c.id is not null)::int as daily_rows_to_drop,
      count(distinct c.id)::int as daily_snapshots_to_drop,
      min(as_of) as oldest, max(as_of) as newest
    from token_states left join candidates c on c.id = token_states.snapshot_id`);
  const { rows: metadata } = await database.execute(sql`
    select count(*)::int as tokens, sum(pg_column_size(info))::float8 as info_bytes,
      coalesce(sum(pg_column_size(info) - pg_column_size(info - 'twitter' - 'launchpadDetails'))
        filter (where info ?| array['twitter', 'launchpadDetails']), 0)::float8 as removable_info_bytes
    from tokens`);
  console.log(JSON.stringify({ sizes, coverage: coverage[0], metadata: metadata[0] }, null, 2));
} finally {
  await pool?.end();
  await local?.close();
  release?.();
}
