# Lifecycle Feed

Lifecycle Feed (`/feed`, `GET /api/feed`) answers: **what moved since my last read, where is liquidity leaving, and did earlier moves hold?** It is the token-level list behind the counts on Daily Research and Market Pulse. The [lifecycle model](METHODOLOGY.md#lifecycle-states) defines classified states. The [validation ledger](VALIDATION.md) records measured results.

## Lanes

Three short lists over the newest snapshot open the screen ([lanes.tsx](../web/src/components/lanes.tsx)), each a filter of the `/api/tokens` rows with its rule in the title and a link to the same list in Token Screener:

| Lane | Keeps | Order |
| --- | --- | --- |
| Where large entries hold | Tokens whose Golden read counts at least one large entry still holding: a wallet that bought at least `golden.entryShare` of the reserve in `golden.flowHours` and kept at least `golden.holdConviction` | Most entries held, then the larger reserve |
| Active states that held longest | Golden, Alive or Reviving with State Durability Settled | Most snapshots kept |
| Active tokens losing liquidity | Golden, Alive, Reviving or Declining with a Liquidity Flow Outflow or LP removed | The largest reserve fall first |

Each row shows its Liquidity Flow badge. The lanes count observed readings; they name no wallet role and give no advice.

## Events

The event list opens on **CoinGecko trending**. **All observed** expands the scope. Select **My Watchlist** or follow **Watchlist moves** from /watchlist to scope the event list to saved mints. An empty watchlist gives an empty state. Only the watch scope sends those mints to `GET /api/feed`. The lanes and liquidity context retain their market scope.

- **One event per recorded move** between two classified states. A first classification out of Unknown, or a fall into it, is a data gap, not an event. A move is identified by its token and time, so it is never listed twice.
- **What an event carries:** the pair of states, the time, the reason stored at the move (its rule's metric and window), and the metric pairs from the observation before it and at it. It also carries the outcome at the token's first later observation with that observation's time (`checkedAt`), the state now, and whether the newest snapshot recorded it (`isNew`).
- **Outcome:** held, went back, moved on, or pending, by the [Move confirmation](METHODOLOGY.md#move-confirmation) rule. A later Unknown read leaves the move pending.
- **Two answers kept apart.** The outcome is fixed at the first later read. The state now can differ from it, and is shown separately as **now**.

Events are built once, in `moveEvents` ([feed.ts](../server/views/feed.ts)), and read by both the feed and the Daily Research [current read](DAILY_RESEARCH.md#the-current-read).

## Reading a move card

**At the move** answers whether participation broadened and whether trading had more or less reserve behind it. It compares pool reserve in USD, unique trading wallets over each observation’s rolling 24h window, and 24h USD volume divided by the pool reserve. Both readings name their UTC snapshot. The paired bars share a scale within each measure and show two readings. They compare the prior stored token observation and the move only if both name the same main pool. A switch or missing pool identity leaves the before column blank. Missing counts and zero denominators stay blank. See [FEED-01](MATH_SPEC.md#feed-01).

**Zombie Detector** expands the readable checks stored at the move, with their recorded readings and fired status. Missing inputs are excluded from the displayed denominator. A qualifying complete Golden read can add the count of stored large entries still holding, with the setup time and time through which they were checked. Wallet concentration and holder history remain available in pinned Token Autopsy when its trade and holder sources cover the move. **Next observation** shows confirmation with its own timestamp. **More evidence and sharing** carries the latest Liquidity Flow separately from the historical comparison and opens the existing exports.

## Since your last read

A returning reader first sees what is new for them ([feed.ts](../server/views/feed.ts) `sinceRead`). The last read is the newest snapshot this browser showed on the feed. It is kept in the browser (`token-pulse-feed-read`), sent as `read` with the request, and never stored on the server. It is read once per visit, so the block keeps counting from the same point while new snapshots arrive.

| Event | Counts as | Marked |
| --- | --- | --- |
| Move recorded after the last read | New move | **New move** |
| Earlier move whose first later read came after the last read | New outcome | **New outcome**, with its outcome outlined in the same row |

The block lists both, latest change first, with the outcome tally of the new outcomes. A move both recorded and read again since the last read counts as a new move. The text:

| Case | Code |
| --- | --- |
| Something new | `FEED_READ`: new moves, earlier moves read again, and how many held, went back and moved on |
| The last read is older than the `feed.hours` window | `FEED_READ_OLDER`: counts from the window start and says so |
| Nothing new in the scope | `FEED_READ_QUIET` |
| The newest snapshot was already read | `FEED_READ_CURRENT` |

The full window follows under **All moves**, with the same marks. My Watchlist is the default scope when the Watchlist holds tokens.

## Order and scope

Newest first, from at most `feed.scan` moves in the `feed.hours` before the snapshot. The list shows the first `feed.limit` of them. Scopes:

| Scope | Keeps |
| --- | --- |
| CoinGecko trending (`scope=trending`) | Tokens on the newest snapshot's trending list |
| All observed (`scope=all`) | Every observed token |
| My Watchlist | The reader's watched mints, sent as `mints` with the request and never stored |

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

The primary link opens the pinned Move verdict in Token Autopsy. The evidence path links to **Who traded** (Trading Structure, with Solscan transactions), **Which pool** (Pool Migration) and **Did it hold** (State Durability). Each move card has labeled GeckoTerminal and Solscan buttons. GeckoTerminal opens the stored pool at the move when available. Older events without a stored pool use the latest indexed pool. The header links to the State Transition Matrix on Market Pulse and to Daily Research. When the app shell sees a new snapshot, the feed refetches with the other open screens.

**Share move** exports the recorded rule and the before/at readings from the tile, pinned to the feed snapshot and event time. **Share trading** compares the trade samples before and after when coverage allows, with one sample or stored aggregate measures as fallbacks. A tile with a reserve reading can also share pool depth as supporting context. Each lane keeps its own share action. The Market context block offers token liquidity leaders and paired reserve changes by DEX. [Sharing catalog](SHARING.md#export-catalog)
