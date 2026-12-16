# CoinGecko source audit

`pnpm validate:source` runs an offline comparison using Python 3 and Node.js 24. The Python reference reads CoinGecko fields and frozen observation inputs directly. It computes expected values without calling Token Pulse's API, reading rendered output for expectations, importing the production methodology, or making a network request. A separate Node adapter runs the production calculations over the same inputs. The comparison reports mismatches. [Coverage by calculation ID](../validation/source-audit/coverage.json) records the initial assertions and evidence gaps for all 24 [MATH_SPEC](MATH_SPEC.md) IDs.

## Results

| Evidence | Passed | Scope |
| --- | ---: | --- |
| POOL-01 | 32 of 32 | Pool address and reserve selected across four first-page CoinGecko readings for eight established tokens. The cohort tests established markets. |
| EXIT-01 | 32 of 32 | Ratio and band for a fixed $1,000 position. Holder sizing and execution prices are outside this check. |
| TRADE-01 | 32 of 32 | 24h buy-only, sell-only and both-side counts from consistent source counts. |
| LIQ-01 | 3 of 3 | Window eligibility, reserve change and direction in archived, normalized observations 09–11. Cohort ranks and the upstream response bodies remain open. |
| LIQ-02 | 3 of 3 | Price and estimated depth components and the resulting LP band. The reference derives depth from the square root of the change in R²/P. Direct liquidity events need separate evidence. |
| POOL-03 | 32 of 32 | Reserve breakdown and four position sizes on the first-page shortlist. Category peers remain open. |
| STATE-01 | 32 of 32 | Signal eligibility, values, hits and total score for the snapshot detector. Concentration is unread in this calculation. |
| STATE-02 | 32 of 32 | First observation state and reason code. Prior state, decline hysteresis and Golden confirmation remain open. |
| TRADE-02 | 8 of 8 | Ranked wallets, observed trade count, USD denominator, time bounds and side on latest-trade samples. Range pagination and holder joins remain open. |
| VAL-01 | 2 of 2 | F1 24h and 48h fade counts, read denominators and exact Fisher right-tail probabilities. The original grades retained normalized outcome fields. |

| Frozen observation | USD reserve change | Price component | Estimated depth change | Reading |
| --- | ---: | ---: | ---: | --- |
| ORDILINK at 2026-12-14 19:49 UTC | −39.19% | −38.04% | −1.86% | Outflow. Estimated depth remained inside the LP band. |
| ELON at 2026-12-14 19:49 UTC | −29.11% | −23.49% | −7.35% | Outflow. Estimated depth crossed the LP removal band. |
| MASK at 2026-12-14 19:49 UTC | +13.14% | Unread | Unread | Inflow. No supported depth decomposition. |

The F1 replay reproduced H1 and H2 at both horizons. At 24h the one-sided p-values were 0.9603 and 0.9586. At 48h they were 0.9508 and 0.9682. Neither registered hypothesis was supported. The replay confirms the grades' arithmetic given their retained inputs. [Original grade ledger](VALIDATION.md#locks-and-grades).

## Capture, integrity and prospective controls

- `pnpm validate:source:capture` uses the shared server client without its response cache. It stores the parsed CoinGecko response body with endpoint path, query, request and receipt time, source mode and mint. It writes a new content-addressed file. This freezes the recorded JSON representation, including source fields before normalization. The API key stays in the local environment. Captures use public market endpoints only.
- Run `sha256sum -c validation/source-audit/inputs.sha256` from the repository root. The [SHA-256 manifest](../validation/source-audit/inputs.sha256) freezes the three pool captures, normalized liquidity cases, existing forward locks and grades, control lock and coverage registry. The audit checks the two historical lock hashes against their existing ledger. Capture time and SHA-256 serve different purposes. SHA-256 checks integrity against a trusted digest. The audit files have no independent Solana timestamp attestation.
- [Control lock CG-C1-forward-v1](../validation/source-audit/control-lock.json) fixes eight pool addresses and the baseline received at **2026-12-16 18:05:24 UTC**. It registers a control expectation that the re-read pools will avoid a fade and retain High Exit for the same $1,000. A fade means zero swaps, reserve below $1,000, or reserve falling by at least 50%. Both swap counts and reserve are required for a read. Missing, incomplete or differently attributed pools stay unread.
- The windows are **December 17 18:05:24 through December 18 06:05:24 UTC** and **December 18 18:05:24 through December 19 06:05:24 UTC**. Run `pnpm validate:source:follow-up 24` or `pnpm validate:source:follow-up 48` during the matching window. The command reads the same addresses via `pools/multi` and writes the reply under its SHA-256 without changing the lock. The offline command independently checks identity and the window, then reports the numerator, denominator and unread pools for each outcome. A failed fetch leaves the window open for retry. Both outcomes were pending at baseline.
- The existing lifecycle F1/F2 locks and the eight established controls use different populations. Report them independently. CoinGecko feeds both the engine and the source audit. A separate computation checks interpretation of CoinGecko's fields. An aligned Solana RPC or indexed DEX event check is a separate provider-level cross-check, with its own slot, USD valuation basis and coverage.

## Expanded source panel

The [panel lock](../validation/source-audit/panel-lock-cc9f79eb883cabb2ed2b897be260dfcd74ed00a5239f2844b29ab39b4e4abde2.json) binds the baseline, the eight pinned mints and pools, the request plan, and the [protocol for all 24 calculation IDs](../validation/source-audit/panel-protocol.json). The [baseline](../validation/source-audit/panel-baseline-fc2cab47c03c30eeb98eca68699db85fe18f40ab3b77dc8dd8cc64e2aeffbe8f.json) ended on December 16 at 18:14:37.810 UTC. It contains 59 successful replies across discovery, token and pool evidence and 16 recorded HTTP 400 statuses across holders charts and liquidity events. Check the three files with `sha256sum -c validation/source-audit/panel.sha256`.

| Horizon | Opens (UTC) | Closes (UTC) | Status |
| --- | --- | --- | --- |
| 5–7h | December 16, 23:14:37.810 | December 17, 01:14:37.810 | Pending |
| 24h | December 17, 18:14:37.810 | December 18, 06:14:37.810 | Pending |
| 48h | December 18, 18:14:37.810 | December 19, 06:14:37.810 | Pending |

Run `pnpm validate:source:panel <lock-filename> <5|24|48>` in the registered window. The offline audit verifies the capture against the locked request plan and uses eligible same-pool 5–7h pairs for the reserve and estimated depth comparisons. It also replays the pool-list and latest-trade checks on the later replies. The remaining per-ID forward checks in the protocol still require scoring implementations or their listed source evidence. The current count is **10 of 24 IDs with an executed independent comparison**, including normalized historical evidence. The panel has zero completed horizons.

## Forward evidence by calculation

Freeze the source input and reference rule before the later reading. For deterministic metrics the prospective check is re-computation on data collected after registration. For claims about persistence, measure an explicit later outcome on a frozen cohort. Publication and display checks retain the original scope, denominator and time.

| ID | Evidence to lock and later check |
| --- | --- |
| POOL-01 | Page scope and mint before capture. Compare the selected pool against source reserve and activity on the next capture. Re-read the pinned address separately from any new selection. |
| LIQ-01 | Lock mint and pool at baseline. Collect the raw pair 5–7h apart and recompute change and both ranks over the frozen universe. For predictive validation use the prospective Outflow/Inflow versus Steady cohorts in F2. |
| LIQ-02 | Lock pool type and baseline reserve and price. At the second read compare depth to a matched liquidity event window when available. Use F3 for the distinct claim about whether previously depleted pools fade. |
| LIQ-03 | Lock the raw pairs, state inputs and full exposure set before testing backed coverage and hot ranks. Report fresh reserve outcomes by locked marker only after registering denominators and the comparator. |
| EXIT-01 | Freeze the position basis and pool reserve. Re-read the same pool and recompute the share and band. The eight-pool control lock covers the fixed position. |
| POOL-02 | Freeze competing pool addresses and split time. Collect complete equal OHLCV windows and compare independent per-pool volume share shifts. |
| POOL-03 | Freeze the selected pool and public peer scope. Re-read reserves for each address, recalculate totals, missing coverage and the position ladder. |
| LIQ-04 | Freeze rule precedence, same-pool baselines and scope for event and trade reads. Check the verdict on the next complete reading, preserving estimated and recorded evidence types. |
| STATE-01 | Freeze the source fields and per-signal thresholds. Apply independent signal tests to the next untouched observation and check evidence codes and unread inputs. |
| STATE-02 | Freeze state and reasons before a subsequent CoinGecko reading per F1/F2. Independently classify the original state when the raw preceding inputs are available. |
| TRADE-01 | Freeze buyer, seller and unique wallet rules. Run the independent union and overlap check on the next pool read. |
| TRADE-02 | Freeze pool, UTC bounds and pagination contract. Sum returned trade USD by public address and check independent rank, coverage and final denominator after window close. |
| TRADE-03 | Freeze the qualifying window and entries. Fetch the next complete trade and holders readings and check the same entries against held-size and reserve requirements. |
| TRADE-04 | Freeze move time, pool and matched nonoverlapping windows. Independently compare totals and aligned address activity after both windows close. |
| STATE-03 | Freeze the applicable threshold, prior values and margin. Check the margin separately from whether the next reading met the condition for a move. |
| HIST-01 | Freeze eligible moves. Score each against its first subsequent observation under the inclusion rules for unread outcomes. |
| HIST-02 | Freeze previous states, scope and eligible depth group. Build the transition matrix from the later observations and check denominator conservation. |
| WALLET-01 | Use a public control portfolio with authorized publication or a private local artifact. Freeze mint, position and basis. Re-read pool evidence and compare grade and checked-value weights. |
| WALLET-02 | Freeze a public audit list of mints before collection. Compare matched, missing and flagged counts on the next captured token list. |
| COHORT-01 | Freeze observed launch membership, attribution and age rules. Re-read the same member set and count eligible Active and classified mints per age and launchpad. |
| COHORT-02 | Freeze Trending membership, publication date and earlier comparator. Recompute the edition counts and preserve the original observation time through later retrieval and export. |
| VAL-01 | Freeze outcome fields, window, hypotheses and thresholds. Verify SHA-256 and independently grade the later read. F1 counts and probabilities replay. |
| HIST-03 | Freeze prior markers, state and matched cohort. Count later Active, faded and unread observations. The existing F2/F3 comparisons register separate outcome rules. |
| COHORT-03 | Freeze segment metadata, move window and Trending membership. Check denominators and watch ranks on a later held-out snapshot under that scope. |

## Research notes

- Raw-layer practitioners recommend retaining the closest available representation of source data and keeping immutable batches. That informs the captured body and per-request provenance. [Reddit r/dataengineering raw-layer discussion](https://www.reddit.com/r/dataengineering/comments/1fhrrge/how_is_your_raw_layer_built/).
- Discussion of backtest failures highlights point-in-time data, survivorship bias and genuinely untouched holdouts. Fixed mint/pool membership and unread counts matter because reselecting survivors changes the denominator. [Reddit r/quantfinance point-in-time discussion](https://www.reddit.com/r/quantfinance/comments/1watwvs/what_usually_breaks_first_when_a_backtest_meets/).
- CoinGecko documents the distinction between time-aligned pool observations, historical OHLCV and trade history. Archive response windows and pagination boundaries before calculating aggregates. [CoinGecko pool data guide](https://www.coingecko.com/learn/how-to-pull-crypto-prices-from-dexs), [CoinGecko trade history and pagination](https://status.coingecko.com/info_notices/398467).

- ProPublica's audit guide calls for tracing results back to source records and retaining a log of transformations. The panel keeps request and receipt times, failed reads and separate reference code so a reviewer can inspect each stage. [ProPublica data bulletproofing guide](https://github.com/propublica/guides/blob/master/data-bulletproofing.md).
- The Reddit discussion on look-ahead bias illustrates the risk of using the current bar before it closes. Keep later acquisitions separate and score only after the registered window opens. [Reddit r/algotrading discussion](https://www.reddit.com/r/algotrading/comments/1tpren4/letting_an_llm_write_your_backtest_check_for_this/).
