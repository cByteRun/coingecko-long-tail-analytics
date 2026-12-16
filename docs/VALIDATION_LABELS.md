# Manual state validation

[Validation ledger](VALIDATION.md)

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

For Exit, compare the largest holder that is not a liquidity account with the reserve. **Low** if selling it would clearly empty the pool, **High** if the reserve is several times larger, **Medium** in between.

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

The sample grows until each group reaches its target, 30–50 rows in total. The frozen cases below seed the groups but do not fill them: they were reviewed by an agent with the model output in view.

| Group | Purpose | Target | Labeled | Frozen cases |
| --- | --- | ---: | ---: | --- |
| Score ≥ 3 | Precision of Zombie | 10 | 0 | 01, 04 (v0) |
| Score = 2 | Tokens decided by the threshold | 5 | 0 | 01, 04 (v0.1+), 03 |
| Liquid references | Large reserve and many wallets | 5 | 0 | 06, 07 |
| Pools under 24h old | Launch activity resembles Zombie signals | 5 | 0 | 01, 04 |
| Liquidity Flow | Inflow, Outflow and LP removed read from two stored readings | 3 | 0 | 09, 10, 11 |
| Declining | Reserve and volume-decay rules | 5 | 0 | 02, 08 |
| Reviving | Rarest state | 3 | 0 | 03 |
| Dormant | Sanity check | 3 | 0 | — |
| Too few trades | Unknown handling | 2 | 0 | 05 |
| Analyst key | Exit from real top holders | 5 | 0 | 01–08 |
| Keyless | Exit from the top-10 average | 5 | 0 | — |

## Scoreboard

Filled from `labels.csv`, one row per methodology version. Cells stay `—` until labels exist.

| Version | Rows | Agreement | Zombie precision | Zombie recall | Exit agreement | False alarms | Unchanged after 7 days |
| --- | ---: | --- | --- | --- | --- | --- | --- |
| v0 | 0 | — | — | — | — | — | — |
| v0.1 | 0 | — | — | — | — | — | — |
| v0.2 | 0 | — | — | — | — | — | — |
| v0.3 | 0 | — | — | — | — | — | — |
| v0.4 | 0 | — | — | — | — | — | — |
| v0.5 | 0 | — | — | — | — | — | — |
| v0.6 | 0 | — | — | — | — | — | — |
| v0.7 | 0 | — | — | — | — | — | — |
| v0.8 | 0 | — | — | — | — | — | — |
| v0.9 | 0 | — | — | — | — | — | — |
| v0.10 | 0 | — | — | — | — | — | — |
| v0.11 | 0 | — | — | — | — | — | — |
| v0.12 | 0 | — | — | — | — | — | — |
| v0.13 | 0 | — | — | — | — | — | — |
| v0.14 | 0 | — | — | — | — | — | — |

Hand label (rows) against model state (columns), for the latest version:

| | Alive | Declining | Zombie | Dormant | Reviving | Unknown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Alive | — | — | — | — | — | — |
| Declining | — | — | — | — | — | — |
| Zombie | — | — | — | — | — | — |
| Dormant | — | — | — | — | — | — |
| Reviving | — | — | — | — | — | — |

Effect of each version on one snapshot, from stored metrics. These are model outputs, not accuracy. The 18:53 rows use the stored previous states; the 19:29 rows reclassify each token's history in order with `validate:persistence`:

| Snapshot | Tokens | Version | Alive | Declining | Zombie | Dormant | Reviving | Unknown |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-12-12 18:53 UTC | 1,339 | v0 | 462 | 92 | 170 | 310 | 2 | 303 |
| 2026-12-12 18:53 UTC | 1,339 | v0.1 | 570 | 104 | 50 | 310 | 2 | 303 |
| 2026-12-12 19:29 UTC | 1,330 | v0.1 | 558 | 87 | 46 | 325 | 4 | 310 |
| 2026-12-12 19:29 UTC | 1,330 | v0.2 | 575 | 70 | 46 | 325 | 4 | 310 |
| 2026-12-12 19:29 UTC | 1,330 | v0.3 | 575 | 70 | 46 | 325 | 4 | 310 |
