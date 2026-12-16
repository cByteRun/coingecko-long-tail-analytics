# Snapshot and historical validation

[Validation ledger](VALIDATION.md)

## Snapshot audit

On 2026-12-15 an agent checked all 252 snapshots in a stopped copy of local PGlite using the stored pool reserves and the [Liquidity Flow and Hot by liquidity rules](MATH_SPEC.md#liq-01). All 252 had stored states and reserve readings. All 215 snapshots with an observation in the 5–7 hour lookback contained qualifying hot pools and had both Inflow and Outflow. The other 37 lacked an observation in that window. The four available local backups supplied no additional dates. Snapshot 2259 at 16:49 UTC had 10 Inflow, 13 Outflow, 65 Steady and 10 qualifying hot pools among 64 backed pools. This audit used stored CoinGecko data and added no hand labels.

`pnpm validate:snapshot` asks of one stored snapshot whether the dashboard says what the data says. Run it against a copy of the database: `PGLITE_DIR=<copy of data/pglite> pnpm validate:snapshot [--snapshot <id>] [--live]`. It exits with 1 when a check fails.

| Check | Passes when |
| --- | --- |
| States reproduce | Every observation, classified again from its stored metrics, previous observation and pool creation time, gives the stored state, rule code and score |
| Oracle agrees | The oracle in [invariants.ts](../scripts/invariants.ts), written from the [state path](METHODOLOGY.md#lifecycle-states) and the Zombie Detector table, gives the classifier's rule code |
| Rows follow their rules | Score counts the fired signals; a signal fires exactly at its parameter; the code names the state; classified states clear both floors; the reference position level follows `exit.high` and `exit.medium`; a lens sits on exactly the watchable trending tokens; its grade follows the stored Golden state and its six Golden checks match the rule |
| Counters equal lists | In each Market Pulse scope (Trending, All Observed, Snapshot watchlist) the total, the Zombie count and every state card equal the rows they count; the Daily Brief total and its tiles equal the classified transitions of the view in its window; Latest State Transitions shows only classified moves of tokens in the view; Tokens to watch counts and examples, candidate coverage and the Snapshot watchlist equal the rule applied to the rows |
| Text is complete | Every generated string of Market Pulse in three scopes, the Token Screener, the read of every trending token and the latest Daily Research with its update has no empty slot, forbidden wording or broken spacing, and no required field is empty. Token names and symbols are CoinGecko data and are not checked |
| Reasons name their values | A Zombie reason gives its signal count; an Unknown for few trades gives its trade count |
| Extremes hold up | The most Zombie, most dead, most Golden, most alive, most declining and most reviving tokens are printed with their metrics, reasons and GeckoTerminal pool links. `--live` reads each pool again through the CoinGecko client and reclassifies it with the same previous observation |

### Results

On the 2026-12-13 14:03 UTC snapshot (v0.9 rules, 1,338 tokens, 94 trending), all 1,338 stored states reproduced from their inputs and agreed with the oracle. The three Market Pulse scopes counted exactly the rows behind them. The brief's 57 Trending moves in 24h matched 57 transitions, and 56 of the 57 tokens were still in the state they moved into. Every generated string passed, including the reads of all 94 trending tokens. Read again from CoinGecko 4 minutes later, all six extreme tokens gave the same state, except Reviving USDT-TRC20, which the first `--live` build compared with its own snapshot reading. The audit now uses the snapshot's previous observation. Agent run, no blind labels.

| Extreme | Token | State and evidence | Pool |
| --- | --- | --- | --- |
| Most Zombie | GAS | 3 of 5 signals: 24h volume 256.8× the $4.5K reserve, 72% of wallets on both sides, 7.7 trades per wallet | [GeckoTerminal](https://www.geckoterminal.com/solana/pools/CsTn58M46DZUBofUBwspqkjCQLGvyZSyXdbhxHZcAm5o) |
| Most Golden | Punch | Alive, 0 signals, $1K position at Exit High, 4,083 wallets, 2,760 buyers to 2,694 sellers | [GeckoTerminal](https://www.geckoterminal.com/solana/pools/A6KHMiFzn9AM7VKBtVP4fZNY9bCo2jP63R9dphaW1vrq) |
| Most alive | CASH | Alive, 0 signals, 4,545 wallets, Clean: buyer balance is the one Golden gap | [GeckoTerminal](https://www.geckoterminal.com/solana/pools/3wijQvPKm6jHQrAkfPpok5o8WjCWPm1DGG17NmeW8q1w) |
| Most dead | CYHK | Dormant: no trades in 24h on the largest idle reserve of the snapshot | read with `--live` |
| Most declining | MYC | Declining by volume: no volume in the last 6h, after the same at the previous snapshot | read with `--live` |
| Most reviving | USDT-TRC20 | Reviving: 6h rate 3.6× the earlier 18h, 100% of 24h wallets recent | read with `--live` |

GAS, Punch and CASH each passed 16 of 16 format checks on the same snapshot. The Punch X draft kept Golden, the four check values and the holder position against the reserve in 279 of 280 characters with the evidence link. CASH printed its top holder at 3,103% of the $2.7M reserve, an instance of [discrepancy 7](VALIDATION_CASES.md#discrepancies).

## State persistence

A state is useful only if it describes the token for longer than one snapshot. Persistence is the share of tokens whose state is unchanged after a horizon, per state. Moves are listed by destination so that, for example, Zombie → Dormant and Zombie → Reviving stay apart.

Market Pulse shows a live, shorter view of the same question in **Track Record**: states recorded about a day earlier, compared as stored with the current snapshot, with the real horizon in the text. It is a product view, not a ledger figure: it does not reclassify under one version and never fills `labels.csv` or the Scoreboard.

### Method

1. `pnpm validate:persistence` reclassifies every token's stored history under the current methodology, in order, so both ends of a pair use the same rules.
2. The base is the latest snapshot that has a later snapshot at least `--hours` after it (default 168, seven days).
3. A token missing from the later snapshot left the observed set. It is counted apart and never as a change.
4. With `--fill`, due rows get `d7_state` and `d7_as_of` in `labels.csv`, and due frozen cases get a `d7` field: the state in the first snapshot at least seven days after `as_of`.

### Re-observation

The snapshot reads trending, new and launch pools, then refreshes known pools with `pools/multi` within a budget of 900 pools (120 keyless). The refresh used to take the newest tokens only, so a token left the observed set within hours. 111 of 1,335 tokens from 17:18 UTC were still observed at 18:53 UTC. The refresh now fills its budget in three tiers:

1. Mints in `validation/cases/` and `labels.csv`, every snapshot ([tracked.ts](../server/tracked.ts)).
2. Half of the rest: the newest tokens, as before.
3. The other half: the tokens observed longest ago, so every known token is read again in turn.

After one snapshot with the new refresh, 497 of the 1,335 tokens from 17:18 were observed again, and all 7 frozen cases.

### Results

| Horizon | Base → later | Methodology | Source |
| --- | --- | --- | --- |
| 2.2h | 2026-12-12 17:18 → 19:29 UTC | v0.2, reclassified | Copy of the local database plus one Analyst snapshot at 19:29 UTC |

| State at base | Tokens | Unchanged | Moved to | Not observed later |
| --- | ---: | --- | --- | ---: |
| Alive | 630 | 220 of 229 | Declining 8, Zombie 1 | 401 |
| Declining | 78 | 21 of 27 | Alive 5, Unknown 1 | 51 |
| Zombie | 43 | 19 of 19 | — | 24 |
| Dormant | 289 | 139 of 140 | Unknown 1 | 149 |
| Unknown | 295 | 75 of 82 | Dormant 6, Alive 1 | 213 |
| All | 1,335 | 474 of 497 | | 838 |

Under v0.1 the same pair gave 466 of 497, with Declining 12 of 24: 11 returned to Alive. Of those, 7 were still running 34–50% below their 24h average and had only stepped across the −50% cutoff. v0.2 holds them ([discrepancy 15](VALIDATION_CASES.md#discrepancies)). Of the 5 that still leave Declining, 2 are reserve drops that last one snapshot by construction ([discrepancy 16](VALIDATION_CASES.md#discrepancies)) and 2 are volume recoveries. Reviving had no token at the base. Seven-day reads: 0 of 8 frozen cases and 0 of 0 labels are due, since the history covers 3.5 hours.

## Move confirmation

A move that flips back at the next snapshot is noise in the reading, not a change in the token. Every move between classified states is read against the token's next stored observation (rule in [Methodology](METHODOLOGY.md#move-confirmation)). Run against a copy of the database:

```
PGLITE_DIR=<copy> pnpm validate:moves
```

Whole history 2026-12-12 15:58 → 2026-12-13 14:36 UTC, states as recorded (v0.2 to v0.10 rules):

| Move | Moves | Held at next snapshot | Went back | Moved on | Pending |
| --- | ---: | --- | ---: | ---: | ---: |
| Alive → Declining | 2,106 | 192 of 797 | 457 | 148 | 1,309 |
| Declining → Alive | 591 | 359 of 385 | 25 | 1 | 206 |
| Declining → Dormant | 369 | 301 of 301 | 0 | 0 | 68 |
| Zombie → Alive | 332 | 199 of 203 | 2 | 2 | 129 |
| Alive → Dormant | 236 | 201 of 201 | 0 | 0 | 35 |
| Alive → Zombie | 153 | 108 of 130 | 15 | 7 | 23 |
| Zombie → Dormant | 49 | 49 of 49 | 0 | 0 | 0 |
| Reviving → Alive | 29 | 27 of 27 | 0 | 0 | 2 |
| Zombie → Declining | 28 | 12 of 23 | 0 | 11 | 5 |
| Declining → Zombie | 9 | 8 of 9 | 0 | 1 | 0 |
| Declining → Reviving | 6 | 0 of 5 | 0 | 5 | 1 |
| Dormant → Declining | 1 | 1 of 1 | 0 | 0 | 0 |
| All | 3,909 | 1,457 of 2,131 | 499 | 175 | 1,778 |

**What it shows.** Alive → Declining is the weak move: 192 of 797 held. Split by rule since 2026-12-13 00:00 UTC, the reserve rule (`STATE_DECLINING_RESERVE`) went back 110 of 127 times read again, the volume rule (`STATE_DECLINING_VOLUME`) 3 of 97. Moves into Zombie held 116 of 139. The cause: the rule compared each reserve only with the previous snapshot, so a drop that persisted read Declining for one snapshot and Alive at the next (3h after such a move, 386 of 394 reserves were still below 70% of the level before the drop). v0.11 measures against the 24h high. Reclassified history, v0.10 → v0.11: Alive → Declining held 238 of 749 → 561 of 767, all moves went back 349 → 20. The table above stays as recorded.

## Controls

Rules C1, written in [`validation/controls/expected.json`](../validation/controls/expected.json) at 2026-12-13 14:49:57 UTC, hash in `expected.sha256`, before any control was scored. Eight established Solana markets (JUP, BONK, WIF, RAY, PYTH, JTO, POPCAT, ORCA) are expected to read **Alive** with a $1K position at **Exit Capacity High**, on a single live read without history. `pnpm validate:controls` records the raw CoinGecko `tokens/{mint}/pools` responses in `recordings/` and the verdicts in `results/`; `test/controls.test.ts` replays every recording offline and fails when a verdict moves. A miss stays published.

| Read | Version | Result | Misses |
| --- | --- | --- | --- |
| 2026-12-13 14:52 UTC | v0.10 | 7 of 8 as expected. No control Zombie or Dormant | ORCA read Reviving (1 signal, $577K reserve): the single-read Reviving rule fired on a healthy market |
| 2026-12-13 14:52 UTC, same recording | v0.11 | 8 of 8 as expected | None. The v0.11 Reviving rule needs an earlier 18h without volume on a first read. A rule fixed after its miss passes on the same data by construction: the next fresh recording is the real test |
| 2026-12-13 16:04 UTC, fresh recording | v0.11 | 8 of 8 as expected. No control Zombie or Dormant | None. ORCA Alive (1 signal, $575K reserve) on data the rule was not fixed on |

A separate [CoinGecko source audit](SOURCE_AUDIT.md) replays the frozen F1 outcome arithmetic and registers a prospective eight-pool control read. Its 24h and 48h windows open December 17 and 18 at 18:05 UTC. The control cohort has no graded horizons at baseline. The same audit documents the expanded source panel and the evidence gaps for the 24 calculation IDs.

## Liquidity Flow track record

Does a [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) reading say anything about what a token does next? The flow moves no state, so it is checked the way the states are: the marker at one snapshot against the state some hours later, read from stored snapshots only.

**Why validate it.** Inflow is the reading a trader is most tempted to act on. If tokens with an Inflow faded as often as the rest, the label would be noise; if they faded more often, Inflow would mark a burst, not a base. The same check asks whether Outflow and LP removed come before fading, whether Golden holds once Golden states exist in the window, and whether the Exit Capacity of the reference position tells anything beyond the reserve itself.

**Method.** `pnpm validate:flows` reads the running API over HTTP, so it never opens the database. Anchors every `--step` hours over the snapshots Market Pulse lists; at each anchor the flow is read against the snapshot nearest `liquidityFlow.hours` earlier with the functions the screens use, and the state against the snapshot nearest `--outcome` hours later. Faded: Declining, Zombie or Dormant later. Active: Golden, Alive or Reviving. Unread: missing or Unknown later, left out of `k of n`. A token is counted at each anchor it was read at, so the rows are token-readings, not tokens.

### Results

Run 2026-12-14 19:40 UTC, v0.14, snapshots 2026-12-13 19:19 → 2026-12-14 19:33 UTC (the 96 snapshots Market Pulse lists). Agent run, no labels.

| Marker at the anchor | 12h later, 2 anchors 6h apart | 6h later, 5 anchors 3h apart |
| --- | --- | --- |
| Inflow | faded 6 of 12, 4 unread | faded 20 of 37, 8 unread |
| Steady | faded 27 of 99, 25 unread | faded 98 of 279, 35 unread |
| Outflow | faded 13 of 15, 5 unread | faded 31 of 39, 4 unread |
| LP removed | faded 2 of 2, 1 unread | faded 5 of 5, 1 unread |
| Golden, Golden setup | none in the anchors (Golden began with v0.13 on 2026-12-14 15:07 UTC) | none |
| Exit High | faded 51 of 138, 101 unread | faded 136 of 371, 221 unread |
| Exit Medium | faded 9 of 12, 76 unread | faded 34 of 41, 200 unread |
| Exit Low | faded 2 of 2, 477 unread | faded 1 of 2, 1,175 unread |

**Reading.** In this one day of history, tokens with an Outflow faded more often than Steady ones at both horizons, and so did tokens with an Inflow: a large reserve move either way came before fading more often than a steady pool. That is why the screens never present Inflow as a reason to enter, and why every Liquidity map shows what became of earlier flows next to the current ones. Most Exit Medium and Low pools are unread later, because their tokens fall to Unknown below the reserve or trade floor. The anchors overlap in tokens and cover one day, so these are counts, not rates; no probability is claimed.

**Next.** Repeat after 48h and 7 days of history with non-overlapping anchors; add Golden once Golden states fall inside the anchors; freeze one Inflow, one Outflow with LP removed and one Golden-with-entries token as cases with `pnpm validate:freeze` against a stopped copy of the database. Frozen on 2026-12-14 from the 19:49 UTC snapshot as cases [09–11](VALIDATION_CASES.md#cases): ORDILINK, ELON, MASK. Between 19:33 and 19:49 UTC ORDILINK's depth part moved from −6.4% to −1.9%, so at the frozen snapshot its Outflow is a price fall, not LP removed; the case keeps that reading. No Golden-with-entries token was in the snapshot. The flows are also tested forward: [rules F2](VALIDATION_FORWARD.md#rules-f2), H3 and H4.
