# Token Pulse concept

What the product answers, for whom, and by which rules. The system behind it is in [Architecture](ARCHITECTURE.md), and measured results are in the [validation record](../validation/README.md).

## The question

**Where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday’s signals hold?**

Token Pulse follows a token over time. Each snapshot gives it one of seven states and stores the reserve of its main pool. A change of state is recorded as a move, with the rule that fired and the metrics before and at it.

CoinGecko found that 68.67% of 18.67 million Pump.fun tokens last traded on the bonding curve on their creation day ([study](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens), tokens created January 14, 2024 to June 18, 2026). The study does not cover trades on external DEXs. Token Pulse measures its own observed tokens, there too.

| User | Decision |
| --- | --- |
| **Token hunter or onchain analyst**, several times a day | Which token to open, which to drop, and whether a position needs attention |
| **Researcher or writer**, daily | What to publish, with its sample, time and source |

## One visit, four questions

| Question | Where | What the user reads |
| --- | --- | --- |
| Where is trading heating up, and where is liquidity leaving? | Market Pulse, Lifecycle Feed | Hot by liquidity, Liquidity leaders, the Liquidity map |
| Which tokens changed state, by which rule, on whose trading? | Lifecycle Feed, Token Autopsy | The move with its metrics before, at it and now, and the wallets that traded |
| Is my wallet exposed? | Wallet Check, My Watchlist | Each holding graded Risk, Watch or Ok with its reasons |
| Did yesterday’s signals hold? | Market Pulse, Proof & Trust | Track Record, State Transition Matrix, Forward Test |

Token Screener narrows the observed tokens. Survival Study compares launch cohorts. Daily Research turns the findings into a dated edition, a PNG, an X thread and a Markdown brief.

## What it is not

Token Pulse does not trade, sign, send alerts or forecast. Liquidity, wallet and exit readings are evidence for a state and its move. They never change a state on their own, except in the Golden checks. An Inflow is not a reason to enter: in the one day measured, tokens with an Inflow faded more often than those with a steady reserve ([track record](../validation/README.md#liquidity-flow-track-record)). Wallets are counted by what they did. No wallet is called a whale, a bot or an insider, and manipulation stays unproven.

## Lifecycle states

The [classifier](../server/lifecycle/classify.ts) checks the rules in this order and stops at the first match. `why` on each token names the rule and its values.

| Order | State | Condition |
| --- | --- | --- |
| 1 | Unknown | No reserve or no 24h trade count |
| 2 | Dormant | No trade in 24h |
| 3 | Unknown | Reserve below $1,000, or fewer than 10 trades in 24h |
| 4 | Zombie | At least 3 of 5 Zombie signals |
| 5 | Reviving | It was Dormant or Declining, or this is its first reading and the earlier 18h had no volume. The 6h volume rate is at least twice the rate of the earlier 18h, or volume returned after 18h of silence. At least 40% of the 24h wallets traded in the last 6h. The pool is at least 24h old |
| 6 | Declining | The reserve is at least 30% below its highest reading in 24h. Or the 6h volume rate is at most half of the 24h rate in two readings in a row, on a pool at least 12h old. It stays Declining until the rate is back above 75% |
| 7 | Golden | A Golden setup held at this snapshot, see [Golden](#golden) |
| 8 | Alive | Everything else |

Golden, Alive, Reviving and Declining count as **active**.

**Main pool.** The largest pool that traded in 24h and holds at least 5% of the token's largest reserve, otherwise the largest reserve.

**Missing data.** A missing value is never read as zero. A rule that needs it does not fire, and a sentence that needs it is not written.

### Zombie Detector

Does the activity come from a broad market or from a small circle of wallets? The Anomaly Score counts the signals that fired.

| Signal | Value | Fires at | Can also be |
| --- | --- | --- | --- |
| Repeating trades | 24h trades ÷ wallets | `signals.repetition`: 6 | Market-making and DCA bots |
| Same wallets buy and sell | (buyers + sellers − wallets) ÷ wallets | `signals.cycling`: 50% | Scalping on a popular token |
| Top-5 wallets dominate volume | Their USD ÷ sampled USD | `signals.concentration`: 70% | A router that appears as one sender |
| Turnover far above liquidity | 24h volume ÷ reserve | `signals.turnover`: 10 | The first hours of a real launch |
| No new participants | 6h wallets ÷ 24h wallets, pool at least 24h old | `signals.noExpansion`: 70% | A fresh burst of demand |

Top-5 concentration needs single trades, which only Token Autopsy loads. A stored score therefore has at most four signals.

### Golden

Did a broad entry by large wallets into a deep pool survive the next snapshot? It takes two snapshots and an Analyst key.

1. **Setup.** The token would read Alive and passes six checks: no Zombie signal, a reserve of at least $30,000, one-way buying at least 20% above one-way selling in 1h and 6h, fewer than 30% two-way wallets, at least two large entries that kept 85% of their buys, and 3% more holders than 6h ago. A large entry is a wallet that bought at least 1.5% of the reserve.
2. **Confirmation.** At the next snapshot the same entries still hold, the reserve fell by no more than 5%, and the score and reserve checks pass. The test repeats at each later snapshot.

An incomplete trade reading never confirms. One trader can use several wallets, so entries are addresses, not people.

## Liquidity

**Liquidity Flow** compares the main pool's USD reserve with the same pool about 6h earlier (± 1h). A change of 10% or more reads **Inflow** or **Outflow**, less reads **Steady**. A changed pool or no earlier reading gives **Unknown**. On constant-product pools the change is split into price and depth: depth change = (reserve now ÷ before) ÷ √(price now ÷ before) − 1. Beyond ±5% it reads **LP added** or **LP removed**.

**Hot by liquidity** counts five checks: price up 50% in 24h, last-hour volume at or above the day's pace, buyers at least 1.2 × sellers, 300 wallets, and an Inflow or LP added. It reads only backed pools: a classified token, a known flow without Outflow or LP removed, and a reserve of at least $20,000. A pool is hot at three checks.

**Exit Capacity** is a position ÷ the main pool's reserve: **High** up to 10%, **Medium** up to 35%, **Low** above. The position is $1,000, the largest holder that is not a liquidity account, or the wallet's own holding. It is an estimate by reserve, not a simulated sale: routing, fees and other pools are not counted.

**Pool depth and Pool Migration** in Token Autopsy show the token's other pools, and whether volume left the token or moved to another pool.

## Who traded

Token Autopsy reads up to 24h of main-pool trades, with an earlier start for a recent move, at most 48h and ten pages. It says when the reading is a sample.

- **Wallet sides.** Bought only, sold only and both, as shares of the 24h wallets.
- **Accumulation.** An active token with at least 100 wallets, at least half of them bought only, and at least twice as many as sold only.
- **Top wallets by volume.** Buys, sells and net USD of the busiest wallets, matched to the ten largest holders. Profit is not read.
- **Trading Structure.** Two-way, repeating and concentrated trading before and after a move, compared only with at least 100 trades on each side.

## Token Autopsy

One token, one move, and its evidence. A link from a finding pins the snapshot and the move, so the page shows the values of that moment and names any later move. Stored snapshot values decide the state. Trades, holders and pools read when the page opens are marked as a separate source and change no state.

The page answers who traded, whether the reserve backs the state, what became of other tokens 24h after the same state, and whether the state holds. **Distance to the next state** shows how far each rule is from its cutoff.

## Did it hold

| Reading | Compares | Sample |
| --- | --- | --- |
| Move Confirmation | A move with the token's next reading: held, went back, moved on or pending | Tokens in view |
| State Durability | How long the state has held. **Settled** after 6 later snapshots and 12h, **Unsettled** after 3 moves in 24h | One token, with the base rate of all observed tokens |
| Track Record, State Transition Matrix | States about a day apart, with the real interval shown | Tokens in the selected scope |
| A day later | A token's first reading in a state with its reading 24h later | All observed tokens |
| Does Golden hold Alive | Golden and other Alive tokens 12h later | One pair per token |
| Forward Test | States locked before the outcome, graded after 24h and 48h by registered rules | One locked snapshot |

Figures for the same state differ between these readings because the horizon and the sample differ. All are counts, not probabilities.

**Four reads** sums up a row by who trades, flow, what came a day later and durability. Two risk marks read **At risk of a state change**, two good marks without a risk read **Holds steady**, anything else reads **Watch**. Fewer than three known marks stay unread.

## Wallet Check

A connected or pasted public address. The app asks for no signature, and never stores, logs or returns the address. It reads up to 100 holdings and checks the 20 largest whose token has at least $1,000 of reserve. SOL, USDC and USDT get no state.

| Grade | When |
| --- | --- |
| **Risk** | Zombie, Declining or Dormant, or a move into one of them in 24h. Outflow, LP removed or Low Exit |
| **Watch** | Medium Exit, Unsettled, a Golden setup that did not confirm, or an Inflow |
| **Ok** | Any other classified state |
| **Unread** | No classified state |

The position is compared with the reserve now and 6h earlier. A token outside the snapshot is read live and has no history. **My Watchlist** flags saved tokens by the same risks for a $1,000 position. The list stays in the browser.

## Cohorts and Daily Research

- **Survival Study.** Active tokens ÷ classified tokens among observed launches at least 1, 7 or 30 days old, by launchpad. A share needs 10 launches. Launchpad (where a token started) and DEX (where it trades) are separate dimensions.
- **Tokens to watch.** Trending tokens that read Golden, Reviving, or Alive with at most one signal, ranked against the other trending tokens of that snapshot.
- **Daily Research.** A new edition when the last one is 6h older than the snapshot. An edition never changes. **Since publication** compares it with newer data. Its Zombie share counts observed CoinGecko trending tokens, Unknown included.

## Text and sharing

The server writes every finding from a rule code and snapshot values ([templates.ts](../server/copy/templates.ts)). No language model is used. A sentence with a missing value, an unknown number or a forbidden word is dropped. Probabilities, forecasts, trading advice and words of intent are forbidden.

A PNG or an X draft carries one finding with its sample, UTC time and CoinGecko credit, and links to the same snapshot in the app. Wallet Check shares public token evidence only, never an address, a holding or a grade.

## Limits

- **No calibration.** Every cutoff is a judgment value, and there are 0 hand labels.
- **Forward Test.** Neither registered F1 hypothesis was supported at 24h or 48h: Alive pools faded more often than Zombie ones. Many of them were less than a day old. The second lock was not graded in time.
- **Cutoffs.** A reserve near the 30% drop can flip a token between Alive and Declining.
- **Coverage.** Only observed tokens count. Exit Capacity reads one pool, so a token on several venues reads less liquid than it is.
- **Demo key or no key.** No Golden, no launch samples, no wallet balances, no top holders and no liquidity events.

## Parameters

[shared/methodology.ts](../shared/methodology.ts) holds every cutoff. `pnpm test` checks that the values below match it.

| Used by | Key | Value |
| --- | --- | --- |
| States | `minLifecycleReserve`, `minTrades24h` | $1,000, 10 trades |
| Zombie | `zombieScore`, `signalCount` | 3 of 5 |
| Reviving | `revivalRate`, `revivalWallets`, `revivalAgeHours` | 2×, 40%, 24h |
| Declining | `reserveDrop`, `reserveWindowHours` | 30%, 24h |
| Declining | `declineRate`, `declineHoldRate`, `declineAgeHours` | 0.5×, 0.75×, 12h |
| Main pool | `mainPoolActiveShare` | 5% |
| Golden setup | `golden.minReserve`, `golden.flowEdge`, `golden.maxTwoWay` | $30,000, 20%, 30% |
| Golden setup | `golden.entryShare`, `golden.minEntries`, `golden.holdConviction` | 1.5%, 2 wallets, 85% |
| Golden setup | `golden.holderGrowth`, `golden.holderHours` | 3%, 6h |
| Golden confirmation | `golden.reserveDrop` | 5% |
| Liquidity Flow | `liquidityFlow.hours`, `liquidityFlow.toleranceHours`, `liquidityFlow.move`, `liquidityFlow.lpMove` | 6h, 1h, 10%, 5% |
| Hot by liquidity | `heat.price`, `heat.pace`, `heat.buyers`, `heat.wallets` | 50%, 1×, 1.2×, 300 |
| Hot by liquidity | `heat.minReserve`, `heat.minSignals` | $20,000, 3 |
| Exit Capacity | `exit.high`, `exit.medium`, `positionProbeUsd` | 10%, 35%, $1,000 |
| Trades | `tradeWindow.hours`, `tradeWindow.maxHours`, `tradeWindow.pages`, `structure.compareMinTrades` | 24h, 48h, 10 pages, 100 trades |
| Accumulation | `accumulation.buyOnly`, `accumulation.ratio`, `accumulation.wallets` | 50%, 2×, 100 |
| State Durability | `durability.settledSnapshots`, `durability.settledHours`, `durability.churnMoves`, `durability.churnHours` | 6, 12h, 3 moves, 24h |
| Golden retention | `goldenHold.hours` | 12h |
| Four reads | `regime.riskMarks`, `regime.steadyMarks`, `regime.minReads` | 2, 2, 3 |
| Forward Test | `forward.graceHours`, `forward.fadeReserveDrop`, `forward.alpha` | 12h, 50%, 0.05 |
| Wallet Check | `wallet.holdingsRead`, `wallet.tokensMax`, `wallet.minReserve`, `wallet.movedHours` | 100, 20, $1,000, 24h |
| Tokens to watch | `watchScore` | 1 |
| Cohorts | `cohortAges.min` | 10 |
| Daily Research | `reportEditionHours` | 6h |
| Collection | `collection.everyMinutes`, `golden.pagesTotal` | At most one hosted snapshot in 300 minutes, 120 pages of Golden trades |
| CoinGecko quota | `quota.collectShare` | 90% of the monthly credits for snapshots |
| History | `history.days`, `history.hotHours`, `history.slotHours`, `history.slotDays` | 35 days, 72h, 6h, 14 days |

## Version history

The current version is `v0.14`. A change that moves a result raises it and adds a line here.

| Date | Version | What changed | Effect |
| --- | --- | --- | --- |
| 2026-12-12 | v0 | First rules | No labels |
| 2026-12-12 | v0.1 | No new participants needs a pool at least 24h old. Exit skips liquidity accounts | 1,339 tokens: Zombie 170 → 50, Alive 462 → 570 |
| 2026-12-12 | v0.2 | Volume Declining needs two readings and has a hold rate | Declining unchanged after 2.2h: 12 of 24 → 21 of 27 |
| 2026-12-12 | v0.3 | The main pool must have traded in 24h. Wallet Check added | Frozen cases unchanged |
| 2026-12-13 | v0.4 | Thin reserves read Unknown | 1 of 8 frozen cases: Alive → Unknown |
| 2026-12-13 | v0.5 to v0.9 | Market Pulse scopes and comparisons, Tokens to watch grades | States unchanged |
| 2026-12-13 | v0.10 | Volume after 18h of silence can read Reviving | 5 of 74,905 stored readings |
| 2026-12-13 | v0.11 | The reserve drop is measured from the 24h high | Moves held 919 of 1,468 → 1,002 of 1,221. Went back 349 → 20 |
| 2026-12-14 | v0.12 | Token Autopsy reads a time window of trades | States unchanged |
| 2026-12-14 | v0.13 | Golden becomes a state | First snapshot: 9 Golden of 1,337 |
| 2026-12-15 | v0.14 | Golden needs a setup and a confirmation at the next snapshot | v0.13 Golden tokens read Alive again |
