# Reading guide

What each key figure means, where it appears, and why two figures that look alike can differ. Read this before the screens: it takes five minutes and covers what a judge needs for the [three-minute demo](../README.md#demo). The rules behind every figure are in [Methodology](METHODOLOGY.md). How well they hold is in the [validation ledger](VALIDATION.md).

## The demo checkpoints

Token Pulse asks **which Solana tokens changed state, by which rule and on whose trading, and did yesterday's signals hold?** The README demo follows one finding from the market to its evidence, applies the same readings to a wallet and ends with a publishable edition.

| Order | Screen | Its question | Read first |
| --- | --- | --- | --- |
| 1 | Market Pulse | What changed, and did earlier states hold? | Recent state moves, the day-later Track Record and the featured move. Each state count opens its segment in Token Screener |
| 2 | Token Autopsy | Why did this token move, which wallets traded in the window, and did the move hold? | The pinned move, the rule's metric Before, At move and Now, and the next snapshot. Whale & Top Trader Activity shows the busiest wallets by volume in the displayed window. Share Token Card exports the finding |
| 3 | Wallet Check | Which held or watched tokens are fading or losing liquidity, and how large are the positions against the pool? | The Risk board reports shares of checked value. Your watchlist reads the tokens saved in this browser from the latest snapshot, even without a wallet address |
| 4 | Daily Research | What can I publish from this edition, and what evidence does it carry? | The dated headline, sample size, launchpad survival by age, Copy X thread and Copy research brief |

Lifecycle Feed shows individual moves and the Liquidity map. Token Screener filters tokens by state and Liquidity Flow. Survival Study compares observed launches by age and tracks signals before fading.

## Three levels of terms

| Level | Terms | Needed for |
| --- | --- | --- |
| **Core** | Seven states (Golden, Alive, Declining, Zombie, Dormant, Reviving, Unknown), a **move** between two classified states, its **reason** (the rule that fired), **held / went back / moved on** at the next snapshot | The whole demo |
| **Evidence** | Zombie signals (5), Liquidity Flow, Exit Capacity, State Durability, Pool Migration, Trading Structure | Why one move happened and what it means for a position |
| **Secondary** | Revival and Clean grades (Tokens to watch), Controls, Does Golden hold Alive | Watchlist research. Market Pulse and Token Autopsy keep them in a closed **More** section |

## Key figures

Most numeric examples below are historical, from the 2026-12-14 00:14 UTC snapshot, CoinGecko trending view (94 tokens), methodology v0.11. Newer readings are defined separately from those examples.

| Figure | Definition | Denominator | Horizon | Where | Example |
| --- | --- | --- | --- | --- | --- |
| **Changed state** | Tokens whose latest move in the window is between two classified states | Tokens in the view | Last 24h or since the last visit | Market Pulse lead, Daily brief | 53 of 94 |
| **Held a day later** (Track Record) | States recorded about 24h earlier that are the same now | Tokens classified then and read again now | About 24h | Market Pulse lead, State Transition Matrix | 43 of 63 |
| **Move Confirmation** | Each move at its first later read: held, went back, moved on | Moves read again | Next snapshot (about 15 min) | Market Pulse, Lifecycle Feed, Daily Research | 98 of 113 held |
| **Forward Test** | Locked states graded against their outcome by rules written in advance | Locked tokens | 24h and 48h | Market Pulse → Forward Test, [validation/forward](../validation/forward/) | 727 locked, grades due 2026-12-14 and 2026-12-15 14:21 UTC |
| **Zombie share** | Tokens classified Zombie (≥ 3 of 5 signals) | Tokens in the view | One snapshot | Market Pulse, Daily Research title | 14 of 94 (14.9%) |
| **Day-old launches trading** | Launch-cohort tokens aged 1 to 2 days that are not Dormant | Classified launch-cohort tokens of that age | One snapshot | Market Pulse survival note, Daily Research edition | 28 of 164 at 00:14 |
| **Active at an age** (Survival curve D1+, D7+ …) | Launch-cohort tokens **at least** that age that are Golden, Alive, Reviving or Declining | Classified launch-cohort tokens of at least that age | One snapshot | Survival Study and Daily Research | — |
| **Exit Capacity, $1K reference** | A fixed $1K position against the main pool reserve: High ≤ 10%, Medium ≤ 35%, Low above | One token | One snapshot | Token Screener, Market Pulse rail | — |
| **Kept with move** (source tag) | Trades and hourly pool volume first read after a move, kept with it | One event | The read's own time, shown on the tag | Token Autopsy on a stored snapshot | — |
| **Exit Capacity, holder estimate** | An estimated top-holder position against the same reserve | One token | Read on open | Token Autopsy, share card | WAHA: $136 is 5.0% of a $2.7K reserve |
| **Traders, 6h windows** (What changed in the market) | CoinGecko unique traders of the main pool in two stored 6h windows that do not overlap, one ending at the move | One token | Two 6h windows | Token Autopsy step 2, share card, X draft | MET Alive → Declining at 01:49: 71 → 40 traders (−44%), trades per trader 2.1 → 2.1 |
| **Liquidity Flow** | Change in the same main pool's USD reserve, read against a stored snapshot about 6h earlier. Supported constant-product pools separate the price and depth components | One pool with both readings | About 6h | Liquidity map, Token Screener, Token Autopsy, Wallet Check | — |
| **Whale & Top Trader Activity** | Wallets ranked by traded volume, with buys, sells and net USD in the displayed window | Trades returned for that window, with the coverage shown on screen | Displayed trade window | Token Autopsy | — |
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
| Zombie a day earlier: 2 of 5 still Zombie | Forward Test | Track Record re-reads states, and its small samples are shown as `k of n`. The Forward Test has rules locked before the outcome and decides what a state says about the next day |
| Screener: Exit Low for $1K | Autopsy: Exit High | Different positions. The Screener uses the fixed $1K reference. Autopsy also shows an estimated holder position, which can be smaller |
| What changed in the market: traders −44% | What changed at the move: Wallets 24h 153 → 154 | Different windows. The 24h wallet counts come from readings minutes apart, so they share almost all of their 24 hours and barely move. The traders answer compares two 6h windows that share no hour, the 6h to the move and the 6h before it, so it shows the change that the 24h count smooths away |
| Share card and X draft of a move: volume rate −51% | The newest snapshot: −56% | Different moments. A move share prints the reason recorded at the move (MET at 01:49 UTC), not a later reading. Token Autopsy tags Why the rule fired with the move's snapshot for the same reason. The newest value appears in the Trading Structure and Before / At move sections |
| Daily Research Zombie share | Market Pulse Zombie share | The published edition against the newest snapshot. **Since publication** on Daily Research shows both |

## Moves that flip

At 00:14 UTC, ORDILINK recorded 9 moves in 24h, between Alive and Declining. The **reserve rule** causes this. A token reads Declining while its reserve is at least 30% below its 24h high (`reserveDrop`), and the reserve rule has no recovery band. A reserve that hovers around −30% therefore crosses the cutoff at many snapshots. The volume rule already has one: it enters at a 50% slowdown seen twice and leaves only at a recovery to within 25% (`declineHoldRate`).

How the product shows it:

- **Move Confirmation** names the least stable move: Alive → Declining, 43 of 49 held.
- **State Durability** marks such a token New or Unsettled. The Feed lists each move with its outcome.
- The **featured move** on Market Pulse and in the rail is a move that held, of the token that moved the fewest times in the window (`featuredMove`). A flipping token is never the example.

A recovery band for the reserve rule would change results. It needs a methodology version, Scoreboard figures before and after, and a replay of the frozen cases ([AGENTS.md](../AGENTS.md#keeping-methodology-current)). It is not part of v0.11.

## What the figures do not claim

- States describe observed trading. Zombie signals are heuristics, and manipulation is unproven.
- Exit Capacity is an estimate by reserve of the main pool, not an execution simulation.
- No figure is a probability or a forecast. Whether a state says anything about the next day is what the Forward Test checks, and its result is published whatever it shows.
- Hand labels: 0 so far ([validation ledger](VALIDATION.md)).
