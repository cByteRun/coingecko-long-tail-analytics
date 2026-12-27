# Forward validation

[Validation ledger](VALIDATION.md)

## Forward test

Persistence asks whether a state lasts. The forward test asks whether it **tells you something about what comes next**: do pools that Token Pulse calls Zombie or Declining fade more often than pools it calls Alive? The states are locked into the repository before the outcome exists, and the result is published whatever it shows.

### Rules F1

Written on 2026-12-13, before the first lock. A change to these rules is a new rules version; locks made under F1 are graded under F1.

1. **Lock.** `pnpm forward:lock` writes every classified token (state other than Unknown) of the latest snapshot to `validation/forward/locks/<id>.json`, with its state, rule code, score and the metrics the rules read. The snapshot must be at most 60 minutes old. The file's SHA-256 goes into [`validation/forward/ledger.csv`](../validation/forward/ledger.csv). The lock and the ledger line are committed and pushed together; the push time is the public timestamp. A lock is never rewritten.
2. **Grade.** `pnpm forward:grade` reads every locked pool again from CoinGecko `pools/multi` after each horizon in `forward.horizons` (24h and 48h), within `forward.graceHours` (12h) of it. A missed window is reported and never graded later. The grader checks the lock against its ledger hash first. If a CoinGecko batch fails or the entire read is empty, the command exits with an error and leaves that horizon open for a retry inside its window. A successful batch may still omit individual pools.
3. **Outcome.** A token has **faded** when its main pool shows no trade in 24h, or its reserve is below `minLifecycleReserve` ($1,000), or it fell by at least `forward.fadeReserveDrop` (50%) of the locked reserve. A pool CoinGecko does not return is **not re-read**: counted apart, never as faded.
4. **Hypotheses.** Each compares a locked state with locked Alive tokens on the share that faded, by a one-sided Fisher exact test, supported at p below `forward.alpha` (0.05):
   - **H1.** Zombie fades more often than Alive.
   - **H2.** Declining fades more often than Alive.
5. **Described, not tested.** The full matrix of locked state against the state at the grade, classified with the locked observation as the previous one; Dormant tokens that traded again; Reviving tokens that faded; and how often a $1,000 position (`positionProbeUsd`) lost an Exit Capacity level as the reserve moved.
6. **Reporting.** Every graded horizon is listed below as `k of n` with its real hours, the p-value and the verdict, including results against the hypotheses. Proof & Trust → **Forward Test** lets readers select each graded lock and horizon, view re-read coverage and compare the reported tests. The pending lock shows UTC opening and closing times. The snapshot workflow does not run the grader.

Limits: one lock is one market day, and its tokens share that day's conditions. Many locked Alive tokens are young pools that fade within a day too, so H1 and H2 compare rates, not absolute fates. Fading by reserve or silence is not a price outcome and says nothing about the people behind a pool.

### Rules F2

Written on 2026-12-14 before 20:00 UTC, before the first F2 lock, and committed with it. F2 keeps every F1 rule, H1 and H2 included, and adds the [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) each token showed at the lock. Locks made under F1 stay graded under F1.

1. **Lock.** As F1. Each locked token also carries its Liquidity Flow at the lock: the level (Inflow, Steady, Outflow or Unknown), the reserve change, the LP reading and the hours between the two readings, computed by `server/lifecycle/liquidity.ts` against the stored snapshot nearest `liquidityFlow.hours` (6h) earlier, within `liquidityFlow.toleranceHours` (1h). Golden is reported as its own row.
2. **Grade and outcome.** As F1: the same horizons, window, fade rule and not-re-read rule.
3. **Hypotheses added.** Each compares a flow level with tokens locked Steady on the share that faded, by the one-sided Fisher exact test of F1, supported at p below `forward.alpha` (0.05):
   - **H3.** Outflow fades more often than Steady.
   - **H4.** Inflow fades more often than Steady.
4. **Described, not tested.** Tokens locked with LP removed and the share that faded; Golden tokens and the share that faded.
5. **Reporting.** As F1. Market Pulse shows H3 and H4 next to H1 and H2 once graded.

Why these two: in the [Liquidity Flow track record](VALIDATION_OBSERVATIONS.md#liquidity-flow-track-record), read on stored snapshots and in-sample, Outflow and Inflow both came before fading more often than Steady. H3 and H4 test that on states and flows written down before their outcome. Unknown flows (no comparable reading) are left out of H3 and H4. A flow is a reserve change, not a trade direction, and a faded pool says nothing about the people behind it.

### Rules F3

Written on 2026-12-15 before 02:30 UTC, before the first F3 lock, and committed before it. F3 keeps every F1 and F2 rule, H1 to H4 included, and adds five hypotheses. Each reads only fields an F2 lock already holds (state, Liquidity Flow and LP reading, reserve, pool creation time), so the lock format does not change and nothing can be added to a lock after its outcome is known. Locks made under F1 and F2 stay graded under their own rules. The code is `markerHypotheses` in [server/forward.ts](../server/forward.ts).

1. **Lock, grade and outcome.** As F2: the same lock, horizons, window, fade rule and not-re-read rule.
2. **Hypotheses added.** Each says the first group faded more often than the second, by the one-sided Fisher exact test of F1, supported at p below `forward.alpha` (0.05):
   - **H5. LP removed fades more often than Steady.** Tokens locked with LP removed against tokens locked Steady with no LP reading.
   - **H6. A $1,000 position at Exit Low fades more often than at Exit High.** The `positionProbeUsd` position against the locked reserve, Dormant left out of both groups.
   - **H7. Alive fades more often than Golden.** Support means Golden held up better than plain Alive.
   - **H8. Tokens with a Wallet Check risk reading fade more often than tokens with none.** Risk: Zombie or Declining, Outflow, LP removed, or the $1,000 position at Exit Low. None: Golden, Alive or Reviving, Steady or Inflow with no LP reading, and the position at Exit High or Medium. Dormant and tokens in neither group are left out.
   - **H9. Alive pools under 24h old fade more often than Alive pools 24h or older.** Age is the hours from pool creation to the locked snapshot; a pool without a creation time is in neither group.
3. **Reading the result.** Nine tests at 0.05 on one lock can give one support by chance. A hypothesis counts as **held** only when it is supported at both 24h and 48h and on at least two locks; one support is reported as such, never as held.
4. **Reporting.** As F1. Proof & Trust shows each graded test next to H1 to H4 (`forward.markerTests`).

**Why these five, for the reader.** Each test grades a claim a screen makes before anyone knows the outcome, so it cannot be fitted after the fact.

| Test | Screen claim it grades | Why it matters to the user |
| --- | --- | --- |
| H5 | Wallet Check ranks LP removed as the worst liquidity reading, and the Liquidity map lists it apart | A holder acts on the worst flag first; if LP removed does not come before fading, it should not lead the risk board |
| H6 | Wallet Check and Token Screener call a position at Exit Low a risk | Exit Capacity is an estimate by reserve now; H6 asks whether a thin pool now is also a pool that empties next |
| H7 | Golden is a separate, better lifecycle state than Alive | Golden is the one positive label; if Golden fades as often as Alive, it adds nothing a trader can use |
| H8 | The Wallet Check grade bundles state, flow, LP and exit into one risk reading | It is the claim a user acts on in their own wallet, tested on every locked token with a reference position instead of a wallet |
| H9 | The F1 24h grade showed pool age, not state, carried most of the outcome (post-hoc) | A post-hoc split is a hypothesis; registering it turns it into evidence or removes it, and tells the reader whether to read state or age first |

**Described, not tested, and not yet locked.** A main-pool switch (the token's liquidity moved to a new pool between two readings, Survival Study) and the control markets read forward (C1 tokens re-read at each grade, expected never to fade) are not part of F3: the switch is not stored in a lock and the controls are not in the snapshot universe.

### Locks and grades

| Lock (snapshot) | Methodology | Tokens | 24h grade | 48h grade |
| --- | --- | ---: | --- | --- |
| 2026-12-14 19:49 UTC, locked 20:00 UTC, rules **F2**, SHA-256 `261d270f…` | v0.14 | 859: Alive 346, Declining 50, Dormant 452, Zombie 10, Reviving 1. Liquidity Flow against 13:55 UTC: Steady 61, Outflow 15, Inflow 9, Unknown 774 (no reading 6h earlier); LP removed 2 | Window 2026-12-15 19:49 UTC to 2026-12-16 07:49 UTC; it opens before the submission deadline (23:59 UTC) | Window 2026-12-16 19:49 UTC to 2026-12-17 07:49 UTC |
| 2026-12-13 14:21 UTC, locked 14:27 UTC, SHA-256 `9da258a0…` | v0.10 | 727: Alive 273, Declining 141, Dormant 300, Zombie 13 | Graded 2026-12-14 14:51 UTC (24.5h), 727 of 727 pools re-read. Faded: Zombie 6 of 13, Declining 82 of 141, Alive 181 of 273, Dormant 296 of 300. H1 p 0.96, H2 p 0.96: **neither supported** | [Graded](../validation/forward/grades/2026-12-13T1421Z-h48.json) 2026-12-15 14:34 UTC (48.2h), 727 of 727 pools re-read. Faded: Zombie 8 of 13, Declining 99 of 141, Alive 213 of 273, Dormant 296 of 300. H1 p 0.9508, H2 p 0.9682: **neither supported** |

**Timestamp coverage.** The F1 lock commit (`46f2497`) was pushed after it was created. SHA-256 verifies the lock bytes against the ledger. These locks have no independent Solana timestamp attestation.

**Grade schedule.** Both F1 horizons were graded in their registered windows. The F2 windows open at 19:49:54 UTC on December 15 and 16 and close 12 hours later. Proof & Trust labels each remaining window and serves the original lock bytes and a grade CSV by state and pool age. Its SHA-256 status checks the raw lock against the ledger. `pnpm forward:grade` reads the frozen lock files and CoinGecko and does not read the snapshot store.

**24h result.** Neither hypothesis holds on this lock: Alive tokens faded more often (181 of 273) than Zombie (6 of 13) or Declining (82 of 141). Of the 152 Alive tokens that turned Dormant, all 152 showed 0 trades in 24h at the grade; at the lock each had all of its 24h trades inside the last hour (h1 = h24), that is, pools in their first hour.

**Post-hoc, not part of F1.** Split by pool age at the lock, the share that faded was Alive under 24h 168 of 211 and Alive 24h or older 13 of 62; Declining under 24h 69 of 93 and older 13 of 48; Zombie under 24h 6 of 11 and older 0 of 2. The observed fade rate varied by pool age within Alive and Declining. The small Zombie groups limit interpretation. The split was chosen after seeing the result and informed H9 for future locks. Market Pulse displays the same descriptive breakdown for the displayed grade, including unknown ages and unread pools. The registered tests still use their original groups.

This lock has 13 Zombie tokens, so H1 has little power on it alone. Later locks add samples; each is graded and reported on its own.

### Retrospective read, not a forward test

Before the first lock, the same fade rule was applied to the stored history: the 2026-12-12 15:58 UTC snapshot against each token's first reading at least 20h later, states as recorded. It is in-sample and was run while the rules were being written, so it does not count as evidence for H1 or H2.

| State at 15:58 UTC | Re-read | Faded |
| --- | ---: | --- |
| Zombie | 12 | 3 of 12 |
| Alive | 46 | 3 of 46 |
| Declining | 18 | 1 of 18 |
| Reviving | 4 | 0 of 4 |

Zombie against Alive: one-sided Fisher p 0.096, which would not meet the F1 test. Declining against Alive: p 0.74.
