# Token Autopsy evidence and answer cards

Token Autopsy explains which rule recorded the state or move, whether pool liquidity backs it, who traded and what the next reading showed. The [main view](#decision-strip) pairs the recorded move with reserve and wallet evidence. [Pinned findings](#pinned-findings) preserve the observation and move, and [evidence sources](#two-sources-on-one-page) distinguish stored and supplemental reads. The [Math spec](MATH_SPEC.md) connects each reading to the user question and its calculation.

The first answer cards were implemented in [answer.ts](../server/lifecycle/answer.ts), [backing.ts](../server/lifecycle/backing.ts) and [answer.tsx](../web/src/components/answer.tsx). The design notes and case study below describe that earlier layout.

The **On this screen** index follows the current section as you scroll. On phones it sits below the snapshot metrics. Its section links include the wallet map, lifecycle story, rule audit, watch grade when available and Exit Capacity. On desktop, **This token over time** is a separate sidebar block with seven numbered evidence links. The outcome horizon, durability run, launchpad and pool count, and category rank come from the open observation. **On this screen** highlights the current section as you scroll. The token summary uses labeled GeckoTerminal and Solscan buttons with their logos. On phones the summary places price, market cap, 24h volume, liquidity, Liquidity Flow and holders in two columns. The four answer cards follow in one column. In a narrow **How deep is its pool?** card, position rows show reserve shares and Exit bands, including the holder-sized position when available.

The header exit tag uses the fixed example sale. **Exit Capacity** compares that sale and, when available, an estimated holder sale against the main pool’s value. **Has selling room changed?** holds the sale size fixed against the earlier and current pool values. [EXIT-01](MATH_SPEC.md#exit-01) owns the calculation.

## The three questions

| Card | Question | Answers with | Reads from |
| --- | --- | --- | --- |
| **1 · Hold** (lead) | Does the state hold, and what would change it? | A hold verdict, the run, the nearest rule to a change and how often this kind of move held | `durability`, `margins`, `revisit`, `questions.rows[next]`, `token.code`, `token.score`, `sample.score` |
| **2 · Basis** (supporting) | What is the state made of? | A basis verdict for the trading behind the state and the one figure that decides it | `token.signals`, `structure.sample`, `poolActivity.verdict`, `questions.rows[reserve]`, `goldenHistory`, `exit` |
| **3 · Liquidity** (supporting) | Does liquidity back it? | LP removed, Draining, Thin for its volume, Not read, Filling, Price-led or Steady; the five busiest wallets' net buys or sells; the reference position against the reserve | `liquidity` (Liquidity Flow), `metrics` (turnover), `traders`, `exit` |

The page headline joins both: **`{state}` that `{hold verdict}`, on `{basis verdict}`. Changes if `{nearest rule}`.** It keeps the screen question: why did this token move, does liquidity back it, who traded around it, and did the move hold. The Liquidity card does not change the headline. With no move, card 1 reads the state's run instead of the move.

Both cards describe readings. They give no probability, forecast or advice ([wording rules](GENERATED_TEXT.md#wording-rules)).

## Why these two: what the cases share

Eleven real tokens were read from the running server at snapshot 2084 (2026-12-14 03:07 UTC, `v0.11`, Pro source), picked to cover every state and the common move types. The findings differ, but every case is answered by the same three readings:

1. **Is the state still the same reading, and how close is it to a cutoff?** Durability, the move's next-snapshot outcome, margins.
2. **Who and what makes the activity behind it?** Zombie signals, the five busiest wallets, the pool shift, the reserve.
3. **What would change the reading?** The nearest rule with its value and cutoff, or the missing input.

Readings 1 and 3 form card 1. Reading 2 forms card 2, and its liquidity part, with the position, card 3. Exit Capacity sits in a card as one line: in this sample the top holder's position was Exit Low in 8 of the 10 tokens with a holder read, so it rarely tells tokens apart. The `positionProbeUsd` reference and the change since the move do.

## The rules

Hold checks, in order: Not readable, Too early, Flipping, At the edge, Settled, Holding. Basis checks, in order: Pool emptied, No trading, Not readable, Same wallets churn, Moved or faded, Few wallets, Broad, Mixed. Liquidity checks, in order: LP removed, Draining, Thin for its volume, Not read, Filling, Price-led, Steady. Exact conditions, codes and the `answer.edgeRoom` parameter: [Answer cards](#answer-cards).

Two choices differ from the first draft of this page. Flipping reads only durability `Unsettled`: a move that went back adds to that churn count, and one reversal alone is not churn. Too early reads durability `New` or `Unknown`; a pending outcome alone does not make it, since a run with later snapshots has an outcome to read.

## Visual language

The same layout for every token, so a reader learns it once. As built in [answer.tsx](../web/src/components/answer.tsx):

- **Verdict pill.** One word per card, coloured on one scale for both cards by the server's `tone`: firm (Settled, Broad), neutral (Holding, Mixed), watch (At the edge, Flipping, Too early, Few wallets, Moved or faded), weak (Same wallets churn, Pool emptied, No trading), grey (Not readable). The colour says how much to rely on the reading, not whether the token is good.
- **Run toward Settled (Hold).** One bar: the run's snapshots and hours against `durability.settledSnapshots` and `durability.settledHours`, the shorter of the two. Hidden when the token is Flipping.
- **Nearest rule (Hold).** One bar for the margin nearest to a change: value, cutoff and room, as Margins prints them; red when the reading is at or past its cutoff. Zombie draws its five signals instead, with the stored and sample counts.
- **Who made the volume (Basis).** Two bars from the trade sample read now: the five busiest wallets' share with the `signals.concentration` tick, and the share of wallets that bought and sold. They overlap, so they are not stacked.
- **Position line (Basis, or Liquidity when it shows).** The `$1K` reference and the top holder's Exit level, estimate by reserve. The Liquidity card's `BACK_POSITION` replaces the Basis line.
- **Proof links.** Each card ends with links to the blocks that prove it: State Durability, Distance to the next state, Trading structure, Pool migration, Golden checks, Exit Capacity.

React draws these from API figures and adds no conclusion of its own.

## Mapping to the page

| Section on the page | Hold | Basis |
| --- | --- | --- |
| Move (what changed, the rule) | Move in focus, Too early | — |
| Market (faded or moved, fewer traders, reserve) | — | `BASIS_MOVED_*`, `BASIS_FADED`, `BASIS_EMPTIED_*` |
| Evidence (trades and pools, Solscan) | — | Proof links |
| Why now (signals behind the state) | `HOLD_EDGE_SAMPLE`, `CHANGE_ZOMBIE` | `BASIS_CIRCULAR`, `BASIS_MIXED` |
| Outcome (later snapshots) | Run bar, How often | — |
| State Durability | Verdict | — |
| Margins to the next state | Nearest rule bar, Changes if | — |
| Trading structure | — | `BASIS_NARROW`, volume bars |
| Golden over time | — | `BASIS_BROAD` |
| Exit Capacity | — | Position line |

## Real cases

Snapshot 2084, 2026-12-14 03:07 UTC, `v0.11`. Trade samples read at about 03:21 UTC. Verdicts first applied by hand to the served API fields, then checked against `answerCards` on the same fields; the FATHER and Win rows follow the implemented rules where the draft differed. Agent review, not a hand label. Live tokens move: by 03:39 UTC BROK and snowball had moved from Zombie to Alive, and the cards read them as Flipping and Too early.

| Token | State (rule) | Card 1 · Hold | Card 2 · Basis | Changes if |
| --- | --- | --- | --- | --- |
| MIHAO | Alive, from Declining | Holding: 40 snapshots, 10.7h; Settled needs 12h. Declining → Alive held 412 of 533 | Broad: Golden in 109 of 109 snapshots. Top holder 78% of reserve, Exit Low; `$1K` High | Reserve falls 30% from its 24h high; now −7.9% |
| Fartcoin | Alive, from Declining | Holding: 2 snapshots, 0.5h; 2 moves in 24h | Few wallets: top 5 made 91% of the sample, while the watch grade is Clean | 6h rate falls to 0.50× of 24h; now 0.75×. Repeating trades at 0.94× threshold |
| BOME | Declining (hold) | Holding: 32 snapshots, 8.3h | Few wallets: top 5 made 96% of the sample. Top holder above the reserve | Leaving needs a 0.75× rate; now 0.57× |
| PUNCH | Declining (volume) | Holding: 28 snapshots, 7.3h | Moved or faded: trading left the main pool and fell across pools | No 6h volume in the main pool; leaving needs 0.75× |
| BROK | Zombie, from Alive | Flipping: 3 moves in 1.4h | Same wallets churn: 24h volume 33× reserve, 51% two-sided, 77% recent | Sample read now counts 2 of 5: one signal short of leaving |
| snowball | Zombie | Holding: no recorded move, 21 snapshots, 5.5h | Same wallets churn: 93% recent, 59% two-sided, 6.9 trades per wallet | Fewer than 3 signals; strongest at 1.3× |
| FATHER | Reviving, from Declining | Too early: no later reading | Mixed: top 5 made 91%, but the sample holds under `structure.compareMinTrades` trades; reserve $1.4K. `$1K` Low | Reviving reads Alive or Declining next by rule |
| fun | Dormant, from Declining | Too early. Declining → Dormant held 387 of 387 | No trading, reserve $1.5K | The next trade |
| mɔ | Dormant | Too early: one observation | No trading on a $738K reserve | The next trade |
| LEMB | Unknown, from Alive | Not readable: reserve below $1K | Pool emptied: CoinGecko removal event; `$1K` from High to Low | Reserve back above $1K |
| Win | Unknown | Not readable: 1 trade in 24h, needs 10 | Not readable: too few trades | 10 trades in 24h |

## Reading the sample

- **Exit at holder size barely varies.** 8 of 10 tokens with a holder read are Exit Low. It stays a line in card 2.
- **Grade and sample can disagree.** Fartcoin is graded Clean, yet five wallets made 91% of its 300-trade sample. Card 2 shows both.
- **A quiet main pool is not always a fade.** PUNCH is Declining on main-pool volume, and Pool Migration shows trading left that pool. `BASIS_SHIFTED` puts that above the rule reason.
- **Base rates differ by scope.** Alive → Declining held 926 of 2,648 across all stored history (Durability) and 44 of 49 since 2026-12-13 03:07 UTC on trending tokens (Market Pulse). The "How often" line must name the scope and window, and the [Reading guide](READING_GUIDE.md) should explain the difference before both appear on one screen.
- **Reviving is read by where it went,** not by held: by rule it moves on at the next snapshot.

## Next

- **Where tokens in this state went.** The State Transition Matrix of Market Pulse (`track.matrix`) as a second How often line, with its own scope and horizon.
- **Forward test by state.** Once graded, the result for the token's state from [Locks and grades](VALIDATION_FORWARD.md#locks-and-grades).
- **Frozen cases.** One frozen real case per verdict where real data has it, replayed by `pnpm test`.

## Share the evidence

**Share Token Card** exports the lifecycle finding. Wallet Map and Liquidity Flow have main-view share buttons. The expandable Participation and state outcomes section has share buttons for wallet activity, historical 24h outcomes and State Durability. Pool depth and Golden checks have share buttons in their headers. Each opens a PNG and attributed X draft tied to the selected snapshot. Wallet Map and Pool depth link directly to their evidence sections. See [the fields behind each post](SHARING.md#share-card-and-x-draft).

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
| Trades and hourly pool volume | `evidence/` in the store: the first read after the move, kept once per event (below) | No, once kept |
| What came after | Later snapshots up to the view's `as of`: next reading, later moves, base rate ([State Durability](METHODOLOGY.md#state-durability)) | Yes |

A view with a later `as of` sees more of what came after; the event stays the same.

Transition details use the stored reason and the metrics at the transition and the token's previous observation. Each side reflects the main pool observed at that time. Historical states remain as recorded. The comparison omits unavailable metric pairs and identifies unavailable observations.

**Evidence kept with the event.** Snapshots are the base for every move. Trades and hourly pool volume cost more requests, so they are kept only for events a reader opens: when Token Autopsy reads them at the newest snapshot for a move in focus, the trade sample reaches back before the move, and the move is at most `pools.windowMaxHours` old, the server stores that read once (`evidence/` in the [snapshot store](ARCHITECTURE.md#storage), one file per mint and move time; a hosted deployment reads this evidence and does not add to it). It is never replaced: a later read is a separate observation with its own time. A stored snapshot then shows the kept read, tagged with its time, instead of empty blocks. The trade sample is CoinGecko's last 300 trades, so the interval it covers is shown with it.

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

Lifecycle Story charts the token over time ([story.ts](../server/views/story.ts), API `story`). Every stored observation of the token up to the viewed snapshot is one point; recorded moves are drawn where they happened. The move in focus, a [pinned](#pinned-findings) move or else the last move, is shown with the metrics of the observation before it, at it and now. One position, the holder estimate or else the `positionProbeUsd` reference, is held fixed across all points and drawn against the reserve inside the `exit.high` and `exit.medium` bands, so its change comes from the reserve alone. The chart header shows the run in snapshots and hours. The move panel carries the stored reason and the metric table. The rule audit shows the numerical margins. Tokens read only live have one point and no story yet.

**The move first.** Token Autopsy opens with the move, the rule that recorded it and what the next snapshot showed, before any other evidence. The row of the comparison that carries the rule recorded at the move (its state code: reserve for `STATE_DECLINING_RESERVE`, the 6h ÷ 24h volume rate for the volume rules, Alive and Reviving, Zombie signals for `STATE_ZOMBIE`, trades for Dormant and few trades) is marked and listed first; the other metrics open on request. For the reserve rule the base is shown too: the highest stored reserve of the `reserveWindowHours` before the move, and the change from it at the move. The block's headline is the story's first line (`STORY_SINCE`, or `STORY_NO_MOVE` without a recorded move): how long the state has held, in later snapshots and hours. The outcome card names the next snapshot's read (Move confirmation) and links to State Durability, whose level, Settled rule and base rate appear only in that card. Without a recorded move there is no outcome card and the block reads state → signals that fired → how long it has held; the evidence section is titled Evidence for this state and Trading Structure shows only Now. Who traded and Which pool each show one brief line without windows, dates or pool addresses (`structure.brief`: `STRUCT_BRIEF`, `STRUCT_BRIEF_SPLIT`; `poolActivity.brief`: `POOLS_BRIEF_*`, or the coverage line when the pools cannot be compared); the full sentences stay in their cards. Pool Migration opens as a card only when a pool share shifted or every pool faded, and is one status line otherwise.

## Questions to the move

The classifier says which rule recorded a move. A reader then asks what changed in the token's market, and whether it was observed well enough to say. The state reads the main pool, while a reader takes the finding as a claim about the whole token, so Token Autopsy answers four questions from evidence other than the rule ([questions.ts](../server/lifecycle/questions.ts), API `questions`). The answers explain a move; the classifier does not read them.

| Question | How it is answered | Answer codes | What is not claimed |
| --- | --- | --- | --- |
| Did trading fade, or move to another pool? | The [Pool Migration](POOL_ANALYTICS.md#pool-migration) verdict, restated: main pool volume change, volume change across the compared pools and the main pool's share, over equal finished hourly windows on each side of the move. The compared pools are listed (`ASK_ACT_POOLS`) | `ASK_ACT_OUT` (`_FELL` when the total also fell by `pools.fadeMin`), `ASK_ACT_IN`, `ASK_ACT_FADED`, `ASK_ACT_HELD`, `ASK_ACT_SINGLE` | No reason for a shift. A fade is named for the compared pools only |
| Fewer traders, or the same traders trading less? | CoinGecko unique traders and trades of the main pool in two stored windows of `questions.windowHours` that do not overlap: the window to the newest reading, all after the move, against the window to the move when the move is at least that old; else the window to the move against the one before it. The earlier window never ends after the move. A reading may sit `questions.toleranceMinutes` off. A change of `structure.changeMin` in traders or in trades per trader is named; when one crosses it and the other does not, the text says which moved more, never that the other held still | `ASK_PART_FEWER`, `ASK_PART_QUIETER`, `ASK_PART_BOTH`, `ASK_PART_MORE`, `ASK_PART_BUSIER`, `ASK_PART_STEADY`; `COV_ASK_PART_MISSING` | When the trade sample holds fewer than `structure.compareMinTrades` trades on one side of the move, the wallets inside it are not compared and the side sizes are printed (`COV_ASK_PART_SAMPLE`) |
| Did the reserve change, and was liquidity removed? | The main pool reserve at the reading before the move against the newest reading, and against its highest reading in the `reserveWindowHours` before the move, the base of the reserve rule (`ASK_RES_HIGH`); a change of `structure.changeMin` is named. A fall from the high that came before the reading preceding the move is not answered as held. CoinGecko liquidity events of the pool from the start of the fall | `ASK_RES_REMOVED`, `ASK_RES_FELL`, `ASK_RES_FELL_EARLIER`, `ASK_RES_FELL_UNREAD`, `ASK_RES_ROSE`, `ASK_RES_HELD`; `COV_ASK_RES_POOL`, `COV_ASK_RES_MISSING` | A withdrawal is named only when CoinGecko returned a removal event, linked on Solscan. Without one, or when the events were not read (keyless mode, a stored snapshot, or the latest events do not reach back to the reading before the move), a fall is a fall of the USD reserve, which a lower price also causes |
| What to check on the next visit? | The outcome at the next snapshot from [State Durability](METHODOLOGY.md#state-durability), then the next reading and the rule metric nearest to changing the state from [Margins to the next state](#margins-to-the-next-state) | `ASK_NEXT_PENDING` (`ASK_NEXT_LATER` on a stored snapshot whose next observation is later), `ASK_NEXT_HELD`, `ASK_NEXT_REVERTED`, `ASK_NEXT_ONWARD` | A margin is a distance, not a forecast |

Each answer carries its source tag: pool volume is a CoinGecko read (on open, or kept with the move), trader counts and the reserve are stored with the snapshots. **Most telling change** (`questions.lead`, `ASK_BRIEF_*`) is the first that applies of: a liquidity removal, a shift between pools or a fade across them, a change in who traded, a fall of the reserve. The share card's market column and the X draft's Market line (`POST_MARKET`) print the same line for the move the page explains, never for a pinned move that a later one left behind.

## Margins to the next state

A state is a reading on one side of a cutoff. Token Autopsy shows how far the reading sits from each rule that would move it at the next snapshot ([margins.ts](../server/lifecycle/margins.ts), API `margins`), with the same parameters as the classifier. Room is the distance from the cutoff as a share of the cutoff; negative room is past it.

| State | Rules measured | Nearest |
| --- | --- | --- |
| Alive | 6h ÷ 24h volume rate against `declineRate`; reserve against its `reserveWindowHours` high against `reserveDrop`; Zombie signals against `zombieScore`; trades against `minTrades24h`; reserve against `minLifecycleReserve` | Least room (`MARGIN_NEAREST`) |
| Reviving | 6h ÷ earlier 18h rate against `revivalRate`; wallets of the last 6h ÷ 24h against `revivalWallets`; Zombie signals; trades | Thinner of the two entry conditions (`MARGIN_REVIVING`) |
| Declining | 6h ÷ 24h rate against `declineHoldRate`, the rate needed to leave; reserve drop; Zombie signals; trades | The reserve drop while the reserve is still `reserveDrop` below its high (`MARGIN_RECOVER_RESERVE`), else the recovery rate (`MARGIN_RECOVER`; `MARGIN_RECOVER_MET` when the rate already clears it and no stored reserve high explains the state) |

In any measured state, a token one signal short of `zombieScore` gets its own line (`MARGIN_ZOMBIE_ONE`). Other states have no single cutoff to measure (`COV_MARGIN_STATE`). Reviving needs a weak previous state, so it reads Alive or Declining at the next snapshot unless the token weakens again: its margins describe how clear the entry was. The reserve drop is read against the classifier's base (`reserveBaseOf`): the highest stored reserve of the window, or the previous reading when higher, even one older than the window. A rule at or past its cutoff is marked `past` and is never written as room away from it: an Alive token past the volume-decay cutoff holds because the rule needs the previous reading to meet it too and a pool at least `declineAgeHours` old (`MARGIN_DECAY_UNCONFIRMED`); any other rule past its cutoff gets `COV_MARGIN_PAST` and no room. A small margin is not a forecast; the volume decay rule also needs a confirming reading, which this view does not model.

## Golden over time

Golden is six checks at a setup, confirmed at the next snapshot. Token Autopsy shows them over time ([golden.ts](../server/lifecycle/golden.ts), API `goldenHistory`): the checks are re-applied to every stored observation of the token with the evidence stored with it, so each check, and the stored Golden state, has a status now (pass, fail, or missing when its input is absent), the time its current run began, the run's length in snapshots and hours, and `k of n` snapshots that passed among those with the input. The last `watch.historyPoints` observations are drawn as a strip per check. The text names the run of the Golden state (`GOLD_RUN`, `GOLD_ALWAYS`, `GOLD_LOST`, `GOLD_NEVER`) and the most recent check to change (`GOLD_CHECK_GAINED`, `GOLD_CHECK_LOST`). A missing input is never counted as a failure. Whether a Golden run predicts that Alive holds is not yet tested; until it is, the history describes, it does not forecast.

## Answer cards

Three answers that every token gets, whatever its state ([answer.ts](../server/lifecycle/answer.ts), API `answer`). The [main view](#decision-strip) uses the liquidity verdict and turnover figures. The Hold answer appears under Participation and state outcomes. The headline and Basis answer are API fields. They join blocks the page already shows by fixed rules and add no new measure of the market. The classifier does not read them. A headline joins both (`ANSWER_HEADLINE`): the state, the Hold verdict and the Basis verdict, then the reading that would change it. Each card ends with links to the blocks that prove it. The [case study](#real-cases) shows the earlier card layout.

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

**How often** (`OFTEN_*`) gives the base rate of the move in focus from [State Durability](METHODOLOGY.md#state-durability), `k of n` held at the next snapshot with its sample, all observed tokens over the stored history. Below `confirmMin` moves read again it is withheld (`COV_OFTEN_THIN`). Reviving needs a weak previous state, so it rarely reads twice: for a move into Reviving the line counts read again as Reviving, moved on and went back (`OFTEN_REVIVING`). These are counts, not a probability.

**Basis: what is the state made of?** The first rule that applies, in order:

| Verdict | Code | Condition | Deciding figure | Tone |
| --- | --- | --- | --- | --- |
| Pool emptied | `BASIS_EMPTIED_EVENT`, `BASIS_EMPTIED_THIN` | CoinGecko returned a liquidity removal (`ASK_RES_REMOVED`), or the state rule is `STATE_UNKNOWN_THIN_RESERVE` | Reserve before the move and now; a reserve under one cent is printed in full | weak |
| No trading | `BASIS_SILENT` | Dormant, or no trade in 24h | Reserve still in the main pool | weak |
| Not readable | `BASIS_UNREADABLE` | Any other Unknown | Trades in 24h against `minTrades24h` | none |
| Same wallets churn | `BASIS_CIRCULAR` | Stored score at least `zombieScore` | Up to three fired signals, strongest against its threshold first | weak |
| Moved or faded | `BASIS_MOVED_OUT`, `BASIS_MOVED_IN`, `BASIS_FADED` | [Pool Migration](POOL_ANALYTICS.md#pool-migration) verdict `moved_out`, `moved_in` or `faded` | Main pool share before and after, total change across the compared pools | watch |
| Few wallets | `BASIS_NARROW` | The trade sample read now (the side after the move when it splits) holds at least `structure.compareMinTrades` trades and the five busiest wallets made at least `signals.concentration` of its volume | Top-5 share and sample size | watch |
| Broad | `BASIS_BROAD` | The [Golden history](#golden-over-time) reports the stored Golden state as passing now | Snapshots that passed, `k of n` | firm |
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

The decision strip leads with **Who trades it**, **Liquidity in or out**, the historical outcome at its configured horizon and **Does the state hold?**. **Wallet map** and **Lifecycle Story** follow, then pool depth and **Category map**. The left rail jumps to and highlights each linked card. Under **Evidence**, **Wallets of the trade window** contains **Top wallets by volume**, and **The move and the market around it** opens the recorded move and its metric table when a transition exists. The API exposes the underlying figures for the charts, and `token.why` and the transition's `reason` carry the recorded reasons.

**1 · Who trades it.** The trade window's USD volume (`trades/range`, or the sample, as in [Trading structure](POOL_ANALYTICS.md#trading-structure)) split by what each wallet did in it: **Large entry held** (bought at least `golden.entryShare` of the reserve and sold at most 1 − `golden.holdConviction` of it, the Golden rule's large entry), else **Bought and sold** (at least one buy and one sell), **Bought only** or **Sold only**. The group with the most volume leads when it made at least `strip.leadShare` of it (`WHO_LEAD`, verdicts Large entries held, Bought only, Both sides, Sold only); otherwise the card reads Mixed and names the first two (`WHO_MIXED`). `WHO_ENTRIES` counts large entries that held. Without trades: Not read (`WHO_NONE`). Below the window bar, CoinGecko's 24h wallet counts by side ([Participant Breakdown](POOL_ANALYTICS.md#participant-breakdown)), the same reading as the Token Screener column. Groups are observed behaviour in one window, never roles: a wallet that trades both ways can be a market maker, an arbitrage route or a holder who sold part.

**Wallet map.** The `strip.mapWallets` busiest wallets of the window. Across: (bought − sold) ÷ the wallet's window volume, from −1 (sold only) to +1 (bought only), with the `traders.evenShare` band shaded. Up: the wallet's window volume as a share of the pool reserve, log scale. Size: window volume. Colour: group. Wallets at either edge are spread by a fixed hash of the address so they stay visible; the spread is drawing only.

**2 · Liquidity in or out.** The Liquidity answer verdict, 24h volume divided by reserve and the turnover cutoff accompany the [Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow) waterfall. Each bar joins successive available snapshots of the selected main pool inside the matched flow interval. A missing comparable baseline withholds the waterfall. The axis is not zero-based; the start and end are printed. CoinGecko liquidity events in the window are marked. The price and depth parts come from Liquidity Flow.

**3 · A day later.** For every observed token and state, its first stored reading in that state at least `strip.outcomeHours` before this snapshot, paired with its first reading `strip.outcomeHours` later and within `strip.outcomeToleranceHours` of it (`stateOutcomes` in [store.ts](../server/store.ts)). One reading per token, so a token read many times does not weigh more. The card counts the tokens of this token's state by their later state: `k of n` still in the state and, for an active state or Zombie, how many read Dormant or Unknown (`NEXT_QUIET`); for Dormant or Unknown, how many read an active state (`NEXT_WOKE`). `NEXT_SELF` gives this token's own state about `strip.outcomeHours` earlier. Below `confirmMin` tokens the count is withheld (`COV_NEXT_THIN`); with no pair yet, `COV_NEXT_PENDING`; when the count is not ready within the evidence wait, `COV_NEXT_UNREAD`. These are counts over stored history for all observed tokens, not a probability or a forecast for this token. Scope differs from the Market Pulse [transition matrix](MARKET_ANALYTICS.md#market-and-cohort-findings), which compares trending tokens in two snapshots a day apart; see the [Reading guide](READING_GUIDE.md).

**4 · Does the state hold?** The Hold answer (`HOLD_*`, `CHANGE_*`, `OFTEN_*`) with the last `strip.snapshots` stored observations of the token as squares coloured by state.

Blind spots. The window is minutes to hours on a busy pool, so the wallet groups describe that window, not the day; the 24h side bar is the day. The A day later count starts in 2026-12 with the stored history and mixes tokens of every size and launchpad.

**At this depth.** The A day later card adds a second count when at least `confirmMin` tokens of the same state had a first reading in this token's depth band now (`NEXT_DEPTH`, API `outcome.depth`). The band is the `positionProbeUsd` reference position against the reserve, read as [Exit Capacity](POOL_ANALYTICS.md#exit-capacity): High, Medium or Low.
