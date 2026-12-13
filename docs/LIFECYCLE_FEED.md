# Lifecycle Feed

Lifecycle Feed (`/feed`, `GET /api/feed`) answers: **which tokens moved to another state, why, and did the move hold?** It is the token-level list behind the counts on Daily Research and Market Pulse. Definitions stay in [Methodology](METHODOLOGY.md#lifecycle-feed); measured results go to the [validation ledger](VALIDATION.md).

## Events

- **One event per recorded move** between two classified states. A first classification out of Unknown, or a fall into it, is a data gap, not an event. A move is identified by its token and time, so it is never listed twice.
- **What an event carries:** the pair of states, the time, the reason stored at the move (its rule's metric and window), and the metric pairs from the observation before it and at it. It also carries the outcome at the token's first later classified observation with that observation's time (`checkedAt`), the state now, and whether the newest snapshot recorded it (`isNew`).
- **Outcome:** held, went back, moved on, or pending, by the [Move confirmation](METHODOLOGY.md#move-confirmation) rule. A later Unknown read leaves the move pending.
- **Two answers kept apart.** The outcome is fixed at the first later read. The state now can differ from it, and is shown separately as **now**.

Events are built once, in `moveEvents` ([feed.ts](../server/views/feed.ts)), and read by both the feed and the Daily Research [current read](DAILY_RESEARCH.md#the-current-read).

## Order and scope

Newest first, from at most `feed.scan` moves in the `feed.hours` before the snapshot. The list shows the first `feed.limit` of them. Scopes:

| Scope | Keeps |
| --- | --- |
| CoinGecko trending | Tokens on the newest snapshot's trending list |
| All observed | Every observed token |
| My Watchlist | The reader's watched mints, sent with the request and never stored |

Every count in the summary is taken over all events in the scope, not only the listed ones.

## The newest snapshot

Each new snapshot adds a line, so the reader can tell that the source updated even when no event did:

| Case | Text |
| --- | --- |
| Earlier moves were read again for the first time | `FEED_SNAPSHOT`: new moves recorded, moves read again, and how many held, went back and moved on |
| New moves, none read again | `FEED_SNAPSHOT_ADDED` |
| Neither | `FEED_SNAPSHOT_QUIET`, naming the previous snapshot: the list is the same as then |

New events carry **New in this snapshot**. An event read again shows **read again HH:MM UTC** under its outcome.

## Links to evidence

Each event opens Token Autopsy (State Durability) and its evidence path: **Who traded** (Trading Structure, with Solscan transactions), **Which pool** (Pool Migration) and **Did it hold** (State Durability). The header links to the State Transition Matrix on Market Pulse and to Daily Research. When the app shell sees a new snapshot, the feed refetches with the other open screens.
