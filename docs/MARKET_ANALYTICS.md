# Market and cohort analytics

How Token Pulse aggregates token readings into market, cohort and cross-screen findings. Use the stated scope, denominator and horizon when comparing results. The [calculation catalog](MATH_SPEC.md#aggregation-exposure-and-outcomes) connects each result to its screen, and the [validation ledger](VALIDATION.md) records measured checks.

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

Cohort **Active** means Golden, Alive, Reviving or Declining (`aliveStates`). A launch belongs to the cohort when its pool was first seen at launch time ([views/common.ts](../server/views/common.ts)); its age is the pool age at the snapshot. A token without a pool age is left out of every age cell, and a cell under its minimum shows its count without a share. Survival Study compares launchpads only at one age, so a younger platform is not read against an older one.

Report framing switches at `zombieShareHigh`. Cohort figures belong to Token Pulse's own sample and snapshot. They sit next to the [CoinGecko Pump.fun study](CONCEPT.md#research-baseline), never inside it.

### Daily Brief and transition scope

The Daily Brief window opens at the reader's previous visit when the browser sends one (`since`, kept in local storage, never on the server) and it lies within `briefVisit`; otherwise it covers the last 24h. Market Pulse counts lifecycle moves between two classified states. A first classification out of Unknown, or a move into Unknown, reflects data coverage rather than a lifecycle change, so the daily brief (`BRIEF_MOVES`, the latest move per token in the 24h before the snapshot, limited to tokens in the selected view), `PT_MOVES`, Latest State Transitions, the header alerts and the Token Screener Market Context transition total leave it out. Token Autopsy keeps every recorded transition. Latest State Transitions lists the newest classified moves in the 24h before the snapshot for tokens in the selected view, the same tokens the brief counts, so the card never shows a token the view leaves out.

### Tokens to watch

Each Daily Research edition lists up to `watch.rows` tokens. Each row answers two separate questions. Why to watch asks which rule put the token on the list and what keeps it short of Golden. What makes it interesting asks where the token stands against the other trending tokens in the same snapshot. The code is in [watch.ts](../server/copy/watch.ts).

**Grade.** Only watchlist tokens are graded: Reviving, or Alive with at most `watchScore` Zombie signals.

| Grade | Condition | Mark |
| --- | --- | --- |
| Golden | The stored state is Golden: a setup that held at the next snapshot | Gold ring and corner mark on the avatar, row tinted |
| Revival | Reviving and not Golden | Reviving-colored ring |
| Clean | Alive and not Golden | Alive-colored ring |

The six conditions a card lists under the reason are the [Golden checks](METHODOLOGY.md#golden-setup-and-confirmation) of the snapshot, each met, not met or not read. The edition reports how many eligible trending candidates pass the reserve check and how many were Golden, before limiting the displayed rows. Daily Research shows subsequent lifecycle states in "Since publication".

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

## Lifecycle moves by segment

Market Pulse compares sectors and launchpads by what moved, not by the snapshot's state mix, which stays in Lifecycle mix. The window is the brief's: since the last visit when it falls inside `briefVisit`, else the 24 hours before the snapshot. For each segment of the view the server counts:

- **Moved:** tokens with a move between classified states in the window (the latest move per token), of the segment's tokens, split by the state reached.
- **Held when read again:** every move of the segment in the window at its first later snapshot, held of those read again, with how many went back.

The finding above the rows names one segment per metric with both counts and the same counts across the view (`viewTotals`: every token of the view, Unclassified included, although an Unclassified segment is never compared), so a segment's share reads against the whole view and a large segment does not read as unstable by size alone. Segments below `segments.minTokens` tokens, or below `segments.minRead` re-read moves for Held, are shown dimmed and not compared. Each row opens Token Screener at the same snapshot with the segment and the window's moves (`movedSince`). Code [server/views/segments.ts](../server/views/segments.ts).

Launchpad is read from the mint suffix or the bonding-curve DEX. Token Screener shows it on the first line with its mark and the DEX of the observed pool on the second (`pool · DEX`), so a launch venue is not read as the pool's DEX. The marks are generic glyphs, not brand logos, and stay neutral so colour keeps meaning a lifecycle state.

## Does Golden hold Alive

Golden is meant to mark the strongest Alive tokens. Market Pulse tests whether they keep Alive longer ([retention.ts](../server/lifecycle/retention.ts), API `goldenHold` in `/api/pulse`). One reading per token, so a token read many times does not weigh more: its first Golden reading in Alive, else its first Alive reading, that has a later reading `goldenHold.hours` on within `goldenHold.toleranceHours`. The tokens split into Golden and other Alive, and into the same pair at Exit High only, since reserve depth is one of the Golden checks. Each group gives `k of n` still Alive at the later reading. With at least `goldenHold.minGroup` tokens in each group, a one-sided Fisher exact test asks whether Golden held more often, on the Exit High pair when it is large enough, else on all Alive (`GHOLD_SUPPORTED`, `GHOLD_NOT_SUPPORTED`). Below that, the counts are shown and no difference is claimed (`COV_GHOLD_THIN`).

The server applies this pick in SQL (`goldenPicks` in [store.ts](../server/store.ts)), so only the picked readings leave the database; `holdPicks` applies the same rule in TypeScript, and `test/golden-sql.test.ts` checks that both pick the same readings, edge values included.

This is exploratory: the current rules are re-applied to stored history, and the test was set after the data existed. Taking a token's first Golden reading may favour tokens that later stayed strong; the forward test is where a registered comparison belongs.

## Four reads

[Calculation map and UI evidence for HIST-02](MATH_SPEC.md#hist-02).

The four strip cards as four marks, so Token Screener, Wallet Check, Market Pulse and Survival Study read every token by the same questions as Token Autopsy ([regime.ts](../shared/regime.ts) for the marks, shared by server and React; [server/lifecycle/regime.ts](../server/lifecycle/regime.ts) for groups and text; [reads.tsx](../web/src/components/reads.tsx) on screen). Each mark is good, neutral, risk or not read. They are counts of readings and move no state.

| Read | Good | Risk | Not read |
| --- | --- | --- | --- |
| Who trades it | Bought-only wallets at least `accumulation.buyOnly` of 24h wallets ([Participant Breakdown](POOL_ANALYTICS.md#participant-breakdown)) | Wallets that bought and sold at least `signals.cycling` of them | No buyer and seller counts |
| Liquidity | [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) Inflow | Outflow, or LP removed | No reading about `liquidityFlow.hours` earlier |
| A day later | Of tokens in the same state and depth band, at most `regime.fadeLow` read Dormant or Unknown `strip.outcomeHours` after their first reading | At least `regime.fadeHigh` of them did, or the token is Dormant or Unknown now | Fewer than `confirmMin` tokens counted in the band and in the state |
| Does it hold | [State Durability](METHODOLOGY.md#state-durability) Holding or Settled | Unsettled | No stored run |

The band is used when it counts at least `confirmMin` tokens, otherwise the state alone. Between the cutoffs a read is neutral.

**Verdict.** Not read when fewer than `regime.minReads` of the four are read. **At risk of a state change** when at least `regime.riskMarks` read risk. **Holds steady** when none reads risk and at least `regime.steadyMarks` read good. Otherwise **Watch**.

**Outcome table.** `/api/tokens`, `/api/pulse`, `/api/survival` and `POST /api/wallet` ship `outcomes`: rows of first-reading state, depth band, state a day later and count (`outcomeTable` in [store.ts](../server/store.ts), the same pairs as the A day later card). Wallet Check groups holdings by value (`regime`, `REG_WALLET`), Market Pulse groups the tokens in view by count (`REG_SCOPE`), and Survival Study compares deep and thin pools for the active state with the most counted tokens when both bands count at least `confirmMin` (`depthText`, `REG_DEPTH`). Wallet Check adds `COV_REG_UNREAD` for holdings with too few reads. With no token read, `COV_REG_NONE`.

Observed on the 2026-12-15 history (all tokens, a day after the first reading): Alive at Exit High faded 76 of 169, at Exit Low 351 of 444; Declining 3 of 57 and 239 of 250; Zombie 2 of 20 and 55 of 58. Pool depth separates what came next more than the state alone. These counts mix launchpads and sizes and are not calibrated.

Blind spots. Who trades it uses CoinGecko's 24h counts, not the trade window, so it can differ from the strip card. The depth band is read now, while the table bands each token at its first reading. Wallet Check live reads have no Liquidity Flow or durability, so they are often Not read.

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
