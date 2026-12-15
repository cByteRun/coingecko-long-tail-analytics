# Token Pulse methodology

How a CoinGecko observation of a Solana pool becomes a lifecycle state, an Exit Capacity level, a market finding and, finally, a sentence. If a number or claim appears on a screen, a PNG card or an X draft, its origin is on this page. How well it holds up is tracked in the [validation ledger](VALIDATION.md).

## At a glance

| | |
| --- | --- |
| Version | `v0.14`, set in [shared/methodology.ts](../shared/methodology.ts) |
| Calibration | None. Every parameter is a judgment value |
| Labels | 0 hand labels. 11 frozen real cases replay in `pnpm test`, see [validation ledger](VALIDATION.md#frozen-cases) |
| Text | Generated on the server from [templates](../server/copy/templates.ts). React adds no findings |
| Checked | An oracle restates the state path and Golden rule from this page; `pnpm test` and `pnpm validate:snapshot` compare it with the classifier on boundary inputs and on every stored observation, see [validation ledger](VALIDATION.md#snapshot-audit) |
| Claims | Signal counts and observed values. No probabilities, forecasts or statements of intent |
| Liquidity | Liquidity Flow (reserve against about 6h earlier) and Hot by liquidity (heat signals on backed pools) move no state; they are evidence beside it |
| Wallet Check | The same states, Liquidity Flow and Exit Capacity applied to the tokens a wallet holds, graded Risk, Watch or Ok. Read-only, the address is not stored |

## Data model

The mint address identifies a token everywhere: rows, links, labels and template seeds. Symbols repeat and are only displayed. The token's **main pool** is the pool with the largest reported reserve among those that traded in the last 24h and hold at least `mainPoolActiveShare` of the token's largest reserve. When no pool qualifies, it is the pool with the largest reserve (`mainPool` in [pools.ts](../server/universe/pools.ts)). An idle pool can hold a large reserve while trading happens elsewhere, and a dust pool with a few trades must not stand for the token. Reserve, trades and wallets are read from the main pool alone, never summed across pools.

| Object | Key | Table | Written by | Holds |
| --- | --- | --- | --- | --- |
| Token | `mint` | `tokens` | [snapshot.ts](../server/snapshot.ts) | Main pool, DEX, launchpad, sector, first-seen time |
| Snapshot | `id`, `as_of` | `snapshots` | [snapshot.ts](../server/snapshot.ts) | One pass over trending, new and known pools |
| Observation | `snapshot_id` + `mint` | `token_states` | [classify.ts](../server/lifecycle/classify.ts) | Metrics, signals, score, state, rule code and reason |
| Transition | `mint` + `as_of` | `transitions` | [snapshot.ts](../server/snapshot.ts) | Previous and new state with the reason |
| Report | `id` | `reports` | [daily.ts](../server/media/daily.ts) | One immutable daily finding with its text |
| Exit estimate | — | computed on request | [autopsy.ts](../server/views/autopsy.ts) | Holder position against the main pool reserve |
| Wallet Check | — | computed on request, not stored | [wallet.ts](../server/wallet.ts) | A wallet's holdings, each token's state and each position against its main pool reserve |
| Cohort, segment | — | derived | [views/common.ts](../server/views/common.ts) | Launch-time tokens, grouped by launchpad, DEX or sector |

Times are measured from the snapshot `as_of`. Ages, deltas and the word "yesterday" refer to it, not to the moment a page is opened.

## Metrics from CoinGecko fields

Endpoint paths, TTLs and caching are described in [Architecture](ARCHITECTURE.md#coingecko-api-and-caching).

| Metric | Built from | Endpoint |
| --- | --- | --- |
| Reserve | `reserve_in_usd` of the main pool | `trending_pools`, `new_pools`, `pools/multi` |
| Volume, trades, wallets for 5m, 1h, 6h, 24h | `volume_usd`, `transactions` (buys, sells, buyers, sellers) | same |
| Hourly rate | window volume ÷ window hours. "Earlier 18h" = (24h − 6h) ÷ 18 | derived |
| Pool age | snapshot time − `pool_created_at` | same |
| Wallet concentration, repeating sizes, large trades | `tx_from_address`, `volume_in_usd`, `kind`, `tx_hash` of the last 300 trades | `pools/{pool}/trades` |
| Price and volume change | candle open, close, volume | `pools/{pool}/ohlcv/hour` |
| Sector, holder spread | `categories`, `holders.distribution_percentage.top_10` | `tokens/{mint}/info` |
| Largest holder (Analyst key) | `value`, `percentage`, `label` | `tokens/{mint}/top_holders` |
| Liquidity events (Analyst key) | amounts, prices, `kind`, `tx_hash` | `pools/{pool}/liquidity_events` |

## Zombie Detector

Five signals ask one question: is the activity coming from a broad market or from a small circle of wallets? A signal fires when its value reaches its parameter. **Anomaly Score** is the number of signals that fired.

| Signal | Value | Fires at | Evidence line | Blind spot |
| --- | --- | --- | --- | --- |
| Repeating trades | 24h trades ÷ 24h wallets | ≥ `signals.repetition` | `SIG_REPETITION` | Market-making and DCA bots on healthy pools |
| Same wallets buy and sell | (buyers + sellers − wallets) ÷ wallets, 24h | ≥ `signals.cycling` | `SIG_CYCLING` | Active scalping on a genuinely popular token |
| Top-5 wallets dominate volume | top-5 sender USD ÷ sample USD | ≥ `signals.concentration` | `SIG_CONCENTRATION` | Routers and aggregators appear as one sender |
| Turnover far above liquidity | 24h volume ÷ reserve | ≥ `signals.turnover` | `SIG_TURNOVER` | The first hours of a small but real launch |
| No new participants | 6h wallets ÷ 24h wallets, when the pool has a creation time and is at least `expansionAgeHours` old, 24h wallets ≥ `expansionWallets` and 6h volume ≥ `expansionVolume` of 24h | ≥ `signals.noExpansion` | `SIG_NO_EXPANSION` | A fresh burst of demand also crowds the recent window. On a younger pool every wallet sits inside the last 6h, so the signal stays empty, and so does it without a pool creation time |

Top-5 concentration needs the trade sample, which only Token Autopsy loads. In a snapshot that signal is empty and the score tops out at 4. Autopsy recounts with all five.

Two further observations support the reading in Autopsy without changing the score:

- **Repeating size.** Trade USD values are rounded to two significant digits. The most common size counts once it occurs `repeatMin` times. Trades within `repeatBand` of it are highlighted.
- **Largest trades.** The four largest trades in the sample, each linked to Solscan.

## Lifecycle states

The [classifier](../server/lifecycle/classify.ts) walks this path and stops at the first state that matches. The rule that matched is stored as a code.

```mermaid
flowchart TD
  O[Observation] --> Q1{Reserve and 24h trades reported?}
  Q1 -- no --> U1[Unknown · STATE_UNKNOWN_NO_DATA]
  Q1 -- yes --> Q2{Any trade in 24h?}
  Q2 -- no --> D[Dormant · STATE_DORMANT]
  Q2 -- yes --> QR{Reserve at least minLifecycleReserve?}
  QR -- no --> UR[Unknown · STATE_UNKNOWN_THIN_RESERVE]
  QR -- yes --> Q3{At least minTrades24h?}
  Q3 -- no --> U2[Unknown · STATE_UNKNOWN_FEW_TRADES]
  Q3 -- yes --> Q4{Score at least zombieScore?}
  Q4 -- yes --> Z[Zombie · STATE_ZOMBIE]
  Q4 -- no --> Q5{Revival conditions?}
  Q5 -- yes --> R[Reviving · STATE_REVIVING]
  Q5 -- no --> Q6{Reserve reserveDrop below its 24h high?}
  Q6 -- yes --> DR[Declining · STATE_DECLINING_RESERVE]
  Q6 -- no --> Q7{Volume rate decayed now and at the previous reading?}
  Q7 -- yes --> DV[Declining · STATE_DECLINING_VOLUME]
  Q7 -- no --> Q8{Was Declining and still below declineHoldRate?}
  Q8 -- yes --> DH[Declining · STATE_DECLINING_HOLD]
  Q8 -- no --> QG{Previous reading Golden setup or Golden?}
  QG -- yes --> QH{Hold read whole, large entries held, reserve within golden.reserveDrop, no signal, reserve at least golden.minReserve?}
  QH -- yes --> G[Golden · STATE_GOLDEN]
  QH -- no --> GL[Alive · STATE_ALIVE_GOLDEN_LOST]
  QG -- no --> Q9{Fresh setup read and all six Golden checks pass?}
  Q9 -- yes --> GS[Alive · STATE_ALIVE_GOLDEN_SETUP]
  Q9 -- no --> A[Alive · STATE_ALIVE]
```

| State | Exact condition |
| --- | --- |
| Unknown, thin reserve | At least one trade in the rolling 24h window and current main-pool reserve below `minLifecycleReserve`. Trade counts can include activity from before the pool emptied |
| Reviving | Previous state Dormant or Declining, or, without a previous state, an earlier 18h with no volume and pool age ≥ `revivalAgeHours` (a rising rate alone does not show the pool was weak). 6h hourly rate ≥ `revivalRate` × earlier-18h rate, or volume in the last 6h after an earlier 18h with none (a return from silence, where no ratio exists), 6h wallets ≥ `revivalWallets` of 24h wallets, and age ≥ `revivalAgeHours`. A Dormant pool that trades again has all its 24h volume inside the last 6h, so without the silence clause it could never be Reviving. The reason then names the 6h volume and the silent 18h, never a ratio |
| Declining, reserve | Reserve ÷ highest stored reserve over the last `reserveWindowHours` (previous reading included) − 1 ≤ −`reserveDrop` |
| Declining, volume | Age ≥ `declineAgeHours`, 6h hourly rate ≤ `declineRate` × 24h hourly rate, and either the previous state was Declining or the previous observation met the same rate condition |
| Declining, no 6h volume | Same rules. A 6h window without volume is written as no volume with the trades and wallets that fell earlier in the 24h window, not as a −100% rate |
| Golden setup | Every rule above failed, the previous reading was neither a Golden setup nor Golden, a setup read of this snapshot exists (read within the last minute of classification) and all six [Golden checks](#golden-setup-and-confirmation) pass. The token reads Alive with code `STATE_ALIVE_GOLDEN_SETUP`: a setup is not yet Golden (since v0.14) |
| Golden | Every rule above failed, the previous reading was a Golden setup or Golden, and at this snapshot: a whole hold read of the trades since the previous read, at least `golden.minEntries` of the setup's large entries still keep `golden.holdConviction` of their buys, the reserve fell no more than `golden.reserveDrop` since the previous reading, score ≤ `golden.maxSignals` and reserve ≥ `golden.minReserve` (since v0.14) |
| Golden lost | Previous reading a Golden setup or Golden and any Golden condition above fails. Reads Alive with `STATE_ALIVE_GOLDEN_LOST`; the reason names each failed condition (`GFAIL_*`). A new setup needs all six checks again |
| Declining, hold | Previous state Declining, age ≥ `declineAgeHours` and 6h hourly rate ≤ `declineHoldRate` × 24h hourly rate. Entering takes a 50% slowdown seen twice; leaving takes a recovery to within 25% of the average, so a rate near the cutoff does not flip the state each snapshot |

**Golden** is a stronger Alive, not a separate track: it counts wherever Alive counts (Active, Does Golden hold Alive, Wallet Check clear, the watchlist), and the Tokens to watch grade Golden is the stored Golden state. It takes two snapshots: a setup, then a confirmation at the next snapshot, see [Golden setup and confirmation](#golden-setup-and-confirmation). The [forward test](VALIDATION.md#forward-test) groups of the existing lock were written under v0.12 and have no Golden; a Golden token at grade time is reported in its own column and its fade is read by the same F1 rules.

**Active** means Golden, Alive, Reviving or Declining. Alive rates and survival curves count active tokens over tokens whose state is not Unknown.

## Exit Capacity

The question is how large a holder position is next to the main pool reserve.

1. **Position.** With an Analyst key: the largest top holder whose label does not match `poolAccountLabel` (LP, pool, liquidity, AMM, bonding curve, vault), valued in USD or as share of supply × market cap (FDV when market cap is missing). A liquidity account holds the reserve itself, so it is never the position. Otherwise: top-10 share × market cap ÷ 10, the average top-10 position.
2. **Ratio.** Position ÷ main pool reserve.
3. **Level.** High up to `exit.high`, Medium up to `exit.medium`, Low above it, Unknown without a position or reserve, or for a ratio that is negative or not finite.

The level compares sizes. It does not simulate a sale: routing, fees and other pools change a real outcome, and every Exit text says it is an estimate by reserve.

**Two positions, one rule.** Token Autopsy sizes the top holder. The Token Screener table and tiles (**Position vs. reserve**, `probe` on each row), its preview read and a second marker in Autopsy size a reference position of `positionProbeUsd` (`probeExit` in [exit.ts](../server/exit.ts)). Both use `exitLevel`, the only place the limits are applied. The Autopsy Exit Capacity card displays both positions on aligned reserve scales with the same thresholds and shows the source of the holder estimate. They can differ for one token: a top holder worth less than the reference position reads better, a larger one reads worse. So every label names its position: `READ_TAG_EXIT` "Top holder: Exit …", `READ_TAG_PROBE` "$1K position: Exit …", and the Screener position badge names the reference size and shows its share of reserve.

**Exit Capacity scale.** Under the two position markers, Autopsy shows approximate USD boundaries from the current main pool reserve multiplied by the existing High and Medium limits. The API sends these values as `exit.positionBands`. The Lifecycle Story links to Token Screener with the same sector, or uses the same launchpad or lifecycle state when the sector is unavailable.

**Exit over time.** Token Autopsy holds the same position (the holder estimate, or the reference position when there is none) against the main pool reserve at the observation before the last recorded move, or at the first recorded observation, and against the reserve now (`exitTrend` in [exit.ts](../server/exit.ts), API `exit.trend`). When the level falls the text says the exit narrowed, when it rises that it widened; a reserve move under `liquidityEvent` reads as a reserve that held. The position value is held fixed, so the change comes from the reserve alone; a holder who sold or bought in between is not seen. The [forward test](VALIDATION.md#forward-test) counts the same change for the reference position across every locked pool.

**Market level.** The read on Market Pulse and Daily Research sizes a reference position of `positionProbeUsd` against every Zombie reserve in the view and counts how many pass `exit.high` and `exit.medium`, with the median Zombie reserve. It describes the pools, not any holder.

Blind spots. Only the main pool's reserve counts, so a token that trades across many pools and exchanges reads lower than its real depth. An unlabeled exchange or custody wallet counts as a holder. Autopsy reads top holders at request time with a one-hour cache, while the reserve comes from the snapshot. The [validation ledger](VALIDATION.md#discrepancies) lists the cases where this showed.

## Liquidity Flow

Where USD entered or left a token's main pool, read from two stored snapshots ([liquidity.ts](../server/lifecycle/liquidity.ts), API `tokens[].liquidity`, `liquidityFlow` on Token Autopsy, `GET /api/liquidity`). It names the movement, never why it happened, and **no state rule reads it**: it is evidence for a state and its move, not a state. Added on 2026-12-15 under v0.14; it moves no stored state.

| Step | Rule | Blind spot |
| --- | --- | --- |
| Readings | The main-pool reserve now against the same pool's reserve in the stored snapshot nearest `liquidityFlow.hours` earlier, at most `liquidityFlow.toleranceHours` off. The pool is the one stored with each observation (`metrics.pool`) | A pool that changed, a missing reading or a reserve of zero gives `Unknown` (`LIQ_UNKNOWN`) |
| Level | Change = reserve now ÷ reserve then − 1. **Inflow** at `liquidityFlow.move` or more, **Outflow** at −`liquidityFlow.move` or less, **Steady** between (`LIQ_INFLOW`, `LIQ_OUTFLOW`, `LIQ_STEADY`) | The reserve is USD on both sides of the pool, so a price move of the token or of SOL changes it without any USD entering |
| Price and depth | On a constant-product pool (`liquidityPools`: PumpSwap, Raydium AMM and CP) swaps alone move the reserve with √price. The change splits into the price part, √(price now ÷ price then) − 1, and the depth part, the rest (`LIQ_SPLIT`) | Concentrated-liquidity pools (Orca, Raydium CLMM, Meteora) do not follow √price and are not split (`COV_LIQ_NO_SPLIT`). SOL/USD drift lands in the price part |
| LP added or removed | Depth beyond ±`liquidityFlow.lpMove`: liquidity was added to or removed from the pool (`LIQ_LP_ADDED`, `LIQ_LP_REMOVED`) | A withdrawal and a deposit in the same window cancel out |
| Whose trading | The 24h buyer and seller counts (`LIQ_SIDES`) and, for a Golden read, how many large entries still hold (`LIQ_ENTRIES`). Counts of observed sides, never roles | Counts wallets, not USD; one wallet can be both |

**Liquidity map** (Market Pulse and Daily Research, `GET /api/liquidity`). Classified tokens with a reading in both snapshots: how many are Inflow, Steady and Outflow (`LIQ_MAP`), the largest moves each way (at most `liquidityFlow.rows`), the reserve by DEX then and now (`LIQ_MAP_DEX*`), the state whose tokens lost liquidity most often among states with at least `segments.minTokens` tokens (`LIQ_MAP_STATE`) and the pools where liquidity was removed (`LIQ_MAP_REMOVED`). Its X draft (`POST_LIQ_*`) carries the CoinGecko attribution and the snapshot time.

**Liquidity between pools** (Survival Study, `GET /api/liquidity/pools`). The same classified pools read twice, summed by venue (DEX) and by launchpad: reserve then and now and the net change, with Inflow, Steady and Outflow counts (`LIQ_POOLS`, the venue that gained most `LIQ_POOLS_GAIN` and lost most `LIQ_POOLS_LOSS`, the launchpad whose pools lost liquidity most often among launchpads with at least `segments.minTokens` pools, `LIQ_POOLS_LAUNCHPAD`). Tokens whose stored earlier pool (`metrics.pool`) differs from the pool read now changed their main pool: their Liquidity Flow is Unknown, so they are listed apart with the old pool's reserve, the new pool's reserve and the new pool's venue (`LIQ_POOLS_SWITCH`, `LIQ_POOLS_NO_SWITCH`). A switch says where trading moved, not that USD moved from one pool to the other.

**Liquidity risk to your holdings** (Wallet Check, `liquidity` of `POST /api/wallet`). Each holding with a Liquidity Flow reading, read as what it did to this position: the same position value against the pool reserve then and now, and the Exit Capacity level of each share by the `exit` limits. Holdings are ordered LP removed, Exit Capacity level fell, Outflow, Inflow, Steady; the text sums the checked value in Outflow pools (`WALLET_LIQ_OUT`, or `WALLET_LIQ_NO_OUT`), with LP removed (`WALLET_LIQ_LP`), whose Exit level fell (`WALLET_LIQ_NARROWED`) and in Inflow pools (`WALLET_LIQ_IN`), and counts holdings without a reading (`WALLET_LIQ_UNREAD`, `WALLET_LIQ_NONE`). Each row states its position then and now (`WALLET_LIQ_ROW`). The position value is today's, so the earlier share is today's position against the earlier reserve, an estimate by reserve.

### Hot by liquidity

**Hot by liquidity** (Market Pulse panel and the left rail's Liquidity leaders, `GET /api/liquidity` `hot`, [heat.ts](../server/lifecycle/heat.ts)). Where trading heats up on a pool that keeps its liquidity. Only **backed** pools are read: a classified token whose Liquidity Flow was read, is not Outflow, shows no LP removal and holds a reserve of at least `heat.minReserve`. On each, five heat signals are counted from the snapshot row:

| Heat signal | Fires when | Blind spot |
| --- | --- | --- |
| Price | 24h price change at least +`heat.price` | A thin pool moves price on little USD |
| Pace | Last-hour volume × 24 at least `heat.pace` times the 24h volume: the last hour trades at or above the day's average | One large trade lifts the hour |
| Buyers | 24h buyers at least `heat.buyers` times sellers | Counts wallets, not USD |
| Wallets | At least `heat.wallets` unique wallets in 24h | Many small wallets can be one operator; that is not inferred |
| Inflow | Liquidity Flow Inflow, or LP added | A price rise of the token raises the reserve too; the price and depth split says which |

A token is **Hot** at `heat.minSignals` or more of the `heat.signals` signals; the panel lists at most `heat.rows`, most signals first, then the larger reserve change, then the larger 24h volume. Each tile says which signals fired with the price, wallets and reserve then and now (`HOT_SIGNALS`), then the lifecycle state beside it: for Zombie, Declining or Dormant that heat counts trading, not the state, with the Zombie score and the volume-to-reserve turnover (`HOT_STATE_WARN`); otherwise the state and its score (`HOT_STATE_OK`). The headline counts hot tokens among backed pools (`HOT_MAP`, `HOT_MAP_NONE`, `HOT_MAP_UNREAD`). It is a count of signals, not a forecast, and no state rule reads it: a Zombie token can be hot.

**Liquidity leaders** (left rail, `leaders`): the token with the largest reserve gain and the one with the largest reserve loss in USD over the same window, beside the hottest backed pool. The Liquidity map lists rank by percent; the leaders rank by dollars.

**Track record: signals before fading** (Survival Study, Market Pulse, `markers` and `track`). Every classified token (not Unknown or Dormant) of the snapshot nearest `liquidityFlow.outcomeHours` earlier, grouped by what it showed then: its Liquidity Flow, LP removed, Golden or a Golden setup, and the Exit Capacity level of the `positionProbeUsd` reference position. Each group counts how many are **active** now (Golden, Alive, Reviving), **faded** now (Declining, Zombie, Dormant) or **unread** (missing or Unknown now). The text names the flow levels (`LIQ_TRACK`, against Steady with `LIQ_TRACK_BASE`) and the markers with the highest and lowest fade share among markers with at least `segments.minRead` tokens read again (`LIQ_MARKER_HIGH`, `LIQ_MARKER_LOW`). It is one snapshot pair of counts, not a calibrated rate, and a token can carry several markers.

**On screens.** Token Screener: the Liquidity flow column, the Where is liquidity moving? presets, the Liquidity Flow filter and sorts, and the side panel's Liquidity Flow card. Token Autopsy: the token strip, the third answer card (Does liquidity back it?) and the Liquidity Flow card beside Volume vs. Liquidity under the move; its X draft adds `POST_LIQUIDITY` or `POST_LIQUIDITY_LP` when it fits. Wallet Check: a column for every holding and the watchlist, the block Liquidity risk to your holdings (above), and an Outflow or LP removed holding is flagged; it does not repeat the market-wide Liquidity map. A holding without a snapshot flow (a live read, or no reading 6h before the snapshot) is read against its own stored observation nearest `liquidityFlow.hours` before the read, within `liquidityFlow.toleranceHours`, by the same rule; with none it stays Unknown. Lifecycle Feed: a flow strip on each move tile (level, LP mark, reserve then → now) and the lane Active tokens losing liquidity; the Liquidity map stays on Market Pulse. Survival Study: Liquidity between pools (above) beside the marker track record. Shell: Inflow, Outflow and LP removed counts in the snapshot memory bar, and the watchlist, entering and leaving groups of the footer ticker, each with its wallets traded in 24h.

## Wallet Check

The question is the one Autopsy asks of a token, asked of a wallet: which tokens I hold or watch are at risk — Zombie or Declining, losing liquidity, or at Low Exit Capacity — and how large is each position next to its main pool reserve now and about 6h earlier?

1. **Holdings.** CoinGecko `onchain/wallets/{address}/balances` lists up to `wallet.holdingsRead` Solana holdings by USD value. The address arrives in a POST body, is never logged or stored, and the cached response drops it.
2. **Base assets.** Native SOL and the mints in `walletBase` (wrapped SOL, USDC, USDT) are counted in the wallet value and get no lifecycle state.
3. **Trusted price.** A holding whose token has less than `wallet.minReserve` in all pools is left out: its USD value rests on a price that a few dollars can set.
4. **Checked tokens.** The `wallet.tokensMax` largest remaining tokens are checked. Smaller ones are counted as beyond the limit.
5. **Moves first.** A holding read from the snapshot whose token's last recorded move between classified states falls within `wallet.movedHours` of the snapshot is a **moved** holding. When any holding moved, the headline gives their share of the checked value (`WALLET_HEADLINE_MOVED`) and one point per move names it with its time; otherwise the headline falls back to the state and Exit Capacity mix. Each snapshot holding also carries its [State Durability](#state-durability) level. Live reads have no history, so they never count as moved.
6. **State.** A token in the latest snapshot keeps its stored state, rule code, reason and signal count. Any other token is read live from its main pool and classified with the same rules and no previous observation (see [When data is missing](#when-data-is-missing)). A token without a Solana pool gets no state.
7. **Position.** Position value ÷ main pool reserve, with the levels of [Exit Capacity](#exit-capacity). Here the position is the wallet's own, not the largest holder's.
8. **Summary.** Shares are of the checked value. The headline names the larger of two shares: value in Zombie, Declining or Dormant tokens, or value in Low Exit positions. When every checked token is Alive or Reviving with High or Medium Exit, it says so. Otherwise, as when every token is Unknown, there is no headline.
9. **Wallet grade.** Each checked holding gets one grade and its reasons (`holdings[].grade`, `flags`), worst first:
   - **Risk** when the token reads Zombie, Declining or Dormant, moved into one of them within `wallet.movedHours`, shows a Liquidity Flow Outflow or LP removed, or the position is at Low Exit.
   - **Watch** otherwise, when the position is at Medium Exit, the [State Durability](#state-durability) is Unsettled, a Golden setup did not confirm, or the pool shows an Inflow. Inflow is a watch reading, not a good one: in the [track record](VALIDATION.md#liquidity-flow-track-record) earlier Inflows faded about as often as Outflows.
   - **Ok** for any other classified state; Golden, a Golden setup, a Settled state and a move into Golden, Alive or Reviving are listed as its reasons.
   - **Unread** without a classified state (Unknown or no pool).
   The **trend** is slowing after a move into Declining, Zombie or Dormant within `wallet.movedHours`, an Outflow or LP removed, and gaining after a move into Golden, Alive or Reviving in that window, or for Golden and Golden setups. Slowing wins when both apply. Live reads have no flow and no move, so they can grade Risk or Ok on state and exit alone. The grades count; they do not forecast and are not advice.

**Holdings risk.** The first table orders holdings by grade and then by USD value. It shows grade reasons, last classified move, the Liquidity Flow window and the current position against the earlier and current reserve for paired reads. The Trading evidence column lists fired Zombie Detector signals, with their observed values in the holding preview (`holdings[].signals`). It also shows the count of large entries in the Golden setup window or the count and denominator that held on a follow-up read (`holdings[].largeEntries`). The count requires a complete trade read and uses the existing [Golden rules](#golden-setup-and-confirmation). Missing or partial trade reads show Large entries unread. The same trading evidence appears on the watchlist from the snapshot. It measures observed trades and heuristic signals. It carries no inference about holder identity, future liquidity or manipulation and does not change the grade.

**Watchlist.** Wallet Check also reads the tokens saved in the browser's watchlist from the latest snapshot, with no address: each with its state, last recorded move, the `positionProbeUsd` position's Exit Capacity and the stored reason. A token is **flagged** when it reads Zombie, Declining or Dormant, shows Outflow or LP removed, or has Low Exit for that reference position. The watchlist never leaves the browser; the screen asks the snapshot for all tokens and filters them locally.

Blind spots. The wallet value uses CoinGecko prices, which may lag a fast pool. Only one pool's reserve counts, so a token listed on several venues reads less liquid than it is. Staked, lent or LP positions held by protocols are not in the wallet's balances. A live read has no history, so Declining by reserve or volume cannot fire for it and the summary says how many tokens were read live.

## Market and cohort findings

| Finding | Calculation | Published when | Screens |
| --- | --- | --- | --- |
| Market Pulse Zombie share | Zombie ÷ mints in the selected scope, including Unknown where present | Scopes are CoinGecko Trending, All Observed and Snapshot Watchlist. Watchlist applies the same candidate rules as Daily Research to each snapshot independently and shows lifecycle mix without a Zombie headline. Latest or selected retained snapshot. State cards compare shares in the same scope using the closest observation at or before the requested horizon. If the horizon is unavailable, the oldest earlier retained snapshot is shown with its date and actual interval | Market Pulse |
| Trending Zombie share | Zombie ÷ trending tokens | Snapshot mints ranked by CoinGecko's trending pools | Daily Research |
| Daily change | today − snapshot nearest to 24h earlier, in pp | That snapshot is ≥ `compareDayHours` old | Market Pulse, Daily Research |
| Weekly change | today − snapshot nearest to 7 days earlier, in pp | That snapshot is ≥ `compareWeekDays` old | Survival Study |
| Survival point Dn | active ÷ cohort tokens aged ≥ n days | ≥ `curveMin` tokens | Survival Study |
| Active at an age | active ÷ cohort tokens aged ≥ each of `cohortAges.days`, for the cohort and each of the four largest launchpads. It is the latest snapshot's state of launches past that age, not a reading taken at day n after launch, so Launchpad Comparison is titled "Activity among observed launches aged n+ days". View cohort opens the same launches in Token Screener (`snapshot`, `launchpad`, `minAge`, `cohort=launch`) | ≥ `cohortAges.min` tokens, else the count is shown and no share | Survival Study, lead and Launchpad Comparison |
| Lifecycle moves by segment | per sector and launchpad of the view: tokens with a move between classified states since the brief's start (latest move per token) ÷ tokens of the segment, split by the state reached; and every move of the segment in that window at its first later read, held ÷ read again. See [Lifecycle moves by segment](#lifecycle-moves-by-segment) | ≥ `segments.minTokens` tokens to be compared; ≥ `segments.minRead` moves read again to compare Held | Market Pulse |
| D1 survival | not Dormant ÷ classified cohort tokens aged 1–2 days | ≥ `d1Min` tokens | Daily Research |
| Sector alive rate | active ÷ classified tokens of a sector, Unclassified excluded. The text names the classified count | ≥ `sectorMin.report` in reports, ≥ `sectorMin.study` elsewhere | All research screens |
| Trending turnover | Σ 24h volume ÷ Σ reserve | Any trending token | Daily Research |
| Watchlist | Reviving, or Alive with score ≤ `watchScore`. Golden first, then by 24h price change. See [Tokens to watch](#tokens-to-watch) | Top `watch.rows` | Daily Research |

**Active** is Alive, Reviving or Declining (`aliveStates`), on every screen. A launch belongs to the cohort when its pool was first seen at launch time ([views/common.ts](../server/views/common.ts)); its age is the pool age at the snapshot. A token without a pool age is left out of every age cell, and a cell under its minimum shows its count without a share. Survival Study compares launchpads only at one age, so a younger platform is not read against an older one.

Report framing switches at `zombieShareHigh`. Cohort figures belong to Token Pulse's own sample and snapshot. They sit next to the [CoinGecko Pump.fun study](CONCEPT.md#research-baseline), never inside it.

### Tokens to watch

Each Daily Research edition lists up to `watch.rows` tokens. Each row answers two separate questions. Why to watch asks which rule put the token on the list and what keeps it short of Golden. What makes it interesting asks where the token stands against the other trending tokens in the same snapshot. The code is in [watch.ts](../server/copy/watch.ts).

**Grade.** Only watchlist tokens are graded: Reviving, or Alive with at most `watchScore` Zombie signals.

| Grade | Condition | Mark |
| --- | --- | --- |
| Golden | The stored state is Golden: a setup that held at the next snapshot | Gold ring and corner mark on the avatar, row tinted |
| Revival | Reviving and not Golden | Reviving-colored ring |
| Clean | Alive and not Golden | Alive-colored ring |

The six conditions a card lists under the reason are the [Golden checks](#golden-setup-and-confirmation) of the snapshot, each met, not met or not read. The edition reports how many eligible trending candidates pass the reserve check and how many were Golden, before limiting the displayed rows. Daily Research shows subsequent lifecycle states in "Since publication".

**Why to watch** (`watch_reason`, `watch_check`, `watch_condition`). Golden gets `WATCH_GOLDEN`, Revival gets `WATCH_REVIVAL` with the 6h-to-earlier-18h rate ratio and the recent wallet share, and Clean gets `WATCH_CLEAN` with the score and the names of the fired signals. A token that is not Golden adds `WATCH_GAP`: how many of the six checks it misses and their names. The card shows the values and requirements directly below the reason, marked met or not.

**What makes it interesting** (`watch_interest`, `watch_standout`, `watch_tag`, `watch_meaning`). The token is ranked on seven measures against every trending token in the same snapshot. Rank 1 is the largest value, tied values share a rank, and tokens without a value are left out of the count.

| Measure | Value | Skipped when |
| --- | --- | --- |
| `wallets` | 24h wallets | Missing |
| `volume` | 24h volume | Missing |
| `reserve` | Main pool reserve | Missing |
| `move` | 24h price change | Missing |
| `fresh` | 6h wallets ÷ 24h wallets | Pool younger than `expansionAgeHours`, where every wallet is recent by construction |
| `buyers` | 24h buyers ÷ 24h sellers | Either count missing, or no sellers |
| `age` | Days since the pool opened | No pool creation time |

A measure stands out when its rank is within the top `watch.standoutShare` of the ranked tokens (at least rank 1). The text gives the meaning of the two strongest standouts (`STAND_*` in `watch_meaning`), then `STAND_LEAD` with the number of standout measures. The screen draws up to `watch.standoutsMax` standouts as rank bars with their value and `#rank of n`. With no standout, `STAND_NONE` says the token is listed for its clean state only. A rank compares tokens within one edition, not against the whole market.

Editions written before v0.9 stored no grade. On read, the grade and both texts are rebuilt from that edition's own snapshot. The rows and their order stay as published.

**Token Screener and Token Autopsy** use the same rule on the latest snapshot (`tokenLens` in [watch.ts](../server/copy/watch.ts)):

- **Token Screener.** Every trending token on the watchlist carries `lens`, ranked against that snapshot's trending tokens, so its grade matches the Daily Research rule for the same snapshot. **Snapshot coverage → Token Pulse tokens to watch** (or the **Tokens to watch** quick query) keeps those tokens, and **Sort by → Watch grade** orders them Golden, Revival, Clean, then by 24h price change. The avatar carries the grade mark, the row shows the grade under the state, the reason and up to two standout tags, and the side panel shows the full card.
- **Token Autopsy.** Every token gets `watch`, graded on its snapshot row before the trade sample re-scores signals. A token outside the watchlist gets no grade: `WATCH_UNLISTED_ALIVE` names its signal count over `watchScore`, `WATCH_UNLISTED_STATE` names its state. Its Golden checks and ranks still show, and with no standout `STAND_NONE_UNLISTED` replaces `STAND_NONE`. A watchable token outside the trending set is graded, ranked against the trending tokens, and adds `WATCH_OFF_TRENDING`. The snapshot row has no trade sample, so Top-5 concentration cannot fire there: when the sample read now fires it, the grade stays and `WATCH_SAMPLE_CONCENTRATED` adds the top-5 share and the sample's signal count (`withSample`), so a Clean or Golden grade is never shown without the concentration beside it. The checks link to the Autopsy sections that hold their evidence. The API keeps the grade reason and the interest line in `summary` ("Watch grade" and "What stands out"); the screen shows them in the watch panel.

## When data is missing

An absent value stays absent: it is not read as zero, a rule that needs it does not fire, and a sentence that needs it is not written.

| Situation | Result | Text code |
| --- | --- | --- |
| No reserve or 24h trade count | Unknown | `STATE_UNKNOWN_NO_DATA` |
| Reserve below `minLifecycleReserve` with trades in 24h | Unknown | `STATE_UNKNOWN_THIN_RESERVE` |
| 1 to `minTrades24h` − 1 trades | Unknown | `STATE_UNKNOWN_FEW_TRADES` |
| A signal input absent | That signal stays empty | `COV_NO_TRADE_COUNTS`, `COV_NO_BUYERS_SELLERS`, `COV_NO_RESERVE`, `COV_FEW_WALLETS` |
| Pool younger than `expansionAgeHours` | No new participants stays empty | `COV_YOUNG_POOL` |
| No pool creation time | No new participants stays empty. Reviving and Declining by volume need an age, so they do not fire | `COV_NO_POOL_AGE` |
| No trade sample | Concentration empty, score ≤ 4 | `COV_NEEDS_TRADE_SAMPLE`, `COV_NO_TRADE_SAMPLE` |
| Wallet holding outside the snapshot | Read live: the first-observation rules apply | `WALLET_LIVE` |
| Wallet holding with a thin pool or no pool | Left out of the shares, or no state | `WALLET_THIN`, `WALLET_NO_POOL` |
| First observation of a token | Reviving needs an earlier 18h without volume. The reserve rule and volume Declining cannot fire: both need a previous reading | Reason omits the previous state |
| No holder data | Exit Unknown | `EXIT_BASIS_NONE`, `EXIT_UNKNOWN` |
| Keyless mode | No top holders or liquidity events | `EXIT_BASIS_TOP10`, reserve changes between snapshots as `Reserve Change` (`EVID_RESERVE_*`), never named a removal |
| Comparison snapshot too recent | No delta | `COV_FIRST_WEEK`, or the delta clause is left out |
| No Analyst key, or a Golden read stopped at the page limit | No Golden setup: the flow, two-way and entry checks are not read and never pass. A Golden token whose hold read is incomplete reads Alive | `STATE_ALIVE_GOLDEN_LOST`, `GFAIL_READ` |
| Sample under its floor | No rate | `COV_FEW_SECTORS`, `COV_ONLY_MEME`, `COV_MEME_SMALL`, `COV_D1_PENDING` |

## Text generation

### Pipeline

| Step | Work | Code |
| --- | --- | --- |
| Collect | Save pool metrics per mint on every snapshot: 15 minutes locally (`SNAPSHOT_INTERVAL_MINUTES`), hourly on Vercel | [snapshot.ts](../server/snapshot.ts) |
| Classify | Compute signals, walk the state path, keep the rule code | [zombie.ts](../server/detectors/zombie.ts), [classify.ts](../server/lifecycle/classify.ts) |
| Phrase | Choose a template by code and context, fill typed slots, skip clauses with an empty slot, check the result | [render.ts](../server/copy/render.ts), [templates.ts](../server/copy/templates.ts), [narratives.ts](../server/copy/narratives.ts) |
| Keep and serve | Store text next to its subject, return it in the API | see below |

| Text | Kept in | Written |
| --- | --- | --- |
| Signal evidence, state reason, rule code | `token_states` | At the snapshot |
| Transition reason | `transitions` | At the snapshot |
| Daily Research with post and card text | `reports.payload` | Once per edition, immutable. A new edition follows when the latest is `reportEditionHours` older than the newest snapshot; one edition per snapshot |
| Daily Research "Since publication" | Not kept | On request: the report's snapshot against the newest one. Seed is report id + newest snapshot time |
| Screener reason, Market Pulse, Survival Study, Autopsy, token and cohort cards | Not kept | On request from the stored snapshot. Autopsy adds the live trade sample. The seed is subject + snapshot time, so a repeat request reads the same |

Observations saved before rule codes existed get a code from `legacyCode()` and a fresh reason when read. Their reserve-drop reason keeps the stored wording, because the previous reserve is not available.

The Daily Brief window opens at the reader's previous visit when the browser sends one (`since`, kept in local storage, never on the server) and it lies within `briefVisit`; otherwise it covers the last 24h. Market Pulse counts lifecycle moves between two classified states. A first classification out of Unknown, or a move into Unknown, reflects data coverage rather than a lifecycle change, so the daily brief (`BRIEF_MOVES`, the latest move per token in the 24h before the snapshot, limited to tokens in the selected view), `PT_MOVES`, Latest State Transitions, the header alerts and the Token Screener Market Context transition total leave it out. Token Autopsy keeps every recorded transition. Latest State Transitions lists the newest classified moves in the 24h before the snapshot for tokens in the selected view, the same tokens the brief counts, so the card never shows a token the view leaves out.

Transition details use the stored reason and the metrics at the transition and the token's previous observation. Each side reflects the main pool observed at that time. Historical states remain as recorded. The comparison omits unavailable metric pairs and identifies unavailable observations.

Daily Research counts the Zombie classification within the observed trending sample and names Unknown separately. Detector results establish neither organic trading nor manipulation. Archived reports retain their original snapshot, link and counts with corrected display wording.

### Code families

| Family | Stands for | Example |
| --- | --- | --- |
| `STATE_` | Matched rule, or the state an Outlook describes | `STATE_DECLINING_VOLUME` |
| `TRANS_` | Transition evidence from the observations immediately before and at the change | `TRANS_RESERVE` |
| `SIG_` | Evidence line of a signal | `SIG_TURNOVER` |
| `EXIT_` | Exit level, holder basis and a wallet position's level | `EXIT_BASIS_TOP10` |
| `AUTOPSY_` | Clauses from the trade sample | `AUTOPSY_REPEATING` |
| `MKT_` | Observed-market and trending-subset findings | `MKT_PULSE_HEADLINE` |
| `COH_` | Cohort or segment finding | `COH_SECTOR_LEADS` |
| `EV_`, `PT_`, `WATCH_` | Report evidence, Pulse points, watchlist rows: grade reasons, Golden conditions and what a token misses | `WATCH_GAP` |
| `STAND_` | Tokens to watch: a measure where the token ranks in the edition's top share, its tag, its meaning and the summary line | `STAND_FRESH` |
| `SURV_` | Market Pulse reading of the survival buckets | `SURV_PULSE_DROP` |
| `UPD_` | Daily Research: what changed after publication | `UPD_ZOMBIE` |
| `TRACK_` | Market Pulse track record: earlier states read again now | `TRACK_ZOMBIE` |
| `FEED_` | Lifecycle Feed summary and what the newest snapshot changed in it | `FEED_SUMMARY`, `FEED_SNAPSHOT` |
| `NOW_` | Daily Research current read: outcome of earlier moves, the most common move, the Zombie share against a day earlier and what the newest snapshot changed | `NOW_OUTCOME` |
| `MARGIN_` | Token Autopsy Margins to the next state: the nearest rule and its room | `MARGIN_NEAREST` |
| `GHOLD_` | Market Pulse Does Golden hold Alive: Golden against other Alive tokens on whether Alive held | `GHOLD_RESULT` |
| `POOLS_` | Token Autopsy Pool Migration: volume of the token's pools before and after the move, and depth across pools | `POOLS_MOVED_OUT` |
| `GOLD_` | Token Autopsy Golden over time: the run of the Golden state and the latest check to change | `GOLD_RUN` |
| `GFAIL_` | Why a Golden setup or Golden did not hold: each failed condition, joined into the `STATE_ALIVE_GOLDEN_LOST` reason | `GFAIL_ENTRIES` |
| `GSTAGE_` | Golden stage of a token: Golden, setup, lost or candidate, with what the next snapshot checks | `GSTAGE_SETUP` |
| `STRUCT_` | Token Autopsy Trading structure around the move | `STRUCT_AT_MOVE` |
| `TRADERS_` | Token Autopsy Whale & Top Trader Activity: the busiest wallets of the trade window, their sides and the largest holders | `TRADERS_TOP` |
| `SEG_` | Market Pulse Lifecycle moves by sector and launchpad: which segment moved, held or went into Zombie, against the view | `SEG_MOVED` |
| `EVID_` | Token Autopsy Evidence Log: a liquidity add or removal CoinGecko returned with its transaction, or a USD reserve change between snapshots, which a price move also causes | `EVID_RESERVE_DOWN` |
| `SRC_` | Token Autopsy: where each piece of evidence comes from, the snapshot, a read when the page opened or the read kept with the move | `SRC_LIVE` |
| `EVENT_` | Token Autopsy: when the move was recorded and by which methodology version | `EVENT_VERSION_OLD` |
| `REVISIT_` | Token Autopsy: when the next reading is due and which rule metric would change the state | `REVISIT_RULE` |
| `ASK_` | Token Autopsy Questions to the move: did trading fade or move, fewer traders or slower, the reserve and removals, the next check; answers (`ASK_ANS_`) and the most telling change (`ASK_BRIEF_`) | `ASK_PART_FEWER` |
| `PIN_` | Token Autopsy opened from a finding: the move it names, its snapshot and the moves recorded after it | `PIN_NEWER` |
| `DUR_` | Token Autopsy State Durability: the level, the last move's outcome and its move type's base rate | `DUR_SETTLED` |
| `STORY_` | Token Autopsy Lifecycle Story: how long the state has held since the last move and what the reserve did since | `STORY_SINCE` |
| `CONF_` | Move confirmation: moves read against each token's next snapshot | `CONF_SUMMARY` |
| `CTRL_` | Controls C1: deep markets scored against expectations written before scoring | `CTRL_SUMMARY` |
| `SCR_` | Token Screener header finding | `SCR_HEADLINE` |
| `FWD_` | Forward test: locked states graded after their horizon, the pre-registered verdict and the fade rule | `FWD_RESULT` |
| `FLOW_` | Market Pulse cohort flow: migration rate and Unknown reasons | `FLOW_UNKNOWN` |
| `BRIEF_` | Market Pulse daily brief: lifecycle moves in the 24h before the snapshot | `BRIEF_MOVES` |
| `LIQ_` | [Liquidity Flow](#liquidity-flow): a token's level, price and depth split, sides and large entries; the Liquidity map; liquidity between pools on Survival Study; the track record of earlier flows and markers | `LIQ_OUTFLOW`, `LIQ_MAP`, `LIQ_POOLS_SWITCH`, `LIQ_MARKER_HIGH` |
| `COV_` | Missing data | `COV_FIRST_WEEK` |
| `WALLET_` | Wallet Check summary, points and notes, and Liquidity risk to your holdings | `WALLET_HEADLINE_MOVED`, `WALLET_LIQ_OUT` |
| `WFLAG_` | Wallet Check: one reading behind a holding's wallet grade (state, move, flow, exit, durability, Golden) | `WFLAG_OUTFLOW` |
| `WGRADE_`, `WTREND_` | Wallet Check: a grade or trend group with its count and share of the checked value | `WGRADE_RISK`, `WTREND_SLOWING` |
| `LIMIT_`, `NOTE_`, `CARD_`, `ATTRIBUTION`, `SNAPSHOT` | Study limits, required notices, card lines, data credit and snapshot time | `NOTE_ZOMBIE` |
| `POST_` | X draft lines: the move or state, why (the rule recorded with the move), how the move held, what changed in the market, the position against the reserve, tokens to watch | `POST_WHY`, `POST_RULE`, `POST_RUN_HELD`, `POST_MARKET`, `POST_EXIT_PROBE` |
| `SHARE_` | Standalone evidence card headlines and notices for Market Pulse and Token Autopsy | `SHARE_HOT`, `SHARE_LEADERS`, `SHARE_WALLETS`, `SHARE_OUTCOME` |
| `PLAIN_`, `READ_` | States in plain words; the three steps of the lifecycle read | `PLAIN_ZOMBIE`, `READ_MKT_POSITION` |
| `ANSWER_`, `HOLD_`, `CHANGE_`, `OFTEN_`, `BASIS_`, `POSITION_`, `BACK_` | Token Autopsy answer cards: the headline, the Hold verdict, what would change it, the move type's base rate, the Basis verdict, the position line and the Liquidity verdict with the busiest wallets' sides | `HOLD_EDGE_RULE`, `BASIS_NARROW`, `BACK_OUTFLOW` |
| `DEPTH_`, `PEER_` | [Depth and category](#depth-and-category): the token's pools and positions against the main reserve, and its depth among tokens of its category | `DEPTH_POOLS`, `DEPTH_BANDS`, `PEER_RANK`, `PEER_BAND`, `COV_PEER_THIN` |
| `REG_` | [Four reads](#four-reads): holdings or tokens by verdict, and deep against thin pools a day later | `REG_WALLET`, `REG_DEPTH`, `COV_REG_NONE` |
| `WHO_`, `NEXT_` | Token Autopsy [decision strip](#decision-strip): who made the trade window's volume by wallet group, and what came of tokens in this state a day after their first reading in it | `WHO_LEAD`, `NEXT_QUIET`, `COV_NEXT_THIN` |
| `HOT_` | [Hot by liquidity](#hot-by-liquidity): heat signals on a backed pool and the state beside them | `HOT_SIGNALS`, `HOT_STATE_WARN` |

### Where each text appears

| Context | Screen element | API field |
| --- | --- | --- |
| `signal` | Autopsy Key Evidence | `signals[].evidence` |
| `state_reason` | Autopsy, transitions, Screener tooltip | `why`, transition `reason` |
| `transition` | Market Pulse transition details and Autopsy Evidence Log | `transitions[].detail`, `evidence[].detail` |
| `autopsy_event` | Token Autopsy first block, under the move: when it was recorded and by which methodology version (`EVENT_VERSION*`) | `event.text` |
| `autopsy_questions` | Token Autopsy What changed in the market: one answer and its sentences per question, the Most telling change line, and the share card's market column | `questions.rows`, `questions.lead` |
| `autopsy_revisit` | Token Autopsy first block, Next reading: the next stored observation on archived views, or the next snapshot time and nearest rule cutoff on live views (`REVISIT_*`) | `revisit.text` |
| `autopsy_evidence` | Token Autopsy Evidence Log liquidity rows. `Liquidity Add` and `Liquidity Remove` (`EVID_LIQ_*`) only for an event CoinGecko returned, with its Solscan transaction. Otherwise a change of at least `liquidityEvent` in the USD reserve between two snapshots is a `Reserve Change` (`EVID_RESERVE_*`) that says no removal is linked | `evidence[].detail`, `evidence[].kind` |
| `state_short` | Screener "Why" column | `reason` |
| `liquidity_flow`, `liquidity_tag` | Token Screener Liquidity flow column and side panel, Token Autopsy token strip and Liquidity Flow card, Wallet Check, Lifecycle Feed badges, Tokens to watch | `tokens[].liquidity.text`, `tokens[].liquidity.tag`, `liquidityFlow`, `holdings[].liquidity` |
| `liquidity_map` | Liquidity map on Market Pulse and Daily Research; the left rail's Liquidity group | `GET /api/liquidity` `text` |
| `liquidity_hot` | Hot by liquidity on Market Pulse: the headline and each tile | `GET /api/liquidity` `hot.text`, `hot.rows[].text` |
| `liquidity_pools` | Survival Study: Liquidity between pools (reserve by venue and launchpad, main-pool switches) | `GET /api/liquidity/pools` `text` |
| `liquidity_track` | Liquidity map, Did earlier flows hold?; Survival Study, Which signals came before a token faded? (`LIQ_TRACK_NONE` while the history is short) | `track.text`, `markers.text`, `notices` |
| `autopsy_why` | "Why is $TOKEN …?" | `narrative.why` |
| `exit_basis`, `exit_headline`, `exit_comparison`, `autopsy_exit` | Exit Capacity card above the shared scale, three-step read and Risk line. The reserve comparison explains how the reference and estimated holder grades differ or agree, with explicit fallback for missing inputs. | `exit.holderBasis`, `exit.headline`, `exit.text` |
| `feed_summary` | Lifecycle Feed screen, lines above the moves: how many moved in the window and how many held, went back, moved on or are pending (`FEED_SUMMARY`, `FEED_QUIET`); then what the newest snapshot recorded and read again (`FEED_SNAPSHOT`, `FEED_SNAPSHOT_ADDED`, `FEED_SNAPSHOT_QUIET`), counted in the selected scope. See [Lifecycle Feed](LIFECYCLE_FEED.md); and, for a returning reader, the Since your last read block (`FEED_READ`, `FEED_READ_OLDER`, `FEED_READ_QUIET`, `FEED_READ_CURRENT`) | `text`, `snapshot` |
| `research_now` | Daily Research, Now block above the published edition: the headline chosen by [the current read](DAILY_RESEARCH.md#the-current-read) (`NOW_OUTCOME` with `NOW_TOP_HELD`, `NOW_TOP_MOVE` with `COV_NOW_THIN`, or `NOW_QUIET`), the market line (`NOW_ZOMBIE`) and the snapshot line (`NOW_SNAPSHOT`, `NOW_SNAPSHOT_QUIET`) | `now.text.headline`, `now.text.market`, `now.text.change` |
| `autopsy_margins` | Token Autopsy State Durability card, Margins to the next state | `margins.text`, `margins.rows` |
| `autopsy_answer` | Token Autopsy answer cards at the top of the page: headline, Hold and Basis verdict lines, Changes if, How often, position | `answer.headline`, `answer.hold`, `answer.basis` |
| `autopsy_strip` | Token Autopsy decision strip at the top of the page: Who trades it (`WHO_LEAD`, `WHO_MIXED`, `WHO_ENTRIES`, `WHO_NONE`) Pool depth (`DEPTH_POOLS`, `DEPTH_POOL`, `DEPTH_BANDS`, `COV_DEPTH_NONE`), Category map (`PEER_RANK`, `PEER_BAND`, `PEER_BAND_ONE`, `COV_PEER_THIN`) and A day later (`NEXT_QUIET`, `NEXT_WOKE`, `NEXT_DEPTH`, `NEXT_SELF`, `COV_NEXT_PENDING`, `COV_NEXT_THIN`, `COV_NEXT_UNREAD`). The Liquidity and Does the state hold cards reuse `answer.liquidity` and `answer.hold` | `who.text`, `who.groups`, `outcome.text`, `outcome.to`, `outcome.depth`, `depth.text`, `category.text` |
| `regime` | [Four reads](#four-reads): Wallet Check (`REG_WALLET`), Market Pulse (`REG_SCOPE`), Survival Study (`REG_DEPTH`), and `COV_REG_UNREAD`, `COV_REG_NONE` | `regime.text` (wallet, pulse), `depthText` (survival) |
| `golden_hold` | Market Pulse Did the calls hold: Does Golden hold Alive; Token Autopsy Golden over time footnote | `goldenHold.text`, `goldenHold.groups` |
| `autopsy_pools` | Token Autopsy Pool Migration: verdict, shares per pool before and after the move, depth across pools, or `COV_POOLS_ARCHIVED` on a stored snapshot; the one-line brief (`POOLS_BRIEF_*`) in the first block's Which pool line | `poolActivity.text`, `poolActivity.pools`, `poolActivity.brief` |
| `autopsy_golden` | Token Autopsy Tokens to watch panel, Golden over time: the run of the Golden state and the latest change, with a strip per check | `goldenHistory.text`, `goldenHistory.points` |
| `golden_fail` | Clauses of the `STATE_ALIVE_GOLDEN_LOST` reason and of `GSTAGE_LOST`: each Golden condition that failed at this snapshot | `reason`, `golden.text` |
| `golden_stage` | Token Screener row chip and side panel, Token Autopsy Golden stage card: the stage and what the next snapshot checks | `tokens[].golden.text`, `golden.text` |
| `autopsy_traders` | Token Autopsy Whale & Top Trader Activity: the busiest wallets' share of window volume (`TRADERS_TOP`), how many bought more, sold more or about even (`TRADERS_SIDES`, `TRADERS_EVEN`), how many are among the ten largest holders (`TRADERS_HOLDERS*`), and the sample caveat (`TRADERS_SAMPLE`) or no trades (`TRADERS_NONE`) | `traders.text`, `traders.rows`, `traders.window` |
| `autopsy_structure` | Token Autopsy Trading Structure: pool measures Before / At move / Now (Now only without a recorded move) and the trade sample split at the move, with Solscan examples; the one-line brief (`STRUCT_BRIEF` for the sample read now, `STRUCT_BRIEF_SPLIT` around the move) in the first block's Who traded line; the coverage notes `COV_STRUCT_NO_MOVE` and `COV_STRUCT_THIN` (`STRUCT_BRIEF_THIN`); the first block's line when trading evidence is material to the move | `structure.material`, `structure.materialSource`, `structure.note`, `structure.text`, `structure.rows`, `structure.sample`, `structure.brief` |
| `autopsy_durability` | Token Autopsy State Durability card: the level with its run and its coverage gaps (`COV_DUR_GAPS`). The outcome box of the move verdict and Market Pulse's featured move: what the next snapshot showed with its time (`DUR_MOVE_*`), moves recorded after it (`DUR_LATER`) and how often that move type held across the stored history (`DUR_BASE`, `COV_DUR_BASE_THIN` below `confirmMin` read again). Token Screener rows show the same level as a chip (`durability`) | `durability.text`, `durability.outcome`, `durability.level` |
| `autopsy_story` | Token Autopsy Lifecycle Story, right column: snapshots and hours since the last move (or the whole history without a move) and the reserve change since. The block also draws the state per snapshot, reserve, 24h volume, 24h wallets, Zombie signals and the fixed position against the reserve on one time axis, and the server-formatted Before, At move and Now values (`story.compare`) | `story.text`, `story.points`, `story.compare` |
| `exit_trend` | Autopsy Exit Capacity, Exit over time: the holder estimate (or the $1K reference position without one) against the main pool reserve at the observation before the last move, or the first recorded one, and against the reserve now, with both levels | `exit.trend` |
| `autopsy_watch` | Lifecycle Story, Conditions for a different state: the distance to the rules that would change the state, not a forecast | `summary[2].text` |
| `autopsy_pin` | Token Autopsy pinned-finding bar above the sources bar, shown when the page is opened with `?snapshot=&move=`. See [Pinned findings](#pinned-findings) | `pin.text`, `pin.move`, `pin.newer`, `pin.current` |
| `autopsy_source` | Token Autopsy sources bar under the token strip: what is stored at the snapshot (`SRC_SNAPSHOT`), what was read from CoinGecko when the page opened (`SRC_LIVE`), the read kept with the move on a stored snapshot (`SRC_KEPT`) or that a stored snapshot has no such reads (`SRC_ARCHIVED`), and when the stored and trade-sample signal counts differ (`SRC_SCORE_DIFF`). See [Two sources on one page](#two-sources-on-one-page) | `sources.text`, `sources.readAt`, `sources.trades` |
| `pulse_headline`, `pulse_body`, `pulse_point`, `pulse_matters` | Market Pulse Daily Brief headline and body, Why It Matters. The headline counts tokens in view that moved between classified states in the brief window (`MKT_MOVES_*`), and falls back to the Zombie count (`MKT_PULSE_*`) when none moved. The body opens with how many states of the Track Record snapshot held (`MKT_PULSE_HELD`) | `narrative` |
| Stored transition reason | Market Pulse latest transition in the selected universe and brief window | `featuredTransition.reason` |
| `pulse_brief` | Market Pulse Daily Brief, sentence above the lifecycle-move tiles | `brief.text` |
| `pulse_track` | Market Pulse Track Record. Tokens in the view at the snapshot nearest to 24h earlier (at least `trackMinHours` old) are read again in this snapshot: Zombie outcomes, the count that kept their state and Zombie flags not read again. The text names the earlier snapshot and the real horizon. The transition matrix (`track.matrix`) counts each earlier classified state against the state now, with tokens not read again apart. States are compared as recorded, so a methodology change inside the horizon is not reapplied; `pnpm validate:persistence` reclassifies instead. | `track` |
| `pulse_confirm` | Market Pulse, Did yesterday’s calls hold?, Move Confirmation: moves in view since the brief start read again, how many held, went back or moved on, the least stable move with at least `confirmMin` read again, and moves without a later reading | `confirm` |
| `pulse_controls` | Market Pulse, Controls: the newest stored control result, misses named, and whether any control read Zombie or Dormant | `controls` |
| `screener_headline` | Token Screener header: tokens in the snapshot that moved in 24h and how many of those moves held at the next snapshot; the same move tally as bars | `context.headline`, `context.confirm` |
| `pulse_forward` | Market Pulse Track Record, Forward test panel, on the newest snapshot only. The newest graded lock in `validation/forward/`: each pre-registered hypothesis as `k of n` against locked Alive with its verdict, the $1K Exit level change, pools not re-read and the fade rule; or the lock waiting for its grade with the due time. No p-value is printed on screen; the [validation ledger](VALIDATION.md#forward-test) has it. | `forward` |
| `watch_coverage`, `watch_reason` | Market Pulse Tokens to watch, graded from the selected snapshot’s CoinGecko trending tokens on every tab. Each grade shows its count and highest trending-ranked example with the saved-input watch rule. Watch Grade Track Record reapplies the current watch rules to both snapshots, matches the earlier candidates by mint and counts those that kept or changed grades, fell outside the current watchlist, or were missing or Unknown. | `watch.coverage`, `watch.grades`, `watch.track` |
| `pulse_flow` | Survival Study Token Cohort Flow, and the first line on Market Pulse's Survival Study card: migration rate of the 7-day launchpad cohort and the rule codes behind its Unknown pools | `flowNote` |
| `transition` (pairs) | Market Pulse transition details and card metric pairs: reserve, 24h volume, trades, wallets and Zombie signals before and at the move, formatted by the slot formatter. Token Autopsy shows the same values with Now in the Lifecycle Story | `lastMove.changes`, `story.compare` |
| `pulse_survival` | Market Pulse Survival Study card, its first line (the per-age chart is on Survival Study). A bucket with fewer than `curveMin` tokens adds no clause. The D90+ line states that the group is sampled from megafilter pages of pools about 90 days old and from tokens first seen on trending lists, so its rate is not compared with D1. | `survivalNote` |
| `pulse_segment` | Market Pulse Lifecycle moves by sector and launchpad, the finding above the rows. One line per segment kind and metric: the segment whose tokens moved most often (Moved), whose moves held least often when read again (Held when read again) or that sent the largest share of its tokens into Zombie (Into Zombie). Each line gives the segment's two counts and the same counts across the view. Segments below `segments.minTokens` tokens, or below `segments.minRead` moves read again for Held, are not compared; with one comparable segment the line gives its counts and says there is nothing to compare, and Held needs two segments with enough re-read moves. | `segments.text.sector`, `segments.text.launchpad` |
| `report_*` | Daily Research | report fields |
| `watch_coverage` | Daily Research candidate coverage before the display limit | `watchCoverage.text` |
| `watch_reason`, `watch_check`, `watch_condition` | Daily Research Tokens to watch, "Why to watch" column: the grade reason, what keeps it short of Golden and the six checks | `watch[].lens.reason`, `watch[].lens.checks`; Screener `tokens[].lens`; Autopsy `watch`, `summary` |
| `watch_interest`, `watch_standout`, `watch_tag`, `watch_meaning` | Daily Research Tokens to watch, "What makes it interesting" column: the meaning of the strongest standouts, the standout count and the rank bars | `watch[].lens.interest`, `watch[].lens.standouts`; Screener `tokens[].lens`; Autopsy `watch`, `summary` |
| `report_update` | Daily Research "Since publication" panel; first line on the Market Pulse Daily Research card. Trending Zombie count then and now, tokens that reached or left Zombie, and watchlist states among tokens read again. Daily Research draws these as figures and linked token rows with avatars, tickers, names and available new states inside the edition evidence card. Token in focus selects the first candidate with two recorded classified states that differ, preferring entries into the Zombie view. It shows both states, the latest stored reason, and the reference position against the latest main pool reserve, with links to Autopsy. | `update.zombies`, `update.entered`, `update.left`, `update.watchStability`, `update.spotlight`, `update.text`, `research.updateLine` |
| `survival_*` | Survival Study insight, takeaways, week, limits. Each takeaway is `{ text, kind }`: a `COV_` code reads as a caveat, other codes as a finding (`lineKind` in render.ts) | `narrative`, `takeaways`, `week`, `limits` |
| `wallet_headline`, `wallet_body`, `wallet_point`, `wallet_note` | Wallet Check summary and How to read this | `narrative` |
| `wallet_flag` | Wallet Check: the reasons in each holding row, its preview panel and the risk board | `holdings[].flags[].text` |
| `wallet_liquidity` | Wallet Check: Liquidity risk to your holdings, its summary lines and each holding's position then and now | `liquidity.text`, `liquidity.rows[].text` |
| `wallet_grade` | Wallet Check: the risk board and the gaining and slowing groups | `grades[].text`, `trends[].text` |
| `wallet_reason`, `wallet_exit` | Wallet Check holdings, Why and Exit Capacity columns | `holdings[].reason`, `holdings[].exitText` |
| `card_dek`, `x_post`, `notice` | PNG cards and X drafts, including the evidence cards on Market Pulse, Lifecycle Feed, Token Screener and Token Autopsy | `headline`, `dek`, `post`, `png` on the share routes |
| `POST_TOKEN_MOVE`, `POST_LATER`, `CARD_DEK_LATER` | Token exports of a [pinned finding](#pinned-findings). The card and the draft read the pinned move, not a later one. When a later move left its state, the draft names the move with its time (`POST_TOKEN_MOVE`), the card shows its reason and no snapshot grade or signals. When moves were recorded after it, the draft and the line under the card headline name the last of them (`POST_LATER`, `CARD_DEK_LATER`); the share link uses that line as its description | `GET /api/tokens/{mint}/share?snapshot=&move=`, `/api/share/token/{mint}` |
| `CARD_HEAD_GOLDEN`, `CARD_HEAD_WATCH_GRADE`, `POST_TOKEN_WATCH_GRADE`, `POST_GOLDEN_CHECKS`, `POST_CLEAN_*`, `POST_REVIVAL_CHECKS`, `POST_WATCH_*` | Token exports show the snapshot’s Golden, Clean or Revival grade. The PNG uses the same `watch.checks` as Autopsy, labels passed checks and gaps, and keeps the holder comparison separate. The X draft carries the Golden checks, the Clean signal count and gaps, or the Revival volume comparison. If clean flow is the only Clean gap, the draft shows the flow edge. Compact wording reserves space for the holder estimate, time, attribution and evidence link. | `GET /api/tokens/{mint}/share` |
| `read_what`, `read_why`, `read_position`, `read_tag` | The read on Market Pulse, Token Autopsy, Daily Research and the Token Screener preview | `read`, `tokens[].read`, `/api/tokens/:mint/read` |
| `read_position` (`READ_PROBE_*`) | Token Screener shows the approximate USD limit of the reference position’s reserve band, or explains missing reserve data. Limits are the pool reserve multiplied by the existing Exit Capacity parameters. The result is an estimate by reserve. | `tokens[].probe.impact`, `tokens[].read.position` |
| `state_tag`, `state_plain` | State cards, Autopsy state badge, plain-words box of the read | `glossary`, `read.plain` |

### Share card and X draft

The [sharing catalog](SHARING.md#export-catalog) documents the reader's question, UI entry point and visual for each export.

Cards and posts follow the three product questions in order: how the token or cohort changed, which signals explain it, and what the pool says about a position.

A token share is built once by `tokenShareModel` in [card.ts](../server/media/card.ts) and then drawn, so the PNG, the X draft and the share dialog read one model. Its invariants are tested in [share.test.ts](../test/share.test.ts):

- **A move is told as recorded.** With a move in focus (the pinned move, else the last move into the current state), the headline, the X draft and the first card column print the reason stored with the move (`transitions.reason`) and the card prints the metric pairs stored with it. No figure of a later snapshot's metrics appears under the move's direction and time. Example (MET, Alive → Declining at 2026-12-14 01:49 UTC): the draft says −51%, as recorded, even when the 02:21 snapshot reads −56%.
- **The grade is a chip.** A Golden, Clean or Revival grade of the snapshot viewed never replaces the move as the headline or the first column.
- **How the move did.** The draft names how the move held when State Durability measures that same move: `POST_RUN_HELD` (later snapshots and hours), `POST_RUN_PENDING`, `POST_RUN_REVERTED`, `POST_RUN_ONWARD`. A later move is named with `POST_LATER` instead.
- **No empty position.** Without a holder estimate the card and the draft size the reference position (`POST_EXIT_PROBE`, "$1K reference" meter) and never print Exit Unknown. Exit Capacity is optional on a move draft and joins only when the move, its rule and its outcome fit.

- **Token card, move** (`tokenShare` in [card.ts](../server/media/card.ts)). Headline `CARD_HEAD_MOVE`: the move, its time and the main clause of the recorded reason. Under it `CARD_DEK_LATER` or the State Durability line. Columns: Why the rule fired (the whole recorded reason), What changed in the market (`questions.lead` and the other answers, only for the move the page explains), Recorded at the move (stored metric pairs), then the Exit Capacity meter if a column is free.
- **Token card, state.** `CARD_HEAD_ZOMBIE` (signal count and reserve), `CARD_HEAD_GOLDEN`, `CARD_HEAD_WATCH_GRADE` or `CARD_HEAD_STATE`; up to three fired signals or the rule reason or the Golden checks; the holder Exit Capacity meter, else the reference meter.
- **Token post, move.** `POST_TOKEN_MOVE` (without the time when the move is the snapshot's own, `POST_TOKEN_MOVE_TIME` with the time only when the date is the snapshot's) or `POST_TOKEN_MOVE_ZOMBIE`; `POST_LATER`; `POST_RULE` with the recorded reason, shortened to its first sentence or main clause (`POST_RULE_SHORT`) only when the post would not fit; `POST_RUN_*`; optional `POST_MARKET`; optional `POST_EXIT*` or `POST_EXIT_PROBE`; the Zombie notice; `SNAPSHOT`.
- **Token post, state.** `POST_TOKEN_ZOMBIE` (state, signal count and the state before the move) or `POST_TOKEN_STATE`; `POST_WHY` (required outside Zombie: the rule reason; optional for Zombie: the strongest fired signal); `POST_EXIT` with "estimate by reserve", `POST_EXIT_SHORT` when the full line would leave no room for the page link, or `POST_EXIT_PROBE` without a holder estimate; the Zombie notice; `SNAPSHOT`. The PNG carries the full position figures.
- **Survival card and post.** `CARD_HEAD_COHORT`, a stacked bar of the three shares, the takeaways with caveats drawn quieter, and the alive rate by launchpad with its classified n. The post is `POST_COHORT`, optional `POST_TAKEAWAY` (first finding), `NOTE_COHORT`, optional filters and `SNAPSHOT`.
- **Daily Research card and post.** The stored title and dek, three KPIs with their change, evidence lines and tokens to watch. The post (`researchPost`, served as `share` on `/api/research/:id`) is `POST_RESEARCH`, optional `POST_WATCH` and one evidence line, the Zombie notice and `SNAPSHOT`.

The focused cards reuse the following screen reads. A topic with missing evidence returns 404 from its share route.

| Card | Reading used in PNG and X |
| --- | --- |
| Screener depth rank and DEX map | The rank uses the full set of observed sector or launchpad peers with positive reserve, while the plot uses `depthMap.peerTokens` and keeps the selected token. The DEX map uses the same filtered mints and venue aggregation as the screen. Reserve sums use all plotted rows, while net change uses only paired reserve readings. |
| Screener snapshot finding | The stored reason and main-pool metrics of the selected Screener row. The X draft uses the full reason or its first metric clause when space is limited. |
| Lifecycle Feed move metrics and trading | Move metrics use the changed pairs stored with the pinned event. Trading uses the comparable split in Trading Structure, with the printed interval of each sample, or a single Wallet Map read. When wallet-level evidence is unavailable, it uses before/at Trading Structure aggregates and discloses the gap. |
| Hot by liquidity | The first ranked pool, its fired heat count and lifecycle state, and qualified pools out of the backed sample. The PNG adds volume, wallets, reserve and the leading rows. |
| Liquidity leaders | The largest positive and negative changes in main-pool USD reserve among classified tokens read twice, with the actual interval. These USD ranks can include Steady pools. The PNG charts earlier and current reserve for each leader and shows the count by flow class. |
| Reserve change by DEX | Paired reserve change in USD, drawn on the same signed axis for every displayed venue. The view and card show the positive and negative leaders followed by the remaining largest absolute changes. Each venue shows the paired pool count. |
| Liquidity Flow track record | Historical read-again count after Inflow, Steady and Outflow. Faded means Declining, Zombie or Dormant. The draft leads with Outflow when its outcome is available. |
| Move Confirmation | Held, moved-on and reverted counts at the next observation. The export preserves the Market Pulse scope and start time passed by the confirmation block. Pending outcomes stay outside the read-again denominator. |
| Wallet map | Trade-window volume by wallet group and the busiest wallets plotted by net side and log-scaled volume. The PNG names the trade interval and the sample; the draft names the group with the largest observed share and the trade count. |
| Liquidity Flow | The same main pool's reserve before and at the selected observation with signed change and elapsed hours. The PNG includes the price/depth reading when available. |
| 24h outcomes and State Durability | The first-reading cohort's historical outcome counts, or this token's own recent state sequence and durability evidence. |
| Pool depth and Golden checks | The reference position's share of the main reserve and Exit Capacity, or the count of large entries still held and the observed Golden checks. Pool depth identifies whether the reserve came from the snapshot or a supplemental pool read. |

Cards highlight marked values and carry CoinGecko attribution and snapshot time. Posts use plain text. `fitPost` in [share.ts](../shared/share.ts) reserves space for the CoinGecko footer and an evidence link. The share dialog adds the footer and attaches a public link when available.

### Wording rules

1. **One registry.** Analytical wording lives only in [templates.ts](../server/copy/templates.ts). Each code and context pair appears once, with one or more weighted variants.
2. **Typed slots.** Values enter text through `slot.usd`, `pct`, `pp`, `points`, `change`, `count`, `x`, `num`, `text`, `ticker` or `time`, and one formatter prints them. Parameters such as `{{zombie_score}}` are slots as well.
3. **Fullest variant first.** Among variants whose slots are all filled, the one using the most slots wins. A weighted FNV-1a hash of code, context and seed breaks ties. No qualifying variant means no clause.
4. **Checked before use.** A clause with an empty value, a number that is not a slot value or a forbidden word is dropped and logged. Literal digits are allowed only in windows (`24h`), survival days (`D30`) and top-N groups (`Top-5`).
5. **Required notices.** Zombie reasons give the fired signal count and supporting evidence. Exit text says "estimate by reserve". Cohort text names its classified sample. Posts carry the snapshot time and end with the CoinGecko footer.
6. **Never written.** Probabilities, forecasts, trading advice, and words of intent such as scam, rug, wash trading or manipulated. The pattern is `forbidden` in [render.ts](../server/copy/render.ts).
7. **No language model.** Plain TypeScript interpolation.
8. **The server names the kind of a line.** A screen draws a generated line as a finding, a change, a risk or a caveat. Where the kind depends on the rule, the API sends it with the text; React does not infer it from the wording.
9. **Snapshot values are marked.** `say()` wraps every slot value taken from a snapshot in two invisible marks (`shared/marks.ts`). Methodology parameters (`parameterSlots` in render.ts, checked against `constants` by `pnpm test`) stay plain. Screens underline marked values; a value that differs from the previous read on the same screen (another snapshot, edition or a live refresh) gets an amber marker with the earlier value in its tooltip. PNG cards, X drafts, `check()` and frozen-case replays use the plain text. A text slot of more than four words is a passage, such as a stored reason, and is not marked as one value. Text stored before marks existed shows without them.
10. **Interface copy stays in React.** Titles, chart descriptions, metric definitions, empty, loading and error states are not findings.

Illustrative output, synthetic values:

```text
STATE_ZOMBIE, score 3
→ 3 of 5 signals fired: 24h volume is 14.2× the pool reserve; 63% of wallets both bought
  and sold in 24h; ….
```

## Lifecycle moves by segment

Market Pulse compares sectors and launchpads by what moved, not by the snapshot's state mix, which stays in Lifecycle mix. The window is the brief's: since the last visit when it falls inside `briefVisit`, else the 24 hours before the snapshot. For each segment of the view the server counts:

- **Moved:** tokens with a move between classified states in the window (the latest move per token), of the segment's tokens, split by the state reached.
- **Held when read again:** every move of the segment in the window at its first later snapshot, held of those read again, with how many went back.

The finding above the rows names one segment per metric with both counts and the same counts across the view (`viewTotals`: every token of the view, Unclassified included, although an Unclassified segment is never compared), so a segment's share reads against the whole view and a large segment does not read as unstable by size alone. Segments below `segments.minTokens` tokens, or below `segments.minRead` re-read moves for Held, are shown dimmed and not compared. Each row opens Token Screener at the same snapshot with the segment and the window's moves (`movedSince`). Code [server/views/segments.ts](../server/views/segments.ts).

Launchpad is read from the mint suffix or the bonding-curve DEX. Token Screener shows it on the first line with its mark and the DEX of the observed pool on the second (`pool · DEX`), so a launch venue is not read as the pool's DEX. The marks are generic glyphs, not brand logos, and stay neutral so colour keeps meaning a lifecycle state.

## Pinned findings

A finding names a move read at one snapshot. Every link from a finding to Token Autopsy carries both: `?snapshot=<id>&move=<time>` ([path.tsx](../web/src/components/path.tsx) `findingPath`). Links that carry them: Daily Research's current read and its evidence path, the Lifecycle Feed, Market Pulse's featured move and transitions table, the Key insights rail's Featured move, the header's move list, and Token Screener rows with a recorded move (side panel, grid card and its share dialog). The share dialog keeps both, so the PNG card, the X draft and the unfurling link read the same snapshot as the page.

The server ([autopsy.ts](../server/views/autopsy.ts) `pinOf`) opens the pinned snapshot and says one of four things:

| Case | Code |
| --- | --- |
| The pinned snapshot is the newest and nothing was recorded after the move | `PIN_LATEST` |
| A newer snapshot exists and recorded no move after it | `PIN_HELD` |
| Moves were recorded after the named one, in the same snapshot window or later; the last one is named | `PIN_NEWER` |
| The named move is not in the token's stored history up to that snapshot | `PIN_MOVE_MISSING` |

One move is the page's focus: the pinned move, else the last move ([autopsy.ts](../server/views/autopsy.ts) `focus`). Before / At move, Trading Structure, Exit over time, Pool Migration, the read, the move in State Durability and the Evidence Log all compare around it, so a newer move never replaces the one the finding named. The run since the last move and the current state stay their own lines. The share card, the X draft and the unfurling link carry the move as well (`move` in the card cache key).

A pinned snapshot other than the newest is a stored snapshot, so it follows [Two sources on one page](#two-sources-on-one-page): nothing is read from CoinGecko on open. The page offers the latest observation one click away. A link without a snapshot, such as a token search, opens the latest observation.

## The event record

The object of a finding is one event: a token's move between two states at one snapshot. Its key is `mint|move time`; the move's time is the snapshot that recorded it ([autopsy.ts](../server/views/autopsy.ts) `eventRecord`, API `event`).

| Part | Where it comes from | Changes with a later view |
| --- | --- | --- |
| From, to, time, reason | `transitions`, written once by the snapshot | No |
| Before / At move metrics | The stored observations before and at the move (`story.compare`) | No |
| Methodology version | The `methodology` field the snapshot stored (`snapshots.payload`); snapshots taken before it was recorded read `EVENT_VERSION_UNKNOWN`, and an older version reads `EVENT_VERSION_OLD` with the version now | No |
| Trades and hourly pool volume | `event_evidence`: the first read after the move, kept once per event (below) | No, once kept |
| What came after | Later snapshots up to the view's `as of`: next reading, later moves, base rate ([State Durability](#state-durability)) | Yes |

A view with a later `as of` sees more of what came after; the event stays the same.

**Evidence kept with the event.** Snapshots are the base for every move. Trades and hourly pool volume cost more requests, so they are kept only for events a reader opens: when Token Autopsy reads them at the newest snapshot for a move in focus, the trade sample reaches back before the move, and the move is at most `pools.windowMaxHours` old, the server stores that read once (`event_evidence`, unique by mint and move time). It is never replaced: a later read is a separate observation with its own time. A stored snapshot then shows the kept read, tagged with its time, instead of empty blocks. The trade sample is CoinGecko's last 300 trades, so the interval it covers is shown with it.

**Next reading.** On a live view the first block shows when the next market snapshot is due (`REVISIT_PENDING` for a move awaiting its first read, else `REVISIT_NEXT`; `SNAPSHOT_INTERVAL_MINUTES` after the newest market snapshot), or says the time is unavailable (`REVISIT_UNSCHEDULED`). Where the inputs allow, it shows the nearest rule cutoff (`REVISIT_RULE`, from [Margins to the next state](#margins-to-the-next-state)). An archived view names the first stored observation of the token after the viewed snapshot (`REVISIT_ARCHIVED`), or says none is stored yet (`REVISIT_ARCHIVED_GAP`).

## Two sources on one page

Token Autopsy shows two sources, and every block is tagged with its source ([autopsy.ts](../server/views/autopsy.ts), API `sources`):

| Source | Tag | What comes from it | Decides the state |
| --- | --- | --- | --- |
| Stored at the snapshot | **At snapshot HH:MM UTC** | State, reason, rule code, Zombie signals and score (`token.signals`, `snapshotScore`), pool metrics and their table, history, moves, State Durability, Lifecycle Story, watch grade | Yes |
| Kept with the move: the first read after it, on a stored snapshot | **Kept with move, read HH:MM UTC** | The same trade sample and hourly pool volume, as first read after the move (see [The event record](#the-event-record)); holders and candles are not kept | No |
| Read from CoinGecko when the page opened | **Read on open HH:MM UTC** | The trade sample (with its size and real interval), signals recounted on it (`sample`), Who made the volume, Wallet Concentration, Repeating Trade Pattern, the Evidence Log's large trades, hourly pool volume (Pool Migration, with the window and the last finished hour read), holders (Exit Capacity's holder estimate), 7-day candles | No |

`token.signals` are the stored signals that made the state, so the first block, Key Evidence, Measures behind the state and the PNG card and X draft all read the same count. The recount on the trade sample travels apart as `sample` and is shown next to the stored count. When the two differ, `SRC_SCORE_DIFF` says so and names the stored count as the one the state rests on until the next snapshot. Concentration is measured only on a trade sample, so it appears on the Who made the volume panel with the read-on-open tag.

A stored snapshot other than the newest (`?snapshot=`) reads nothing from CoinGecko. When evidence was kept with the move in focus, the page shows it with its read time and `SRC_KEPT` says it is that read, not today's. Otherwise `SRC_ARCHIVED` says so, Pool Migration reads `COV_POOLS_ARCHIVED` instead of comparing pools, and the read-on-open blocks stay empty. Without a recorded move into the current state, Trading Structure's note (`COV_STRUCT_NO_MOVE`) says the measures show the snapshot alone; the Lifecycle Story labels its run Since the first observation.

## The lifecycle story

Token Autopsy opens with the token over time ([story.ts](../server/views/story.ts), API `story`). Every stored observation of the token up to the viewed snapshot is one point; recorded moves are drawn where they happened. The move in focus, a [pinned](#pinned-findings) move or else the last move, is shown with the metrics of the observation before it, at it and now. One position, the holder estimate or else the `positionProbeUsd` reference, is held fixed across all points and drawn against the reserve inside the `exit.high` and `exit.medium` bands, so its change comes from the reserve alone. The text counts snapshots and hours since the last move and the reserve change since. Tokens read only live have one point and no story yet.

**The move first.** Token Autopsy opens with the move, the rule that recorded it and what the next snapshot showed, before any other evidence. The row of the comparison that carries the rule recorded at the move (its state code: reserve for `STATE_DECLINING_RESERVE`, the 6h ÷ 24h volume rate for the volume rules, Alive and Reviving, Zombie signals for `STATE_ZOMBIE`, trades for Dormant and few trades) is marked and listed first; the other metrics open on request. For the reserve rule the base is shown too: the highest stored reserve of the `reserveWindowHours` before the move, and the change from it at the move. The block's headline is the story's first line (`STORY_SINCE`, or `STORY_NO_MOVE` without a recorded move): how long the state has held, in later snapshots and hours. The outcome card names the next snapshot's read (Move confirmation) and links to State Durability, whose level, Settled rule and base rate appear only in that card. Without a recorded move there is no outcome card and the block reads state → signals that fired → how long it has held; the evidence section is titled Evidence for this state and Trading Structure shows only Now. Who traded and Which pool each show one brief line without windows, dates or pool addresses (`structure.brief`: `STRUCT_BRIEF`, `STRUCT_BRIEF_SPLIT`; `poolActivity.brief`: `POOLS_BRIEF_*`, or the coverage line when the pools cannot be compared); the full sentences stay in their cards. Pool Migration opens as a card only when a pool share shifted or every pool faded, and is one status line otherwise.

## Move confirmation

A recorded move between two classified states is read against the token's next stored observation ([confirm.ts](../server/lifecycle/confirm.ts)): **held** when it keeps the new state, **went back** when it returns to the state the move left, **moved on** when it reaches a third state, **pending** when there is no later observation or it is Unknown. States are taken as recorded, so a methodology change inside the window is not reapplied. Market Pulse counts moves of tokens in view since the brief start; Token Screener counts moves of tokens in the snapshot over 24h. Both texts name the population (`CONF_SUMMARY`, `CONF_WEAKEST`: CoinGecko trending, all observed or Snapshot Watchlist tokens), since the same move type counted over another sample gives another rate, and each row shows how many later snapshots kept the current state (`held`). A held move says the move was not snapshot noise; it does not say the state was right. `pnpm validate:moves` prints the table over the whole stored history.

## Lifecycle Feed

The Lifecycle Feed screen (`/feed`) lists the newest moves between classified states ([feed.ts](../server/views/feed.ts), API `GET /api/feed`): up to `feed.limit` moves in the `feed.hours` before the snapshot, newest first, read from at most `feed.scan` recorded moves, each with the reason stored at the move, its before and after metrics, the state now and its outcome at the next snapshot by the [Move confirmation](#move-confirmation) rule, with the time of that read. `scope=trending` keeps tokens on the CoinGecko trending list of the latest snapshot; `scope=all` keeps every observed token. The reader's Watchlist filter sends the watched mints with the request (`mints`) and is not stored. Every count in the summary is taken over all moves in the scope, not only the listed ones. A second line says what the newest snapshot changed: moves it recorded and earlier moves it read again for the first time, or that it changed nothing. Daily Research reads the same move events, so its counts open to the same tokens. Events, order and the snapshot line: [Lifecycle Feed](LIFECYCLE_FEED.md). For a returning reader the feed opens with what is new since the last read: moves recorded after it and earlier moves first read again after it (`FEED_READ`, `FEED_READ_OLDER`, `FEED_READ_QUIET`, `FEED_READ_CURRENT`). The last read is kept in the browser. See [Since your last read](LIFECYCLE_FEED.md#since-your-last-read).

## The current read

Daily Research opens with a read of the newest snapshot ([now.ts](../server/views/now.ts), `now` in `GET /api/research`), rendered on request and never stored. Its headline follows a fixed order: the outcome of the window's moves when at least `confirmMin` were read again; else the most common move type with the coverage line; else that nothing moved. The published edition under it stays as published. Rules, windows and publication: [Daily Research](DAILY_RESEARCH.md).

## Questions to the move

The classifier says which rule recorded a move. A reader then asks what changed in the token's market, and whether it was observed well enough to say. The state reads the main pool, while a reader takes the finding as a claim about the whole token, so Token Autopsy answers four questions from evidence other than the rule ([questions.ts](../server/lifecycle/questions.ts), API `questions`). The answers explain a move; the classifier does not read them.

| Question | How it is answered | Answer codes | What is not claimed |
| --- | --- | --- | --- |
| Did trading fade, or move to another pool? | The [Pool Migration](#pool-migration) verdict, restated: main pool volume change, volume change across the compared pools and the main pool's share, over equal finished hourly windows on each side of the move. The compared pools are listed (`ASK_ACT_POOLS`) | `ASK_ACT_OUT` (`_FELL` when the total also fell by `pools.fadeMin`), `ASK_ACT_IN`, `ASK_ACT_FADED`, `ASK_ACT_HELD`, `ASK_ACT_SINGLE` | No reason for a shift. A fade is named for the compared pools only |
| Fewer traders, or the same traders trading less? | CoinGecko unique traders and trades of the main pool in two stored windows of `questions.windowHours` that do not overlap: the window to the newest reading, all after the move, against the window to the move when the move is at least that old; else the window to the move against the one before it. The earlier window never ends after the move. A reading may sit `questions.toleranceMinutes` off. A change of `structure.changeMin` in traders or in trades per trader is named; when one crosses it and the other does not, the text says which moved more, never that the other held still | `ASK_PART_FEWER`, `ASK_PART_QUIETER`, `ASK_PART_BOTH`, `ASK_PART_MORE`, `ASK_PART_BUSIER`, `ASK_PART_STEADY`; `COV_ASK_PART_MISSING` | When the trade sample holds fewer than `structure.compareMinTrades` trades on one side of the move, the wallets inside it are not compared and the side sizes are printed (`COV_ASK_PART_SAMPLE`) |
| Did the reserve change, and was liquidity removed? | The main pool reserve at the reading before the move against the newest reading, and against its highest reading in the `reserveWindowHours` before the move, the base of the reserve rule (`ASK_RES_HIGH`); a change of `structure.changeMin` is named. A fall from the high that came before the reading preceding the move is not answered as held. CoinGecko liquidity events of the pool from the start of the fall | `ASK_RES_REMOVED`, `ASK_RES_FELL`, `ASK_RES_FELL_EARLIER`, `ASK_RES_FELL_UNREAD`, `ASK_RES_ROSE`, `ASK_RES_HELD`; `COV_ASK_RES_POOL`, `COV_ASK_RES_MISSING` | A withdrawal is named only when CoinGecko returned a removal event, linked on Solscan. Without one, or when the events were not read (keyless mode, a stored snapshot, or the latest events do not reach back to the reading before the move), a fall is a fall of the USD reserve, which a lower price also causes |
| What to check on the next visit? | The outcome at the next snapshot from [State Durability](#state-durability), then the next reading and the rule metric nearest to changing the state from [Margins to the next state](#margins-to-the-next-state) | `ASK_NEXT_PENDING` (`ASK_NEXT_LATER` on a stored snapshot whose next observation is later), `ASK_NEXT_HELD`, `ASK_NEXT_REVERTED`, `ASK_NEXT_ONWARD` | A margin is a distance, not a forecast |

Each answer carries its source tag: pool volume is a CoinGecko read (on open, or kept with the move), trader counts and the reserve are stored with the snapshots. **Most telling change** (`questions.lead`, `ASK_BRIEF_*`) is the first that applies of: a liquidity removal, a shift between pools or a fade across them, a change in who traded, a fall of the reserve. The share card's market column and the X draft's Market line (`POST_MARKET`) print the same line for the move the page explains, never for a pinned move that a later one left behind.

## Margins to the next state

A state is a reading on one side of a cutoff. Token Autopsy shows how far the reading sits from each rule that would move it at the next snapshot ([margins.ts](../server/lifecycle/margins.ts), API `margins`), with the same parameters as the classifier. Room is the distance from the cutoff as a share of the cutoff; negative room is past it.

| State | Rules measured | Nearest |
| --- | --- | --- |
| Alive | 6h ÷ 24h volume rate against `declineRate`; reserve against its `reserveWindowHours` high against `reserveDrop`; Zombie signals against `zombieScore`; trades against `minTrades24h`; reserve against `minLifecycleReserve` | Least room (`MARGIN_NEAREST`) |
| Reviving | 6h ÷ earlier 18h rate against `revivalRate`; wallets of the last 6h ÷ 24h against `revivalWallets`; Zombie signals; trades | Thinner of the two entry conditions (`MARGIN_REVIVING`) |
| Declining | 6h ÷ 24h rate against `declineHoldRate`, the rate needed to leave; reserve drop; Zombie signals; trades | The reserve drop while the reserve is still `reserveDrop` below its high (`MARGIN_RECOVER_RESERVE`), else the recovery rate (`MARGIN_RECOVER`; `MARGIN_RECOVER_MET` when the rate already clears it and no stored reserve high explains the state) |

In any measured state, a token one signal short of `zombieScore` gets its own line (`MARGIN_ZOMBIE_ONE`). Other states have no single cutoff to measure (`COV_MARGIN_STATE`). Reviving needs a weak previous state, so it reads Alive or Declining at the next snapshot unless the token weakens again: its margins describe how clear the entry was. The reserve drop is read against the classifier's base (`reserveBaseOf`): the highest stored reserve of the window, or the previous reading when higher, even one older than the window. A rule at or past its cutoff is marked `past` and is never written as room away from it: an Alive token past the volume-decay cutoff holds because the rule needs the previous reading to meet it too and a pool at least `declineAgeHours` old (`MARGIN_DECAY_UNCONFIRMED`); any other rule past its cutoff gets `COV_MARGIN_PAST` and no room. A small margin is not a forecast; the volume decay rule also needs a confirming reading, which this view does not model.

## Golden setup and confirmation

Golden asks one question: did a clean, broad entry by large wallets into a deep pool survive the next snapshot? It takes two snapshots ([flow.ts](../server/lifecycle/flow.ts), reads in [golden-read.ts](../server/golden-read.ts)). Both reads need an Analyst key; in keyless mode no token can be Golden.

**Candidates.** Only a token that would read Alive, with score ≤ `golden.maxSignals`, reserve ≥ `golden.minReserve` and at least `minTrades24h` trades, is read. Up to `golden.candidates` of them per snapshot, largest 24h volume first, are read at most every `golden.setupEveryMinutes`: the main pool's last `golden.flowHours` of trades from CoinGecko `trades/range` (at most `golden.pages` pages of 100) and the holder count from `holders_chart`. Between reads the previous setup evidence is shown but cannot make a new setup.

**Groups.** Wallets are grouped by what they did in the window, never by a role. A wallet that both bought and sold is **two-way**: it is counted and left out of the flow sums. A wallet that bought at least `golden.entryShare` of the reserve is a **large entry**. CoinGecko `top_traders` answered 404 for this key on 2026-12-14, so the groups come from the trades read.

| Check | Met when | Missing input |
| --- | --- | --- |
| No Zombie signal | score ≤ `golden.maxSignals` | Signals without a value do not fire |
| Reserve | Main pool reserve ≥ `golden.minReserve`, so a `positionProbeUsd` position is about 3% of it | No reserve: not met |
| Clean flow | In both the last hour and the last `golden.flowHours`, USD bought by one-way buyers ≥ (1 + `golden.flowEdge`) × USD sold by one-way sellers | No read, a read stopped at the page limit, or no one-way volume: not read |
| Two-way share | Two-way wallets < `golden.maxTwoWay` of the window's wallets | Same |
| Large entries | At least `golden.minEntries` large entries keep `golden.holdConviction` of their buys: sold at most 15% of what they bought | Same |
| Holder growth | Holder count up at least `golden.holderGrowth` against the newest reading at least `golden.holderHours` old | No holder series: not read |

**Setup** (`STATE_ALIVE_GOLDEN_SETUP`, state Alive): all six checks pass on a fresh setup read of this snapshot. A check that was not read never passes.

**Confirmation** (`STATE_GOLDEN`): at the next snapshot the trades since the setup read are read again for the same large entries. The token reads Golden when the read is whole, at least `golden.minEntries` entries still keep `golden.holdConviction` of their buys across both reads, the reserve fell no more than `golden.reserveDrop` since the previous reading, and the score and reserve checks still pass. The same test repeats at each later snapshot, so Golden lasts while the entries hold. Otherwise the token reads Alive with `STATE_ALIVE_GOLDEN_LOST` and the failed conditions (`GFAIL_SIGNALS`, `GFAIL_EXIT`, `GFAIL_READ`, `GFAIL_ENTRIES`, `GFAIL_RESERVE`).

**Stage.** Token Screener rows (`tokens[].golden`) and Token Autopsy (`golden`) show the stage: Golden, Setup, Lost or a candidate with `k of 6` checks (`GSTAGE_CONFIRMED`, `GSTAGE_SETUP`, `GSTAGE_LOST`, `GSTAGE_CANDIDATE`), with the large entries and whether each held.

Blind spots. A wallet address is a route, not a person: one trader can split an entry across wallets, and an aggregator can make many traders look like one two-way wallet. A busy pool hits the page limit, and an incomplete read is not read rather than failed. The holder count is CoinGecko's and updates about every 15 minutes. The cutoffs are judgment values, not calibrated; whether Golden holds Alive more often is the question of the next section and of the forward test.

## Does Golden hold Alive

Golden is meant to mark the strongest Alive tokens. Market Pulse tests whether they keep Alive longer ([retention.ts](../server/lifecycle/retention.ts), API `goldenHold` in `/api/pulse`). One reading per token, so a token read many times does not weigh more: its first Golden reading in Alive, else its first Alive reading, that has a later reading `goldenHold.hours` on within `goldenHold.toleranceHours`. The tokens split into Golden and other Alive, and into the same pair at Exit High only, since reserve depth is one of the Golden checks. Each group gives `k of n` still Alive at the later reading. With at least `goldenHold.minGroup` tokens in each group, a one-sided Fisher exact test asks whether Golden held more often, on the Exit High pair when it is large enough, else on all Alive (`GHOLD_SUPPORTED`, `GHOLD_NOT_SUPPORTED`). Below that, the counts are shown and no difference is claimed (`COV_GHOLD_THIN`).

The server applies this pick in SQL (`goldenPicks` in [store.ts](../server/store.ts)), so only the picked readings leave the database; `holdPicks` applies the same rule in TypeScript, and `test/golden-sql.test.ts` checks that both pick the same readings, edge values included.

This is exploratory: the current rules are re-applied to stored history, and the test was set after the data existed. Taking a token's first Golden reading may favour tokens that later stayed strong; the forward test is where a registered comparison belongs.

## Pool Migration

A token can trade in several pools. When the main pool goes quiet, trading may have stopped or moved to another pool of the same token, and the two call for different readings of the state. Token Autopsy answers it ([pools.ts](../server/lifecycle/pools.ts), API `poolActivity`).

1. **Pools.** The main pool and the largest other pools that traded in 24h, up to `pools.compare`, from CoinGecko `tokens/{mint}/pools`.
2. **Volume.** Hourly volume of each pool from CoinGecko `pools/{pool}/ohlcv/hour` (48 candles). An hour with no candle counts as no volume.
3. **Windows.** The split is the hour of the last move into the current state; without one it is `pools.windowMaxHours` ago. The window after starts at the next full hour, so the hour that holds the move is left out, and it ends at the last finished hour. The window before has the same length, at most `pools.windowMaxHours`. Under `pools.windowMinHours` the pools are not compared (`COV_POOLS_TOO_SOON`).
4. **Reading.** Each pool's share of the token's volume in both windows, and the volume change of the main pool next to that of all compared pools. States read the main pool, so a shift into or out of it moves the state more than the token's trading moved. Checked in order:

| Verdict | Condition | Text |
| --- | --- | --- |
| One pool | Only one listed pool | `POOLS_SINGLE` |
| Moved out | The main pool's share fell by at least `pools.shiftMin` | `POOLS_MOVED_OUT` |
| Moved in | The main pool's share rose by at least `pools.shiftMin` | `POOLS_MOVED_IN` |
| Faded | Total volume across the pools fell by at least `pools.fadeMin` | `POOLS_FADED` |
| Held | Neither | `POOLS_HELD` |
| No data | No hourly volume in either window | `COV_POOLS_NONE` |

5. **Depth.** The same `positionProbeUsd` position against the main pool's reserve and against the sum of the compared pools' reserves (`POOLS_DEPTH`, estimate by reserve), named when the other pools add at least a quarter to the main reserve (`pools.depthMin`). Exit Capacity stays on the main pool; this is supporting context, since a holder may route a sale through more than one pool.

The verdict names volume shares, not a reason: a shift can follow a new pool, an incentive or one large trader. The classifier does not read it.

## Golden over time

Golden is six checks at a setup, confirmed at the next snapshot. Token Autopsy shows them over time ([golden.ts](../server/lifecycle/golden.ts), API `goldenHistory`): the checks are re-applied to every stored observation of the token with the evidence stored with it, so each check, and the stored Golden state, has a status now (pass, fail, or missing when its input is absent), the time its current run began, the run's length in snapshots and hours, and `k of n` snapshots that passed among those with the input. The last `watch.historyPoints` observations are drawn as a strip per check. The text names the run of the Golden state (`GOLD_RUN`, `GOLD_ALWAYS`, `GOLD_LOST`, `GOLD_NEVER`) and the most recent check to change (`GOLD_CHECK_GAINED`, `GOLD_CHECK_LOST`). A missing input is never counted as a failure. Whether a Golden run predicts that Alive holds is not yet tested; until it is, the history describes, it does not forecast.

## Trading structure

Token Autopsy explains a move with **who traded, before and after it** ([structure.ts](../server/lifecycle/structure.ts), API `structure`). It describes observed trading and never names a participant's role or intent. Two layers:

**1. Pool structure, Before / At move / Now.** Eight measures read from the stored CoinGecko metrics of the observation before the last move, the one at it and the newest one, so they exist for every recorded move. Snapshots minutes apart share almost all of a 24h window, so the 1h measures carry most of the change between them:

| Measure | Value | Reads as |
| --- | --- | --- |
| Volume ÷ reserve, 1h | `volume_usd.h1` ÷ `reserve_in_usd` | How hard the reserve is worked now |
| Trades per wallet, 1h | `transactions.h1` ÷ unique wallets 1h | Repeat trading in the last hour |
| Wallets of the last 1h ÷ 24h | unique wallets 1h ÷ 24h | Participation in the last hour |
| Volume ÷ reserve, 24h | `volume_usd.h24` ÷ `reserve_in_usd` | How hard the reserve is worked |
| Trades per wallet, 24h | `transactions.h24` ÷ unique wallets 24h | Repeat trading by the same wallets |
| Average trade, 24h | `volume_usd.h24` ÷ `transactions.h24` | Trade size |
| Buyers per seller, 24h | buyers 24h ÷ sellers 24h | Side balance of participants |
| Wallets of the last 6h ÷ 24h | unique wallets 6h ÷ 24h | Recent participation |

A measure **changed** at the move (or since it) when it moved by at least `structure.changeMin` of its earlier value and the printed values differ. The text names the two largest changes at the move and the largest since (`STRUCT_AT_MOVE`, `STRUCT_SINCE`), or says that none changed (`STRUCT_STEADY`): the state then moved on volume or reserve, not on who traded.

**2. Trade window split at the move.** <a id="trade-window"></a>From v0.12 Token Autopsy reads the trades of the main pool from CoinGecko `pools/{pool}/trades/range` over the last `tradeWindow.hours` (24h), reaching back to `tradeWindow.beforeMoveHours` (6h) before a move inside `tradeWindow.maxHours` (48h), paged by cursor, at most `tradeWindow.pages` pages of 100 trades, newest first, and paging stops before the page's evidence wait runs out. When the cursor ends, the window is **complete**: every trade CoinGecko lists for it was read, and the one-window line says so (`STRUCT_WINDOW`). CoinGecko can list fewer trades than the pool's 24h transaction count (one Declining pool on 2026-12-14: 11 listed against 294 transactions), so complete means complete as listed. A busy pool fills the page limit first and its window covers only the newest trades; it is named a sample (`STRUCT_SAMPLE`), as is evidence kept with a move and the `pools/{pool}/trades` sample (up to 300 trades) used when the range cannot be read, as in keyless mode. API `sources.trades` gives `source` (`window` or `sample`), `complete` and `windowFrom`. The trades are split at the move time when each side holds at least `structure.windowMinTrades` trades; otherwise it is read as one window and the text says it describes trading now (`COV_STRUCT_AFTER`). The two sides are **compared** only when each holds at least `structure.compareMinTrades` trades. Below that the sample is read as one window, the side sizes are printed, and the text says who traded is not compared around the move (`COV_STRUCT_THIN`, `STRUCT_BRIEF_THIN`): in a small side the busiest wallets' share is high by count alone. A compared split always prints both sample sizes (`STRUCT_BRIEF_SPLIT`).

**Material to the move.** `structure.material` is the line the first block of Token Autopsy shows under Who traded, and is set only when trading evidence changes how to read the move: the main pool changed between stored readings (`STRUCT_POOL_CHANGED`), a pool measure changed at the move (`STRUCT_AT_MOVE`), or the busiest wallets' share moved by `structure.changeMin` or more between two compared sides. Otherwise the first block leaves who traded to the Trading Structure card. Each window gives its bounds, size, the share of volume made by the five busiest wallets, wallets that both bought and sold and their volume share, and **one-way repeat wallets**: at least `structure.oneWayTrades` trades, all buys or all sells (`STRUCT_ONE_WAY`). Each window links the largest trade of its busiest, a two-sided and a one-way repeat wallet on Solscan; a transaction that fits more than one is shown once. Two-sided trading can be market making, arbitrage or ordinary trading, and one-way repeats can be a split order or several separate decisions: the sample cannot tell, so no role is named.

**On screen.** The card leads with the first generated line as its finding; the other lines open on request. Under it, two panels. Who made the volume draws the three volume shares of the trade sample on a 0–100% bar, with the window before the move as a hollow dot when the sample splits, and a tick at the concentration cutoff (`signals.concentration`) on the five-busiest-wallets bar. Measures behind the state draws the Zombie Detector readings the pool measures stand for (Volume ÷ reserve 24h for turnover, Trades per wallet 24h for repetition, Wallets of the last 6h ÷ 24h for no expansion, and the cycling share of wallets from the signal itself) against their cutoffs: the tick is the cutoff, a full bar twice it, and fired or not fired is the signal's own `hit` from the API, never recomputed in the browser. Before → At move prints beside each reading when a move is recorded. The remaining pool measures are compact readings below. Without a recorded move only Now is drawn.

**Pool change.** From v0.11 each observation stores its main pool (`metrics.pool`). When the readings before, at and after the move name different pools, the text says so first (`STRUCT_POOL_CHANGED`) and the comparison spans two pools: part of the move can come from reading a different pool. Observations stored before v0.11 have no pool, so no change is claimed for them.

**Shell.** The Key insights rail and the Market Pulse lead show the Featured move (`latestMove` in `/api/pulse`, picked by `featuredMove` in [pulse.ts](../server/views/pulse.ts)): among moves in the window that a later snapshot read again and that held, the one whose token moved the fewest times in the window, then into Zombie, Dormant, Reviving, Declining, Alive in that order, then the deepest main pool; without a held move, the first read again, else the newest. The pick orders moves and sets no cutoff. It shows with its reason and the token's State Durability. On a token, the rail names the route by case (Move → Why → Evidence → Outcome, or State → Signals → Trades & pools → History) and counts the state's run in later snapshots and hours; the durability level stays in the State Durability card.

**Wallet path.** Wallet Check links each holding that changed state to its State Durability and Trading Structure in Token Autopsy and to the token on Solscan, and shows the coverage of the checked value: snapshot reads with history, live reads without it, and holdings with no pool. Only snapshot reads can show a move.

These measures explain a move in Token Autopsy only; the classifier does not read them. They join a state rule only after checks on controls and frozen moves.

## State Durability

Exit Capacity measures a position against the reserve. State Durability measures the state itself: **can the current reading be relied on, or is it a fresh move that may not hold?** Built in [durability.ts](../server/lifecycle/durability.ts) from stored observations and recorded moves, API `durability` on Token Autopsy and `durability` on each Token Screener row.

The current run starts at the last recorded move into the current state, or at the first observation when the token never moved. Moves count only between classified states.

| Level | Exact condition, in order |
| --- | --- |
| Unknown | No stored observation (a live read) or the state is Unknown |
| Unsettled | At least `durability.churnMoves` moves between classified states in the last `durability.churnHours`, a move exactly `durability.churnHours` old excluded (`inChurnWindow`, shared with the Token Screener chip) |
| New | The run starts at the newest snapshot: no later reading |
| Settled | At least `durability.settledSnapshots` later snapshots and `durability.settledHours` hours in the run |
| Holding | Anything else |

The run counts the snapshots that read the token. When a snapshot taken over the run did not read it (the token left the observed set), the count is `N of M` and `COV_DUR_GAPS` says how many missed it (`durability.taken`).

The move in focus (a [pinned](#pinned-findings) move, else the last classified one) gets three readings, each with its own time, in `durability.outcome`. **The next snapshot** says what that one reading showed and how many hours after the move it came (`DUR_MOVE_*`, `move.next`); with snapshots about 15 minutes apart it is one short reading, and the text says so. **A later move** names the moves recorded after it, the newest with its time (`DUR_LATER`, `move.later`), so an older finding shows that the token has moved on. **The base rate** is the move type's count below. Market Pulse's featured move reads the same three for that move, not for a later move of the token.

Two counts sit beside the level. The last move's own outcome follows [Move confirmation](#move-confirmation) (held, went back, moved on, pending). The base rate counts every move of the same type of all observed tokens over the stored history up to the viewed snapshot, states as recorded, as held at the next snapshot `k of n`, and its text names that sample (`DUR_BASE`); below `confirmMin` moves read again it is withheld. Move Confirmation on Market Pulse counts only the view since the brief start, so the two rates differ for the same move type ([Reading guide](READING_GUIDE.md#why-two-figures-differ)). These are counts of snapshots and moves, not a probability that the state will last. States recorded under older versions enter the base rate as recorded, so the rate mixes versions until the history is reclassified.

## The lifecycle read

Market Pulse, Token Autopsy and Daily Research lead with the same three steps, built in [read.ts](../server/copy/read.ts). Cards and X drafts follow the same order.

| Step | Token (`tokenRead`) | Market and edition (`marketRead`) |
| --- | --- | --- |
| What happened | `READ_TOKEN_MOVE` when the last recorded move leads into the current state, else `READ_TOKEN_STATE` | The brief of the window: `BRIEF_MOVES` or `BRIEF_QUIET`, latest classified move per token |
| Why | Zombie: up to three fired signals, strongest first. Other states: the stored rule reason. Metric pairs before and after the move | `READ_MKT_SIGNAL` (most common fired signal among Zombie tokens, with its count) and `READ_MOVE_LINE` for two moves, into Zombie first, then by 24h volume |
| What it means for a position | Token Autopsy: `exit.text`, top holder against the main pool reserve. Token Screener: `READ_TOKEN_PROBE` and `READ_PROBE_*` compare a `positionProbeUsd` position against the reserve and explain the band limits or missing data. | `READ_MKT_POSITION` (see Exit Capacity, market level) or `COV_READ_POSITION` |
| Plain words | `PLAIN_<STATE>` tag and definition of the token's state | `PLAIN_ZOMBIE` when the view has Zombie tokens |

Each step also carries a short label from `read_tag` (`READ_TAG_MOVE`, `READ_TAG_SIGNALS`, `READ_TAG_EXIT`, `READ_TAG_MOVES`, `READ_TAG_TOP_SIGNAL`, `READ_TAG_POOLS`, `COV_TAG_EXIT`); the Market Pulse rail prints `read.tags` and `read.answers` (`READ_TAG_HELD`: moves of the window held at the next snapshot out of those read again; `READ_TAG_MIX`: the state whose share moved most against the comparison snapshot) as answers under its questions, the read lists its required notices (`NOTE_ZOMBIE` when a Zombie or a Zombie score is in it, `NOTE_EXIT` when a position is sized), and `visual` holds the figures the screen draws instead of a sentence: the move with the token avatar, the moved tokens and counts per target state, the five signals with the ones that fired, the most common signal with its count, the position on the `exit.high` / `exit.medium` scale, and one Exit level per Zombie pool. The screen draws these figures and adds no conclusion of its own.

`PLAIN_<STATE>` in contexts `state_tag` and `state_plain` also label the state cards on Market Pulse and the state badge in Token Autopsy, served as `glossary`. Each definition names its rule with methodology parameters, so it changes with them. Editions written before the read existed get it rendered on request from their own snapshot.

## Answer cards

Three answers that every token gets, whatever its state ([answer.ts](../server/lifecycle/answer.ts), API `answer`). Since 2026-12-15 the page draws the Hold and Liquidity answers in the [decision strip](#decision-strip); the headline and the Basis answer stay in the API, and the evidence they joined is in the page's Evidence sections. They join blocks the page already shows by fixed rules and add no new measure of the market. The classifier does not read them. A headline joins both (`ANSWER_HEADLINE`): the state, the Hold verdict and the Basis verdict, then the reading that would change it. Each card ends with links to the blocks that prove it. The case study behind the two questions is in [Token Autopsy answer cards](AUTOPSY_ANSWER.md).

**Hold: does the state hold, and what would change it?** The first rule that applies, in order:

| Verdict | Code | Condition | Tone |
| --- | --- | --- | --- |
| Not readable | `HOLD_UNREADABLE` | State Unknown. The text is the stored rule reason | none |
| Too early | `HOLD_NO_HISTORY`, `HOLD_EARLY` | Durability `Unknown` (a live read without stored history), or `New` (no later snapshot in the run) | watch |
| Flipping | `HOLD_FLIPPING` | Durability `Unsettled`: at least `durability.churnMoves` moves in `durability.churnHours` | watch |
| At the edge | `HOLD_EDGE_RULE`, `HOLD_EDGE_PAST`, `HOLD_EDGE_ZOMBIE_ONE`, `HOLD_EDGE_SAMPLE` | Alive and Reviving: the nearest margin has less than `answer.edgeRoom` of its cutoff left, or Alive's nearest rule already reads past its cutoff and waits for a confirming reading. Declining: the recovery rate is short of the rate needed to leave by less than `answer.edgeRoom`; Declining held by the reserve is never at the edge. Alive, Declining or Reviving one signal short of `zombieScore`. Zombie: the score equals `zombieScore` and the trade sample read now counts fewer | watch |
| Settled | `HOLD_SETTLED` | Durability `Settled` | firm |
| Holding | `HOLD_HOLDING` | Anything else | neutral |

**Changes if** (`CHANGE_*`) names the reading that would move the state: the nearest margin with its value and cutoff (`CHANGE_RULE`, `CHANGE_PAST`, `CHANGE_TO_ZOMBIE` when the Zombie count is nearest); for Declining the recovery rate (`CHANGE_RECOVER`) or the reserve against its high (`CHANGE_RESERVE`); for Zombie the strongest fired signal and its ratio to its threshold (`CHANGE_ZOMBIE`); for Dormant the next trade; for Unknown the missing input (`CHANGE_THIN`, `CHANGE_FEW`, `CHANGE_NO_DATA`). A distance, not a forecast.

**How often** (`OFTEN_*`) gives the base rate of the move in focus from [State Durability](#state-durability), `k of n` held at the next snapshot with its sample, all observed tokens over the stored history. Below `confirmMin` moves read again it is withheld (`COV_OFTEN_THIN`). Reviving needs a weak previous state, so it rarely reads twice: for a move into Reviving the line counts read again as Reviving, moved on and went back (`OFTEN_REVIVING`). These are counts, not a probability.

**Basis: what is the state made of?** The first rule that applies, in order:

| Verdict | Code | Condition | Deciding figure | Tone |
| --- | --- | --- | --- | --- |
| Pool emptied | `BASIS_EMPTIED_EVENT`, `BASIS_EMPTIED_THIN` | CoinGecko returned a liquidity removal (`ASK_RES_REMOVED`), or the state rule is `STATE_UNKNOWN_THIN_RESERVE` | Reserve before the move and now; a reserve under one cent is printed in full | weak |
| No trading | `BASIS_SILENT` | Dormant, or no trade in 24h | Reserve still in the main pool | weak |
| Not readable | `BASIS_UNREADABLE` | Any other Unknown | Trades in 24h against `minTrades24h` | none |
| Same wallets churn | `BASIS_CIRCULAR` | Stored score at least `zombieScore` | Up to three fired signals, strongest against its threshold first | weak |
| Moved or faded | `BASIS_MOVED_OUT`, `BASIS_MOVED_IN`, `BASIS_FADED` | [Pool Migration](#pool-migration) verdict `moved_out`, `moved_in` or `faded` | Main pool share before and after, total change across the compared pools | watch |
| Few wallets | `BASIS_NARROW` | The trade sample read now (the side after the move when it splits) holds at least `structure.compareMinTrades` trades and the five busiest wallets made at least `signals.concentration` of its volume | Top-5 share and sample size | watch |
| Broad | `BASIS_BROAD` | All four [Golden](#golden-over-time) checks pass now | Snapshots that passed, `k of n` | firm |
| Mixed | `BASIS_MIXED` | Anything else | Zombie signals fired and the top-5 share | neutral |

**Position** (`POSITION_LINE`) follows the Basis verdict: the `positionProbeUsd` reference against the main pool reserve, the top holder's level and share when CoinGecko returned holders, and the holder level before the move when it differs, with "estimate by reserve". In the sample behind this design the top holder read Exit Low for 8 of 10 tokens, so the position is a line, not a verdict.

**Liquidity: does liquidity back it?** ([backing.ts](../server/lifecycle/backing.ts), API `answer.liquidity`). The first rule that applies, in order:

| Verdict | Code | Condition | Deciding figure | Tone |
| --- | --- | --- | --- | --- |
| LP removed | `BACK_LP_REMOVED` | CoinGecko returned a liquidity removal (`ASK_RES_REMOVED`), or Liquidity Flow reads LP removed | Depth part and the reserve then and now | weak |
| Draining | `BACK_OUTFLOW`, `BACK_OUTFLOW_PRICE` | Liquidity Flow Outflow; `_PRICE` when the pool is split and depth moved less than `liquidityFlow.lpMove`: the price move, not a withdrawal | Reserve change over the window, price and depth parts | weak |
| Thin for its volume | `BACK_THIN` | 24h volume at least `signals.turnover` times the reserve | Turnover against the signal cutoff | watch |
| Not read | `BACK_UNREAD` | Liquidity Flow Unknown | Reserve now | none |
| Filling | `BACK_INFLOW` | LP added, or Liquidity Flow Inflow with depth beyond `liquidityFlow.lpMove` or no split | Reserve change and turnover | firm |
| Price-led | `BACK_INFLOW_PRICE` | Liquidity Flow Inflow on a split pool whose depth moved less than `liquidityFlow.lpMove`: the price move raised the reserve | Reserve change, price and depth parts | neutral |
| Steady | `BACK_STEADY` | Anything else | Reserve change and turnover | neutral |

Below the verdict, the five busiest wallets of the trade window: net buyers against net sellers, their net USD and share of the window's volume, and how many kept a large entry (`BACK_WALLETS_NET_BUY`, `BACK_WALLETS_NET_SELL`, `BACK_WALLETS_NONE`); then the `positionProbeUsd` reference position against the reserve, estimate by reserve (`BACK_POSITION`), which replaces the Basis card's position line. Observed sides, never roles or intent. The card adds no input to the state and does not change the headline.

**Tone** colours the verdict on one scale for every card: firm, neutral, watch, weak, none. It says how far to rely on the reading, not whether the token is good. The server sets it; the page draws the run toward Settled, the nearest rule against its cutoff (Zombie: the five signals), and the top-5 and two-sided shares of the trade sample against the concentration cutoff.

## Decision strip

Token Autopsy opens with four cards of the same shape for every token ([strip.ts](../server/lifecycle/strip.ts), [strip.tsx](../web/src/components/strip.tsx), API `who`, `outcome`, `answer.liquidity`, `answer.hold`). They replace the headline sentence and the Hold and Basis text cards that used to lead the page; those blocks stay below as evidence. The classifier reads none of them.

**1 · Who trades it.** The trade window's USD volume (`trades/range`, or the sample, as in [Trading structure](#trading-structure)) split by what each wallet did in it: **Large entry held** (bought at least `golden.entryShare` of the reserve and sold at most 1 − `golden.holdConviction` of it, the Golden rule's large entry), else **Bought and sold** (at least one buy and one sell), **Bought only** or **Sold only**. The group with the most volume leads when it made at least `strip.leadShare` of it (`WHO_LEAD`, verdicts Large entries held, Bought only, Both sides, Sold only); otherwise the card reads Mixed and names the first two (`WHO_MIXED`). `WHO_ENTRIES` counts large entries that held. Without trades: Not read (`WHO_NONE`). Below the window bar, CoinGecko's 24h wallet counts by side ([Participant Breakdown](#participant-breakdown)), the same reading as the Token Screener column. Groups are observed behaviour in one window, never roles: a wallet that trades both ways can be a market maker, an arbitrage route or a holder who sold part.

**Wallet map.** The `strip.mapWallets` busiest wallets of the window. Across: (bought − sold) ÷ the wallet's window volume, from −1 (sold only) to +1 (bought only), with the `traders.evenShare` band shaded. Up: the wallet's window volume as a share of the pool reserve, log scale. Size: window volume. Colour: group. Wallets at either edge are spread by a fixed hash of the address so they stay visible; the spread is drawing only.

**2 · Liquidity in or out.** The Liquidity answer (`BACK_*`, [Answer cards](#answer-cards)) with the [Liquidity Flow](#liquidity-flow) change, and the stored reserve over the flow window by hour as a waterfall: the reading at the start, each hour's change, the reading now. The axis is not zero-based; the start and end are printed. CoinGecko liquidity events in the window are marked. The price and depth parts come from Liquidity Flow.

**3 · A day later.** For every observed token and state, its first stored reading in that state at least `strip.outcomeHours` before this snapshot, paired with its first reading `strip.outcomeHours` later and within `strip.outcomeToleranceHours` of it (`stateOutcomes` in [store.ts](../server/store.ts)). One reading per token, so a token read many times does not weigh more. The card counts the tokens of this token's state by their later state: `k of n` still in the state and, for an active state or Zombie, how many read Dormant or Unknown (`NEXT_QUIET`); for Dormant or Unknown, how many read an active state (`NEXT_WOKE`). `NEXT_SELF` gives this token's own state about `strip.outcomeHours` earlier. Below `confirmMin` tokens the count is withheld (`COV_NEXT_THIN`); with no pair yet, `COV_NEXT_PENDING`; when the count is not ready within the evidence wait, `COV_NEXT_UNREAD`. These are counts over stored history for all observed tokens, not a probability or a forecast for this token. Scope differs from the Market Pulse [transition matrix](#market-and-cohort-findings), which compares trending tokens in two snapshots a day apart; see the [Reading guide](READING_GUIDE.md).

**4 · Does the state hold?** The Hold answer (`HOLD_*`, `CHANGE_*`, `OFTEN_*`) with the last `strip.snapshots` stored observations of the token as squares coloured by state.

Blind spots. The window is minutes to hours on a busy pool, so the wallet groups describe that window, not the day; the 24h side bar is the day. The A day later count starts in 2026-12 with the stored history and mixes tokens of every size and launchpad.

**At this depth.** The A day later card adds a second count when at least `confirmMin` tokens of the same state had a first reading in this token's depth band now (`NEXT_DEPTH`, API `outcome.depth`). The band is the `positionProbeUsd` reference position against the reserve, read as [Exit Capacity](#exit-capacity): High, Medium or Low.

## Depth and category

Two more Token Autopsy answers below the Wallet map, drawn from the same snapshot ([depth.ts](../server/lifecycle/depth.ts), [depth.tsx](../web/src/components/depth.tsx), API `depth`, `category`). Text and charts only; the classifier reads neither.

**5 · How deep is its pool?** Where the token launched and the pools it trades in now, by USD reserve as CoinGecko reads them for [Pool migration](#pool-migration) (the main pool from the snapshot when no pools were read). Positions of `depthMap.ladderUsd` and the holder-sized position of [Exit Capacity](#exit-capacity) are drawn as a share of the main pool reserve on a log axis, with the Exit bands: within `exit.high` of the reserve High, within `exit.medium` Medium, above that Low. `DEPTH_POOLS` or `DEPTH_POOL` names the launchpad, the main DEX and its share of all pools read; `DEPTH_BANDS` the largest position within High and within Medium, with the estimate-by-reserve notice. Without a reserve: `COV_DEPTH_NONE`.

**6 · Where does it sit among its category?** Every token of the same sector with a pool reserve in this snapshot, or of the same launchpad when the token is Unclassified or its sector has fewer than `confirmMin` such tokens. The map plots up to `depthMap.peerTokens` of them by 24h volume, always with this token: main pool reserve across, 24h volume ÷ reserve up, both log scale, axes from the 2nd to the 98th percentile; colour is state, size 24h wallets. Dashed lines mark the reserve from which the `positionProbeUsd` position reads Exit High and Medium. `PEER_RANK` counts the tokens with a deeper main pool. `PEER_BAND` counts, at this token's depth band and at the opposite one (High against Low), how many read Golden, Alive or Reviving; `PEER_BAND_ONE` when only its own band has `confirmMin` tokens. Fewer than `confirmMin` tokens in the category: `COV_PEER_THIN`.

**In Token Screener.** The side panel shows both for the selected token from `GET /api/tokens/:mint/depth` (the snapshot rows, CoinGecko's pools of the mint without candles, and the token's stored or cached CoinGecko categories, so the category matches Token Autopsy). Picking a token on the category map opens it in the panel. Above the table, **Liquidity by DEX** draws the tokens of the current view as dots on one lane per DEX (the six with the most reserve, then Other), placed by main pool reserve on a log scale, coloured by state and sized by 24h volume, with the reserve where the `positionProbeUsd` position reads Exit High and Medium; each lane ends with its reserve now and its net change over `liquidityFlow.hours` for tokens read both times, with Inflow, Outflow and LP removed counts. It is computed in the browser from the rows of the view and carries no generated text.

Observed on 2026-12-15 for Meme: 16 of 21 tokens at Exit High read Golden, Alive or Reviving, and 72 of 335 at Exit Low. One snapshot, not a rate over time.

Blind spots. The category is CoinGecko's sector or the launchpad, not a curated list. Pools of other quote tokens and pools CoinGecko does not index are missing from the depth bar. Reserve is a USD reading, not depth at a price, so a position's share is an estimate by reserve.

## Four reads

The four strip cards as four marks, so Token Screener, Wallet Check, Market Pulse and Survival Study read every token by the same questions as Token Autopsy ([regime.ts](../shared/regime.ts) for the marks, shared by server and React; [server/lifecycle/regime.ts](../server/lifecycle/regime.ts) for groups and text; [reads.tsx](../web/src/components/reads.tsx) on screen). Each mark is good, neutral, risk or not read. They are counts of readings and move no state.

| Read | Good | Risk | Not read |
| --- | --- | --- | --- |
| Who trades it | Bought-only wallets at least `accumulation.buyOnly` of 24h wallets ([Participant Breakdown](#participant-breakdown)) | Wallets that bought and sold at least `signals.cycling` of them | No buyer and seller counts |
| Liquidity | [Liquidity Flow](#liquidity-flow) Inflow | Outflow, or LP removed | No reading about `liquidityFlow.hours` earlier |
| A day later | Of tokens in the same state and depth band, at most `regime.fadeLow` read Dormant or Unknown `strip.outcomeHours` after their first reading | At least `regime.fadeHigh` of them did, or the token is Dormant or Unknown now | Fewer than `confirmMin` tokens counted in the band and in the state |
| Does it hold | [State Durability](#state-durability) Holding or Settled | Unsettled | No stored run |

The band is used when it counts at least `confirmMin` tokens, otherwise the state alone. Between the cutoffs a read is neutral.

**Verdict.** Not read when fewer than `regime.minReads` of the four are read. **At risk of a state change** when at least `regime.riskMarks` read risk. **Holds steady** when none reads risk and at least `regime.steadyMarks` read good. Otherwise **Watch**.

**Outcome table.** `/api/tokens`, `/api/pulse`, `/api/survival` and `POST /api/wallet` ship `outcomes`: rows of first-reading state, depth band, state a day later and count (`outcomeTable` in [store.ts](../server/store.ts), the same pairs as the A day later card). Wallet Check groups holdings by value (`regime`, `REG_WALLET`), Market Pulse groups the tokens in view by count (`REG_SCOPE`), and Survival Study compares deep and thin pools for the active state with the most counted tokens when both bands count at least `confirmMin` (`depthText`, `REG_DEPTH`). Wallet Check adds `COV_REG_UNREAD` for holdings with too few reads. With no token read, `COV_REG_NONE`.

Observed on the 2026-12-15 history (all tokens, a day after the first reading): Alive at Exit High faded 76 of 169, at Exit Low 351 of 444; Declining 3 of 57 and 239 of 250; Zombie 2 of 20 and 55 of 58. Pool depth separates what came next more than the state alone. These counts mix launchpads and sizes and are not calibrated.

Blind spots. Who trades it uses CoinGecko's 24h counts, not the trade window, so it can differ from the strip card. The depth band is read now, while the table bands each token at its first reading. Wallet Check live reads have no Liquidity Flow or durability, so they are often Not read.

## Participant Breakdown

Token Screener's side panel splits the main pool's 24h wallets by side (`walletSides` in [participants.ts](../shared/participants.ts)): **Bought only**, **Bought and sold** and **Sold only**, as shares of the CoinGecko 24h wallet count. A wallet that both bought and sold counts once among wallets and once among buyers and sellers, so bought and sold = buyers + sellers − wallets. That share is the value of the “Same wallets buy and sell” Zombie signal, and the panel names its `signals.cycling` cutoff. Without buyer or seller counts the panel says so. It describes observed trading: a wallet that trades both ways can be a market maker, an arbitrage route or a holder who sold part, so no role is named. Trade-level shares (top-5 wallets, two-sided and one-way repeat wallets by volume) are in Token Autopsy [Trading structure](#trading-structure).

## Accumulation pattern

A Token Screener filter and preset (`pattern=Accumulation`) and a tag in Participant Breakdown (`isAccumulation` in [participants.ts](../shared/participants.ts)). A token shows the pattern when it is in an active state (Golden, Alive, Reviving or Declining), its main pool had at least `accumulation.wallets` wallets in 24h, **Bought only** is at least `accumulation.buyOnly` of them, and bought-only wallets are at least `accumulation.ratio` times sold-only wallets. It counts sides of observed trading from CoinGecko wallet, buyer and seller counts. It does not size wallets, so it does not say whales bought, and no state rule reads it. In the 2026-12-14 15:07 UTC snapshot 20 of 1,337 observed tokens showed it (5 Golden, 12 Alive, 3 Declining). For wallet sizes, Token Autopsy lists the [top traders in the window](#top-traders-in-the-window).

## Top traders in the window

Token Autopsy's Whale & Top Trader Activity card ranks the wallets of the trades it read (the [trade window](#trading-structure) from CoinGecko `trades/range`, or the sample when the range is not available) by USD volume and lists the first `traders.rows` (`topTraders` in [traders.ts](../server/lifecycle/traders.ts), API `traders`). For each wallet: USD bought and sold in the window, the net, buy and sell counts, its share of window volume and, when it is among CoinGecko's ten largest holders now (`tokens/{mint}/top_holders`, Analyst key), its rank, share of supply and value. A wallet whose net is within `traders.evenShare` of its own window volume **bought and sold about the same**: its trades moved volume without changing its position much. The text counts the three sides, the even wallets' share of volume and how many listed wallets still hold.

Blind spots. Window totals are not profit: CoinGecko `tokens/{mint}/top_traders` answered 404 for this key on 2026-12-14, so no PnL is read. A busy pool hits the page limit and the window becomes a sample, named in the text (`TRADERS_SAMPLE`). The top-holder list holds ten wallets, so "Not in top 10" says nothing about smaller holdings. A wallet address is a route, not a person: one trader can use many wallets and an aggregator routes many traders through one. Each listed wallet also carries a group from the Golden rule: a large entry that held, two-way, or neither. No role is named.

## Holders over time

Token Autopsy reads the token's holder count from CoinGecko `tokens/{mint}/holders_chart` over the last `holders.days` with an Analyst key (`holdersSeries` in [holders.ts](../server/lifecycle/holders.ts), API `holdersHistory`, `holdersChange`, `holdersChange6h`). The 6h and 24h change compares the newest reading with the newest one at least that old; without one the change is empty. The Holders figure in the token profile shows the newest reading and its 24h change. The Golden holder-growth check reads the same series at the setup ([Golden setup and confirmation](#golden-setup-and-confirmation)); no other state rule reads it. Beside a move it is evidence, for example volume that grows while holders stay flat. CoinGecko `tokens/{mint}/top_traders` answered 404 for this key on 2026-12-14, so trader PnL is not shown.

## Parameters

Keys of `methodology` in [shared/methodology.ts](../shared/methodology.ts). Changing one changes results: record validation figures before and after, raise the version and add a line to [Version history](#version-history).

| Component | Key | Value | Reason | Calibrated |
| --- | --- | --- | --- | --- |
| Classification floor | `minTrades24h` | 10 | Ratios on fewer trades swing too much | No |
| Classification floor | `minLifecycleReserve` | $1,000 | An almost empty main pool can retain trades from before the reserve fell in its rolling window | No |
| Zombie | `zombieScore` of `signalCount` | 3 of 5 | A single noisy signal cannot flag a pool | No |
| Zombie | `signals.repetition` | 6 trades per wallet | Several round trips per wallet a day exceed retail behavior | No |
| Zombie | `signals.cycling` | 50% | Half the wallets on both sides | No |
| Zombie | `signals.concentration` | 70% | Five wallets carry most of the sample | No |
| Zombie | `signals.turnover` | 10× | The reserve turns over ten times a day | No |
| Zombie | `signals.noExpansion` | 70% | The day's wallets are mostly the recent ones | No |
| Zombie | `expansionWallets`, `expansionVolume` | 5 wallets, 25% | Enough wallets and recent volume to compare windows | No |
| Zombie | `expansionAgeHours` | 24h | The 6h and 24h windows only differ once the pool has lived a full day | By definition |
| Reviving | `revivalRate` | 2× | Hourly rate doubles | No |
| Reviving | `revivalWallets`, `revivalAgeHours` | 40%, 24h | Recent wallets are a real share. A launch day is not a revival | No |
| Declining | `reserveDrop`, `reserveWindowHours` | 30%, 24h | Liquidity withdrawn from its level of the last day; measured against the 24h high so the state lasts as long as the drop (v0.11) | No |
| Declining | `declineRate`, `declineAgeHours` | 0.5×, 12h | Recent rate halves, in two consecutive readings. Young pools fade from their launch peak | No |
| Declining | `declineHoldRate` | 0.75× | Stay Declining until the 6h rate is back within 25% of the 24h average | Checked on 2.2h persistence |
| Exit Capacity | `exit.high`, `exit.medium` | 10%, 35% | Share of reserve a position may take | No |
| Exit Capacity | `positionProbeUsd` | $1,000 | A small retail position, to say how thin Zombie reserves are in one figure | No |
| Exit Capacity | `poolAccountLabel` | LP, pool, liquidity, AMM, bonding curve, vault | Labels CoinGecko gives accounts that hold a reserve | Checked on 7 cases |
| Autopsy | `repeatMin`, `repeatBand` | 3 trades, ±5% | Smallest visible pattern | No |
| Autopsy | `liquidityEvent` | 10% | Smaller reserve moves are price noise | No |
| Liquidity Flow | `liquidityFlow.hours`, `liquidityFlow.toleranceHours` | 6h, 1h | A window long enough for a pool to fill or drain and short enough to say where liquidity is moving now; snapshots come every 15 minutes | No |
| Liquidity Flow | `liquidityFlow.move` | 10% | The same size as `liquidityEvent`, so a flow and a reserve event agree | No |
| Liquidity Flow | `liquidityFlow.lpMove` | 5% | Price-adjusted depth of 90% of classified constant-product and other pools moved less than 5% either way over 6h on 2026-12-14 (84 pools read twice) | No |
| Liquidity Flow | `liquidityFlow.outcomeHours` | 12 | Half a day: inside the stored history and long enough for a state to change | No |
| Liquidity Flow | `liquidityFlow.rows` | 6 | Tokens listed each way on the Liquidity map | No |
| Hot by liquidity | `heat.signals` | 5 | Price, pace, buyers, wallets and inflow | No |
| Hot by liquidity | `heat.price` | +50% | A move large enough to show on a trending list; SKYNET read +229% on 2026-12-14 | No |
| Hot by liquidity | `heat.pace` | 1× | The last hour trades at least at the day's average hourly pace | No |
| Hot by liquidity | `heat.buyers` | 1.2× | Buyers clearly outnumber sellers; most trending pools sit between 0.8× and 1.2× | No |
| Hot by liquidity | `heat.wallets` | 300 | Breadth beyond a handful of wallets; at `minWallets24h` scale a few wallets decide | No |
| Hot by liquidity | `heat.minReserve` | $20,000 | Twenty times the `positionProbeUsd` reference, so the pool can take a position | No |
| Hot by liquidity | `heat.minSignals` | 3 | A majority of the five signals; on 2026-12-14 21:05 UTC 9 of 56 backed pools reached it | No |
| Hot by liquidity | `heat.rows` | 6 | Tiles on Market Pulse | No |
| Liquidity Flow | `liquidityPools` | PumpSwap, Raydium AMM, Raydium CP | CoinGecko DEX ids of constant-product pools, where the reserve splits into price and depth | No |
| Samples | `curveMin`, `d1Min` | 3, 3 tokens | Smallest publishable rate | No |
| Samples | `cohortAges.days`, `cohortAges.min` | 1, 7, 30 days; 10 tokens | A day, a week and a month after launch; ten launches is the least that makes a share worth comparing between platforms | No |
| Samples | `segments.minTokens`, `segments.minRead` | 5 tokens, 5 moves read again | Smallest segment whose move share, and smallest set of re-read moves whose held share, is compared on Market Pulse. Smaller segments stay visible, dimmed, for coverage | No |
| Samples | `sectorMin.report`, `sectorMin.study` | 5, 3 classified tokens | Smallest sector worth naming. To be unified | No |
| Framing | `zombieShareHigh` | 25% | A quarter of the list on a narrow base | No |
| Comparisons | `compareDayHours`, `compareWeekDays` | 20h, 6 days | A delta must be as old as its label | By definition |
| Daily Brief | `briefVisit.minHours`, `briefVisit.maxDays` | 1h, 7 days | A reload is not a visit; an older visit falls back to the last 24h | No |
| Daily Research | `reportEditionHours` | 6h | Four editions a day keep the published finding within a quarter day of the market while each link stays stable | No |
| Stored history | `history.days`, `history.hostedRows` | 35 days, 350,000 token states | Long enough for the 7-day persistence read and a month of comparisons. The row cap applies to a hosted Postgres only: about 2 KB a state keeps it near 0.8 GB, inside a 1 GB free database, and drops whole snapshots, oldest first, at about ten days of hourly collection | By definition |
| Daily Research | `researchNow.evidence` | 3 moves | One example per outcome kind (went back, moved on, held) checks the headline by hand; the full list, and what is new for the reader, is on Lifecycle Feed | No |
| Track record | `trackMinHours` | 6h | Shortest horizon worth showing while no day-old snapshot exists; the text prints the real horizon | No |
| Golden retention | `goldenHold.hours`, `goldenHold.toleranceHours` | 12h, 1h | Half a day leaves enough tokens read twice in the first two days of history; an hour absorbs a late snapshot | No |
| Golden retention | `goldenHold.minGroup`, `goldenHold.alpha` | 10 tokens, 0.05 | Fewer than ten tokens cannot separate rates; the level matches the forward test | No |
| Pool Migration | `pools.compare`, `pools.windowMaxHours`, `pools.windowMinHours` | 3 pools, 24h, 2h | Three pools cover nearly all volume of a long-tail token; 24h matches the other windows, and two hours is the least that is more than one candle | No |
| Pool Migration | `pools.depthMin` | 1.25× | Below a quarter more reserve the two shares read nearly alike | No |
| Pool Migration | `pools.shiftMin`, `pools.fadeMin` | 20 percentage points, 50% | A fifth of the token's volume moving into or out of the main pool is visible on any chart; a halving matches `declineRate` | No |
| Holders over time | `holders.days`, `holders.cacheMinutes` | 7 days, 60 minutes | A week shows a trend around a move of the last days; CoinGecko updates the holder count about every 15 minutes, so an hour-old read is close enough for evidence | No |
| Golden over time | `watch.historyPoints` | 48 snapshots | About half a day at the 15-minute interval: enough to see a run start or end | No |
| Trading structure | `structure.changeMin` | 25% | A quarter of the earlier value is a change worth naming, above snapshot noise in these ratios | No |
| Trading structure | `structure.windowMinTrades`, `structure.oneWayTrades` | 20 trades, 5 trades | Fewer than 20 trades cannot show concentration; five trades on one side is a repeat, not chance | No |
| Trading structure | `structure.compareMinTrades` | 100 trades a side | The five busiest wallets' share has a floor near 5 of n trades: at 22 trades it can read above 20% by count alone, at 100 near 5%, below the `structure.changeMin` change that is named | No |
| Top traders | `traders.rows`, `traders.evenShare` | 8 wallets, 5% | Eight rows fit the card and cover most window volume in a thin pool; a net within 5% of the wallet's own volume is turnover, not a position change. Text and display only | No |
| Accumulation | `accumulation.buyOnly`, `accumulation.ratio`, `accumulation.wallets` | 50%, 2×, 100 wallets | Half the day's wallets only bought, twice as many as only sold, on enough wallets for the shares to mean something. A filter: no state moves | No |
| Trade window | `tradeWindow.hours`, `tradeWindow.beforeMoveHours`, `tradeWindow.maxHours`, `tradeWindow.pages` | 24h, 6h, 48h, 10 pages | 24h matches the other windows; six hours before a recent move gives the before side the same span as `questions.windowHours`; 48h and ten pages of 100 bound the CoinGecko calls of one Autopsy read | No |
| Questions to the move | `questions.windowHours`, `questions.toleranceMinutes` | 6h, 10 minutes | The window CoinGecko gives trader and trade counts for; two of them that do not overlap compare who traded without sharing hours. Ten minutes absorbs a late snapshot at the 15-minute interval | By definition |
| State Durability | `durability.settledSnapshots`, `durability.settledHours` | 6, 12h | Half a day across six readings: longer than the 2.2h noise seen in persistence, shorter than the 24h reserve window | No |
| State Durability | `durability.churnMoves`, `durability.churnHours` | 3, 24h | Three moves in a day means the state did not hold through one market day | No |
| Answer cards | `answer.edgeRoom` | 25% of the cutoff | Judgment value: close enough to a cutoff to name it before reading the rest. Text only, the classifier does not read it, so changing it moves no state | No |
| Decision strip | `strip.leadShare`, `strip.mapWallets`, `strip.outcomeHours`, `strip.outcomeToleranceHours`, `strip.snapshots` | 50% of window volume, 150 wallets, 24h, 1h, 24 snapshots | A group that made half the volume leads; below that the card reads Mixed. 150 points stay legible on the wallet map. One market day, the horizon of Market Pulse Track Record, with the tolerance of Does Golden hold Alive. 24 squares are six hours at the snapshot interval. Text and charts only, the classifier does not read them, so changing them moves no state | No |
| Depth and category | `depthMap.ladderUsd`, `depthMap.peerTokens` | $100, $1,000, $10,000, $100,000; 300 tokens | Four orders of magnitude cover a small trade to a position larger than most observed pools; 300 points stay legible on the category map. Text and charts only, the classifier does not read them | No |
| Four reads | `regime.fadeHigh`, `regime.fadeLow`, `regime.riskMarks`, `regime.steadyMarks`, `regime.minReads` | 60%, 35%, 2, 2, 3 | Judgment values: 60% sits between the deep and thin rates of every active state on 2026-12-15 (Alive 45% and 79%), 35% below the deep-pool rate of Alive. Two risk marks of four is a majority of the read ones in most rows; three reads keep a verdict from resting on one mark. Text and charts only, the classifier does not read them | No |
| Lifecycle Feed | `feed.hours`, `feed.limit`, `feed.scan` | 24h, 60 moves, 5000 moves | One market day; enough moves to read without paging; covers a day of recorded moves (about 3,900 on 2026-12-13) | No |
| Move confirmation | `confirmMin` | 10 | A move type read again fewer than ten times is too thin to call the least stable | No |
| Forward test | `forward.horizons`, `forward.graceHours` | 24h and 48h, within 12h | One market day and the next; a grade run later than the window could pick its moment. Read only by the grader, so no state moves | By definition |
| Forward test | `forward.fadeReserveDrop`, `forward.alpha` | 50%, 0.05 | Half the locked reserve gone is a fade no reading noise explains; the usual one-sided test level, fixed before the first lock | No |
| Watchlist | `watchScore` | ≤ 1 | Alive with at most one signal | No |
| Watchlist | `watch.rows` | 4 | One screen of rows with full text | By definition |
| Golden | `golden.maxSignals` | 0 signals | Golden means no Zombie signal at all; one signal is still Clean | No |
| Golden | `golden.minReserve` | $30,000 | A $1,000 position is about 3% of the reserve, well inside Exit High | No |
| Golden | `golden.flowHours`, `golden.flowEdge` | 6h, 20% | One-way buying beats one-way selling by a fifth in the last hour and the last six, so neither a single burst nor an old trend passes alone | No |
| Golden | `golden.maxTwoWay` | 30% | Below a third of the wallets trading both ways, the flow is not mostly turnover | No |
| Golden | `golden.entryShare`, `golden.minEntries`, `golden.holdConviction` | 1.5% of the reserve, 2 wallets, 85% | A buy of 1.5% of a $30,000 reserve is $450, several retail positions; two wallets rule out one buyer alone; keeping 85% allows a small trim | No |
| Golden | `golden.holderGrowth`, `golden.holderHours` | 3%, 6h | Holders grow beside the flow over the same six hours, so the buying spreads to new wallets | No |
| Golden | `golden.reserveDrop` | 5% | A smaller reserve change between snapshots is price noise; a larger one at confirmation undoes the depth check | No |
| Golden reads | `golden.pages`, `golden.candidates`, `golden.setupEveryMinutes` | 20 pages, 40 tokens, 60 minutes | Twenty pages of 100 trades cover six hours of most candidate pools; 40 candidates and an hourly setup read keep the CoinGecko calls of a snapshot bounded | By definition |
| Tokens to watch | `watch.standoutShare`, `watch.standoutsMax` | 25%, 3 | Top quarter of the edition stands out; three bars fit a row | No |
| Main pool | `mainPoolActiveShare` | 5% of the largest reserve | An active pool smaller than this is dust, not the token's market | Checked on 2 wallets |
| Wallet Check | `wallet.holdingsRead` | 100 | One CoinGecko page of holdings, largest first | No |
| Wallet Check | `wallet.tokensMax` | 20 | Live reads stay within one request's time | No |
| Wallet Check | `wallet.minReserve` | $1,000 total reserve | Below it a price can be set by a few dollars | No |
| Wallet Check | `wallet.movedHours` | 24h | One market day: the moves a holder would have missed since yesterday | No |
| Wallet Check | `walletBase` | Native SOL, wrapped SOL, USDC, USDT | Base and settlement assets have no token lifecycle | By definition |

## Version history

| Date | Version | What changed | Validation |
| --- | --- | --- | --- |
| 2026-12-12 | v0 | First written methodology with judgment values | No labels |
| 2026-12-12 | v0 | Rule codes, template registry and text checks. Inline cutoffs moved to `shared/methodology.ts` with unchanged values. An absent 6h volume no longer reads as zero in the volume-decay rule. Daily Research sector rates exclude Unknown like the other screens. Deltas require a comparison snapshot of matching age | No labels |
| 2026-12-12 | v0.1 | Found by [frozen cases](VALIDATION.md#discrepancies). No new participants needs a pool at least `expansionAgeHours` old. Exit skips liquidity accounts (`poolAccountLabel`). Cards name the rule reason and use the snapshot score | Snapshot 2026-12-12 18:53 UTC, 1,339 tokens: Zombie 170 → 50, Alive 462 → 570, Declining 92 → 104. Frozen cases with Exit from an LP account: 4 of 7 → 0 of 7 |
| 2026-12-12 | v0.2 | Volume Declining needs the decay in the previous reading too, and a Declining token holds while the 6h rate stays at most `declineHoldRate` of the 24h rate (`STATE_DECLINING_HOLD`). The reason names both readings | Snapshot 2026-12-12 19:29 UTC, 1,330 tokens: Declining 87 → 70, Alive 558 → 575. Declining unchanged after 2.2h: 12 of 24 → 21 of 27. Frozen case 02 Declining → Alive (unconfirmed); case 08 Declining |
| 2026-12-12 | v0.3 | The main pool is the largest pool that traded in 24h and holds at least `mainPoolActiveShare` of the largest reserve, not the largest reserve overall. Wallet Check added | Discovery lists 2026-12-12: main pool changed for 0 of 287 and 0 of 279 tokens. Frozen cases unchanged. A public exchange wallet: 3 of 20 live-read tokens moved from Dormant (idle pool, 0 trades) to Alive (active pool, 64–157 trades in 24h). The Pump.fun multisig: without the share floor 1 token read a $0.1 dust pool (Exit 227,242%); with it the $3.9K pool (3.2%) |
| 2026-12-13 | v0.4 | Thin reserves with rolling trades are Unknown. Transition comparisons show the two dated observations. Daily Research describes detector groups and their limits | Frozen SATINU Alive → Unknown. Seven other frozen states unchanged. No blind labels |
| 2026-12-13 | v0.5 | Market Pulse uses all observed mints in each snapshot and displays Unknown alongside the other states. Daily Research retains the trending subset | Classification rules and the eight frozen case states are unchanged |
| 2026-12-13 | v0.6 | Market Pulse adds CoinGecko Trending as the default scope and retains All Observed as an option. The finding, state distribution, comparisons and segment rates use the selected scope | Classification rules and frozen case states are unchanged |
| 2026-12-13 | v0.7 | Market Pulse can open retained snapshots. State-card comparisons require history at least as old as the selected horizon and show the actual comparison age | Classification rules and frozen case states are unchanged |
| 2026-12-13 | v0.8 | Market Pulse falls back to the oldest earlier retained comparison when the requested horizon is unavailable and names the largest change in state share | Classification rules and frozen case states are unchanged |
| 2026-12-13 | v0.9 | [Tokens to watch](#tokens-to-watch) get a grade (Golden, Revival, Clean), a reason with the four Golden conditions and edition ranks on seven measures. Golden rows come first, so the published list can change | Classification and frozen case states unchanged. Edition of 2026-12-13 07:52 UTC, rebuilt: 1 of 4 rows Golden (PENGUIN), 3 Clean. Snapshot 10:15 UTC: 4 of 40 watchlist tokens Golden (Punch, PENGUIN, mihao, AgenC), 0 Reviving. Ordering Golden first applies to new editions |
| 2026-12-13 | v0.10 | Found by the [snapshot audit](VALIDATION.md#snapshot-audit) and the rule oracle. Reviving accepts volume after an earlier 18h without any, so a Dormant pool that trades again can be Reviving. No new participants stays empty without a pool creation time (`COV_NO_POOL_AGE`). Latest State Transitions keeps to the selected view. A Declining reason with no 6h volume says so; a Golden reason names the four check values | Reclassified history, 74,905 observations: 5 change, Alive → Reviving (first observations of pools at least a day old whose 24h volume all fell in the last 6h). Snapshot 2026-12-13 14:03 UTC: 1,338 of 1,338 states unchanged. Observations without a pool creation time: 0 of 74,905. Frozen case states unchanged |
| 2026-12-13 | v0.11 | Found by [move confirmation](#move-confirmation) and controls C1. The reserve rule compares the reserve with its highest stored reading over `reserveWindowHours` (24h), not with the previous snapshot alone, so a drop stays Declining while the reserve stays down. Reviving on a first observation needs an earlier 18h without volume; a rising rate alone no longer shows the pool was weak | History reclassified, 81,552 observations, v0.10 → v0.11: moves held at the next snapshot 919 of 1,468 → 1,002 of 1,221, went back 349 → 20; Alive → Declining held 238 of 749 → 561 of 767; Reviving moves 36 → 13. Final states: Alive 3,250 → 3,031, Declining 1,478 → 1,697. Controls C1 7 of 8 → 8 of 8 (ORCA Alive). Frozen case states unchanged |
| 2026-12-14 | v0.12 | Token Autopsy reads the main pool's trades over a time window from CoinGecko `trades/range` instead of the latest 300 trades, so the split at a move reaches back before it; the [trade window](#trade-window) is named complete when every listed trade was read (`STRUCT_WINDOW`). Stored states and scores are not computed from trades and do not move | Frozen cases replay unchanged apart from the version, 8 of 8. Live reads 2026-12-14 14:57 UTC: a Declining pool with 603 trades in 24h read completely and split 500 before / 103 after its move, compared; four busy pools stopped at the page limit (600–700 trades) and are named samples. No labels |
| 2026-12-14 | v0.13 | Golden becomes a lifecycle state (`STATE_GOLDEN`): a token that would read Alive with all four Golden checks passing reads Golden, so moves Alive → Golden and Golden → Alive are recorded and read again like any other move. Golden counts as active and as Alive in Does Golden hold Alive and Wallet Check. Applies from the first snapshot classified under v0.13; earlier observations are not reclassified | Frozen cases replay unchanged apart from the version, 8 of 8. Controls C1 verdicts unchanged on both recordings. Snapshot 2026-12-14 14:50 UTC under v0.12: 323 Alive, of which 6 pass all four checks. First v0.13 snapshot, 15:07 UTC: 9 Golden, 310 Alive, 54 Declining, 10 Zombie, 481 Dormant, 473 Unknown. No labels |
| 2026-12-15 | v0.14 | Golden takes two snapshots. A setup (`STATE_ALIVE_GOLDEN_SETUP`, state Alive) needs six checks read from CoinGecko `trades/range` and `holders_chart`: no signal, reserve ≥ `golden.minReserve`, one-way buys beating sells by `golden.flowEdge` in 1h and 6h, two-way wallets under `golden.maxTwoWay`, at least `golden.minEntries` large entries holding and holder growth of `golden.holderGrowth` over 6h. It reads Golden only if the entries hold and the reserve stays within `golden.reserveDrop` at the next snapshot; otherwise `STATE_ALIVE_GOLDEN_LOST`. The 24h wallet and buyer-ratio checks are removed. The Tokens to watch grade and Does Golden hold Alive follow the stored Golden state. Golden tokens of v0.13 have no setup and read Alive at the first v0.14 snapshot | Frozen cases: version only, see [Log](VALIDATION.md#log). Controls C1: see [Scoreboard](VALIDATION.md#scoreboard). Live counts after the first v0.14 snapshots are not yet recorded. No labels |
