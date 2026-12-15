# Generated analytical text

The server converts rule codes and snapshot values into consistent text for screens, cards and drafts. Use the [Math spec](MATH_SPEC.md) to trace the claim to its calculation and this page to find its template context, API field and rendering rules. [Architecture](ARCHITECTURE.md#storage) describes the storage layer. [Sharing research](SHARING.md#share-card-and-x-draft) owns the export contract.

## Pipeline

| Step | Work | Code |
| --- | --- | --- |
| Collect | Save pool metrics per mint on every snapshot: 15 minutes locally (`SNAPSHOT_INTERVAL_MINUTES`), hourly on Vercel | [snapshot.ts](../server/snapshot.ts) |
| Classify | Compute signals, walk the state path, keep the rule code | [zombie.ts](../server/detectors/zombie.ts), [classify.ts](../server/lifecycle/classify.ts) |
| Phrase | Choose a template by code and context, fill typed slots, skip clauses with an empty slot, check the result | [render.ts](../server/copy/render.ts), [templates.ts](../server/copy/templates.ts), [narratives.ts](../server/copy/narratives.ts) |
| Keep and serve | Store text next to its subject or render it on request | [Storage](ARCHITECTURE.md#storage) |

Observations saved before rule codes existed get a code from `legacyCode()` and a fresh reason when read. Their reserve-drop reason keeps the stored wording, because the previous reserve is not available.

## Code families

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
| `LIQ_` | [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow): a token's level, price and depth split, sides and large entries; the Liquidity map; liquidity between pools on Survival Study; the track record of earlier flows and markers | `LIQ_OUTFLOW`, `LIQ_MAP`, `LIQ_POOLS_SWITCH`, `LIQ_MARKER_HIGH` |
| `COV_` | Missing data | `COV_FIRST_WEEK` |
| `WALLET_` | Wallet Check summary, points and notes, and Liquidity risk to your holdings | `WALLET_HEADLINE_MOVED`, `WALLET_LIQ_OUT` |
| `WFLAG_` | Wallet Check: one reading behind a holding's wallet grade (state, move, flow, exit, durability, Golden) | `WFLAG_OUTFLOW` |
| `WGRADE_`, `WTREND_` | Wallet Check: a grade or trend group with its count and share of the checked value | `WGRADE_RISK`, `WTREND_SLOWING` |
| `LIMIT_`, `NOTE_`, `CARD_`, `ATTRIBUTION`, `SNAPSHOT` | Study limits, required notices, card lines, data credit and snapshot time | `NOTE_ZOMBIE` |
| `POST_` | X draft lines: the move or state, why (the rule recorded with the move), how the move held, what changed in the market, the position against the reserve, tokens to watch | `POST_WHY`, `POST_RULE`, `POST_RUN_HELD`, `POST_MARKET`, `POST_EXIT_PROBE` |
| `SHARE_` | Standalone evidence card headlines and notices for Market Pulse and Token Autopsy | `SHARE_HOT`, `SHARE_LEADERS`, `SHARE_WALLETS`, `SHARE_OUTCOME` |
| `PLAIN_`, `READ_` | States in plain words; the three steps of the lifecycle read | `PLAIN_ZOMBIE`, `READ_MKT_POSITION` |
| `ANSWER_`, `HOLD_`, `CHANGE_`, `OFTEN_`, `BASIS_`, `POSITION_`, `BACK_` | Token Autopsy answer cards: the headline, the Hold verdict, what would change it, the move type's base rate, the Basis verdict, the position line and the Liquidity verdict with the busiest wallets' sides | `HOLD_EDGE_RULE`, `BASIS_NARROW`, `BACK_OUTFLOW` |
| `DEPTH_`, `PEER_` | [Depth and category](POOL_ANALYTICS.md#depth-and-category): the token's pools and positions against the main reserve, and its depth among tokens of its category | `DEPTH_POOLS`, `DEPTH_BANDS`, `PEER_RANK`, `PEER_BAND`, `COV_PEER_THIN` |
| `REG_` | [Four reads](MARKET_ANALYTICS.md#four-reads): holdings or tokens by verdict, and deep against thin pools a day later | `REG_WALLET`, `REG_DEPTH`, `COV_REG_NONE` |
| `WHO_`, `NEXT_` | Token Autopsy [decision strip](AUTOPSY_ANSWER.md#decision-strip): who made the trade window's volume by wallet group, and what came of tokens in this state a day after their first reading in it | `WHO_LEAD`, `NEXT_QUIET`, `COV_NEXT_THIN` |
| `HOT_` | [Hot by liquidity](POOL_ANALYTICS.md#hot-by-liquidity): heat signals on a backed pool and the state beside them | `HOT_SIGNALS`, `HOT_STATE_WARN` |

## Where each text appears

For a new or revised claim, add its calculation ID in the screen element cell. For example, the `liquidity_flow` context renders [LIQ-01](MATH_SPEC.md#liq-01) and [LIQ-02](MATH_SPEC.md#liq-02), `liquidity_hot` renders [LIQ-03](MATH_SPEC.md#liq-03), and `autopsy_questions` joins [POOL-02](MATH_SPEC.md#pool-02), [TRADE-04](MATH_SPEC.md#trade-04), [HIST-01](MATH_SPEC.md#hist-01) and [STATE-03](MATH_SPEC.md#state-03).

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
| `regime` | [Four reads](MARKET_ANALYTICS.md#four-reads): Wallet Check (`REG_WALLET`), Market Pulse (`REG_SCOPE`), Survival Study (`REG_DEPTH`), and `COV_REG_UNREAD`, `COV_REG_NONE` | `regime.text` (wallet, pulse), `depthText` (survival) |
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
| `autopsy_pin` | Token Autopsy pinned-finding bar above the sources bar, shown when the page is opened with `?snapshot=&move=`. See [Pinned findings](AUTOPSY_ANSWER.md#pinned-findings) | `pin.text`, `pin.move`, `pin.newer`, `pin.current` |
| `autopsy_source` | Token Autopsy sources bar under the token strip: what is stored at the snapshot (`SRC_SNAPSHOT`), what was read from CoinGecko when the page opened (`SRC_LIVE`), the read kept with the move on a stored snapshot (`SRC_KEPT`) or that a stored snapshot has no such reads (`SRC_ARCHIVED`), and when the stored and trade-sample signal counts differ (`SRC_SCORE_DIFF`). See [Two sources on one page](AUTOPSY_ANSWER.md#two-sources-on-one-page) | `sources.text`, `sources.readAt`, `sources.trades` |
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
| `POST_TOKEN_MOVE`, `POST_LATER`, `CARD_DEK_LATER` | Token exports of a [pinned finding](AUTOPSY_ANSWER.md#pinned-findings). The card and the draft read the pinned move, not a later one. When a later move left its state, the draft names the move with its time (`POST_TOKEN_MOVE`), the card shows its reason and no snapshot grade or signals. When moves were recorded after it, the draft and the line under the card headline name the last of them (`POST_LATER`, `CARD_DEK_LATER`); the share link uses that line as its description | `GET /api/tokens/{mint}/share?snapshot=&move=`, `/api/share/token/{mint}` |
| `CARD_HEAD_GOLDEN`, `CARD_HEAD_WATCH_GRADE`, `POST_TOKEN_WATCH_GRADE`, `POST_GOLDEN_CHECKS`, `POST_CLEAN_*`, `POST_REVIVAL_CHECKS`, `POST_WATCH_*` | Token exports show the snapshot’s Golden, Clean or Revival grade. The PNG uses the same `watch.checks` as Autopsy, labels passed checks and gaps, and keeps the holder comparison separate. The X draft carries the Golden checks, the Clean signal count and gaps, or the Revival volume comparison. If clean flow is the only Clean gap, the draft shows the flow edge. Compact wording reserves space for the holder estimate, time, attribution and evidence link. | `GET /api/tokens/{mint}/share` |
| `read_what`, `read_why`, `read_position`, `read_tag` | The read on Market Pulse, Token Autopsy, Daily Research and the Token Screener preview | `read`, `tokens[].read`, `/api/tokens/:mint/read` |
| `read_position` (`READ_PROBE_*`) | Token Screener shows the approximate USD limit of the reference position’s reserve band, or explains missing reserve data. Limits are the pool reserve multiplied by the existing Exit Capacity parameters. The result is an estimate by reserve. | `tokens[].probe.impact`, `tokens[].read.position` |
| `state_tag`, `state_plain` | State cards, Autopsy state badge, plain-words box of the read | `glossary`, `read.plain` |

## Wording rules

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
