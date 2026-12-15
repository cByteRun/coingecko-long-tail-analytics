# Daily Research

Daily Research answers the screen question **what is today’s publishable finding, with its evidence and outcome?**: what changed on the market, and what became of the earlier moves. On the current view it also shows the Liquidity map of the newest snapshot ([Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow)). It is the publishing workflow for the [Analytics, Data & Media scope](CONCEPT.md#workflows-and-mvp-scope). It has two parts with different lifetimes:

| Part | Changes when | Stored | Code |
| --- | --- | --- | --- |
| [The current read](#the-current-read) (Now) | Every snapshot | No: rendered on request from stored snapshots | [now.ts](../server/views/now.ts), `now` in `GET /api/research` |
| [The published edition](#the-published-edition) | Every `reportEditionHours` of snapshots | Yes, immutable, in `reports` | [daily.ts](../server/media/daily.ts), `report` in `GET /api/research` |

Definitions of states, moves and outcomes stay in [Methodology](METHODOLOGY.md); measured results go to the [validation ledger](VALIDATION.md). All text comes from [templates.ts](../server/copy/templates.ts). The browser arranges it and adds only interface labels.

## The current read

**Input.** The newest snapshot and the move events of the `feed.hours` before it, as built for the [Lifecycle Feed](LIFECYCLE_FEED.md#events), kept to tokens on the snapshot's CoinGecko trending list. A move between classified states is one event. Its outcome is the [Move confirmation](METHODOLOGY.md#move-confirmation) at the token's first later observation: held, went back, moved on, or pending.

**Headline, in a fixed order.** The first rule that applies writes the headline:

| Order | Condition | Lead | Text |
| --- | --- | --- | --- |
| 1 | At least `confirmMin` moves of the window were read again | `outcome` | `NOW_OUTCOME`: how many were read again and how many held, went back and moved on; then `NOW_TOP_HELD`: how often the most common move type held |
| 2 | Moves exist, but fewer than `confirmMin` were read again | `top_move` | `NOW_TOP_MOVE`: the most common move type and its count among all moves; then `COV_NOW_THIN`: why no held count leads |
| 3 | No move between classified states in the window | `quiet` | `NOW_QUIET`, with the number of trending tokens read |

The most common move type is the pair of states with the most moves in the window. Ties keep the first pair in the order the moves were read.

**Supporting lines.**

- **On the market** (`NOW_ZOMBIE`): trending Zombie count and share now, against the stored snapshot nearest to `feed.hours` earlier and at least half that old. Without one, the line says so.
- **In this snapshot** (`NOW_SNAPSHOT`): moves the newest snapshot recorded, and earlier moves it read again for the first time with how many held. When it did neither, `NOW_SNAPSHOT_QUIET` says the read matches the previous snapshot's, with that snapshot's time. So a reader can tell "nothing moved" from "not updated".

**Evidence.** Up to `researchNow.evidence` moves behind the headline, each opening Token Autopsy and its evidence path. With an `outcome` lead these are moves read again, one per outcome first (the newest that went back, moved on and held, in that order), then the rest in the same order (`pickOutcomes` in [now.ts](../server/views/now.ts)). With a `top_move` lead these are the moves of the most common type. **All moves in Lifecycle Feed** opens the full list in the same scope. The Screener button opens the most common move type: tokens on the trending list whose latest move in the window ended in its target state.

**Same numbers everywhere.** The window total, the read-again count and the outcome split match the Lifecycle Feed in the trending scope and Market Pulse's **Did the calls hold** count for the same snapshot, because all three read the same stored transitions and the same next observation. On 2026-12-13 20:04 UTC the three agreed: 121 moves, 116 read again (100 held, 6 went back, 10 moved on).

**Refresh.** The app shell reads the newest `snapshotId` every minute. When it changes, every open screen refetches at once, so the Now block, Lifecycle Feed, Token Screener and Token Autopsy move to the new snapshot together. The text seed is the snapshot time, so a reload of the same snapshot reads the same.

## The published edition

Daily Research counts the Zombie classification within the observed trending sample and names Unknown separately. Detector results establish neither organic trading nor manipulation. Archived reports retain their original snapshot, link and counts with corrected display wording.

**When.** After each snapshot, a new edition is written when the latest edition is at least `reportEditionHours` older than the snapshot. There is one edition per snapshot.

**What is kept.** The whole payload: title, highlight, evidence lines, watch rows, Tokens to watch lenses, the series and the post text, with the snapshot time and methodology version. The snapshot id is resolved from the stored snapshot when read. An edition is never rewritten. Wording corrections are applied on read (`correctArchivedCopy`) without changing values.

**Launchpad survival by age.** The screen compares the number of observed launches aged at least 1, 7 or 30 days that read Active at the latest snapshot, with a denominator for each launchpad and age. This panel uses Survival Study data. Launchpad is the launch source, and DEX is the observed pool venue.

**Exports.** Copy X thread and Copy research brief turn the edition into a numbered X thread and a Markdown draft for a newsletter or Substack, with CoinGecko attribution and snapshot time. The PNG card (`/api/research/{id}/card.png`), the X draft and the unfurling share link (`/api/share/research/{id}`) are built from the same stored edition. A link posted a day later opens that edition and its evidence, not the current read.

**Since publication.** Under the edition, `UPD_` lines compare its snapshot with the newest one: the Zombie count then and now, tokens that reached or left Zombie, and the state now of each token to watch. A line under the title says whether the edition is the latest snapshot's or a published one with newer snapshots after it, and when the next edition is written.

## Checking it

1. Open Daily Research and Lifecycle Feed (trending) on the same snapshot. The window total, read-again count and split must match, and both must match Market Pulse's **Did the calls hold**.
2. After the next snapshot, without reloading: the Now time, the snapshot line and the Feed's **New in this snapshot** marks change together.
3. Three cases to see: a new move (it appears with **New in this snapshot** and counts in `added`); an earlier move's first later read (its outcome and **read again** time appear, and it counts in the snapshot's read-again tally); no new event (`NOW_SNAPSHOT_QUIET` and `FEED_SNAPSHOT_QUIET` name the previous snapshot).
4. Open a published edition's card and compare its snapshot, reason, numerator and denominator, and CoinGecko attribution with the edition page.

Results of these checks belong in the [validation ledger](VALIDATION.md).

The publication PNG shows reserve, 24h volume, prior-day changes, and the CoinGecko Trending reserve history through publication. **Share Zombie share** beside the edition finding exports the publication count and denominator, with Unknown shown separately and the heuristic notice in the PNG and X draft. [Export catalog](SHARING.md#export-catalog)
