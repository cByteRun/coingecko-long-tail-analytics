# Pool and trade analytics

How Token Pulse compares pool reserves, estimates position size against reserve depth, and measures trading participation in a CoinGecko window. These are supporting readings. The [lifecycle model](METHODOLOGY.md#lifecycle-states) defines which inputs can change a recorded state. The [calculation catalog](MATH_SPEC.md#pool-depth-and-liquidity) connects these measures to the user question and screen.

## Exit Capacity

[Calculation map and UI evidence for EXIT-01](MATH_SPEC.md#exit-01).

The question is how hard it might be to sell a given amount of a short-lived token, even while trading is busy. Compare the dollar value of the proposed sale with CoinGecko’s `reserve_in_usd` for its main pool. For an illustrative example, a $1,000 sale is 50% of a $2,000 pool and reads Low. The ratio describes size relative to the pool, with sale price and future trading activity outside the calculation.

1. **Position.** With an Analyst key: the largest top holder whose label does not match `poolAccountLabel` (LP, pool, liquidity, AMM, bonding curve, vault), valued in USD or as share of supply × market cap (FDV when market cap is missing). A liquidity account holds the reserve itself, so it is never the position. Otherwise: top-10 share × market cap ÷ 10, the average top-10 position.
2. **Ratio.** Position ÷ main pool reserve.
3. **Level.** High up to `exit.high`, Medium up to `exit.medium`, Low above it, Unknown without a position or reserve, or for a ratio that is negative or not finite.

The level compares sizes. It does not simulate a sale: routing, fees and other pools change a real outcome, and every Exit text says it is an estimate by reserve.

**Two positions, one rule.** Token Autopsy sizes the top holder. The Token Screener table and tiles (**Position vs. reserve**, `probe` on each row), its preview read and a second marker in Autopsy size a reference position of `positionProbeUsd` (`probeExit` in [exit.ts](../server/exit.ts)). Both use `exitLevel`, the only place the limits are applied. The Autopsy Exit Capacity card displays both positions as separate bars on a 0–100% scale with the exact share printed even above 100% and shows the source of the holder estimate. They can differ for one token: a top holder worth less than the reference position reads better, a larger one reads worse. So every label names its position: `READ_TAG_EXIT` "Top holder: Exit …", `READ_TAG_PROBE` "$1K position: Exit …", and the Screener position badge names the reference size and shows its share of reserve.

**Exit Capacity scale.** Under the two position markers, Autopsy shows approximate USD boundaries from the current main pool reserve multiplied by the existing High and Medium limits. The API sends these values as `exit.positionBands`. The Lifecycle Story links to Token Screener with the same sector, or uses the same launchpad or lifecycle state when the sector is unavailable.

**Exit over time.** Token Autopsy holds the same position (the holder estimate, or the reference position when there is none) against the main pool reserve at the observation before the last recorded move, or at the first recorded observation, and against the reserve now (`exitTrend` in [exit.ts](../server/exit.ts), API `exit.trend`). When the level falls the text says the exit narrowed, when it rises that it widened; a reserve move under `liquidityEvent` reads as a reserve that held. The position value is held fixed, so the change comes from the reserve alone; a holder who sold or bought in between is not seen. The [forward test](VALIDATION_FORWARD.md#forward-test) counts the same change for the reference position across every locked pool.

**Market level.** The read on Market Pulse and Daily Research sizes a reference position of `positionProbeUsd` against every Zombie reserve in the view and counts how many pass `exit.high` and `exit.medium`, with the median Zombie reserve. It describes the pools, not any holder.

Blind spots. Only the main pool's reserve counts, so a token that trades across many pools and exchanges reads lower than its real depth. An unlabeled exchange or custody wallet counts as a holder. Autopsy reads top holders at request time with a one-hour cache, while the reserve comes from the snapshot. The [validation ledger](VALIDATION_CASES.md#discrepancies) lists the cases where this showed.

## Liquidity Flow

[Calculation map for reserve change](MATH_SPEC.md#liq-01) and [the estimated LP split](MATH_SPEC.md#liq-02).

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

## Depth and category

Pool depth appears in the main Token Autopsy view. Category map opens on demand and compares the token with its snapshot peers ([depth.ts](../server/lifecycle/depth.ts), [depth.tsx](../web/src/components/depth.tsx), API `depth`, `category`). Text and charts only; the classifier reads neither.

**How deep is its pool?** Where the token launched and the pools it trades in now, by CoinGecko `reserve_in_usd` for the token pools used in [Pool Migration](#pool-migration). Each segment is that pool’s positive USD reserve divided by the sum across pools read. The stored main pool supplies the fallback when supplemental pools are unavailable. [POOL-03](MATH_SPEC.md#pool-03) owns the screen mapping. Positions of `depthMap.ladderUsd` and the holder-sized position of [Exit Capacity](#exit-capacity) are drawn as a share of the main pool reserve on a log axis, with the Exit bands: within `exit.high` of the reserve High, within `exit.medium` Medium, above that Low. In narrow Autopsy panels, rows give the same sizes, reserve shares and bands with dashed threshold markers. The card shows the High and Medium USD limits from `depth.bands` and labels a missing main reserve. The pool-depth PNG can use the `DEPTH_BANDS` caption.

**Category map.** Every token of the same sector with a pool reserve in this snapshot, or of the same launchpad when the token is Unclassified or its sector has fewer than `confirmMin` such tokens. The map plots up to `depthMap.peerTokens` of them by 24h volume, always with this token: main pool reserve across, 24h volume ÷ reserve up, both log scale, axes from the 2nd to the 98th percentile; colour is state, size 24h wallets. Dashed lines mark the reserve from which the `positionProbeUsd` position reads Exit High and Medium. `PEER_RANK` counts the tokens with a deeper main pool. `PEER_BAND` counts, at this token's depth band and at the opposite one (High against Low), how many read Golden, Alive or Reviving; `PEER_BAND_ONE` when only its own band has `confirmMin` tokens. Fewer than `confirmMin` tokens in the category: `COV_PEER_THIN`.

**In Token Screener.** The side panel shows both for the selected token from `GET /api/tokens/:mint/depth` (the snapshot rows, CoinGecko's pools of the mint without candles, and the token's stored or cached CoinGecko categories, so the category matches Token Autopsy). Picking a token on the category map opens it in the panel. Above the table, **Liquidity by DEX** draws the tokens of the current view as dots on one lane per DEX (the six with the most reserve, then Other), placed by main pool reserve on a log scale, coloured by state and sized by 24h volume, with the reserve where the `positionProbeUsd` position reads Exit High and Medium; each lane ends with its reserve now and its net change over `liquidityFlow.hours` for tokens read both times, with Inflow, Outflow and LP removed counts. It is computed in the browser from the rows of the view and carries no generated text.

Observed on 2026-12-15 for Meme: 16 of 21 tokens at Exit High read Golden, Alive or Reviving, and 72 of 335 at Exit Low. One snapshot, not a rate over time.

Blind spots. The category is CoinGecko's sector or the launchpad, not a curated list. Pools of other quote tokens and pools CoinGecko does not index are missing from the depth bar. Reserve is a USD reading, not depth at a price, so a position's share is an estimate by reserve.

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

**2. Trade window split at the move.** <a id="trade-window"></a>From v0.12 Token Autopsy reads the trades of the main pool from CoinGecko `pools/{pool}/trades/range` over the last `tradeWindow.hours` (24h), reaching back to `tradeWindow.beforeMoveHours` (6h) before a move inside `tradeWindow.maxHours` (48h), paged by cursor, at most `tradeWindow.pages` pages of 100 trades, newest first, and paging stops before the page's evidence wait runs out. The window ends at the latest completed minute. Its start uses the same clock so reads for one pool and move within that minute share a request key. When the cursor ends, the window is **complete**: every trade CoinGecko lists for it was read, and the one-window line says so (`STRUCT_WINDOW`). CoinGecko can list fewer trades than the pool's 24h transaction count (one Declining pool on 2026-12-14: 11 listed against 294 transactions), so complete means complete as listed. A busy pool fills the page limit first and its window covers only the newest trades; it is named a sample (`STRUCT_SAMPLE`), as is evidence kept with a move and the `pools/{pool}/trades` sample (up to 300 trades) used when the range cannot be read, as in keyless mode. API `sources.trades` gives `source` (`window` or `sample`), `complete` and `windowFrom`. The trades are split at the move time when each side holds at least `structure.windowMinTrades` trades; otherwise it is read as one window and the text says it describes trading now (`COV_STRUCT_AFTER`). The two sides are **compared** only when each holds at least `structure.compareMinTrades` trades. Below that the sample is read as one window, the side sizes are printed, and the text says who traded is not compared around the move (`COV_STRUCT_THIN`, `STRUCT_BRIEF_THIN`): in a small side the busiest wallets' share is high by count alone. A compared split always prints both sample sizes (`STRUCT_BRIEF_SPLIT`).

**Material to the move.** `structure.material` is the line the first block of Token Autopsy shows under Who traded, and is set only when trading evidence changes how to read the move: the main pool changed between stored readings (`STRUCT_POOL_CHANGED`), a pool measure changed at the move (`STRUCT_AT_MOVE`), or the busiest wallets' share moved by `structure.changeMin` or more between two compared sides. Otherwise the first block leaves who traded to the Trading Structure card. Each window gives its bounds, size, the share of volume made by the five busiest wallets, wallets that both bought and sold and their volume share, and **one-way repeat wallets**: at least `structure.oneWayTrades` trades, all buys or all sells (`STRUCT_ONE_WAY`). Each window links the largest trade of its busiest, a two-sided and a one-way repeat wallet on Solscan; a transaction that fits more than one is shown once. Two-sided trading can be market making, arbitrage or ordinary trading, and one-way repeats can be a split order or several separate decisions: the sample cannot tell, so no role is named.

**On screen.** The card leads with the first generated line as its finding; the other lines open on request. Under it, two panels. Who made the volume draws the three volume shares of the trade sample on a 0–100% bar, with the window before the move as a hollow dot when the sample splits, and a tick at the concentration cutoff (`signals.concentration`) on the five-busiest-wallets bar. Measures behind the state draws the Zombie Detector readings the pool measures stand for (Volume ÷ reserve 24h for turnover, Trades per wallet 24h for repetition, Wallets of the last 6h ÷ 24h for no expansion, and the cycling share of wallets from the signal itself) against their cutoffs: the tick is the cutoff, a full bar twice it, and fired or not fired is the signal's own `hit` from the API, never recomputed in the browser. Before → At move prints beside each reading when a move is recorded. The remaining pool measures are compact readings below. Without a recorded move only Now is drawn.

**Pool change.** From v0.11 each observation stores its main pool (`metrics.pool`). When the readings before, at and after the move name different pools, the text says so first (`STRUCT_POOL_CHANGED`) and the comparison spans two pools: part of the move can come from reading a different pool. Observations stored before v0.11 have no pool, so no change is claimed for them.

**Shell.** The Key insights rail and the Market Pulse lead show the Featured move (`latestMove` in `/api/pulse`, picked by `featuredMove` in [pulse.ts](../server/views/pulse.ts)): among moves in the window that a later snapshot read again and that held, the one whose token moved the fewest times in the window, then into Zombie, Dormant, Reviving, Declining, Alive in that order, then the deepest main pool; without a held move, the first read again, else the newest. The pick orders moves and sets no cutoff. It shows with its reason and the token's State Durability. On a token, the rail names the route by case (Move → Why → Evidence → Outcome, or State → Signals → Trades & pools → History) and counts the state's run in later snapshots and hours; the durability level stays in the State Durability card.

**Wallet path.** Wallet Check links each holding that changed state to its State Durability and Trading Structure in Token Autopsy and to the token on Solscan, and shows the coverage of the checked value: snapshot reads with history, live reads without it, and holdings with no pool. Only snapshot reads can show a move.

These measures explain a move in Token Autopsy only; the classifier does not read them. They join a state rule only after checks on controls and frozen moves.

## Participant Breakdown

Token Screener's side panel splits the main pool's 24h wallets by side (`walletSides` in [participants.ts](../shared/participants.ts)): **Bought only**, **Bought and sold** and **Sold only**, as shares of the CoinGecko 24h wallet count. A wallet that both bought and sold counts once among wallets and once among buyers and sellers, so bought and sold = buyers + sellers − wallets. That share is the value of the “Same wallets buy and sell” Zombie signal, and the panel names its `signals.cycling` cutoff. Without buyer or seller counts the panel says so. It describes observed trading: a wallet that trades both ways can be a market maker, an arbitrage route or a holder who sold part, so no role is named. Trade-level shares (top-5 wallets, two-sided and one-way repeat wallets by volume) are in Token Autopsy [Trading structure](#trading-structure).

## Accumulation pattern

A Token Screener filter and preset (`pattern=Accumulation`) and a tag in Participant Breakdown (`isAccumulation` in [participants.ts](../shared/participants.ts)). A token shows the pattern when it is in an active state (Golden, Alive, Reviving or Declining), its main pool had at least `accumulation.wallets` wallets in 24h, **Bought only** is at least `accumulation.buyOnly` of them, and bought-only wallets are at least `accumulation.ratio` times sold-only wallets. It counts sides of observed trading from CoinGecko wallet, buyer and seller counts. It does not size wallets, so it does not say whales bought, and no state rule reads it. In the 2026-12-14 15:07 UTC snapshot 20 of 1,337 observed tokens showed it (5 Golden, 12 Alive, 3 Declining). For wallet sizes, Token Autopsy lists the [top traders in the window](#top-traders-in-the-window).

## Top traders in the window

Token Autopsy's Top wallets by volume card ranks the wallets of the trades it read (the [trade window](#trading-structure) from CoinGecko `trades/range`, or the sample when the range is not available) by USD volume and lists the first `traders.rows` (`topTraders` in [traders.ts](../server/lifecycle/traders.ts), API `traders`). For each wallet: USD bought and sold in the window, the net, buy and sell counts, its share of window volume and, when it is among CoinGecko's ten largest holders now (`tokens/{mint}/top_holders`, Analyst key), its rank, share of supply and value. Missing holder fields stay unread. The volume share uses all trades in the read window, including trades by wallets below the displayed rank cutoff. A wallet whose net is within `traders.evenShare` of its own window volume **bought and sold about the same**: its trades moved volume without changing its position much. The text counts the three sides, the even wallets' share of volume and how many listed wallets match the current top ten holders, when that read is available.

Blind spots. Window totals are not profit: CoinGecko `tokens/{mint}/top_traders` answered 404 for this key on 2026-12-14, so no PnL is read. A busy pool hits the page limit and the window becomes a sample, named in the text (`TRADERS_SAMPLE`). The top-holder list holds ten wallets, so "Not in top 10" says nothing about smaller holdings. A wallet address is a route, not a person: one trader can use many wallets and an aggregator routes many traders through one. Each listed wallet also carries a group from the Golden rule: a large entry that held, two-way, or neither. No role is named.

## Holders over time

Token Autopsy reads the token's holder count from CoinGecko `tokens/{mint}/holders_chart` over the last `holders.days` with an Analyst key (`holdersSeries` in [holders.ts](../server/lifecycle/holders.ts), API `holdersHistory`, `holdersChange`, `holdersChange6h`). The 6h and 24h change compares the newest reading with the newest one at least that old; without one the change is empty. The Holders figure in the token profile shows the newest reading and its 24h change. The Golden holder-growth check reads the same series at the setup ([Golden setup and confirmation](METHODOLOGY.md#golden-setup-and-confirmation)); no other state rule reads it. Beside a move it is evidence, for example volume that grows while holders stay flat. CoinGecko `tokens/{mint}/top_traders` answered 404 for this key on 2026-12-14, so trader PnL is not shown.
