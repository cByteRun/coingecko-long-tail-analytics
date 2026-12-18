# Reading guide

What each key figure means, where it appears, and why two figures that look alike can differ. Read this before the screens: it takes five minutes and covers what a judge needs for the [three-minute demo](../README.md#demo). The rules behind every figure are in [Methodology](METHODOLOGY.md). How well they hold is in the [validation ledger](VALIDATION.md).

## The demo checkpoints

Token Pulse asks **where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday's signals hold?** ([Product focus](PRODUCT_FOCUS.md)). The README demo goes from where liquidity moves to one token's evidence, applies the same readings to a wallet and ends with a publishable edition.

| Order | Screen | Its question | Read first |
| --- | --- | --- | --- |
| 1 | Market Pulse | Where is trading heating up on backed pools, which tokens changed state, and did earlier signals hold? | Hot by liquidity: heat signals fired out of five, on pools with a read, non-Outflow reserve. Then the two lead counts: tokens that changed state in 24h and states that held a day later. The rail's Liquidity leaders rank the USD gain and loss over 6h |
| 2 | Lifecycle Feed | What moved since my last read, where is liquidity leaving, and did earlier moves hold? | The three lanes, then each move tile: reason, next-snapshot outcome, reserve then → now |
| 3 | Token Autopsy | Why did this token move, does liquidity back it, who traded around it, and did the move hold? | Start with the decision strip for wallet sides, reserve flow, historical outcomes and state durability. Check Wallet map and Category map, then open The move and the market around it under Evidence for the rule’s metric Before, At move and Now. Top wallets by volume shows the details of the displayed trade window. Share Token Card exports the finding. Token Screener, Wallet Check and Market Pulse show the same four questions as marks ([Four reads](MARKET_ANALYTICS.md#four-reads)) |
| 4 | Wallet Check | Which of my holdings are at risk: Zombie or Declining, losing liquidity, or at Low Exit Capacity? | Holdings risk opens with grade reasons, lifecycle moves, reserve change and trading evidence. The Risk board reports shares of checked value by grade and trend. My Watchlist separately reads the tokens saved in this browser from the latest snapshot, even without a wallet address |
| 5 | Daily Research | What is today’s publishable finding, with its evidence and outcome? | The dated headline, sample size, launchpad survival by age, Copy X thread and Copy research brief |

Token Screener filters tokens by state and Liquidity Flow. **Pool liquidity** shows the value in the main pool and how large an example $1,000 sale is compared with it. If the pool holds $2,500 in reserves, the sale is 40% of pool value and reads **Large for this pool**. The percentage measures sale size relative to reserves, while actual proceeds depend on execution. Survival Study compares observed launches by age and tracks signals before fading.

## Three levels of terms

| Level | Terms | Needed for |
| --- | --- | --- |
| **Core** | Seven states (Golden, Alive, Declining, Zombie, Dormant, Reviving, Unknown), a **move** between two classified states, its **reason** (the rule that fired), **held / went back / moved on** at the next snapshot | The whole demo |
| **Evidence** | Zombie signals (5), Liquidity Flow, Hot by liquidity, Exit Capacity, Wallet grade, State Durability, Pool Migration, Trading Structure | Where liquidity moved, why one move happened and what it means for a position |
| **Secondary** | Revival and Clean grades (Tokens to watch), Controls, Does Golden hold Alive | Watchlist research. Market Pulse and Token Autopsy keep them in a closed **More** section |

## Key figures

Most numeric examples below are historical, from the 2026-12-14 00:14 UTC snapshot, CoinGecko trending view (94 tokens), methodology v0.11. Newer readings are defined separately from those examples.

| Figure | Definition | Denominator | Horizon | Where | Example |
| --- | --- | --- | --- | --- | --- |
| **Changed state** | Tokens whose latest move in the window is between two classified states | Tokens in the view | Last 24h or since the last visit | Market Pulse lead, Daily brief | 53 of 94 |
| **Lifecycle Track Record** | Stored states that match at both snapshots | Tokens with a classified state at both snapshots | Actual elapsed snapshot hours, rounded | Market Pulse lead, State Transition Matrix | 43 of 63 |
| **Move Confirmation** | Each move at its first later read: held, went back, moved on | Moves read again | Next snapshot (about 15 min) | Market Pulse, Lifecycle Feed, Daily Research | 98 of 113 held |
| **Forward Test** | Locked states graded against their outcome by rules written in advance | Pools with a readable fade outcome in each locked group | Registered 24h and 48h windows | Proof & Trust → Forward Test, [validation/forward](../validation/forward/) | First F1 grade at 24.5h: Alive 181 of 273 faded, Zombie 6 of 13 |
| **Zombie share** | Tokens classified Zombie (≥ 3 of 5 signals) | Tokens in the view | One snapshot | Market Pulse, Daily Research title | 14 of 94 (14.9%) |
| **Day-old launches trading** | Launch-cohort tokens aged 1 to 2 days that are not Dormant | Classified launch-cohort tokens of that age | One snapshot | Market Pulse survival note, Daily Research edition | 28 of 164 at 00:14 |
| **Active at an age** (Survival curve D1+, D7+ …) | Launch-cohort tokens **at least** that age that are Golden, Alive, Reviving or Declining | Classified launch-cohort tokens of at least that age | One snapshot | Survival Study and Daily Research | — |
| **Exit Capacity, $1K reference** | A fixed $1K position against the main pool reserve: High ≤ 10%, Medium ≤ 35%, Low above | One token | One snapshot | Token Screener, Market Pulse rail, Token Autopsy exit tag and example sale | — |
| **Kept with move** (source tag) | Trades and hourly pool volume first read after a move, kept with it | One event | The read's own time, shown on the tag | Token Autopsy on a stored snapshot | — |
| **Exit Capacity, holder estimate** | An estimated top-holder position against the same reserve | One token | Read on open | Token Autopsy, share card | WAHA: $136 is 5.0% of a $2.7K reserve |
| **Traders, 6h windows** (What changed in the market) | CoinGecko unique traders of the main pool in two stored 6h windows that do not overlap, one ending at the move | One token | Two 6h windows | Token Autopsy step 2, share card, X draft | MET Alive → Declining at 01:49: 71 → 40 traders (−44%), trades per trader 2.1 → 2.1 |
| **Hot by liquidity** | Heat signals fired out of five (price, pace, buyers, wallets, inflow) on a backed pool: Liquidity Flow read, not Outflow, no LP removed, reserve ≥ `heat.minReserve`. Hot at `heat.minSignals` or more | Backed pools in the view | One snapshot, inflow over about 6h | Market Pulse, rail Liquidity leaders | 4 of 67 backed pools at 2026-12-15 02:52 UTC |
| **Wallet grade** | Risk, Watch, Ok or Unread for each checked holding, by state, a move within `wallet.movedHours`, Liquidity Flow and Exit Capacity of the wallet's own position | Checked value of the wallet | One snapshot or live read | Wallet Check Holdings risk and Risk board | Public Pump.fun multisig at 02:52 UTC: 1 of 20 checked tokens Risk, 3.4% of the checked value |
| **Liquidity Flow** | Change in the same main pool's USD reserve, read against a stored snapshot about 6h earlier. Supported constant-product pools separate the price and depth components | One pool with both readings | About 6h | Liquidity map, Token Screener, Token Autopsy, Wallet Check | — |
| **Top wallets by volume** | Wallets ranked by traded volume, with buys, sells and net USD in the displayed window | Trades returned for that window, with the coverage shown on screen | Displayed trade window | Token Autopsy | — |
| **Golden setup → Golden** | A setup remains Alive until the next snapshot confirms the large entries held and the reserve stayed within the rule | One eligible token | Setup snapshot and next snapshot | Token Autopsy, Token Screener | — |
| **Anomaly Score** | Count of Zombie signals that fired, 0 to 5. A count of heuristics, not proof of manipulation | One token | 24h trade data | Every screen | — |

## Why two figures differ

| You see | And | Why they differ |
| --- | --- | --- |
| Daily Research: 13 of 149 day-old launches trading (8.7%) | Market Pulse: 28 of 164 | Same definition, different snapshot. A Daily Research edition is fixed at its publication snapshot (here 20:04 UTC). Market Pulse reads the newest one (00:14 UTC). The edition's evidence strip says **at this edition's snapshot** |
| Market Pulse D1 (28 of 164 trading) | Survival curve D1+ | The curve counts tokens of **at least** one day and only active states (a Zombie pool trades, but it is not counted as active). Pulse counts tokens aged 1 to 2 days that are not Dormant |
| Move Confirmation: 98 of 113 held | Track Record: 43 of 63 held | Different horizons. A move is checked at the next snapshot, about 15 minutes later. Track Record compares states about 24h apart |
| State Durability base rate: Alive → Declining held 926 of 2,648 | Move Confirmation on Market Pulse: Alive → Declining 44 of 49 held | Different samples. The base rate counts the move type for **all observed tokens over the whole stored history**; Move Confirmation counts only the tokens in view (CoinGecko trending by default) since the brief start. Each text names its sample (`DUR_BASE`, `CONF_SUMMARY`). A token that flips at a cutoff adds many short moves to the history, so the two rates can differ widely. Neither is a probability |
| Watch grade: Clean (0 or 1 Zombie signals) | Trading Structure: the five busiest wallets made 91% of sampled volume | Different sources. The grade reads the snapshot row, which carries no trade sample, so Top-5 concentration cannot fire there. When the trade sample read now fires it, the watch reason says so beside the grade (`WATCH_SAMPLE_CONCENTRATED`) |
| Answer card: At the edge | State Durability: Holding | Different questions. Durability counts how long the state has held; At the edge says the rule nearest to changing it has less than `answer.edgeRoom` of its cutoff left. A state can have held for hours and still sit near a cutoff, so the Hold card names the edge first |
| Answer card: Few wallets | Watch grade: Golden or Clean | Different sources. The grade reads the snapshot row; Few wallets reads the trade sample read now, at least `structure.compareMinTrades` trades |
| Held at the next snapshot (Token Autopsy) | Settled (State Durability) | Held is one reading, with its time beside it (often under an hour after the move). Settled needs `durability.settledSnapshots` later snapshots and `durability.settledHours` hours. A move can have held and still have moved on later; the outcome box names the later move apart |
| Token Autopsy A day later: Zombie, 6 of 81 still Zombie and 59 Dormant or Unknown | Market Pulse Track Record: Zombie a day earlier, 2 of 5 still Zombie | Different samples. A day later counts **every observed token's first reading in the state** over the stored history, one reading per token, paired with its reading 24h later (`strip.outcomeHours`). Track Record compares the trending tokens of two snapshots about a day apart. Neither is a probability for the token on screen |
| Token Autopsy Who trades it: Both sides, 60% of the window's volume | Token Screener Whose trading: 67% of 24h wallets bought and sold | Different measures and windows. The card splits the trade window's USD volume (minutes to hours on a busy pool) by what each wallet did; the column counts CoinGecko's 24h wallets by side. The card shows both bars |
| Token Autopsy A day later: 55 of 700 Alive tokens still Alive | Four reads A day later on the same token: 76 of 169 faded | The card counts every Alive token; the four reads use tokens of the same pool depth (the $1K position's Exit level) when at least `confirmMin` are counted, otherwise the state. Deep and thin pools fade at very different rates, so the depth count is the closer comparison. Both are counts over stored history, not a probability |
| Zombie a day earlier: 2 of 5 still Zombie | Forward Test | Track Record re-reads states, and its small samples are shown as `k of n`. The Forward Test has rules locked before the outcome and decides what a state says about the next day |
| Screener: Large for this pool | Autopsy: Exit High | Different positions. The Screener uses the fixed $1K reference. Autopsy also shows an estimated holder position, which can be smaller |
| What changed in the market: traders −44% | What changed at the move: Wallets 24h 153 → 154 | Different windows. The 24h wallet counts come from readings minutes apart, so they share almost all of their 24 hours and barely move. The traders answer compares two 6h windows that share no hour, the 6h to the move and the 6h before it, so it shows the change that the 24h count smooths away |
| Share card and X draft of a move: volume rate −51% | The newest snapshot: −56% | Different moments. A move share prints the reason recorded at the move (MET at 01:49 UTC), not a later reading. Token Autopsy tags Why the rule fired with the move's snapshot for the same reason. The newest value appears in the Trading Structure and Before / At move sections |
| Hot by liquidity: a token with Inflow among the hot pools | Liquidity Flow track record: Inflow faded 6 of 12 at 12h | Different questions. Hot counts what fired on this snapshot; the track record reads what earlier Inflows became. Neither is a forecast, and the screens never present Inflow as a reason to enter |
| Hot by liquidity: ORDYNALS hot, 3 of 5 | Its state: Zombie, 3 of 5 signals | Heat and the Zombie Detector count different things on the same row. A pool can draw broad buying and still trade far above its reserve; the tile text names both |
| Daily Research Zombie share | Market Pulse Zombie share | The published edition against the newest snapshot. **Since publication** on Daily Research shows both |

## Moves that flip

At 00:14 UTC, ORDILINK recorded 9 moves in 24h, between Alive and Declining. The **reserve rule** causes this. A token reads Declining while its reserve is at least 30% below its 24h high (`reserveDrop`), and the reserve rule has no recovery band. A reserve that hovers around −30% therefore crosses the cutoff at many snapshots. The volume rule already has one: it enters at a 50% slowdown seen twice and leaves only at a recovery to within 25% (`declineHoldRate`).

How the product shows it:

- **Move Confirmation** names the least stable move: Alive → Declining, 43 of 49 held.
- **State Durability** marks such a token New or Unsettled. The Feed lists each move with its outcome.
- The **featured move** on Market Pulse and in the rail is a move that held, of the token that moved the fewest times in the window (`featuredMove`). A flipping token is never the example.

A recovery band for the reserve rule would change results. It needs a methodology version, Scoreboard figures before and after, and a replay of the frozen cases ([AGENTS.md](../AGENTS.md#keeping-analytical-specifications-current)). It is not part of v0.11.

## What the figures do not claim

- States describe observed trading. Zombie signals are heuristics, and manipulation is unproven.
- Exit Capacity is an estimate by reserve of the main pool, not an execution simulation.
- Hot by liquidity, Liquidity Flow and the Wallet grade count readings. They move no state and are not advice to enter or exit.
- Who traded is counted, not named: no wallet is called a whale, a bot or an insider.
- No figure is a probability or a forecast. Whether a state says anything about the next day is what the Forward Test checks, and its result is published whatever it shows.
- Hand labels: 0 so far ([validation ledger](VALIDATION.md)).

## Follow a token from the guide to a proof

Open **How to use Token Pulse** and select **Find the pool**, **Read the state**, then **Size the exposure**. ELON's frozen CoinGecko case joins the same pool at two observation times. Compare the reserve, the recorded Zombie checks and an illustrative $1,500 position before opening the pinned Autopsy. It moves from Medium to Low Exit as its share of reserve rises from 30.5% to 43%. **Compare Golden** uses a labeled synthetic test to show how the next snapshot confirms an entry setup.

In **Why trust Token Pulse?**, choose the same calculation ID. The spec map shows its input, calculation, interpretation, delivery path and tests. Use **Inspect fixture JSON** to see the inputs and expected result of a P0 case. For real outcomes, choose a locked horizon and read the state and age denominators. Download the results CSV or the original lock JSON and compare its SHA-256 with the lock ledger. The ledger records the lock time and SHA-256 digest.

[ELON frozen case](../validation/cases/10-elon.json) · [Math spec](MATH_SPEC.md) · [Math spec validation](MATH_SPEC_VALIDATION.md) · [Locks and grades](VALIDATION_FORWARD.md#locks-and-grades)
