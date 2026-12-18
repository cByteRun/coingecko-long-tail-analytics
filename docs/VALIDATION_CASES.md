# Frozen cases and output checks

[Validation ledger](VALIDATION.md)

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

`validate:freeze` reads one token from the database and fetches its trades and holders through the shared CoinGecko client. Freeze within the snapshot interval so the trade sample belongs to the same moment. Point `PGLITE_DIR` at a copy of the database while the dev server is running. `pnpm test` fails when a template, parameter or rule changes any case output. After an intended change, `validate:replay --write` accepts the new output, and the diff goes into the [Log](VALIDATION_LOG.md#log). `validate:formats` runs against a running API.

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

### Independent case replay

`pnpm validate:source` checks the SHA-256 of every case and recalculates Exit Capacity, applicable rule margins and the observed trade sample in Python. The archived case files contain normalized inputs. The case panel adds fresh CoinGecko replies for the pinned pools. [Source audit and forward windows](SOURCE_AUDIT.md#frozen-case-panel).

| Case | Exit reference / holder | Exit over time | Rule margins | Trade sample | Raw pinned baseline |
| --- | --- | --- | --- | --- | --- |
| 01 CRM | Passed / Passed | Unread | Unread | Passed | Passed |
| 02 Jimothy | Passed / Passed | Unread | Passed | Passed | Passed |
| 03 Auramaxxer | Passed / Passed | Unread | Passed | Passed | Passed |
| 04 SATINU | Passed / Passed | Unread | Unread | Passed | Passed |
| 05 AMC | Passed / Passed | Unread | Unread | Passed | Passed |
| 06 BOME | Passed / Passed | Unread | Passed | Passed | Passed |
| 07 ZEC | Passed / Passed | Unread | Passed | Passed | Passed |
| 08 Jimothy | Passed / Passed | Unread | Passed | Passed | Passed |
| 09 ORDILINK | Passed / Passed | Passed | Passed | Passed | Passed |
| 10 ELON | Passed / Passed | Passed | Unread | Passed | Passed |
| 11 MASK | Passed / Passed | Passed | Passed | Passed | Passed |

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

The long-tail cover audit checked 22 exports from snapshot 2226 (2026-12-15 14:56 UTC) and the Daily Research edition at 22:31 UTC. Each was 1200 × 675 and the 21 Open Graph PNGs matched the corresponding share exports. The 21 X drafts with a sample evidence URL and attribution used 185–279 of 280 characters. The Wallet Map renderer produced the same format using a separate 300-trade CoinGecko archive sample because the selected archived token had no trade sample on the endpoint. Headless Chrome opened the new Share previews on Market Pulse, Lifecycle Feed, Token Autopsy, Token Screener, Survival Study and Daily Research. A 320 × 180 contact sheet covered all 23 renderings for visual review of hook hierarchy, portraits, hero figures and chart placement. [Current cover examples](SHARING.md#cover-examples)

The branded cover audit rendered 22 PNG exports at 1200 × 675 using snapshot 2226 (2026-12-15 14:56 UTC) and the 22:31 UTC Daily Research edition. The 21 exports with Open Graph routes matched their local preview PNGs byte for byte. The 21 X drafts checked with CoinGecko attribution and a sample evidence link used 185–279 of 280 characters. Headless Chrome opened 1200 × 675 Share previews in Market Pulse, Lifecycle Feed, Token Autopsy, Token Screener, Survival Study and Daily Research. The Wallet Map endpoint lacked a trade sample for the selected archived token. Its renderer was also checked with a separate 300-trade CoinGecko sample from the source audit. [Cover examples](SHARING.md#cover-examples)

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

## External links

Every token links to its main pool on GeckoTerminal and its mint on Solscan, and to its CoinGecko page when CoinGecko returns a coin id. One builder makes every such link ([shared/links.ts](../shared/links.ts)): a pool, mint or wallet must be base58 that decodes to 32 bytes, a transaction signature to 64 bytes. GeckoTerminal opens only the main pool page: the mint-only token page 404s for tokens GeckoTerminal does not index, so a token without a known pool gets a dimmed GeckoTerminal button whose tooltip says to check the external link by hand. CoinGecko is left out, not dimmed, without a coin id.

- **Offline, every test run.** [`test/links.test.tsx`](../test/links.test.tsx) checks the builder, the dimmed buttons, and every real token the repository holds: the frozen cases, the eight controls in each recorded CoinGecko response (each main pool trades the control's own mint, on eight distinct pools) and every token of every forward lock.
- **Online, before a release.** `pnpm validate:links` reads the newest snapshot through the running API and looks up every main pool in CoinGecko onchain `pools/multi`, the index GeckoTerminal serves: the pool must exist and trade the token's own mint.

| Run | Snapshot | GeckoTerminal pools found and trading their own mint | Solscan mints valid |
| --- | --- | --- | --- |
| 2026-12-15 01:55 UTC | 2026-12-14 20:51 UTC | 1,348 of 1,348 | 1,348 of 1,348 |

Limits: the online check reads CoinGecko's pool index, not the GeckoTerminal web page (its pages answer 429 to bulk checks); a sample of 13 pools, one per DEX of the snapshot, opened with status 200. Wallet Check holdings outside the snapshot are not covered by the run; without a pool they get the dimmed button.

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
