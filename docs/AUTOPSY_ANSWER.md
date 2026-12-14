# Token Autopsy answer cards (planned)

> **Status: planned, not implemented.** This page specifies two summary cards for the top of Token Autopsy. Nothing here is served yet. When a rule below is built, move it into [Methodology](METHODOLOGY.md), add its templates to [templates.ts](../server/copy/templates.ts) and its parameter to [shared/methodology.ts](../shared/methodology.ts), and delete it here.

Token Autopsy already holds the evidence: the move and its rule, the four questions to the move, State Durability, margins, Trading Structure, Pool Migration, Golden over time and Exit Capacity. A reader has to join four or five of them by hand to learn what the token is. The answer cards do that join with fixed rules, so every token, whatever its state, opens with the same two answers and the same shape.

## The two questions

| Card | Question | Answers with | Reads from |
| --- | --- | --- | --- |
| **1 · Hold** (lead) | Does the state hold, and what would change it? | A hold verdict, the run, the nearest rule to a change and how often this kind of move held | `durability`, `margins`, `revisit`, `questions.rows[next]`, `token.code`, `token.score`, `sample.score` |
| **2 · Basis** (supporting) | What is the state made of? | A basis verdict for the trading behind the state, the one figure that decides it, and the position against the reserve | `token.signals`, `structure.sample`, `poolActivity.verdict`, `questions.rows[reserve]`, `goldenHistory`, `exit` |

The page headline joins both: **`{state}` that `{hold verdict}`, on `{basis verdict}`. Changes if `{nearest rule}`.** It keeps the screen question in [Product focus](PRODUCT_FOCUS.md): why did this token move, and did the move hold. With no move, card 1 reads the state's run instead of the move.

Both cards describe readings. They give no probability, forecast or advice ([wording rules](METHODOLOGY.md#wording-rules)).

## Why these two: what the cases share

Eleven real tokens were read from the running server at snapshot 2084 (2026-12-14 03:07 UTC, `v0.11`, Pro source), picked to cover every state and the common move types. The findings differ, but every case is answered by the same three readings:

1. **Is the state still the same reading, and how close is it to a cutoff?** Durability, the move's next-snapshot outcome, margins.
2. **Who and what makes the activity behind it?** Zombie signals, the five busiest wallets, the pool shift, the reserve.
3. **What would change the reading?** The nearest rule with its value and cutoff, or the missing input.

Readings 1 and 3 form card 1. Reading 2 forms card 2. Exit Capacity sits inside card 2 as one line: in this sample the top holder's position was Exit Low in 8 of the 10 tokens with a holder read, so it rarely tells tokens apart. The `positionProbeUsd` reference and the change since the move do.

## Card 1 · Hold

Checked in order; the first that applies is the verdict.

| Verdict | Code (proposed) | Condition | Main line names |
| --- | --- | --- | --- |
| Not readable | `HOLD_UNREADABLE` | State Unknown | The missing input and its minimum (`minTrades24h`, `minLifecycleReserve`), from the stored rule reason |
| Too early | `HOLD_EARLY` | Durability `New`, or the move in focus is `pending` | The base rate of this move type, `k of n` held at the next snapshot, when at least `confirmMin` were read again |
| Flipping | `HOLD_FLIPPING` | Durability `Unsettled`, or the move in focus `went back` | The moves in `durability.churnHours`, with times |
| At the edge | `HOLD_EDGE` | Measured state: the nearest margin is within `answer.edgeRoom` (proposed) of its cutoff. Zombie: the score equals `zombieScore` and the trade sample read now counts fewer. Alive: one signal short of `zombieScore` (`MARGIN_ZOMBIE_ONE`) | The nearest rule, value and cutoff |
| Settled | `HOLD_SETTLED` | Durability `Settled` | Snapshots and hours in the run |
| Holding | `HOLD_HOLDING` | Anything else | Snapshots and hours in the run, and what Settled still needs |

**Changes if.** Every verdict ends with the reading that would move it: the margin nearest to a change (`revisit.rule`); for Zombie, the strongest fired signal and its ratio to the threshold; for Dormant, the next trade; for Unknown, the missing input. For Declining the margin is the recovery rate, so the distance is how far the rate is from leaving, not past it.

**How often.** One line of counted frequencies, always as `k of n` with its window and scope, never as a chance:

- this move type held at the next snapshot (`durability.base`);
- for Reviving, which by rule reads Alive or Declining next: moved on to Alive against went back, not held;
- where tokens in this state went by the comparison snapshot (`track.matrix` in `/api/pulse`), when the state has a row;
- the forward test grade for this state, once graded ([Locks and grades](VALIDATION.md#locks-and-grades)).

When two of these differ by scope or version (all observed tokens against trending only), the line names the scope. See [Reading the sample](#reading-the-sample).

## Card 2 · Basis

Checked in order; the first that applies is the verdict.

| Verdict | Code (proposed) | Condition | Deciding figure |
| --- | --- | --- | --- |
| Pool emptied | `BASIS_EMPTIED` | `ASK_RES_REMOVED`, or state code `STATE_UNKNOWN_THIN_RESERVE` | Reserve before and now; the CoinGecko removal event on Solscan when there is one |
| No trading | `BASIS_SILENT` | Dormant, or no trade in 24h | Reserve still in the pool and hours since the last trade |
| Same wallets churn | `BASIS_CIRCULAR` | Score at least `zombieScore` | Up to three fired signals, strongest first |
| Moved or faded | `BASIS_SHIFTED` | Pool verdict `moved_out`, `moved_in` or `faded` | Main pool share before and after, total change across compared pools |
| Few wallets | `BASIS_NARROW` | Five busiest wallets make at least `signals.concentration` of a trade sample of at least `structure.compareMinTrades` trades | Top-5 share and sample size |
| Broad | `BASIS_BROAD` | All four Golden checks pass now | The Golden run, `k of n` snapshots |
| Mixed | `BASIS_MIXED` | Anything else | Zombie signals fired of 5 and the closest one |

**Position line.** Under the verdict, always: `$1K` reference level, holder-size level, and the change since the move (`exit.trend`), with "estimate by reserve".

`BASIS_NARROW` uses the trade sample read now. A stored or archived view without a sample skips it and says the sample is missing.

## Visual language

The same layout for every token, so a reader learns it once.

- **Verdict pill.** One word per card from the tables above, coloured on one scale for both cards: firm (Settled, Broad), neutral (Holding, Mixed), watch (Edge, Narrow, Shifted, Flipping, Too early), weak (Circular, Emptied, Silent), grey (Not readable). The colour says how much to trust the reading, not whether the token is good.
- **Run strip (card 1).** One dot per snapshot since the move, filled when it read the same state, with the Settled mark at `durability.settledSnapshots` and `durability.settledHours`.
- **Distance gauge (card 1).** One bar for the nearest rule: value, cutoff tick, room. The same bar for every measured state, so Alive, Declining and Reviving read alike. Zombie draws its fired signals against threshold; Dormant and Unknown draw the missing input against its minimum.
- **Who made the volume (card 2).** One bar split into top-5 share, two-sided share and the rest, with the concentration tick, as in Trading Structure. Silent and emptied pools draw the reserve instead.
- **Position dot (card 2).** The `$1K` and holder positions on the `exit.high` / `exit.medium` scale.
- **Proof chips.** Each card ends with two or three links to the section that proves it (Margins, Durability, Trading structure, Pool migration, Exit Capacity), with the figure in the chip.

React draws these from API figures and adds no conclusion of its own. Both cards and the headline go into the PNG card and the X draft with the same seed.

## Mapping to the page

| Section on the page | Card 1 · Hold | Card 2 · Basis |
| --- | --- | --- |
| Move (what changed, the rule) | Move in focus, its outcome | — |
| Market (faded or moved, fewer traders, reserve) | — | `BASIS_SHIFTED`, `BASIS_EMPTIED` |
| Evidence (trades and pools, Solscan) | — | Proof chips |
| Why now (signals behind the state) | Zombie edge | `BASIS_CIRCULAR`, `BASIS_MIXED` |
| Outcome (later snapshots) | Run strip, How often | — |
| State Durability | Verdict | — |
| Margins to the next state | Distance gauge, Changes if | — |
| Trading structure | — | `BASIS_NARROW`, volume bar |
| Golden over time | — | `BASIS_BROAD` |
| Exit Capacity | — | Position line |

## Real cases

Snapshot 2084, 2026-12-14 03:07 UTC, `v0.11`. Trade samples read at about 03:21 UTC. Verdicts applied by hand to the served API fields with the rules above; `answer.edgeRoom` taken as 25% for this table. Agent review, not a hand label.

| Token | State (rule) | Card 1 · Hold | Card 2 · Basis | Changes if |
| --- | --- | --- | --- | --- |
| MIHAO | Alive, from Declining | Holding: 40 snapshots, 10.7h; Settled needs 12h. Declining → Alive held 412 of 533 | Broad: Golden in 109 of 109 snapshots. Top holder 78% of reserve, Exit Low; `$1K` High | Reserve falls 30% from its 24h high; now −7.9% |
| Fartcoin | Alive, from Declining | Holding: 2 snapshots, 0.5h; 2 moves in 24h | Few wallets: top 5 made 91% of the sample, while the watch grade is Clean | 6h rate falls to 0.50× of 24h; now 0.75×. Repeating trades at 0.94× threshold |
| BOME | Declining (hold) | Holding: 32 snapshots, 8.3h | Few wallets: top 5 made 96% of the sample. Top holder above the reserve | Leaving needs a 0.75× rate; now 0.57× |
| PUNCH | Declining (volume) | Holding: 28 snapshots, 7.3h | Moved or faded: trading left the main pool and fell across pools | No 6h volume in the main pool; leaving needs 0.75× |
| BROK | Zombie, from Alive | Flipping: 3 moves in 1.4h | Same wallets churn: 24h volume 33× reserve, 51% two-sided, 77% recent | Sample read now counts 2 of 5: one signal short of leaving |
| snowball | Zombie | Holding: no recorded move, 21 snapshots, 5.5h | Same wallets churn: 93% recent, 59% two-sided, 6.9 trades per wallet | Fewer than 3 signals; strongest at 1.3× |
| FATHER | Reviving, from Declining | Too early: no later reading | Few wallets: top 5 made 91%, reserve $1.4K, 19 trades. `$1K` Low | Reviving reads Alive or Declining next by rule |
| fun | Dormant, from Declining | Too early. Declining → Dormant held 387 of 387 | No trading, reserve $1.5K | The next trade |
| mɔ | Dormant | Too early: one observation | No trading on a $738K reserve | The next trade |
| LEMB | Unknown, from Alive | Not readable: reserve below $1K | Pool emptied: CoinGecko removal event; `$1K` from High to Low | Reserve back above $1K |
| Win | Unknown | Not readable: 1 trade in 24h, needs 10 | — | 10 trades in 24h |

## Reading the sample

- **Exit at holder size barely varies.** 8 of 10 tokens with a holder read are Exit Low. It stays a line in card 2.
- **Grade and sample can disagree.** Fartcoin is graded Clean, yet five wallets made 91% of its 300-trade sample. Card 2 shows both.
- **A quiet main pool is not always a fade.** PUNCH is Declining on main-pool volume, and Pool Migration shows trading left that pool. `BASIS_SHIFTED` puts that above the rule reason.
- **Base rates differ by scope.** Alive → Declining held 926 of 2,648 across all stored history (Durability) and 44 of 49 since 2026-12-13 03:07 UTC on trending tokens (Market Pulse). The "How often" line must name the scope and window, and the [Reading guide](READING_GUIDE.md) should explain the difference before both appear on one screen.
- **Reviving is read by where it went,** not by held: by rule it moves on at the next snapshot.

## Implementation checklist

1. Add `answer.edgeRoom` to [shared/methodology.ts](../shared/methodology.ts) and Parameters. Text only: states do not change, so no version raise unless a rule moves a result.
2. Build `answerCards()` on the server from the fields above; API `answer` on `GET /api/tokens/:mint` and in share.
3. Add families `HOLD_*`, `BASIS_*`, `ANSWER_*` to templates, Code families and Where each text appears.
4. Freeze one case per verdict where real data has it; `pnpm test` replays them.
5. Update [Reading guide](READING_GUIDE.md) for the two cards and the base-rate scopes, and the judging map in the README.
