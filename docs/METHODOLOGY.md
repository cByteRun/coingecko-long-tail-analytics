# Token Pulse methodology

The [Math spec](MATH_SPEC.md) maps each shipped finding from CoinGecko input to formula, interpretation, user question and screen. This page specifies the analytical model in detail, including rule precedence, parameters, missing inputs and known blind spots. The [validation ledger](VALIDATION.md) records how the checks hold up.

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

## Detailed specifications

[Product focus](PRODUCT_FOCUS.md) sets the scope. The [Math spec](MATH_SPEC.md) maps CoinGecko inputs through the formulas and interpretations to the reader's question and screen. The documents below own the detailed rules for each kind of evidence.

| Document | Owns |
| --- | --- |
| [Pool and trade analytics](POOL_ANALYTICS.md) | Reserve flow and LP estimates, heat, Exit Capacity, pool migration, depth peers and trade-window behavior |
| [Market and cohort analytics](MARKET_ANALYTICS.md) | Cohort and segment denominators, watch ranks, historical Golden comparison and Four reads |
| [Token Autopsy](AUTOPSY_ANSWER.md) | Pinned events, evidence provenance, around-move comparisons, answer rules and the Decision strip |
| [Lifecycle Feed](LIFECYCLE_FEED.md) · [Daily Research](DAILY_RESEARCH.md) | How the two screens select, present and publish the same stored events |

**Section links for earlier references**

- <a id="exit-capacity"></a>[Exit capacity](POOL_ANALYTICS.md#exit-capacity) · <a id="liquidity-flow"></a>[Liquidity flow](POOL_ANALYTICS.md#liquidity-flow) · <a id="hot-by-liquidity"></a>[Hot by liquidity](POOL_ANALYTICS.md#hot-by-liquidity) · <a id="pool-migration"></a>[Pool migration](POOL_ANALYTICS.md#pool-migration) · <a id="depth-and-category"></a>[Depth and category](POOL_ANALYTICS.md#depth-and-category) · <a id="trading-structure"></a>[Trading structure](POOL_ANALYTICS.md#trading-structure) · <a id="trade-window"></a>[Trade window](POOL_ANALYTICS.md#trade-window) · <a id="participant-breakdown"></a>[Participant breakdown](POOL_ANALYTICS.md#participant-breakdown) · <a id="accumulation-pattern"></a>[Accumulation pattern](POOL_ANALYTICS.md#accumulation-pattern) · <a id="top-traders-in-the-window"></a>[Top traders in the window](POOL_ANALYTICS.md#top-traders-in-the-window) · <a id="holders-over-time"></a>[Holders over time](POOL_ANALYTICS.md#holders-over-time)
- <a id="market-and-cohort-findings"></a>[Market and cohort findings](MARKET_ANALYTICS.md#market-and-cohort-findings) · <a id="tokens-to-watch"></a>[Tokens to watch](MARKET_ANALYTICS.md#tokens-to-watch) · <a id="lifecycle-moves-by-segment"></a>[Lifecycle moves by segment](MARKET_ANALYTICS.md#lifecycle-moves-by-segment) · <a id="does-golden-hold-alive"></a>[Does Golden hold Alive](MARKET_ANALYTICS.md#does-golden-hold-alive) · <a id="four-reads"></a>[Four reads](MARKET_ANALYTICS.md#four-reads) · <a id="the-lifecycle-read"></a>[The lifecycle read](MARKET_ANALYTICS.md#the-lifecycle-read)
- <a id="pinned-findings"></a>[Pinned findings](AUTOPSY_ANSWER.md#pinned-findings) · <a id="the-event-record"></a>[The event record](AUTOPSY_ANSWER.md#the-event-record) · <a id="two-sources-on-one-page"></a>[Two sources on one page](AUTOPSY_ANSWER.md#two-sources-on-one-page) · <a id="the-lifecycle-story"></a>[The lifecycle story](AUTOPSY_ANSWER.md#the-lifecycle-story) · <a id="questions-to-the-move"></a>[Questions to the move](AUTOPSY_ANSWER.md#questions-to-the-move) · <a id="margins-to-the-next-state"></a>[Margins to the next state](AUTOPSY_ANSWER.md#margins-to-the-next-state) · <a id="golden-over-time"></a>[Golden over time](AUTOPSY_ANSWER.md#golden-over-time) · <a id="answer-cards"></a>[Answer cards](AUTOPSY_ANSWER.md#answer-cards) · <a id="decision-strip"></a>[Decision strip](AUTOPSY_ANSWER.md#decision-strip)
- <a id="lifecycle-feed"></a>[Lifecycle feed](LIFECYCLE_FEED.md#events)
- <a id="the-current-read"></a>[The current read](DAILY_RESEARCH.md#the-current-read)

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

[Calculation map and UI evidence for STATE-01](MATH_SPEC.md#state-01).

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

[Calculation map and UI evidence for STATE-02](MATH_SPEC.md#state-02).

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

## Wallet Check

The question is the one Autopsy asks of a token, asked of a wallet: which tokens I hold or watch are at risk — Zombie or Declining, losing liquidity, or at Low Exit Capacity — and how large is each position next to its main pool reserve now and about 6h earlier?

1. **Holdings.** CoinGecko `onchain/wallets/{address}/balances` lists up to `wallet.holdingsRead` Solana holdings by USD value. The address arrives in a POST body, is never logged or stored, and the cached response drops it.
2. **Base assets.** Native SOL and the mints in `walletBase` (wrapped SOL, USDC, USDT) are counted in the wallet value and get no lifecycle state.
3. **Trusted price.** A holding whose token has less than `wallet.minReserve` in all pools is left out: its USD value rests on a price that a few dollars can set.
4. **Checked tokens.** The `wallet.tokensMax` largest remaining tokens are checked. Smaller ones are counted as beyond the limit.
5. **Moves first.** A holding read from the snapshot whose token's last recorded move between classified states falls within `wallet.movedHours` of the snapshot is a **moved** holding. When any holding moved, the headline gives their share of the checked value (`WALLET_HEADLINE_MOVED`) and one point per move names it with its time; otherwise the headline falls back to the state and Exit Capacity mix. Each snapshot holding also carries its [State Durability](#state-durability) level. Live reads have no history, so they never count as moved.
6. **State.** A token in the latest snapshot keeps its stored state, rule code, reason and signal count. Any other token is read live from its main pool and classified with the same rules and no previous observation (see [When data is missing](#when-data-is-missing)). A token without a Solana pool gets no state.
7. **Position.** Position value ÷ main pool reserve, with the levels of [Exit Capacity](POOL_ANALYTICS.md#exit-capacity). Here the position is the wallet's own, not the largest holder's.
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

<a id="pipeline"></a>
<a id="code-families"></a>
<a id="where-each-text-appears"></a>
<a id="share-card-and-x-draft"></a>
<a id="wording-rules"></a>

[Generated analytical text](GENERATED_TEXT.md) describes rendering, [code families](GENERATED_TEXT.md#code-families), [API fields and screen elements](GENERATED_TEXT.md#where-each-text-appears), [share output](SHARING.md#share-card-and-x-draft) and [wording rules](GENERATED_TEXT.md#wording-rules). See [Architecture](ARCHITECTURE.md#generated-text-storage) for persistence.

## Move confirmation

A recorded move between two classified states is read against the token's next stored observation ([confirm.ts](../server/lifecycle/confirm.ts)): **held** when it keeps the new state, **went back** when it returns to the state the move left, **moved on** when it reaches a third state, **pending** when there is no later observation or it is Unknown. States are taken as recorded, so a methodology change inside the window is not reapplied. Market Pulse counts moves of tokens in view since the brief start; Token Screener counts moves of tokens in the snapshot over 24h. Both texts name the population (`CONF_SUMMARY`, `CONF_WEAKEST`: CoinGecko trending, all observed or Snapshot Watchlist tokens), since the same move type counted over another sample gives another rate, and each row shows how many later snapshots kept the current state (`held`). A held move says the move was not snapshot noise; it does not say the state was right. `pnpm validate:moves` prints the table over the whole stored history.

## Golden setup and confirmation

[Calculation map and UI evidence for TRADE-03](MATH_SPEC.md#trade-03).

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

The move in focus (a [pinned](AUTOPSY_ANSWER.md#pinned-findings) move, else the last classified one) gets three readings, each with its own time, in `durability.outcome`. **The next snapshot** says what that one reading showed and how many hours after the move it came (`DUR_MOVE_*`, `move.next`); with snapshots about 15 minutes apart it is one short reading, and the text says so. **A later move** names the moves recorded after it, the newest with its time (`DUR_LATER`, `move.later`), so an older finding shows that the token has moved on. **The base rate** is the move type's count below. Market Pulse's featured move reads the same three for that move, not for a later move of the token.

Two counts sit beside the level. The last move's own outcome follows [Move confirmation](#move-confirmation) (held, went back, moved on, pending). The base rate counts every move of the same type of all observed tokens over the stored history up to the viewed snapshot, states as recorded, as held at the next snapshot `k of n`, and its text names that sample (`DUR_BASE`); below `confirmMin` moves read again it is withheld. Move Confirmation on Market Pulse counts only the view since the brief start, so the two rates differ for the same move type ([Reading guide](READING_GUIDE.md#why-two-figures-differ)). These are counts of snapshots and moves, not a probability that the state will last. States recorded under older versions enter the base rate as recorded, so the rate mixes versions until the history is reclassified.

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
| 2026-12-13 | v0.9 | [Tokens to watch](MARKET_ANALYTICS.md#tokens-to-watch) get a grade (Golden, Revival, Clean), a reason with the four Golden conditions and edition ranks on seven measures. Golden rows come first, so the published list can change | Classification and frozen case states unchanged. Edition of 2026-12-13 07:52 UTC, rebuilt: 1 of 4 rows Golden (PENGUIN), 3 Clean. Snapshot 10:15 UTC: 4 of 40 watchlist tokens Golden (Punch, PENGUIN, mihao, AgenC), 0 Reviving. Ordering Golden first applies to new editions |
| 2026-12-13 | v0.10 | Found by the [snapshot audit](VALIDATION.md#snapshot-audit) and the rule oracle. Reviving accepts volume after an earlier 18h without any, so a Dormant pool that trades again can be Reviving. No new participants stays empty without a pool creation time (`COV_NO_POOL_AGE`). Latest State Transitions keeps to the selected view. A Declining reason with no 6h volume says so; a Golden reason names the four check values | Reclassified history, 74,905 observations: 5 change, Alive → Reviving (first observations of pools at least a day old whose 24h volume all fell in the last 6h). Snapshot 2026-12-13 14:03 UTC: 1,338 of 1,338 states unchanged. Observations without a pool creation time: 0 of 74,905. Frozen case states unchanged |
| 2026-12-13 | v0.11 | Found by [move confirmation](#move-confirmation) and controls C1. The reserve rule compares the reserve with its highest stored reading over `reserveWindowHours` (24h), not with the previous snapshot alone, so a drop stays Declining while the reserve stays down. Reviving on a first observation needs an earlier 18h without volume; a rising rate alone no longer shows the pool was weak | History reclassified, 81,552 observations, v0.10 → v0.11: moves held at the next snapshot 919 of 1,468 → 1,002 of 1,221, went back 349 → 20; Alive → Declining held 238 of 749 → 561 of 767; Reviving moves 36 → 13. Final states: Alive 3,250 → 3,031, Declining 1,478 → 1,697. Controls C1 7 of 8 → 8 of 8 (ORCA Alive). Frozen case states unchanged |
| 2026-12-14 | v0.12 | Token Autopsy reads the main pool's trades over a time window from CoinGecko `trades/range` instead of the latest 300 trades, so the split at a move reaches back before it; the [trade window](POOL_ANALYTICS.md#trade-window) is named complete when every listed trade was read (`STRUCT_WINDOW`). Stored states and scores are not computed from trades and do not move | Frozen cases replay unchanged apart from the version, 8 of 8. Live reads 2026-12-14 14:57 UTC: a Declining pool with 603 trades in 24h read completely and split 500 before / 103 after its move, compared; four busy pools stopped at the page limit (600–700 trades) and are named samples. No labels |
| 2026-12-14 | v0.13 | Golden becomes a lifecycle state (`STATE_GOLDEN`): a token that would read Alive with all four Golden checks passing reads Golden, so moves Alive → Golden and Golden → Alive are recorded and read again like any other move. Golden counts as active and as Alive in Does Golden hold Alive and Wallet Check. Applies from the first snapshot classified under v0.13; earlier observations are not reclassified | Frozen cases replay unchanged apart from the version, 8 of 8. Controls C1 verdicts unchanged on both recordings. Snapshot 2026-12-14 14:50 UTC under v0.12: 323 Alive, of which 6 pass all four checks. First v0.13 snapshot, 15:07 UTC: 9 Golden, 310 Alive, 54 Declining, 10 Zombie, 481 Dormant, 473 Unknown. No labels |
| 2026-12-15 | v0.14 | Golden takes two snapshots. A setup (`STATE_ALIVE_GOLDEN_SETUP`, state Alive) needs six checks read from CoinGecko `trades/range` and `holders_chart`: no signal, reserve ≥ `golden.minReserve`, one-way buys beating sells by `golden.flowEdge` in 1h and 6h, two-way wallets under `golden.maxTwoWay`, at least `golden.minEntries` large entries holding and holder growth of `golden.holderGrowth` over 6h. It reads Golden only if the entries hold and the reserve stays within `golden.reserveDrop` at the next snapshot; otherwise `STATE_ALIVE_GOLDEN_LOST`. The 24h wallet and buyer-ratio checks are removed. The Tokens to watch grade and Does Golden hold Alive follow the stored Golden state. Golden tokens of v0.13 have no setup and read Alive at the first v0.14 snapshot | Frozen cases: version only, see [Log](VALIDATION.md#log). Controls C1: see [Scoreboard](VALIDATION.md#scoreboard). Live counts after the first v0.14 snapshots are not yet recorded. No labels |
