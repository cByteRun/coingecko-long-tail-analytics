import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { expect, it } from 'vitest';
import type { Db } from '../server/db/client.ts';
import { dailyHistoryCandidates, pruneHistory } from '../server/db/history.ts';

it('downsamples whole old UTC days and leaves recent states, snapshot metadata and transitions intact', async () => {
  const client = new PGlite();
  const database = drizzle(client);
  try {
    await migrate(database, { migrationsFolder: 'drizzle' });
    const asOf = (day: number, hour: number) => sql`date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
      + make_interval(days => ${day}, hours => ${hour})`;
    await database.execute(sql`
      insert into snapshots (id, as_of, source, payload) values
        (1, ${asOf(-36, 10)}, 'pro', '{}'),
        (2, ${asOf(-5, 10)}, 'pro', '{}'),
        (3, ${asOf(-5, 20)}, 'pro', '{}'),
        (4, ${asOf(-4, 10)}, 'pro', '{}'),
        (5, ${asOf(-4, 20)}, 'pro', '{}'),
        (6, ${asOf(-3, 9)}, 'pro', '{}'),
        (7, ${asOf(-3, 11)}, 'pro', '{}'),
        (8, ${asOf(-2, 10)}, 'pro', '{}'),
        (9, ${asOf(0, 10)}, 'pro', '{}'),
        (10, ${asOf(-4, 20)}, 'pro', '{}'),
        (11, ${asOf(-4, 21)}, 'pro', '{}'),
        (12, ${asOf(4, 21)}, 'pro', '{}')`);
    await database.execute(sql`
      insert into token_states (snapshot_id, mint, as_of, state, score, signals, metrics, why)
      select id, mint, as_of, 'Alive', 0, '[]', '{}', '' from snapshots cross join (values ('a'), ('b')) t(mint)
      where id < 11`);
    await database.execute(sql`
      insert into transitions (mint, as_of, from_state, to_state, reason)
      values ('a', ${asOf(-5, 10)}, 'Zombie', 'Alive', '')`);

    const ids = async () => (await database.execute<{ id: number }>(sql`
      select snapshot_id as id from token_states group by snapshot_id having count(*) = 2 order by snapshot_id
    `)).rows.map(({ id }) => id);
    const db = database as unknown as Db;
    await pruneHistory(db, false, true);
    expect(await ids()).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    await pruneHistory(db, true, false);
    expect(await ids()).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((await database.execute(dailyHistoryCandidates)).rows).toEqual(expect.arrayContaining([{ id: 2 }, { id: 4 }, { id: 5 }]));
    await pruneHistory(db, true, true);
    await pruneHistory(db, true, true);
    expect(await ids()).toEqual([3, 6, 7, 8, 9, 10]);
    expect((await database.execute(dailyHistoryCandidates)).rows).toEqual([]);
    expect((await database.execute(sql`select count(*)::int as n from token_states`)).rows).toEqual([{ n: 12 }]);
    expect((await database.execute(sql`select count(*)::int as n from snapshots`)).rows).toEqual([{ n: 12 }]);
    expect((await database.execute(sql`select count(*)::int as n from transitions`)).rows).toEqual([{ n: 1 }]);
  } finally {
    await client.close();
  }
}, 20_000);
