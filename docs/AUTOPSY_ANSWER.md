# Token Autopsy answer cards

> **Status: implemented** in [answer.ts](../server/lifecycle/answer.ts) and [backing.ts](../server/lifecycle/backing.ts) (API `answer`, `answer.liquidity`) and [answer.tsx](../web/src/components/answer.tsx). The rules, codes and parameter live in [Methodology § Answer cards](METHODOLOGY.md#answer-cards). This page keeps why the questions were chosen and the case study behind the first two. The third card, Liquidity, was added on 2026-12-15 for the liquidity focus of the product ([Product focus](PRODUCT_FOCUS.md)). Not built yet: see [Next](#next).

> **2026-12-15: the page now opens with the [decision strip](METHODOLOGY.md#decision-strip).** The answer text cards read as a sandwich of sentences once wallet groups and liquidity were measured, so the page leads with four visual answers instead: Who trades it, Liquidity in or out, A day later, Does the state hold. The Hold and Liquidity answers below feed two of them; the headline and the Basis answer stay in the API (`answer`), and the evidence they joined is in the page's Evidence sections.

Token Autopsy already holds the evidence: the move and its rule, the four questions to the move, State Durability, margins, Trading Structure, Pool Migration, Golden over time and Exit Capacity. A reader has to join four or five of them by hand to learn what the token is. The answer cards do that join with fixed rules, so every token, whatever its state, opens with the same three answers and the same shape.

## The three questions

| Card | Question | Answers with | Reads from |
| --- | --- | --- | --- |
| **1 · Hold** (lead) | Does the state hold, and what would change it? | A hold verdict, the run, the nearest rule to a change and how often this kind of move held | `durability`, `margins`, `revisit`, `questions.rows[next]`, `token.code`, `token.score`, `sample.score` |
| **2 · Basis** (supporting) | What is the state made of? | A basis verdict for the trading behind the state and the one figure that decides it | `token.signals`, `structure.sample`, `poolActivity.verdict`, `questions.rows[reserve]`, `goldenHistory`, `exit` |
| **3 · Liquidity** (supporting) | Does liquidity back it? | LP removed, Draining, Thin for its volume, Not read, Filling, Price-led or Steady; the five busiest wallets' net buys or sells; the reference position against the reserve | `liquidity` (Liquidity Flow), `metrics` (turnover), `traders`, `exit` |

The page headline joins both: **`{state}` that `{hold verdict}`, on `{basis verdict}`. Changes if `{nearest rule}`.** It keeps the screen question: why did this token move, does liquidity back it, who traded around it, and did the move hold. The Liquidity card does not change the headline. With no move, card 1 reads the state's run instead of the move.

Both cards describe readings. They give no probability, forecast or advice ([wording rules](METHODOLOGY.md#wording-rules)).

## Why these two: what the cases share

Eleven real tokens were read from the running server at snapshot 2084 (2026-12-14 03:07 UTC, `v0.11`, Pro source), picked to cover every state and the common move types. The findings differ, but every case is answered by the same three readings:

1. **Is the state still the same reading, and how close is it to a cutoff?** Durability, the move's next-snapshot outcome, margins.
2. **Who and what makes the activity behind it?** Zombie signals, the five busiest wallets, the pool shift, the reserve.
3. **What would change the reading?** The nearest rule with its value and cutoff, or the missing input.

Readings 1 and 3 form card 1. Reading 2 forms card 2, and its liquidity part, with the position, card 3. Exit Capacity sits in a card as one line: in this sample the top holder's position was Exit Low in 8 of the 10 tokens with a holder read, so it rarely tells tokens apart. The `positionProbeUsd` reference and the change since the move do.

## The rules

Hold checks, in order: Not readable, Too early, Flipping, At the edge, Settled, Holding. Basis checks, in order: Pool emptied, No trading, Not readable, Same wallets churn, Moved or faded, Few wallets, Broad, Mixed. Liquidity checks, in order: LP removed, Draining, Thin for its volume, Not read, Filling, Price-led, Steady. Exact conditions, codes and the `answer.edgeRoom` parameter: [Methodology § Answer cards](METHODOLOGY.md#answer-cards).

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
- **Forward test by state.** Once graded, the result for the token's state from [Locks and grades](VALIDATION.md#locks-and-grades).
- **Frozen cases.** One frozen real case per verdict where real data has it, replayed by `pnpm test`.

## Share the evidence

**Share Token Card** exports the lifecycle finding. The decision strip has its own share buttons for Wallet Map, Liquidity Flow, historical 24h outcomes and State Durability. Pool depth and Golden checks have share buttons in their headers. Each opens a PNG and attributed X draft tied to the selected snapshot. Wallet Map and Pool depth link directly to their evidence sections. See [the fields behind each post](METHODOLOGY.md#share-card-and-x-draft).
