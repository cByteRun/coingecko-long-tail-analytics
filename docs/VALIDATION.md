# Validation ledger

Token Pulse publishes heuristic findings, so it owes the reader four answers. Is the state right? Does it last? Does the text say only what the data says? Does one finding read the same on the screen, the card and the post? This ledger defines how each answer is measured and records what has been measured so far. The rules being tested are in the [methodology](METHODOLOGY.md).

[Math spec validation](MATH_SPEC_VALIDATION.md) records automated business invariants and their API, UI and export coverage.

## At a glance

| Question | Method | Source | Measured so far |
| --- | --- | --- | --- |
| Is the state right? | Blind hand labels against the model | [`validation/labels.csv`](../validation/labels.csv) | 0 hand labels. 11 frozen cases reviewed by an agent, not counted as labels |
| Does a finding reproduce? | Real observations frozen with their inputs and replayed | [`validation/cases/`](../validation/cases/), [cases.test.ts](../test/cases.test.ts) | 11 of 11 cases replay in `pnpm test`; 09–11 also pin Liquidity Flow |
| Do the rules do what Methodology says? | Each cutoff tested at its parameter and just below it, the state rules in their documented order, and 3,000 seeded random observations checked for invariants | [methodology.test.ts](../test/methodology.test.ts) | 31 tests in `pnpm test`. Synthetic inputs |
| Are tokens to watch graded by their rule? | Golden conditions at their parameters, edition ranks recomputed, and 1,000 seeded synthetic tokens across 25 editions checked for grade, gap count, standout ranks and wording | [watch.test.ts](../test/watch.test.ts) | 25 tests in `pnpm test`, including the Screener and Autopsy lens for tokens on and off the watchlist. Synthetic inputs |
| Do the classifier and Methodology agree, at the cutoffs too? | An oracle written from the Methodology tables against the classifier on 6,000 seeded observations placed on, one step below and one step above every cutoff, and on every frozen case. Screener rows built as the server builds them are checked for score, code, floors, reference position, grade and Golden checks | [invariants.ts](../scripts/invariants.ts), [invariants.test.ts](../test/invariants.test.ts) | 19 tests in `pnpm test`, v0.10. Synthetic inputs and 8 frozen cases |
| Does every screen say what the snapshot says? | Each stored observation reclassified from its inputs and by the oracle; Market Pulse, Daily Brief, Tokens to watch and Snapshot watchlist counts recounted from the rows; every generated string checked; the extreme tokens read again from CoinGecko | [audit-snapshot.ts](../scripts/audit-snapshot.ts), [Snapshot audit](#snapshot-audit) | Snapshot 2026-12-13 14:03 UTC, v0.9 rules: 1,338 of 1,338 states reproduce, all counters and texts pass. Agent run, no labels |
| Does Methodology describe the code? | Parameters with values, version, code families, contexts, signal rows and labels.csv columns compared with the code | [docs.test.ts](../test/docs.test.ts) | 12 tests in `pnpm test` |
| Does the text match the data? | Automatic checks on every generated clause | [render.ts](../server/copy/render.ts), [copy.test.ts](../test/copy.test.ts) | Running on every request and in `pnpm test` |
| Does one finding read the same everywhere? | Screener row, its preview read, the Autopsy read, PNG card and X draft built from each frozen case without a network; the running API compared by the format check | [sync.test.ts](../test/sync.test.ts), [check-formats.ts](../scripts/check-formats.ts) | 8 of 8 cases agree on state, score and both Exit levels in `pnpm test`, v0.8. Running API: 8 of 8 cases pass 15 of 15 checks, v0.3, snapshot 2026-12-12 19:29 UTC |
| Does a state tell what comes next? | States locked in the repository before their outcome, graded 24h and 48h later by pre-registered rules F1, F2 and F3 | [`validation/forward/`](../validation/forward/), [forward.ts](../server/forward.ts), [forward.test.ts](../test/forward.test.ts) | 2 locks. F2 lock of 859 states and their Liquidity Flow, 2026-12-14 19:49 UTC, v0.14, H3 and H4 added, not yet graded. Rules F3 (H5 to H9: LP removed, Exit Low, Golden, Wallet Check risk, pool age) written 2026-12-15 for the next lock; no F3 lock yet. F1 lock of 727 states, 2026-12-13 14:21 UTC, v0.10 (graded under F1 as locked), OpenTimestamps proof 16:05 UTC. 24h graded: Zombie faded 6 of 13 against Alive 181 of 273 (H1 p 0.96), Declining 82 of 141 (H2 p 0.96), neither supported. 48h graded: Zombie 8 of 13, Declining 99 of 141, Alive 213 of 273. Neither hypothesis supported at either horizon |
| Does every external link open the token's own page? | One link builder; every real token in cases, controls and forward locks checked offline; the live snapshot's pools looked up in CoinGecko `pools/multi` | [links.test.tsx](../test/links.test.tsx), `pnpm validate:links`, [External links](#external-links) | 1,348 of 1,348 pools of the 2026-12-14 20:51 UTC snapshot found and trading their own mint; 1,348 of 1,348 mints valid |
| Is a move more than snapshot noise? | Every move between classified states read against the token's next snapshot: held, went back or moved on | [confirm.ts](../server/lifecycle/confirm.ts), [move-check.ts](../scripts/move-check.ts), [confirm.test.ts](../test/confirm.test.ts) | Whole history to 2026-12-13 14:36 UTC, states as recorded: 1,457 of 2,131 moves read again held, 499 went back. Alive → Declining 192 of 797; all other move types 1,265 of 1,334. See [Move confirmation](#move-confirmation) |
| Do the rules stay quiet on healthy markets? | Eight deep Solana markets with the expected reading written and hashed before scoring (rules C1) | [`validation/controls/`](../validation/controls/), [controls.ts](../scripts/controls.ts), [controls.test.ts](../test/controls.test.ts) | Fresh read 2026-12-13 16:04 UTC, v0.11: 8 of 8 as expected. First read 14:52 UTC: 7 of 8 under v0.10 (ORCA read Reviving), 8 of 8 under v0.11 on the same recording. No control read Zombie or Dormant |
| Does a liquidity reading come before fading? | [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) markers at one snapshot against the state 6h and 12h later, through the running API | [flow-check.ts](../scripts/flow-check.ts), [liquidity.test.ts](../test/liquidity.test.ts) | One day of history, v0.14: Outflow faded 13 of 15 at 12h against Steady 27 of 99, Inflow 6 of 12. Token-readings, overlapping anchors. See [Liquidity Flow track record](#liquidity-flow-track-record). Hot by liquidity has no track record yet |
| Does the state last? | Each token's history reclassified under the current version and compared N hours later. Validation tokens are re-read every snapshot | [persistence.ts](../scripts/persistence.ts), `labels.csv` and case `d7` | 2.2h read, v0.2: 474 of 497 unchanged, Declining 21 of 27. Seven-day read: history covers 3.5h so far |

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

## Frozen cases

A frozen case is one real observation kept with everything needed to recompute its finding without the network: the snapshot, the previous observation, CoinGecko metrics, a trade sample, holder data and evidence links. It answers the same question for a judge and for a user: which moment, which pool, and why this conclusion.

### What a case holds

| Field | Content |
| --- | --- |
| `id`, `group`, `question` | Case number, sample-plan group, the question the case tests |
| `token` | Mint, symbol, main pool, DEX, launchpad, sector, pool creation time |
| `snapshot`, `previous`, `transition` | Snapshot id and time, the previous observation's state, reserve and metrics, the stored transition and its reason |
| `metrics` | The CoinGecko metrics the state was computed from |
| `holders` | `top_holders` rows (Analyst key) and the top-10 share from token info |
| `tradeSample` | The pool's latest trades and how many minutes after the snapshot they were read |
| `evidence` | GeckoTerminal pool, Solscan token, the five largest sampled trades with Solscan links, top-5 wallet share |
| `stored` | State, rule code, score and reason written to the database at the snapshot, with its methodology version |
| `expected` | The same fields, the Autopsy score and the Exit estimate under the current methodology |

### Commands

```bash
PGLITE_DIR=<copy of data/pglite> pnpm validate:freeze 08 <mint> control "<question>" [snapshotId]
pnpm validate:replay
pnpm test
pnpm validate:formats <mint> [apiBase]
```

`validate:freeze` reads one token from the database and fetches its trades and holders through the shared CoinGecko client. Freeze within the snapshot interval so the trade sample belongs to the same moment. Point `PGLITE_DIR` at a copy of the database while the dev server is running. `pnpm test` fails when a template, parameter or rule changes any case output. After an intended change, `validate:replay --write` accepts the new output, and the diff goes into the [Log](#log). `validate:formats` runs against a running API.

### Cases

Cases 01–07 are from snapshot 2026-12-12 18:53 UTC (id 166), trade samples read 17 minutes later. Case 08 is from 19:29 UTC, sample read 6 minutes later. Cases 09–11 are from snapshot 2026-12-14 19:49 UTC (id 2150), trade samples read 11 minutes later, frozen against a stopped copy of the database; each also holds the same token's observation at 13:55 UTC for [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) and the reserve high and rule code the snapshot classified against. All use the Analyst key.

| Case | Token | Group | Question | Stored at the snapshot | Current, v0.3 | Exit, v0.3 |
| --- | --- | --- | --- | --- | --- | --- |
| [01](../validation/cases/01-crm.json) | CRM | transition, pool 0.8h old | Does the reason name the signals that changed? | Alive → Zombie, 3 of 5 | Alive, 2 of 5 | High, 1.5% |
| [02](../validation/cases/02-jimothy.json) | Jimothy | transition | Is the slowdown real, and how large is a holder? | Alive → Declining, volume (v0) | Alive: decay not seen in the previous reading | Medium, 18% |
| [03](../validation/cases/03-auramaxxer.json) | Auramaxxer | transition | Is a revival on this few trades meaningful? | Declining → Reviving | Reviving | High, 0.7% |
| [04](../validation/cases/04-satinu.json) | SATINU | transition, pool 0.5h old | Does turnover mean anything on a $15 reserve? | Declining → Zombie, 3 of 5 | Alive, 2 of 5 | Low, 104% |
| [05](../validation/cases/05-amc.json) | AMC | missing data | Does the text say what is missing? | Alive → Unknown, 9 trades | Unknown, 9 trades | High, 0.1% |
| [06](../validation/cases/06-bome.json) | BOME | liquid control | Bot-like repetition on a $8M reserve: no Zombie? | Alive, 1 of 5 | Alive, 1 of 5 | Low, 101% |
| [07](../validation/cases/07-zec.json) | ZEC | liquid control | Second control: no false alarm? | Alive, 1 of 5 | Alive, 1 of 5 | Low, 166% |
| [08](../validation/cases/08-jimothy.json) | Jimothy | transition, confirmed | Is Declining a lasting reading once the decay repeats? | Declining, volume (v0.1) | Declining, volume, −61% after −60% | Medium, 18% |
| [09](../validation/cases/09-ordilink.json) | ORDILINK | liquidity, PumpSwap | Is the Outflow a price fall or liquidity removed, and does Declining name its reason? | Declining, reserve 49% under its 24h high (v0.14) | Declining, reserve; Outflow −39%: price −38%, depth −1.9%, no LP reading | Medium, 13% |
| [10](../validation/cases/10-elon.json) | ELON | liquidity, PumpSwap | A Zombie losing liquidity: does the flow read LP removed rather than a price fall? | Zombie, 3 of 5 (v0.14) | Zombie, 3 of 5; Outflow −29%: price −24%, depth −7.3%, LP removed | High, 8.1% |
| [11](../validation/cases/11-mask.json) | MASK | liquidity, Meteora | Does an Inflow on a pool that is not constant-product stay a reserve change, with no split and no claim about who added it? | Alive (v0.14) | Alive; Inflow +13%, no price and depth split | Low, holder larger than the reserve |

### Review: state and text separately

Agent review on 2026-12-12. The evidence in each case file was read first, then compared with the API. It is not a blind hand label and does not enter the Scoreboard.

| Case | Evidence first | State verdict | Text verdict |
| --- | --- | --- | --- |
| 01 CRM | Pool opened 50 minutes before the snapshot, so 1h, 6h and 24h counts are equal. 14,887 trades from 2,013 wallets, 48.1× turnover. 93% of sampled trades repeat a size near $330 | v0 Zombie not supported: the 6h-in-24h signal is true by construction on this pool. v0.1 Alive with 2 of 5 holds, though the repeated size is a bot pattern left unscored | Reason names the three signals with values and the notice. Autopsy now says why the 24h comparison is empty |
| 02 Jimothy | Pool from July. 192 trades in 6h against 1,791 in 24h, reserve flat. The 6h rate against 24h moved −53%, −48%, −46% … −46%, −60% over the day's snapshots | v0.1 Declining was a step across the −50% cutoff, as at 15:58 when it flipped back within 20 minutes. v0.2 Alive until the decay repeats is supported | v0.1 text was faithful to the single reading |
| 08 Jimothy | The next reading, 19:29: −61% after −60% at 18:53, reserve $249.1K. Largest non-pool holder 18% of the reserve | Declining supported: the slowdown held across two readings 36 minutes apart | Reason names both readings with the metric and window. Card and post give the reason, Exit level and snapshot time |
| 03 Auramaxxer | $1.3K reserve. 13 trades from 7 wallets in 24h, 9 from 5 wallets in 6h. Sampled top-5 wallets carry 97% of volume | Rule applied correctly, evidence thin. A hand labeler would likely say Unknown | Reason names the rate, window and wallet share. It does not say the base is 9 trades |
| 04 SATINU | Pool opened 33 minutes before the snapshot with a $15 reserve. Top holder labeled "Mayhem Trading Agent" holds 63% | v0 Zombie not supported, same cause as 01. v0.1 Alive is not meaningful either on a $15 reserve | Reason and Exit text are faithful to the numbers |
| 05 AMC | 9 trades from 7 wallets in 24h, 0 in the last hour | Unknown supported | States the count and the 10-trade minimum, so the reader knows what is missing |
| 06 BOME | $8.0M reserve, 3,541 trades from 125 wallets (28 per wallet, market-making). Largest non-pool holder "Wallet 3" holds 29% of supply | State: no false alarm. Exit Low is literally true for the main pool but understates a token traded on many pools and exchanges | Text is faithful and says estimate by reserve. It cannot tell an exchange wallet from a holder |
| 07 ZEC | $3.1M reserve, 8,435 trades from 477 wallets. Largest holder unlabeled, 6.7% of supply, $5.1M | State: no false alarm. Exit Low has the same main-pool blind spot as 06 | As 06 |

Liquid-reference false alarms, v0.1: Zombie 0 of 2, Exit Low 2 of 2 (BOME, ZEC).

### Format check

On the 2026-12-15 23:16 UTC snapshot, Headless Chrome opened CLANKER’s Lifecycle Feed move card at 390 × 844 and 1920 × 1080. The before/at reserve comparison and stored detector checks were readable in the card. **More evidence and sharing** opened the 1200 × 675 move PNG and an X draft with CoinGecko attribution, and the primary link loaded the pinned Move verdict in Token Autopsy. Agent verification.

On 2026-12-16, the [mobile Chrome audit](../scripts/audit-mobile.mjs) verified Token Screener at 320 × 700, 360 × 800 and 390 × 844. The scrolled FRONTIER tile showed GeckoTerminal and Solscan marks, Share rendered the snapshot PNG preview and a 232-of-280-character X draft with CoinGecko attribution for the 2026-12-15 23:16 UTC snapshot, and Open Autopsy loaded the token evidence. On the same viewports, a holding from the public Pump.fun multisig opened a scrollable Wallet Check dialog, and closing it restored the list position and focus.

On the local production build, the pinned Doodles move from the 2026-12-15 09:37 UTC snapshot and the Daily Research edition from 08:52 UTC rendered their generated PNG previews in Chrome. The edition preview was 1,200 px wide and its X draft used 230 of 280 characters, including CoinGecko attribution. The PNG preview uses a browser object URL allowed by the image Content Security Policy. Agent verification.



On snapshot 2226 (2026-12-15 14:56 UTC), headless Chrome opened the Wallet Check public HAMX finding and its reserve comparison, Daily Research’s edition, Zombie share, liquidity trend and launchpad comparison, and Survival Study’s all-ages and 7d+ and 1d+ cards. The five documented examples use 188–259 of 280 X characters with attribution and a test evidence URL. Each browser export was 1200 × 675 and matched the PNG served by its local Open Graph preview. A 30-day Pump.fun filter at 7d+ restored the selected snapshot and returned 0 of 152 eligible launches. Wallet Check exports showed public state, trading and reserve evidence. Agent verification.

On snapshot 2226 (2026-12-15 14:56 UTC), the 11 documented export examples rendered at 1200 × 675. Their X drafts used 209–261 of 280 characters with the CoinGecko footer and a sample public evidence URL. Eight catalog entries with public previews returned PNGs identical to their exports when checked locally. The two PENGUIN trading cards used a separate 200-trade sample through 15:25 UTC. Agent verification.

On Lifecycle Feed snapshot 2196 (2026-12-15 07:23 UTC), the move from Declining to Alive for にくまる exported the stored pairs for reserve ($14.6K to $14.8K), volume ($31K to $30.8K) and trades (1,072 to 1,059). The pinned public preview returned the same 1200 × 675 PNG as the dialog. Share trading returned a single sample (700 trades, two-sided wallets accounted for 78% of observed volume) with its time printed separately. The two drafts used 260 and 266 of 280 characters with a sample public link. The comparable-split case is covered by an illustrative regression test. Agent verification.

On Market Pulse snapshot 2195 (2026-12-15 07:09 UTC), Hot by liquidity, Liquidity leaders, reserve change by DEX, Liquidity Flow track record and Move Confirmation returned 1200 × 675 PNGs equal to their public preview images. Their X drafts used 210–262 of 280 characters with a sample public link and the CoinGecko footer. The browser showed 131 of 189 moves held for CoinGecko Trending and the API matched 168 of 239 for All Observed. The reserve chart showed +$63.78K for PumpSwap across 61 paired pools and −$649.3K for Raydium across 20. The flow card showed 7 of 8 read-again Outflow tokens faded and 2 of 5 after Inflow, with unread counts outside those denominators. Agent verification.

On snapshot 2195 (2026-12-15 07:09 UTC), the TRUMP category export matched the Screener's Direct DEX rank (8 of 205). The full DEX map exported 1,324 tokens across 11 venues, with Raydium's −$649.3K change across 20 paired pools. The Direct DEX filter exported 205 tokens across seven venues, with Raydium's −$516.96K change across 15 paired pools. Both PNGs were 1200 × 675 and both drafts fit the X budget with a public evidence link. The browser also exercised the two export actions and checked an enriched token's selected marker. Agent verification.

On snapshot 2189 (2026-12-15 05:38 UTC), HAMX showed 118.9× 24h volume / main-pool reserve in the Screener table, side panel and X draft. The archived Alive → Zombie move on 2026-12-14 22:20 UTC still exported its recorded 29.4×. An API check for HAMX, QEPE, xSOL, JOB and Suzy matched each Screener state and stored reason to its snapshot card, verified the same public PNG bytes, and checked the pinned Rule audit link. Agent verification.

On snapshot 2189 (2026-12-15 05:38 UTC), three Market Pulse findings, a Lifecycle Feed move and six focused Token Autopsy findings for POIS returned 1200 × 675 PNGs. The ten X drafts used 187–274 of 280 characters with the CoinGecko footer and a sample public evidence URL. The eight public previews returned the same PNG bytes as their dialogs. Wallet Map and Pool depth linked directly to the pinned Autopsy, with the trade-window time and pool reading identified separately from the state snapshot. The browser check also opened the Screener reserve-change card and Daily Research from the Market Pulse lead. Agent verification, no blind labels.

On the 2026-12-13 13:46 UTC snapshot (v0.9), PUNCH (Golden) and PENGUIN (Clean) each passed 16 of 16 format checks through the running API. Chrome showed the grade badges, all four checks and the holder scale on both 1200 × 675 cards. PENGUIN marked buyer balance as a gap, with 1,085 buyers and 1,129 sellers, and placed its 69% holder marker in the Low band. The drafts used 279 and 260 of 280 characters with a sample evidence URL. The live PUNCH holder estimate varied between requests on that snapshot. Agent verification, no blind labels.

On the 2026-12-13 13:29 UTC snapshot (v0.9), all five destination counts matched the Screener transition selection in each of the three Market Pulse scopes. Chrome opened exactly 5 of 5 reported CoinGecko Trending transitions to Zombie. PUNCH passed 15 of 15 format checks. Its PNG displayed the four Golden checks and an estimated holder position at 8.0% of reserve. Its X draft used 279 of 280 characters with a sample public evidence URL. Verified the pinned Autopsy route locally. Agent verification, no blind labels.

On v0.9, PUNCH passed 15 of 15 checks through the running API on the 2026-12-13 13:14 UTC snapshot. The Screener returned all three read steps and a reference-position interpretation for 1,339 of 1,339 rows in that snapshot and 139 of 139 rows in a retained snapshot. Chrome opened the FAUCAT preview and Autopsy share dialog. Agent verification, no blind labels.

On v0.9, SLC passed 15 of 15 checks through the running API on the 2026-12-13 13:00 UTC snapshot. Autopsy showed the $1K reference at High and the live holder estimate of about $514.8K at Low against the same $859.2K reserve. The post retained the holder level and reserve notice, and the PNG rendered.

On v0.8, after the share card and X draft rework, BEAT (Declining) and CONCENTRIC (Zombie) each passed 15 of 15 checks through the running API on the 2026-12-13 08:07 UTC snapshot. The checks compare plain text, without the on-screen value marks.

On v0.7, BEAT passed 15 of 15 checks through the running API on the 2026-12-12 22:06 UTC snapshot.

On v0.4, BEAT passed 15 of 15 checks on the 2026-12-12 21:33 UTC snapshot. FAUCAT's live Autopsy returned `STATE_UNKNOWN_THIN_RESERVE` and its historical Declining → Alive comparison showed $0.0058 on both sides. The full FAUCAT format check requires a Screener row and could not run when FAUCAT was outside the latest snapshot. The archived Daily Research summary at 18:36 UTC now shows 11 of 92 with Zombie signals and 81 outside the Zombie group.

[check-formats.ts](../scripts/check-formats.ts) reads `/api/tokens`, `/api/tokens/:mint`, `/api/tokens/:mint/share` and `/api/pulse` for one token. It builds the X draft exactly as the share dialog does, with the CoinGecko footer and a page link.

| Check | Passes when |
| --- | --- |
| Same snapshot | Screener, Autopsy and Market Pulse report the same `asOf` |
| Same state | Screener row, Autopsy and post agree |
| Same reason | The Autopsy explanation contains the Screener's stored reason. A Market Pulse transition carries the same reason |
| Decision score | The card uses the score stored at the snapshot, not the Autopsy recount |
| Reason in post | A Zombie post gives its signal count. Any other post gives the rule reason |
| Same reserve and Exit level | Autopsy and post print the same reserve and level |
| Required notices | Exit says estimate by reserve. Zombie evidence names the fired signals and the post labels the count as heuristic |
| Post intact | The share dialog keeps every server line. The draft carries the CoinGecko footer and the snapshot time and fits 280 characters with the link |
| Stands alone | The post opens with ticker, network and state. The PNG renders |

Result on 2026-12-12, local API on a copy of the snapshot database: v0.1, all 7 cases pass 15 of 15; v0.2 and v0.3 at snapshot 19:29 UTC, all 8 cases pass 15 of 15. The first run on v0 failed 2 of 7 on length. The share dialog would then have dropped the trailing "manipulation not proven" and attribution lines without warning.

### Discrepancies

| # | Cases | Finding | Effect | Action | Status |
| ---: | --- | --- | --- | --- | --- |
| 1 | 01, 02, 03, 05 | Exit took the liquidity account labeled "LP" as the largest holder | The pool was compared with itself. Exit Low on 4 of 7 cases | Skip `poolAccountLabel` labels | Fixed in v0.1 |
| 2 | 01, 04 | No new participants fired on pools younger than 24h | 120 of 170 Zombies in the snapshot were pools under 6.3h old | `expansionAgeHours` of 24h | Fixed in v0.1 |
| 3 | 01, 04 | Zombie posts exceeded the X budget, and the share dialog dropped lines from the end | The Zombie notice and attribution could vanish from a post | `fitPost` keeps required lines on the server | Fixed |
| 4 | 02, 03, 05 | Non-Zombie cards said "0 of 5 Zombie signals" and no reason | The card did not explain itself without the dashboard | `CARD_STATE` with the rule reason and window | Fixed |
| 5 | 03, 06, 07 | Cards printed the Autopsy recount score | Card and Screener could disagree | Cards use `snapshotScore` | Fixed |
| 6 | 05 | A share under 0.05% printed as 0.0% | Read as zero | Printed as <0.1% | Fixed |
| 7 | 09 | `freeze-case` kept the previous reading but not the 24h reserve high and rule code the snapshot classified against. ORDILINK, stored Declining by the reserve rule (49% under its 24h high), replayed Alive from the case alone | A case could disagree with its own snapshot for want of an input, not a rule change | Cases frozen from 2026-12-14 hold `previous.reserveHigh` and `previous.code`; replay and the oracle read them when present. Cases 01–08 lack them and replay as before | Fixed before 09–11 were committed |
| 7 | 06, 07 | Exit counts the main pool reserve only, and unlabeled exchange wallets count as holders | Exit Low on both liquid references | Planned: reserve of the token's top pools, known custody labels | Open |
| 8 | 03 | Reviving decided on 9 trades from 5 wallets in 6h | A state on very thin evidence | Candidate: minimum 6h trades for Reviving | Open |
| 9 | 04 | A $15 reserve receives a lifecycle state | Any state is noise at that size | Candidate: minimum reserve for classification | Open |
| 10 | 06, 07 | The Autopsy recount uses the latest 300 trades, minutes on a liquid pool, so concentration fires | Autopsy shows 2 of 5 where the state used 1 | Autopsy labels the sample. Candidate: a time-based sample | Open |
| 11 | 02 | Autopsy reads top holders at request time while the reserve is from the snapshot | Share moved from 17.7% to 17.9% between reads | Planned: store holder data with the snapshot | Open |
| 12 | 01 | One trade size repeated in 93% of the sample is not one of the five signals | A strong pattern appears only in Autopsy text | Candidate signal, needs labels first | Open |
| 13 | 02 | Card tiles print 17.9% and $245.36K where the text prints 18% and $245.4K | One value, two precisions | Format tiles with the template formatter | Open |
| 14 | all | The cohort refresh read only the newest tokens | 111 of 1,335 tokens observed again after 1.6h. Seven-day reads would never fill | Tracked validation mints first, then newest and longest-unread tokens | Fixed |
| 15 | 02, persistence | Declining returned to Alive for 11 of 24 tokens within 2.2h. 7 were still well below average and had stepped across the cutoff | A Declining label flickered with every snapshot | Decay must repeat to enter, recovery within `declineHoldRate` to leave. 21 of 27 unchanged after 2.2h | Fixed in v0.2 |
| 16 | persistence | Declining by reserve drop holds for one snapshot, then the reserve is compared with the already lower value | The state ends while the liquidity stays withdrawn | Candidate: hold until the reserve recovers | Open |
| 17 | Wallet Check, public exchange wallet | The largest-reserve pool of 3 held tokens had 0 trades in 24h while smaller pools traded 64–157 times | Live reads called active tokens Dormant | The main pool is the largest pool that traded in 24h. 0 of 287 discovery-list tokens change | Fixed in v0.3 |
| 18 | Wallet Check | A wallet's position is compared with one pool, and the active pool can be the smaller one | 1 position read as 1,146% of a $9.5K pool while idle pools held $98.6K | Same as 7: reserve of the token's top pools | Open |
| 19 | Wallet Check, Pump.fun multisig | Preferring any active pool chose a $0.1 pool with a few trades over a $3.9K idle pool | Exit read 227,242% of the reserve | An active pool must hold at least `mainPoolActiveShare` of the largest reserve | Fixed in v0.3 |
| 20 | Token Screener and Token Autopsy, BSP on the 2026-12-13 08:38 UTC snapshot | The Screener column read Exit Medium, Autopsy read Exit High | Both were right about different positions: a $1K reference position is 13.4% of the $7.5K reserve, the top holder 7.5%. Both were labeled "Exit Capacity" | Labels name the position; Autopsy shows both markers; one `exitLevel` and `probeExit` for every screen; [sync.test.ts](../test/sync.test.ts) pins it | Fixed |
| 21 | Random observations in [methodology.test.ts](../test/methodology.test.ts) | An Alive pool with trades but no 24h wallet count got an empty reason | Screens showed a state with no reason | A `STATE_ALIVE` variant without the wallet count | Fixed. Frozen cases unchanged |
| 22 | 03 in [sync.test.ts](../test/sync.test.ts) | A Reviving X draft with its required why line was 5 characters over the budget with a page link | The share dialog would drop the link | The exit line falls back to a shorter variant until the required lines fit | Fixed |
| 23 | Snapshot audit, 13:46 UTC | Latest State Transitions in CoinGecko Trending listed FOOM, CALLOUT, SCAT, PILL and FETCH, which were not in the view; the brief beside it counted only the view | The card contradicted the brief and pointed to tokens the view left out | The card keeps to the view's tokens in the 24h before the snapshot | Fixed in v0.10 |
| 24 | Snapshot audit, history | A Dormant pool that trades again has all its 24h volume in the last 6h, so the earlier-18h rate is 0 and no ratio exists. Reviving could never fire from Dormant, though Methodology names Dormant as its starting point. History: 0 Dormant → Reviving moves | The return the state exists for was read as Alive | Volume after a silent 18h passes the rate condition; the reason names the 6h volume and the silence. 5 of 74,905 observations change, Alive → Reviving | Fixed in v0.10 |
| 25 | Rule oracle in [invariants.test.ts](../test/invariants.test.ts) | Without a pool creation time No new participants could fire, while Reviving and Declining read the unknown age as zero | A missing value could add a Zombie signal, against "an absent value stays absent" | The signal stays empty and says why (`COV_NO_POOL_AGE`). 0 of 74,905 stored observations lack a creation time | Fixed in v0.10 |
| 26 | Snapshot audit, MIGUEL and MYC | A Declining pool with no 6h volume read "−100% against the 24h average" | Correct, but a reader had to decode it | The reason says there was no volume in the last 6h and gives the trades and wallets earlier in the window | Fixed in v0.10 |
| 27 | Snapshot audit, Punch | The Golden reason said "Met all 4 Golden checks" without a value | Why to watch did not name the evidence | The reason names the signal count, the reference position against the reserve, wallets, buyers and sellers | Fixed in v0.10 |

### Demo case

Case 08, Jimothy, `Ge87EtsjwRQbHaqQmKRno69RFTwh9bfSsm99XNxTpump`, snapshot 2026-12-12 19:29 UTC. It is a real, confirmed decline with a stored reason and an Exit estimate from Analyst holder data:

1. **Market Pulse.** The snapshot's state counts and its latest transitions set the scene.
2. **Screener** at `/screener?state=Declining`. The Why column reads "6h volume rate −61% vs 24h, 605 wallets".
3. **Token Autopsy.** The reason reads "Hourly volume of the last 6h is −61% against the 24h average, after −60% at the previous snapshot." Exit Capacity Medium: the largest holder that is not the pool holds 18% of the $249.1K reserve.
4. **Share.** The PNG and X draft repeat the same state, reason, Exit level, snapshot time and CoinGecko attribution.

Two cases show the validation process itself. Version v0 called a 50-minute-old pool a Zombie (case 01), and v0.1 fixed it. Version v0.1 called Jimothy Declining on one reading that crossed the cutoff (case 02), and v0.2 waits for the decay to repeat (case 08). Whether users want to share a card is a separate question, measured by what they do, not by this ledger.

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

GAS, Punch and CASH each passed 16 of 16 format checks on the same snapshot. The Punch X draft kept Golden, the four check values and the holder position against the reserve in 279 of 280 characters with the evidence link. CASH printed its top holder at 3,103% of the $2.7M reserve, an instance of [discrepancy 7](#discrepancies).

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

Under v0.1 the same pair gave 466 of 497, with Declining 12 of 24: 11 returned to Alive. Of those, 7 were still running 34–50% below their 24h average and had only stepped across the −50% cutoff. v0.2 holds them ([discrepancy 15](#discrepancies)). Of the 5 that still leave Declining, 2 are reserve drops that last one snapshot by construction ([discrepancy 16](#discrepancies)) and 2 are volume recoveries. Reviving had no token at the base. Seven-day reads: 0 of 8 frozen cases and 0 of 0 labels are due, since the history covers 3.5 hours.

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

Why these two: in the [Liquidity Flow track record](#liquidity-flow-track-record), read on stored snapshots and in-sample, Outflow and Inflow both came before fading more often than Steady. H3 and H4 test that on states and flows written down before their outcome. Unknown flows (no comparable reading) are left out of H3 and H4. A flow is a reserve change, not a trade direction, and a faded pool says nothing about the people behind it.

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
| 2026-12-14 19:49 UTC, locked 20:00 UTC, rules **F2**, SHA-256 `261d270f…`, OpenTimestamps proof 20:02 UTC | v0.14 | 859: Alive 346, Declining 50, Dormant 452, Zombie 10, Reviving 1. Liquidity Flow against 13:55 UTC: Steady 61, Outflow 15, Inflow 9, Unknown 774 (no reading 6h earlier); LP removed 2 | Window 2026-12-15 19:49 UTC to 2026-12-16 07:49 UTC; it opens before the submission deadline (23:59 UTC) | Window 2026-12-16 19:49 UTC to 2026-12-17 07:49 UTC |
| 2026-12-13 14:21 UTC, locked 14:27 UTC, SHA-256 `9da258a0…` | v0.10 | 727: Alive 273, Declining 141, Dormant 300, Zombie 13 | Graded 2026-12-14 14:51 UTC (24.5h), 727 of 727 pools re-read. Faded: Zombie 6 of 13, Declining 82 of 141, Alive 181 of 273, Dormant 296 of 300. H1 p 0.96, H2 p 0.96: **neither supported** | [Graded](../validation/forward/grades/2026-12-13T1421Z-h48.json) 2026-12-15 14:34 UTC (48.2h), 727 of 727 pools re-read. Faded: Zombie 8 of 13, Declining 99 of 141, Alive 213 of 273, Dormant 296 of 300. H1 p 0.9508, H2 p 0.9682: **neither supported** |

**Independent timestamp.** The lock commit (`46f2497`, 14:35 UTC) was not pushed when it was made, so the push time cannot serve as the public timestamp F1 asks for. To make up for it, the lock file was stamped with [OpenTimestamps](https://opentimestamps.org) at 2026-12-13 16:05 UTC, before either grade window: `validation/forward/locks/2026-12-13T1421Z.json.ots` holds the proof of SHA-256 `9da258a0…`, submitted to four public calendars. Check it with `uvx --from opentimestamps-client ots verify validation/forward/locks/2026-12-13T1421Z.json.ots`; once a calendar anchors it in a Bitcoin block, `ots upgrade` adds the block. The stamp proves the file existed by 16:05 UTC, 1h44m after its snapshot and about 22h before the 24h window opens.

**Grade schedule.** Both F1 horizons were graded in their registered windows. The F2 windows open at 19:49:54 UTC on December 15 and 16 and close 12 hours later. Proof & Trust labels each remaining window and serves the original lock bytes, OpenTimestamps receipts and a grade CSV by state and pool age. Its SHA-256 status checks the raw lock against the ledger. Timestamp verification is performed independently with OpenTimestamps. `pnpm forward:grade` reads the frozen lock files and CoinGecko and does not open the database.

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

## External links

Every token links to its main pool on GeckoTerminal and its mint on Solscan, and to its CoinGecko page when CoinGecko returns a coin id. One builder makes every such link ([shared/links.ts](../shared/links.ts)): a pool, mint or wallet must be base58 that decodes to 32 bytes, a transaction signature to 64 bytes. GeckoTerminal opens only the main pool page: the mint-only token page 404s for tokens GeckoTerminal does not index, so a token without a known pool gets a dimmed GeckoTerminal button whose tooltip says to check the external link by hand. CoinGecko is left out, not dimmed, without a coin id.

- **Offline, every test run.** [`test/links.test.tsx`](../test/links.test.tsx) checks the builder, the dimmed buttons, and every real token the repository holds: the frozen cases, the eight controls in each recorded CoinGecko response (each main pool trades the control's own mint, on eight distinct pools) and every token of every forward lock.
- **Online, before a release.** `pnpm validate:links` reads the newest snapshot through the running API and looks up every main pool in CoinGecko onchain `pools/multi`, the index GeckoTerminal serves: the pool must exist and trade the token's own mint.

| Run | Snapshot | GeckoTerminal pools found and trading their own mint | Solscan mints valid |
| --- | --- | --- | --- |
| 2026-12-15 01:55 UTC | 2026-12-14 20:51 UTC | 1,348 of 1,348 | 1,348 of 1,348 |

Limits: the online check reads CoinGecko's pool index, not the GeckoTerminal web page (its pages answer 429 to bulk checks); a sample of 13 pools, one per DEX of the snapshot, opened with status 200. Wallet Check holdings outside the snapshot are not covered by the run; without a pool they get the dimmed button.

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

**Next.** Repeat after 48h and 7 days of history with non-overlapping anchors; add Golden once Golden states fall inside the anchors; freeze one Inflow, one Outflow with LP removed and one Golden-with-entries token as cases with `pnpm validate:freeze` against a stopped copy of the database. Frozen on 2026-12-14 from the 19:49 UTC snapshot as cases [09–11](#cases): ORDILINK, ELON, MASK. Between 19:33 and 19:49 UTC ORDILINK's depth part moved from −6.4% to −1.9%, so at the frozen snapshot its Outflow is a price fall, not LP removed; the case keeps that reading. No Golden-with-entries token was in the snapshot. The flows are also tested forward: [rules F2](#rules-f2), H3 and H4.

## Text faithfulness

Every generated clause passes `check()` in [render.ts](../server/copy/render.ts) before it reaches the API. A failing clause is dropped and logged. [copy.test.ts](../test/copy.test.ts) applies the same checks to every template variant. [cases.test.ts](../test/cases.test.ts) applies them to the text of every frozen case.

| Check | Passes when | Runs | Status |
| --- | --- | --- | --- |
| Traceable numbers | Every number is a formatted slot value, apart from windows, survival days and top-N groups | Each clause, tests | Active |
| No empty values | No `undefined`, `NaN`, `null` or `{{` | Each clause, tests | Active |
| No forbidden wording | No probability, forecast, advice or intent word | Each clause, tests | Active |
| Required notices | Zombie reasons give the fired signal count and supporting evidence. Exit text says "estimate by reserve". Posts carry CoinGecko attribution and the snapshot time | Tests, format check | Active |
| Stable wording | Same code, slots and seed give the same sentence | Tests, frozen cases | Active |
| Length limit | A post fits 280 characters with the footer and a link, required lines first | `fitPost`, format check | Active for X posts. Screen elements are not measured |
| Card and screen agree | A card, its X draft and its screens show the same state, reason, values and time | [sync.test.ts](../test/sync.test.ts) on frozen cases, format check on the running API | Active in `pnpm test` without a network |
| Frozen inputs unchanged | Each case's inputs (all but `expected`) hash to the SHA-256 in [`validation/cases.lock.json`](../validation/cases.lock.json) | Tests | Active. A newly frozen case adds its line |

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

## Log

- 2026-12-13. Replayed the eight frozen cases after replacing price-movement wording with a comparison of the Screener reference and holder estimate. The cases retain their prior states, scores, Exit Capacity levels and shares. Updated expected text names both bands and keeps the estimate-by-reserve notice.

| Date | Version | Entry | Scoreboard before → after |
| --- | --- | --- | --- |
| 2026-12-14 | v0.14 | Liquidity Flow tested forward: [rules F2](#rules-f2) written before the lock, adding H3 (Outflow fades more often than Steady) and H4 (Inflow fades more often than Steady). F2 lock of the 19:49 UTC snapshot made at 20:00 UTC from a stopped copy of the database, SHA-256 `261d270f…`, OpenTimestamps proof submitted at 20:02 UTC. Frozen cases 09–11 (ORDILINK, ELON, MASK) from the same copy; discrepancy 7 found and fixed while freezing. `pnpm test` 478 of 478. Agent work, no labels | No Scoreboard change, 0 labels |
| 2026-12-15 | v0.14 | [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) added as evidence: no state rule reads it, so stored states, frozen cases and controls do not move. `pnpm test` 448 of 448, including 9 new rule tests in liquidity.test.ts. First [track record](#liquidity-flow-track-record) through the running API: Outflow faded 13 of 15 at 12h, Steady 27 of 99, Inflow 6 of 12. Cases to freeze named, not frozen: freezing needs a stopped copy of the database. Agent work, no labels | No Scoreboard change, 0 labels |
| 2026-12-15 | v0.14 | Golden takes two snapshots ([Golden setup and confirmation](METHODOLOGY.md#golden-setup-and-confirmation)): a setup on six checks read from `trades/range` and `holders_chart`, Golden only if the large entries hold and the reserve stays within 5% at the next snapshot. `pnpm validate:replay --write`: 8 of 8 frozen cases keep state, rule, score and Exit Capacity; only the version field moved (none was Golden). Controls C1 replayed for v0.14: verdicts identical to v0.13 on both recordings. Live setup and Golden counts not yet recorded. Agent work, no labels | New v0.14 row, 0 labels |
| 2026-12-14 | v0.12 | Token Autopsy reads trades from CoinGecko `trades/range` over a time window ([Trade window](POOL_ANALYTICS.md#trade-window)). `pnpm validate:replay --write`: 8 of 8 frozen cases keep state, rule, score and Exit Capacity; only the version field moved. Controls C1 replayed for v0.12: 8 of 8 on both recordings. `pnpm test` 430 of 430. Agent work, no labels | New v0.12 row, 0 labels |
| 2026-12-15 | v0.14 | F1 lock graded at 48.2h, with 727 of 727 pools re-read. Zombie faded 8 of 13, Declining 99 of 141, Alive 213 of 273. Neither hypothesis supported. Agent work, no labels | No Scoreboard change |
| 2026-12-14 | v0.11 | Graded lock 2026-12-13T1421Z at 24.5h (`pnpm forward:grade`, 14:51 UTC), 727 of 727 pools re-read. H1 and H2 not supported: Zombie faded 6 of 13, Declining 82 of 141, Alive 181 of 273. Post-hoc split by pool age (Alive under 24h 168 of 211, older 13 of 62) recorded as a hypothesis for the next lock. Agent work, no labels | No Scoreboard change |
| 2026-12-14 | v0.11 | Agent review of how findings are read, no state change. Links from findings pin the snapshot and the move ([Pinned findings](AUTOPSY_ANSWER.md#pinned-findings)); checked on MOONCAT, whose 20:19 UTC Alive → Declining move was followed by Declining → Reviving at 20:37 UTC, and the pinned page names it. Token Autopsy tags every block At snapshot or Read on open and names when the stored and trade-sample signal counts differ (BEAT: 2 stored, 3 in the sample). Who traded is compared around a move only from `structure.compareMinTrades` (100) trades a side: CBUCKS had 263 before and 37 after its Declining → Alive move, where the busiest-five share had read 28% → 98%; it now reads one 300-trade window at 26%. Lifecycle Feed counts what is new since the reader's last read; with the last read at the previous snapshot it matches the snapshot line (3 new, 3 read again: 1 held, 1 went back, 1 moved on) | No Scoreboard change: states, scores and labels are unchanged |
| 2026-12-14 | v0.11 | Daily Research opens with [the current read](DAILY_RESEARCH.md#the-current-read), rewritten with every snapshot, and [Lifecycle Feed](LIFECYCLE_FEED.md) moves to `/feed` with a newest-snapshot line; both read one set of move events. Consistency check across two real snapshots, trending scope: at 20:04 UTC the Now block, the feed and Market Pulse Did the calls hold all read 121 moves, 116 read again (100 held, 6 went back, 10 moved on), 5 new; at 20:19 UTC, with no manual edit, all three read 123 moves, 120 read again (103 held, 6 went back, 11 moved on), 3 new and 5 read again for the first time (4 held, 1 moved on). The no-event case is covered by unit tests only. No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-14 | v0.11 | Two routes and a component map ([Screens and components](ARCHITECTURE.md#screens-and-components)). Token Screener opens with This segment's moves; on the trending view: 53 of 91 tokens moved in 24h, 51 held at the next snapshot, 2 pending. Survival Study opens with Active at an age: 31 of 386 launches at least 1 day old, 12 of 204 at 7 days, 6 of 47 at 30 days; at 7 days Pump.fun 8 of 175 and Direct DEX 4 of 18, LaunchLab and Meteora DBC under 10 launches. No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-14 | v0.11 | Market Pulse compares sectors and launchpads by lifecycle moves, not by the snapshot's state mix: [Lifecycle moves by segment](MARKET_ANALYTICS.md#lifecycle-moves-by-segment), `SEG_` templates, `segments.minTokens` and `segments.minRead`. On the 2026-12-13 22:11 UTC snapshot (all observed, since 2026-12-12 22:11 UTC): Direct DEX 30 of 169 moved (18%) against 122 of 1,343 (9.1%) across the view; Pump.fun moves held 69 of 101 against 126 of 183; only Meme reaches the sector floor, so sectors are not compared. Survival Study Launchpad Comparison retitled "Activity among observed launches aged n+ days" (it is the state now of launches past that age, not a reading at day n); View cohort reproduces its rows in Token Screener (Pump.fun 11 of 194, Direct DEX 1 of 21 at 7+ days, last 90 days). Agent review; no state, label or Scoreboard change. |
| 2026-12-13 | v0.11 | Screen hierarchy: Token Autopsy opens with the move, the rule's metric with its base and the next snapshot's read; Market Pulse opens with two counts and one move with its outcome and one action, Inspect transition. Live read about 18:50 UTC, BEAT (Alive → Declining, `STATE_DECLINING_RESERVE`): pool reserve $86.2K before, $75.6K at the move, $67.7K now; 24h high $116.1K, −35% at the move; held at the next snapshot; Unsettled with 4 moves in 24h; pool comparison too soon (under two full hours). No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.11 | Added [Pool Migration](POOL_ANALYTICS.md#pool-migration), [Margins to the next state](AUTOPSY_ANSWER.md#margins-to-the-next-state) and [Does Golden hold Alive](MARKET_ANALYTICS.md#does-golden-hold-alive). Pool Migration on moves 3–20h old, read about 19:00 UTC: SI (Alive → Declining) main pool 45% → 20% of the token's volume, main pool volume −70% against −32% across 3 pools; CASH and FLOAT moved into the main pool (FLOAT main +21% against −21% across pools, so its Alive rests on the shift); XMAS faded in both pools (−80%). Does Golden hold Alive at 12h: Golden 4 of 5 still Alive, other Alive 505 of 1,072; Exit High only: Golden 4 of 5, other 78 of 121; under 10 Golden tokens, so no test and no claim. Exploratory, on stored history. No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.11 | Added [Trading structure](POOL_ANALYTICS.md#trading-structure) and [Golden over time](AUTOPSY_ANSWER.md#golden-over-time) to Token Autopsy, the Latest move with its State Durability to the Key insights rail, and Solscan links with coverage to Wallet Check. Observations store their main pool from now on. Live check 17:20 UTC on the public sample wallet (Pump.fun multisig): 20 of 55 holdings checked, 1 changed state (Fartcoin Alive → Declining, 0.03% of the checked value, durability New); its Autopsy names the hourly volume ÷ reserve falling from 0.2% to 0.1% at the move and links two sample trades on Solscan. Golden over time on AgenC: all four checks pass since 08:07 UTC, 35 of 71 snapshots. These describe; the classifier reads none of them. No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.11 | Added [State Durability](METHODOLOGY.md#state-durability) next to Exit Capacity (Token Autopsy, Screener chip, PNG card, share link) with boundary tests; snapshot 15:53 UTC: Settled 57, Holding 433, New 211, Unsettled 27, Unknown 598 of 1,326. State Transition Matrix cells open their tokens in Token Screener; on the 15:53 UTC view each cell count matched its Screener segment, 8 of 8 non-empty cells. Share links unfurl with Open Graph and X card tags. Fresh controls read 16:04 UTC: 8 of 8. Forward lock stamped with OpenTimestamps at 16:05 UTC. Wallet Check leads with the share of value in tokens that changed state in 24h; Daily Research gains the Lifecycle Feed (trending scope at 15:53 UTC: 60 moves, 58 held, 0 went back, 2 pending). No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.11 | Fixed the two rules the new checks exposed: Declining by reserve now measures against the 24h reserve high; Reviving on a first read needs a silent earlier 18h. History reclassified: moves held 919 of 1,468 → 1,002 of 1,221, went back 349 → 20. Controls 7 of 8 → 8 of 8 on the same recording. Frozen case states unchanged (`validate:replay --write` rewrote the version field). Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.10 | Added move confirmation (whole history: 1,457 of 2,131 moves held; Alive → Declining 192 of 797) and controls C1 (expectations hashed 14:49:57 UTC, first read 14:52 UTC: 7 of 8, ORCA Reviving). Both shown on Market Pulse and Token Screener. No state moves. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.10 | Wrote forward-test rules F1, then locked 727 classified states of the 14:21 UTC snapshot at 14:27 UTC (`validation/forward/`). Added the State Transition Matrix and Forward Test to Market Pulse and Exit over time to Autopsy; no state moves. `pnpm test` 240 of 240. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.10 | Added the rule oracle, boundary and business-invariant tests and `pnpm validate:snapshot` (discrepancies 23 to 27). On the 14:03 UTC snapshot: 1,338 of 1,338 states reproduce, all counters and texts pass, GAS, Punch and CASH 16 of 16 format checks. Frozen case states unchanged; only the version field was rewritten by `validate:replay --write`. Agent work, no labels | 0 → 0 blind labels. History reclassified: 5 of 74,905 observations Alive → Reviving |
| 2026-12-13 | v0.8 | Replaced the standalone Zombie disclaimer with signal counts and observations. Archived evidence displays the original measurements with the retired wording removed. RAGEPROMPT passed 15 of 15 format checks on the 09:11 UTC snapshot. Frozen case results matched. | 0 → 0 blind labels |
| 2026-12-13 | v0.8 | Added rule, documentation and cross-surface tests (Discrepancies 20 to 22). The documentation test found the At a glance version still at v0.3 and the Version history out of order; both corrected. `pnpm test` 178 of 178. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.8 | With 7D selected on the 22:37 UTC snapshot, Market Pulse compared against the retained 15:58 UTC snapshot. Trending Alive share rose by 9.3 pp over about seven hours. All six deltas were present in the API. Frozen case states are unchanged | 0 → 0 blind labels |
| 2026-12-13 | v0.9 | On snapshot 925 at 10:15 UTC, 40 of 40 watch candidates had Exit High for the reference position and 4 of 40 met all Golden checks (PENGUIN, AgenC, mihao and Punch). The archived 07:52 UTC edition reported 48 of 48 and 3 of 48 from its own snapshot. PENGUIN has a Golden label in the web edition, PNG and X draft. | 0 → 0 blind labels |
| 2026-12-13 | v0.9 | Tokens to watch get a grade (Golden, Revival, Clean), a reason with the four Golden conditions and edition ranks on seven measures. Frozen case states unchanged; only the version field was rewritten by `validate:replay --write`. `pnpm test` 197 of 197. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.9 | Token Screener and Token Autopsy show the same watch grade. On the 10:15 UTC snapshot the Screener served a lens on 37 trending tokens; Autopsy graded Punch Golden and explained that BSP (Zombie) is outside the watchlist. Classification unchanged. `pnpm test` 203 of 203. Agent work, no labels | 0 → 0 blind labels |
| 2026-12-13 | v0.7 | Selected a retained Market Pulse snapshot and opened its 11 Zombie results in Screener. The 30-day comparison reported insufficient history. Verified Watchlist add and remove and selection of two saved share drafts in Chrome. Frozen case states are unchanged | 0 → 0 blind labels |
| 2026-12-13 | v0.6 | On the 21:49 UTC snapshot, the default CoinGecko Trending view counted 11 Zombie among 92 mints. All Observed counted 14 among 1,332. All six counts in each view matched the Screener API. Frozen case states are unchanged | 0 → 0 blind labels |
| 2026-12-13 | v0.5 | On the same 21:33 UTC snapshot, Market Pulse coverage changed from 92 trending mints (11 Zombie) to 1,328 observed mints (13 Zombie, 565 Unknown). All six counts matched the Screener API. Frozen case states are unchanged | 0 → 0 blind labels |
| 2026-12-13 | v0.4 | FAUCAT prompted a minimum main-pool reserve check and dated before/after evidence. Frozen SATINU changes Alive → Unknown with the same score and Exit level. Seven other frozen states are unchanged. Daily Research wording now reports Zombie classification and its limits | 0 → 0 blind labels |
| 2026-12-12 | v0 | Ledger and `labels.csv` created | — |
| 2026-12-12 | v0 | Text checks active in runtime and tests | — |
| 2026-12-12 | v0 | 7 real cases frozen from snapshot 166, replayed in `pnpm test` | — |
| 2026-12-12 | v0.1 | Discrepancies 1–2 fixed in the methodology, 3–6 in cards and posts. Format check 7 of 7 | No labels. Snapshot Zombies 170 of 1,339 → 50 of 1,339 |
| 2026-12-12 | v0.1 | Persistence measured over 2.2h: 466 of 497 unchanged. Cohort refresh now re-reads validation tokens and the longest-unread tokens | No labels |
| 2026-12-12 | v0.2 | Declining needs a repeated decay and holds until recovery. Case 08 frozen, cases replayed. Format check 8 of 8 | No labels. Persistence 466 of 497 → 474 of 497, Declining 12 of 24 → 21 of 27 |
| 2026-12-12 | v0.3 | Main pool prefers a pool that traded in 24h with at least `mainPoolActiveShare` of the largest reserve ([discrepancies 17 and 19](#discrepancies)). Token icons resolved for every token, security invariants tested in [security.test.ts](../test/security.test.ts). Wallet Check added, its text under the same checks in [wallet.test.ts](../test/wallet.test.ts). Cases replayed, format check 8 of 8 | No labels. Stored metrics give the same states as v0.2. Discovery lists: main pool changed for 0 of 287 tokens |
