# Validation ledger

Token Pulse publishes heuristic findings, so it owes the reader three answers: is the state right, does it last, and does the text say only what the data says. This ledger defines how each answer is measured and records what has been measured so far. The rules being tested are in the [methodology](METHODOLOGY.md).

## At a glance

| Question | Method | Source | Measured so far |
| --- | --- | --- | --- |
| Is the state right? | Blind hand labels against the model | [`validation/labels.csv`](../validation/labels.csv) | 0 labels |
| Does the state last? | Re-read each labeled token seven days later | same file, `d7_*` columns | Not started |
| Does the text match the data? | Automatic checks on every generated clause | [render.ts](../server/copy/render.ts), [copy.test.ts](../test/copy.test.ts) | Running on every request and in `pnpm test` |

Rates are written as `k of n`, never as a bare percentage, and always with the methodology version they belong to.

## State accuracy

### Blind labeling

1. Note the snapshot time and methodology version shown in the app.
2. Open the main pool's trades on Solscan or GeckoTerminal **before** looking at Token Pulse, and decide a state with the guide below.
3. Record the link that decided it and one sentence of evidence.
4. Only now copy Token Pulse's state, score and Exit level into the row. The hand label is never edited after that. A correction is a new row that says why in `notes`.

### Labeling guide

| Label | What the trades and pool history show |
| --- | --- |
| Alive | Many distinct wallets, varied sizes, new wallets still arriving, steady reserve |
| Declining | Trading continues while hourly activity or reserve clearly falls |
| Zombie | Volume from a few wallets trading back and forth, recurring sizes, turnover far above the reserve |
| Dormant | No trades in the last 24 hours |
| Reviving | Quiet or fading before, now a clear return of volume from wallets new to the pool |
| Unknown | The trades do not support a decision |

For Exit, compare the largest holder that is not a pool with the reserve. **Low** if selling it would clearly empty the pool, **High** if the reserve is several times larger, **Medium** in between.

### labels.csv columns

| Column | Filled | Content |
| --- | --- | --- |
| `id` | when labeling | Row number, never reused |
| `mint`, `symbol`, `pool` | when labeling | Token mint, display symbol, main pool |
| `as_of`, `methodology` | when labeling | Snapshot time in UTC, methodology version |
| `case` | when labeling | Group from the sample plan |
| `label_state`, `label_exit` | when labeling | Hand labels |
| `evidence_url`, `labeler`, `notes` | when labeling | Deciding link, initials, one sentence |
| `model_state`, `model_score`, `model_exit` | after labeling | Token Pulse output |
| `d7_state`, `d7_as_of` | seven days later | State in the snapshot nearest to `as_of` + 7 days |

### Metrics

| Metric | Definition | Why it matters |
| --- | --- | --- |
| Agreement | rows where hand and model state match ÷ rows not labeled Unknown, overall and per state | Overall trust in the states |
| Zombie precision | rows labeled Zombie ÷ rows the model called Zombie | Protects the headline claim |
| Zombie recall | rows the model called Zombie ÷ rows labeled Zombie | Shows what the detector misses |
| Exit agreement | matching levels ÷ rows where neither side is Unknown | Trust in Exit Capacity |
| False alarms on liquid references | liquid, widely traded tokens labeled Alive that the model calls Zombie or Exit Low, listed by name | One is enough to question a parameter |

### Sample plan

The sample grows until each group reaches its target, 30–50 rows in total.

| Group | Purpose | Target | Labeled |
| --- | --- | ---: | ---: |
| Score ≥ 3 | Precision of Zombie | 10 | 0 |
| Score = 2 | Tokens decided by the threshold | 5 | 0 |
| Liquid references | Large reserve and many wallets | 5 | 0 |
| Pools under 24h old | Launch activity resembles Zombie signals | 5 | 0 |
| Declining | Reserve and volume-decay rules | 5 | 0 |
| Reviving | Rarest state | 3 | 0 |
| Dormant | Sanity check | 3 | 0 |
| Too few trades | Unknown handling | 2 | 0 |
| Analyst key | Exit from real top holders | 5 | 0 |
| Keyless | Exit from the top-10 average | 5 | 0 |

## State persistence

Seven days after `as_of`, fill `d7_state` and `d7_as_of`. Persistence is the share of tokens whose state is unchanged, per state. Moves are listed by destination so that, for example, Zombie → Dormant and Zombie → Reviving stay apart.

## Text faithfulness

Every generated clause passes `check()` in [render.ts](../server/copy/render.ts) before it reaches the API. A failing clause is dropped and logged. [copy.test.ts](../test/copy.test.ts) applies the same checks to every template variant.

| Check | Passes when | Runs | Status |
| --- | --- | --- | --- |
| Traceable numbers | Every number is a formatted slot value, apart from windows, survival days and top-N groups | Each clause, tests | Active |
| No empty values | No `undefined`, `NaN`, `null` or `{{` | Each clause, tests | Active |
| No forbidden wording | No probability, forecast, advice or intent word | Each clause, tests | Active |
| Required notices | Zombie reasons say "Manipulation not proven", Exit text says "estimate by reserve" | Tests | Active. Post attribution is added in code and not tested |
| Stable wording | Same code, slots and seed give the same sentence | Tests | Active |
| Length limit | Text fits its screen element or post | — | Planned |
| Card and screen agree | A card, its X draft and its screen show the same values | — | Planned. Today they read one snapshot through one formatter |

## Scoreboard

Filled from `labels.csv`, one row per methodology version. Cells stay `—` until labels exist.

| Version | Rows | Agreement | Zombie precision | Zombie recall | Exit agreement | False alarms | Unchanged after 7 days |
| --- | ---: | --- | --- | --- | --- | --- | --- |
| v0 | 0 | — | — | — | — | — | — |

Hand label (rows) against model state (columns), for the latest version:

| | Alive | Declining | Zombie | Dormant | Reviving | Unknown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Alive | — | — | — | — | — | — |
| Declining | — | — | — | — | — | — |
| Zombie | — | — | — | — | — | — |
| Dormant | — | — | — | — | — | — |
| Reviving | — | — | — | — | — | — |

## Log

| Date | Version | Entry | Scoreboard before → after |
| --- | --- | --- | --- |
| 2026-12-12 | v0 | Ledger and `labels.csv` created | — |
| 2026-12-12 | v0 | Text checks active in runtime and tests | — |
