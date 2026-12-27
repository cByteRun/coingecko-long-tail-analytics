# Token Pulse architecture

Token Pulse collects Solana pool observations, stores explainable lifecycle states and pool reserves, and serves seven research screens, a read-only wallet check and evidence-backed share cards. [Product concept](CONCEPT.md) · [Local setup](../README.md#setup)

## Stack

| Layer | Implementation | Purpose |
| --- | --- | --- |
| Runtime | Node.js 24, strict TypeScript and Hono | Shared types across the API and browser. Local Node runs server TypeScript directly. Vercel calls the same Hono app |
| CoinGecko | Official `@coingecko/coingecko-typescript` SDK and public GeckoTerminal HTTP API | Analyst access when configured, with a keyless public fallback |
| Storage | Gzipped JSON files named by one manifest | Observations, moves, reports and evidence without a database. The files ship with each deployment |
| Client | React, React Router, Vite and TanStack Query | Routes, query state, polling and dev API proxy |
| UI | Tailwind CSS, shadcn/ui, Radix and Recharts | Dashboard controls, tables and evidence charts. Cohort flows use SVG |
| Media | Satori and `@resvg/resvg-js` | Server-rendered 1200 × 675 PNGs |
| Validation | Zod | Base58-shaped Solana address inputs and report UUIDs |
| Deployment | Vercel static output and Hono function, hourly GitHub Actions collection | One deployment holds the browser app, the API and the snapshot store it reads |

## Modules and business value

| Module | Responsibility | User outcome |
| --- | --- | --- |
| Snapshot and universe | Discover and normalize pools, group by mint, track source, launchpad, sector and DEX | A repeatable set of markets and cohorts to compare |
| Lifecycle and detector | Apply explainable rules and record status transitions | Screen tokens with reasons and investigate a change |
| Liquidity | Compare each main pool's stored reserve with about 6h earlier (Liquidity Flow), count heat signals on backed pools (Hot by liquidity), join both with Exit Capacity and the busiest wallets in Token Autopsy | See where liquidity enters and leaves, and whether it backs a state or a position |
| Autopsy and survival | Calculate wallet concentration, exit estimates, retention and cohort flows | Check individual evidence and compare launch outcomes |
| Wallet Check | Read a wallet's holdings, match each token to the snapshot or a live read, grade each holding by state, move, Liquidity Flow and Exit Capacity | A holder sees which positions are at risk, losing liquidity or larger than their pool |
| Media | Save daily reports and render token, cohort and market cards | Share a finding with supporting numbers and attribution |
| Validation | Frozen cases, format check, persistence read from snapshot history, forward test locked before its outcome, planned manual labels | Measure where the rules agree with evidence and whether states persist |

## Screens and components

Components answer one part of the product question, **where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday's signals hold?** ([Product focus](PRODUCT_FOCUS.md)). The [README demo](../README.md#demo) follows the market, liquidity and token flows into a public-wallet check and a Daily Research export. Rank says how prominent it is: **Lead** is the finding a screen opens with, **Evidence** proves it, **Context** is supporting detail on request. A new component gets a row here before it gets a place on a screen; if it answers none of the questions, it does not ship.

**Route A · a token's move:** Market Pulse (Hot by liquidity or the featured move) → Token Autopsy (decision strip → wallet map and story → move → reason → next snapshot) → evidence (liquidity, who traded, which pool, Solscan) → did it hold → share card.
**Route C · a wallet:** Wallet Check (Risk board → a graded holding → its Liquidity Flow and position) → Token Autopsy of that holding. My Watchlist checks saved tokens independently at `/watchlist`.
**Route B · a launch segment:** Market Pulse Lifecycle moves by sector and launchpad (which segment moved and held) → the segment's moved tokens in Token Screener; or Survival Study (active at an age) → Launchpad Comparison → View cohort, the same launches in Token Screener.

**One question per screen.** Each screen shows its question under the title (`screenQuestion` in [common.tsx](../web/src/components/common.tsx)), and every question is a part of the product's answer: where liquidity moves, which tokens changed state and why, whether the wallet is exposed, and whether earlier moves held.

| Screen | Its question | Not here |
| --- | --- | --- |
| Market Pulse | Where is trading heating up on backed pools, which tokens changed state, and did earlier signals hold? | The per-move list (Lifecycle Feed), cohort charts (Survival Study) |
| Lifecycle Feed | What moved since my last read, where is liquidity leaving, and did earlier moves hold? | Market-wide mix and checks (Market Pulse) |
| Daily Research | What is the finding of the day, and what became of earlier moves? | More than `researchNow.evidence` examples (Lifecycle Feed) |
| Token Autopsy | Why did this token move, does liquidity back it, who traded around it, and did the move hold? | Evidence that does not change how to read the move stays below the first block |
| Token Screener | Which tokens sit in each state, where is liquidity moving, and who is trading them? | |
| Wallet Check | Which of my holdings are at risk: Zombie or Declining, losing liquidity, or at Low Exit Capacity? | |
| Survival Study | Which launches still trade at a given age, by launchpad and sector? | |

| Screen | Component | File | Rank | Route · step | Question it answers | Data | Criterion it serves | What the user gets |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Market Pulse | Daily brief counts | [MarketPulse.tsx](../web/src/screens/MarketPulse.tsx) `DailyBrief` | Lead | A · 1 | How many tokens changed state, and how many states held a day later? | `brief.moved`, `insight.total`, `track` | Usefulness, accuracy | The market answer in two numbers |
| Market Pulse | Inspected transition | `DailyBrief` | Lead | A · 1 | One move, why the rule fired, what the next snapshot showed | `latestMove` (`featuredMove` in [pulse.ts](../server/views/pulse.ts): a held move of the token that moved least in the window, into Zombie first, then the deepest pool), `featuredTransition` | Explains the data, demo | A concrete example and one action, Inspect transition |
| Market Pulse | Hot by liquidity | [hot.tsx](../web/src/components/hot.tsx) `HotPanel`, server [heat.ts](../server/lifecycle/heat.ts) | Lead | A · 1 | Where is trading heating up on a pool that keeps its liquidity? Up to `heat.rows` backed pools with at least `heat.minSignals` of five heat signals, each with its signals, reserve then → now, buyers against sellers and its state | `GET /api/liquidity` `hot` | Usefulness, CoinGecko data | Active, liquid tokens at the snapshot they heat up; a Zombie that is hot says so |
| App shell | Liquidity leaders (left rail) | [insights.tsx](../web/src/components/insights.tsx) | Context | A · 1 | The hottest backed pool, and the largest USD gain and loss over 6h | `GET /api/liquidity` `hot`, `leaders` | Usefulness | Where the money moved, in dollars, on every screen |
| Market Pulse | Next screens: Lifecycle Feed, Daily Research, Survival Study | `NextScreens` | Navigation | A · 1, B · 1 | Which screen answers the next question: each card names it and shows its first answer (moves in view with the three newest, the edition, the cohort line) | `transitions`, `research`, `survivalNote`, `flowNote` | Design and demo | Market Pulse answers what changed on the market; the per-move list, the cohort charts and the edition live on their own screens |
| Market Pulse | Did yesterday's calls hold? (Move Confirmation, Controls, State Transition Matrix) | [checks.tsx](../web/src/components/checks.tsx) `MoveConfirmCard`, `ControlsCard`; `TransitionMatrix` | Evidence | A · 4 | Do the states mean something after the fact? | `confirm`, `controls`, `track` | Accuracy | Each check with its own horizon and `k of n` |
| Market Pulse | More from this snapshot, closed by default: Tokens to watch, Does Golden hold Alive, Why it matters | `MoreSection` in [common.tsx](../web/src/components/common.tsx); `WatchSnapshot`, [golden.tsx](../web/src/components/golden.tsx) `GoldenHoldCard`, `WhyItMatters` | Context | — | Secondary reads of the snapshot; a rail anchor inside opens it | `watch`, `goldenHold`, `narrative.notes` | Design | The screen leads with its question; the rest is one click away. In the Snapshot Watchlist scope Tokens to watch stays open |
| Market Pulse | Lifecycle mix, narrative and legend | `StateCards` | Context | A · 1 | What the seven states look like in this snapshot | `states`, `narrative`, `comparison` | Explains the data | The full distribution once the headline is read |
| Market Pulse | Lifecycle moves by sector and launchpad | `SegmentMovesCard`, server [segments.ts](../server/views/segments.ts) | Evidence | B · 1 | Which segment moved, into which state, and did its moves hold? One generated finding per segment kind and metric (Moved, Held when read again, Into Zombie), the two counts per row, each row opening its moved tokens in Token Screener at the same snapshot | `segments` | Usefulness, accuracy | Which segment to open next and why; a large segment is not read as unstable by size alone |
| Token Screener | Segment header, when opened with `sector`, `launchpad` or `movedSince` | `SegmentHeader` | Lead | A · 1, B · 4 | Which segment the link opened, at which snapshot and over which window. The whole-market headline (`SCR_HEADLINE`) and the filter presets show only on a plain visit | URL parameters, `meta.asOf` | Usefulness | The click shows its own result first |
| Token Screener | This segment's moves | [Screener.tsx](../web/src/screens/Screener.tsx) `SegmentSummary` | Lead | A · 1, B · 4 | In the selected view, how many tokens moved, were read again and held, per move type | `tokens[].moveCheck` | Usefulness, accuracy | What the filtered list means before reading it |
| Token Screener | Tokens table | `Screener` | Evidence | A · 1, B · 4 | Each token's state, the move that led to it and its durability. The Launchpad · pool DEX column uses `LaunchpadMark` ([launchpad.tsx](../web/src/components/launchpad.tsx)): the launchpad with its mark on top, the observed pool's DEX under it | `tokens` | Usefulness | Pick the token to inspect |
| Token Screener | Whole Solana market context | `MarketContext`, folded | Context | — | Market volume, new launches and Zombie → Reviving, not the filter | `context` | Explains the data | Market backdrop, kept apart from the segment's result |
| Token Autopsy | Decision strip | [strip.tsx](../web/src/components/strip.tsx) `DecisionStrip`, server [strip.ts](../server/lifecycle/strip.ts), [answer.ts](../server/lifecycle/answer.ts), [backing.ts](../server/lifecycle/backing.ts) | Lead | A · 2 | Four cards of one shape for every token: who trades it (window volume by wallet group, CoinGecko 24h sides), liquidity in or out (the Liquidity answer and the reserve by hour), a day later (`k of n` tokens of this state by their state 24h on), does the state hold (Hold answer and the last snapshots as squares) | `who`, `liquidityFlow`, `answer.liquidity`, `outcome`, `answer.hold`, `story.points` | Usefulness, design | The token read in a few seconds, each card linked to its evidence |
| Token Screener, Wallet Check, Market Pulse, Survival Study | Four reads | [reads.tsx](../web/src/components/reads.tsx), [regime.ts](../shared/regime.ts), server [regime.ts](../server/lifecycle/regime.ts) | Lead | A · 2 | The decision strip as four marks and a verdict per token or holding; regime bar and map; a day later by state and by pool depth | `outcomes`, `regime`, `reads`, `depthText` | Usefulness, design | Which tokens hold steady and which are at risk of a state change, by the same rules on every screen |
| Token Screener | Liquidity by DEX; side panel Pool depth and Category map | [dexmap.tsx](../web/src/components/dexmap.tsx), [depth.tsx](../web/src/components/depth.tsx), `GET /api/tokens/:mint/depth` (`tokenDepth` in [autopsy.ts](../server/views/autopsy.ts)) | Lead | A · 2 | The view's tokens by DEX lane and pool reserve with net 6h change per DEX; the selected token's pools, positions and category | `tokens[].dex`, `metrics.reserveUsd`, `liquidity`; `depth`, `category` | CoinGecko data, Solana integration, design | Where liquidity sits across DEX pools and how deep one token's pool is |
| Token Autopsy | Pool depth, Category map | [depth.tsx](../web/src/components/depth.tsx), server [depth.ts](../server/lifecycle/depth.ts) | Lead | A · 2 | Launchpad → pools by reserve, positions against the main reserve with Exit bands; tokens of the same sector by reserve and turnover with the token's rank and active counts by depth band | `depth`, `category` | CoinGecko data, Solana integration, design | How deep the pool is, and whether that depth is common in its category |
| Token Autopsy | Wallet map | [strip.tsx](../web/src/components/strip.tsx) `WalletMap` | Lead | A · 2 | The window's busiest wallets by net side and volume against the reserve, coloured by group, to Solscan | `who.points` | Solana integration, CoinGecko data | A two-way swarm or one-way buyers at a glance |
| Token Autopsy | The move and what came after it | [verdict.tsx](../web/src/components/verdict.tsx) `MoveVerdict` | Lead | A · 2 | Why the token moved, by which rule's metric and base, and what came after: the next snapshot with its time, later moves and the move type's base rate (`durability.outcome`). With a move the page opens here; the token strip with price and market cap moves to Supporting context. The evidence lines lead with a pool shift, then who traded, then the reserve. The right column keeps only evidence that changes how to read the move: the reserve when it is the rule's metric, `structure.material`, and pools when `poolsMatter`; the rest is linked below. | `lastMove`, `story.text`, `story.compare` (rule row and base), `durability.move`, `structure.material`, `structure.brief` (no move), `poolActivity.brief` | Explains the data, originality | The answer and its outcome in one block, with Share |
| Token Autopsy | What changed in the market | [questions.tsx](../web/src/components/questions.tsx) `MoveQuestions` | Lead | A · 2 | Did trading fade or move to another pool, fewer traders or the same ones trading less, did the reserve change and was liquidity removed, what to check next: each answer with its metric, window and source tag | `questions` | Accuracy, Originality, CoinGecko data | What the move means for the token, not only for the rule |
| Token Autopsy | Trading Structure | [structure.tsx](../web/src/components/structure.tsx) | Evidence | A · 3 | Who made the volume (shares on a bar, before the move as a dot) and the measures behind the state against their Zombie Detector cutoffs, down to Solscan transactions | `structure`, `token.signals` | CoinGecko data, Solana integration | Verifiable trades behind the move |
| Token Autopsy | Pool Migration | [migration.tsx](../web/src/components/migration.tsx) | Evidence (card when a pool share shifted or every pool faded, else one line) | A · 3 | Did trading fade, or move to another pool of the token? | `poolActivity` | Accuracy, CoinGecko data | Whether the move reflects the token or only its main pool |
| Token Autopsy | State Durability | [durability.tsx](../web/src/components/durability.tsx) `DurabilityCard` | Evidence | A · 4 | How long the state has held, whether the token keeps moving, how often the same move held | `durability` | Originality, accuracy | Time in state next to Exit Capacity |
| Token Autopsy | Lifecycle Story | [story.tsx](../web/src/components/story.tsx) | Evidence | A · 4 | The token over time: states and metrics on one axis | `story` | Originality | The move in its history |
| Token Autopsy | Rule audit | `RuleAudit` | Evidence (open) | A · 3 | Each Zombie signal against its cutoff, stored and on the trade sample | `token.signals`, `sample` | Explains the data | Why this state, signal by signal |
| Token Autopsy | Distance to the next state, Exit Capacity | `MarginsCard`, `ExitGauge` | Context | A · 4 | How far the state sits from its cutoffs, and a position against the reserve | `margins`, `exit` | Usefulness | What the state means for a position |
| Token Autopsy | Evidence sections, each a `MoreSection` that opens on its anchors: wallets of the trade window and the rule audit (open), the move, trading structure and durability, liquidity and exit, evidence log | `MoreSection`; `TopTradersCard`, `RuleAudit`, `MoveVerdict`, `TradingStructure`, `ExitGauge`, `EvidenceLog` | Evidence (a card's link opens its section) | — | The full metric set | `watch`, `goldenHistory`, `wallets`, `repeat`, `candles` | Usefulness | Detail on request |
| Token Autopsy | Share card and X draft | [ShareDialog.tsx](../web/src/screens/ShareDialog.tsx) | Lead action | A · 5 | The finding as a PNG, X draft and unfurling link | `/api/share/token/:mint` | Shareability | A post with attribution and snapshot time |
| Survival Study | Active at an age | [Survival.tsx](../web/src/screens/Survival.tsx) `ActiveAtAge` | Lead | B · 2 | What share of observed launches is still active at a chosen age? | `ages` | Usefulness, accuracy | One answer with `k of n` and coverage per age |
| Survival Study | Launchpad Comparison | `LaunchpadComparison` | Evidence | B · 3 | Activity among observed launches aged n+ days: k of n Active per launchpad in the latest snapshot (not a reading at day n). View cohort opens the same launches in Token Screener (snapshot, launchpad, `minAge`, `cohort=launch`, the study's date window, sector and DEX). State mix, all ages is folded below as detail. The comparison share uses the selected age and snapshot in `GET /api/survival/share`; its preview restores the study filters and opens `#launchpads` | `launchpadAges`, `launchpads` | Accuracy | Platforms compared on one denominator, each opening the same tokens |
| Survival Study | Survival curve, cohort flow, breakdown, week, methodology | `Curve`, `Flow`, `Breakdown`, `Week`, `Methodology` | Context | B · 3 | The cohort by age, path and sector | `curves`, `flow`, `breakdown`, `week`, `limits` | Explains the data | Detail behind the lead result |
| Survival Study | Liquidity between pools | [liquidity.tsx](../web/src/components/liquidity.tsx) `PoolFlowPanel` | Context | B · 3 | Net reserve by venue and launchpad for pools read twice, the launchpad that lost liquidity most often, and tokens whose main pool changed, beside which markers came before fading | `/api/liquidity/pools` | Usefulness | Counts reserve moves between pools; not why. The token-by-token map is Market Pulse's |
| Wallet Check | Liquidity risk to your holdings | [Wallet.tsx](../web/src/screens/Wallet.tsx) `WalletLiquidity` | Evidence | — | Share of the checked value in Outflow pools, with LP removed, whose Exit level fell and in Inflow pools; each affected holding's position against the reserve then and now | `liquidity` of `POST /api/wallet` | Solana integration, usefulness | The wallet's own pools only |
| All screens | External links | [external.tsx](../web/src/components/external.tsx), [links.ts](../shared/links.ts) | Evidence | — | The token on GeckoTerminal (main pool chart and trades), Solscan (mint) and CoinGecko (coin page, Token Autopsy). A link that cannot be checked is drawn dimmed with a tooltip to check it by hand ([External links](#external-links)) | `pool`, `mint`, `info.coingeckoId` | Solana integration | Links out; nothing is read back |
| Daily Research | Now: the current read | [now.tsx](../web/src/components/now.tsx) `CurrentRead` | Lead | A · 1 | What changed on the market, and what became of the earlier moves, at the newest snapshot; the moves behind it open Token Autopsy | `now` | Usefulness, accuracy | One answer that updates with every snapshot |
| Daily Research | Edition and its freshness | [Research.tsx](../web/src/screens/Research.tsx) | Lead | A · 1 | The day's finding as a published edition; the line under its title says whether newer snapshots exist and when the next edition is written | report, `report.update` | Shareability, usefulness | A reason to return daily |
| Lifecycle Feed | Lanes: Where large entries hold, Active states that held longest, Active tokens losing liquidity | [lanes.tsx](../web/src/components/lanes.tsx) `FeedLanes` | Lead | A · 1 | Where Golden-read large entries still hold, which active states are Settled, which active tokens show an Outflow or LP removed | `/api/tokens` rows: `golden.entries`, `durability`, `held`, `liquidity` | Usefulness | Three short lists to open first, each with its rule in the title |
| Lifecycle Feed | Moves of the last day | [Feed.tsx](../web/src/screens/Feed.tsx), [feed.tsx](../web/src/components/feed.tsx) | Lead | A · 1 | Every move with its reason, its evidence path and what the next snapshot showed, on the newest snapshot | `/api/feed` | Usefulness | What changed since the last visit, in one list |
| My Watchlist | Saved mint flags and Watchlist moves | [Watchlist.tsx](../web/src/screens/Watchlist.tsx) | Evidence | C · 3 | Which saved tokens changed state, lost liquidity or have Low Exit Capacity? | `GET /api/tokens`, `/feed?scope=watch` | Usefulness | The saved mint list is stored in the browser; the Feed request includes those mints only in watch scope |
| Wallet Check | Risk board, Liquidity risk to your holdings, graded holdings and their preview | [Wallet.tsx](../web/src/screens/Wallet.tsx) | Lead | A · 1 | Which holdings are at risk, which to watch and which hold up, and why: state, move, Liquidity Flow, exit and State Durability; gaining against slowing | `/api/wallet` `grades`, `trends`, `holdings[].flags` | Usefulness | Grades count readings; no forecast, no advice |
| Wallet Check | Changed State and coverage | [Wallet.tsx](../web/src/screens/Wallet.tsx) | Lead | A · 1 | Which of my holdings changed state, and how much of my value is covered | `/api/wallet` | Usefulness, Solana integration | Route A from a holder's own tokens |
| App shell | Key insights rail | [insights.tsx](../web/src/components/insights.tsx) | Context | A · all | Where am I on the route? On a token with a recorded move: Move → Why → Evidence → Outcome; without one: State → Signals → Trades & pools → History | pulse, autopsy query | Design | The route without repeating the page; market insights only on overview screens |
| Proof & Trust | Forward Test and seals | [Proof.tsx](../web/src/screens/Proof.tsx), [forward-test.tsx](../web/src/components/forward-test.tsx) | Evidence | A · 4 | How did the locked states fare? | `GET /api/proof/forward` and CSV/lock downloads | Accuracy | Checks lock SHA-256 against the ledger without opening the snapshot store |
| Proof & Trust | Spec map and fixtures | [export-proof.ts](../scripts/export-proof.ts), [evidence.json](../validation/evidence.json) | Evidence | — | Where did each result come from and which cases test its rules? | Build-time spec and Vitest JSON | Accuracy | Shared IDs with the interactive Guide |
| App shell | Snapshot memory bar | [pulsebar.tsx](../web/src/components/pulsebar.tsx) | Context | — | Moves in 24h and how many held, Inflow, Outflow and LP removed over 6h, Golden, the trending Zombie share, each linking to its screen | pulse, liquidity, tokens | Usefulness | Counts only; under the header on every screen |
| App shell | Market ticker | [ticker.tsx](../web/src/components/ticker.tsx) | Context | — | The snapshot's findings: Daily insight, Zombie share, state moves, Your watchlist (state, flow, wallets), Golden and setups, Liquidity entering and Liquidity leaving with LP removed, tokens to watch | pulse | Design | Left out of Token Autopsy, where it would compete with the evidence |

## File map

```text
token-pulse/
├── README.md                       [implemented]  judge guide, setup and integration map
├── AGENTS.md                       [implemented]  project and documentation rules
├── CHANGELOG.md                    [implemented]  what changed for the reader, by date
├── docs/
│   ├── BRIEF.md                     [implemented]  organizer requirements
│   ├── CONCEPT.md                   [implemented]  product scope and methodology summary
│   ├── METHODOLOGY.md               [implemented]  states, signals, parameters and text generation
│   ├── VALIDATION.md                [implemented]  validation ledger: labels, persistence, text checks
│   ├── ARCHITECTURE.md              [implemented]  runtime and data contracts
│   ├── READING_GUIDE.md             [implemented]  key figures, where they appear and why two can differ
│   ├── PRODUCT_FOCUS.md             [implemented]  the main question, users and the four questions of one visit
│   ├── LIFECYCLE_FEED.md            [implemented]  Lifecycle Feed events, lanes and since-your-last-read
│   ├── DAILY_RESEARCH.md            [implemented]  Daily Research current read and published edition
│   ├── AUTOPSY_ANSWER.md            [implemented]  why Token Autopsy opens with answer cards, and the cases behind them
│   └── screenshots/                [implemented]  live product captures for README
├── package.json                    [implemented]  development and build commands
├── tsconfig.json                   [implemented]  strict types and import aliases
├── vite.config.ts                  [implemented]  Vite build and API proxy
├── vercel.json                     [implemented]  install step that pulls the snapshot store, build, rewrites, and the store and validation files for the function
├── .github/workflows/snapshot.yml  [implemented]  hourly collection: pull the store, take a snapshot, publish the store, deploy
├── .env.example                    [implemented]  local and hosted configuration
├── api/index.ts                    [implemented]  hosted Hono entry point
├── scripts/store-pull.ts, store-push.ts [implemented]  download and publish the snapshot store on the `snapshots` branch
├── scripts/import-postgres.ts      [implemented]  one-time import of the earlier Postgres or PGlite history
├── scripts/
│   ├── snapshot.ts                 [implemented]  manual snapshot
│   ├── usage.ts                    [implemented]  Analyst quota inspection
│   ├── freeze-case.ts              [implemented]  freezes a real observation as a validation case
│   ├── cases.ts                    [implemented]  case format and offline replay
│   ├── replay-cases.ts             [implemented]  replays cases, accepts intended changes with --write
│   ├── check-formats.ts            [implemented]  compares one token across Screener, Autopsy, Pulse, X draft and PNG
│   ├── persistence.ts              [implemented]  state persistence over a horizon, fills seven-day reads
│   ├── forward-lock.ts             [implemented]  forward test: lock a snapshot's states with a SHA-256 ledger line
│   ├── export-proof.ts            [implemented]  execute Vitest and export the two math spec tables with test results
│   ├── forward-grade.ts            [implemented]  forward test: re-read locked pools after 24h and 48h and write the grade (rules F1, F2, F3)
│   ├── move-check.ts               [implemented]  move confirmation over the stored history (`pnpm validate:moves`)
│   ├── flow-check.ts               [implemented]  Liquidity Flow markers against the state 6h and 12h later, over HTTP (`pnpm validate:flows`)
│   ├── controls.ts                 [implemented]  controls C1: record and score the eight deep markets (`pnpm validate:controls`)
│   ├── coingecko-mcp.mjs           [implemented]  local launcher for the CoinGecko MCP server on a Windows host; not used by the app
│   ├── link-check.ts               [implemented]  every main pool of the newest snapshot in CoinGecko pools/multi, trading its own mint (`pnpm validate:links`)
│   ├── invariants.ts               [implemented]  rule oracle from Methodology, row, counter and text checks
│   └── audit-snapshot.ts           [implemented]  snapshot audit: states, counters, text and extreme tokens (`pnpm validate:snapshot`)
├── shared/
│   ├── methodology.ts              [implemented]  versioned thresholds, sample floors, Wallet Check limits and state groups
│   ├── watchlist.ts                [implemented]  local mint join, coverage counts and risk flags for My Watchlist
│   ├── icons.ts                    [implemented]  CoinGecko image host mapping and avatar timeout
│   ├── share.ts                    [implemented]  X post budget shared by cards and the share dialog
│   ├── links.ts                    [implemented]  the one builder of GeckoTerminal, Solscan and CoinGecko links, with Solana address and signature checks
│   ├── marks.ts                    [implemented]  invisible marks around snapshot values in generated text; plain() for cards and posts
│   ├── sources.ts                  [implemented]  which source tag each kind of Token Autopsy evidence carries (snapshot, read on open, kept with move)
│   └── types.ts                    [implemented]  data contracts
├── server/
│   ├── index.ts                    [implemented]  local HTTP server and scheduler
│   ├── local-snapshot-config.ts    [implemented]  local snapshot interval and environment precedence
│   ├── app.ts                      [implemented]  HTTP routes and response policy
│   ├── coingecko.ts                [implemented]  SDK, public fallback, queue and LRU
│   ├── read-cache.ts               [implemented]  bounded process-local caches for application reads, dropped on data writes
│   ├── snapshot.ts                 [implemented]  collection and persistence
│   ├── store.ts                    [implemented]  the questions screens ask of the snapshot store
│   ├── storage/                    [implemented]  the store itself: files and lock (files.ts), file format and retention (format.ts), timeline (timeline.ts), reads and writes (store.ts), compact signals (signals.ts)
│   ├── universe/pools.ts           [implemented]  pool normalization and labels
│   ├── copy/                       [implemented]  template registry, slot formatter, checks, narratives and the lifecycle read (read.ts)
│   ├── detectors/zombie.ts         [implemented]  signal calculations
│   ├── exit.ts                     [implemented]  Exit Capacity: exitLevel (the only use of the limits), the reference position, the holder estimate and Exit over time
│   ├── tracked.ts                  [implemented]  validation mints the snapshot re-reads every time
│   ├── views/story.ts              [implemented]  Token Autopsy Lifecycle Story: points, moves, before / at / now and generated lines
│   ├── lifecycle/confirm.ts        [implemented]  move confirmation: held, went back, moved on at the next snapshot
│   ├── lifecycle/durability.ts     [implemented]  State Durability: level, last move outcome and its move type's base rate
│   ├── lifecycle/structure.ts      [implemented]  Trading structure around the last move: pool measures Before / At move / Now, trade sample split at the move, main pool change
│   ├── lifecycle/traders.ts        [implemented]  Top wallets by volume: busiest wallets of the trade window, bought / sold / net, matched to the ten largest holders
│   ├── lifecycle/golden.ts         [implemented]  Golden over time: the six Golden checks re-applied to each stored observation
│   ├── lifecycle/flow.ts           [implemented]  Golden evidence: clean flow, two-way share, large entries, holder change, setup checks and the hold rule
│   ├── lifecycle/liquidity.ts      [implemented]  Liquidity Flow: reserve against the same pool 6h earlier, price and depth split, LP added or removed, track record by marker
│   ├── views/liquidity.ts          [implemented]  Liquidity map (GET /api/liquidity): flows by token, DEX and state, earlier flows read again, X draft; liquidity between pools (GET /api/liquidity/pools): by venue and launchpad, main-pool switches
│   ├── lifecycle/heat.ts           [implemented]  Hot by liquidity: five heat signals on backed pools, ranked rows and their text
│   ├── lifecycle/backing.ts        [implemented]  Token Autopsy third answer card: does liquidity back the state, and the five busiest wallets' net
│   ├── lifecycle/holders.ts        [implemented]  holder series from CoinGecko holders_chart, shared by Token Autopsy and Golden reads
│   ├── golden-read.ts              [implemented]  Golden reads at each snapshot: trades/range and holders_chart for setup candidates, hold reads for setups and Golden
│   ├── lifecycle/pools.ts          [implemented]  Pool Migration: hourly volume of up to three pools of the token before and after the move, depth across pools
│   ├── lifecycle/margins.ts        [implemented]  Margins to the next state: each rule's value, cutoff and room
│   ├── lifecycle/depth.ts          [implemented]  Token Autopsy pool depth and category map
│   ├── lifecycle/regime.ts         [implemented]  Four reads: tokens and holdings by verdict, deep against thin pools a day later
│   ├── lifecycle/strip.ts          [implemented]  Token Autopsy decision strip: window volume by wallet group, wallet map points, what came of a state 24h on
│   ├── lifecycle/answer.ts         [implemented]  Token Autopsy answer cards: Hold and Basis verdicts joined from durability, margins, pools, trade sample, Golden and Exit Capacity
│   ├── lifecycle/questions.ts      [implemented]  Questions to the move: faded or moved, fewer traders or slower, reserve and removals, next check
│   ├── views/segments.ts           [implemented]  Market Pulse lifecycle moves by sector and launchpad and their generated findings
│   ├── views/survival.ts           [implemented]  Survival Study: active at an age per cohort and per launchpad, curves, flow
│   ├── lifecycle/retention.ts      [implemented]  Does Golden hold Alive: one reading per token, Golden against other Alive, Fisher exact test
│   ├── views/feed.ts               [implemented]  move events shared by Lifecycle Feed (/feed) and Daily Research: newest moves, reasons, outcomes and the newest snapshot's changes
│   ├── views/cached.ts             [implemented]  per-snapshot caches of the common screen reads and warm-up after collection
│   ├── views/now.ts                [implemented]  Daily Research current read of the newest snapshot (docs/DAILY_RESEARCH.md)
│   ├── views/confirm.ts            [implemented]  move confirmation tally and generated lines for Market Pulse and Token Screener
│   ├── controls.ts                 [implemented]  controls C1: scores recorded pools responses of pre-registered deep markets
│   ├── forward-artifacts.ts        [implemented]  forward ledger, checksum and raw artifact downloads
│   ├── forward.ts                  [implemented]  forward test: fade rule, Fisher test, matrix summary, reads validation/forward/
│   ├── wallet.ts                   [implemented]  Wallet Check: holdings, states, position against pool reserve, summary
│   ├── icons.ts                    [implemented]  token icons from CoinGecko or onchain metadata, host allowlist, monogram
│   ├── security.ts                 [implemented]  origin check, rate limits, response headers and page CSP
│   ├── lifecycle/classify.ts       [implemented]  lifecycle state rules
│   ├── views/                      [implemented]  Pulse, Screener, Autopsy and Survival
│   └── media/                      [implemented]  report aggregation, PNG rendering and unfurling share links (unfurl.ts)
├── web/
│   ├── public/                     [implemented]  brand asset and bundled fonts
│   └── src/                        [implemented]  screen routes, UI, API query layer and read-only Wallet Standard connection (lib/wallet.ts)
│       ├── screens/                [implemented]  Market Pulse, Lifecycle Feed (Feed.tsx), Token Screener, Token Autopsy, Wallet Check, My Watchlist (Watchlist.tsx), Survival Study, Daily Research, Saved drafts, How to use (Guide.tsx, interface copy only)
│       └── components/             [implemented]  app shell: external GeckoTerminal, Solscan and CoinGecko links for every token (external.tsx), screen tabs and the snapshot sync that refetches open screens on a new snapshot (shell.tsx), Daily Research current read (now.tsx), Golden stage chip, six-check meter and setup-to-held ladder (golden-stage.tsx), Key insights rail with the Featured move and its State Durability (insights.tsx), the closed More section (common.tsx `MoreSection`), Trading Structure (structure.tsx), Pool Migration (migration.tsx), Golden over time and Does Golden hold Alive (golden.tsx), the evidence path of a move (path.tsx), Token Autopsy's first block, the move, its reason and outcome with one line per piece of evidence (verdict.tsx), snapshot ticker (ticker.tsx), snapshot memory bar under the header (pulsebar.tsx), Autopsy Lifecycle Story (story.tsx), the launchpad and sector marks shared by Market Pulse, Survival Study and Token Screener (launchpad.tsx), Participant Breakdown with the Accumulation tag (participants.tsx), Hot by liquidity (hot.tsx), the Lifecycle Feed lanes (lanes.tsx)
├── test/copy.test.ts               [implemented]  generated-text checks and classifier reasons
├── test/cases.test.ts              [implemented]  replays every frozen case
├── test/invariants.test.ts         [implemented]  classifier against the Methodology oracle at every cutoff, Screener rows, reason wording
├── test/analytics-invariants.test.ts [implemented]  cross-module analytic invariants: margins against the classifier, churn window, move outcomes, sample named in every base rate, matrix totals, Exit over time, segment view totals, watch grade with the trade sample
├── test/wallet.test.ts             [implemented]  Wallet Check selection, Exit levels and text checks on synthetic holdings, liquidity risk to the holdings
├── test/links.test.tsx            [implemented]  link builder, dimmed buttons, link coverage of every real token in cases, controls and forward locks
├── test/snapshot-store.test.ts     [implemented]  retention grid, 6h and 24h pairs, thinned history, atomic writes, lock, read-only hosting
├── test/security.test.ts           [implemented]  key, privacy, origin, rate-limit, header and icon-host invariants
├── test/pools.test.ts              [implemented]  main pool choice
├── test/methodology.test.ts        [implemented]  cutoffs at their parameters, state rule order, Exit limits, seeded random invariants
├── test/watch.test.ts              [implemented]  tokens to watch: Golden conditions, edition ranks, seeded invariants, wording, Screener and Autopsy lens
├── test/docs.test.ts               [implemented]  Methodology and the validation ledger match the code: parameters, version, codes, contexts, columns
├── test/durability.test.ts         [implemented]  State Durability levels at each parameter, run, base rate and wording
├── test/unfurl.test.ts             [implemented]  share link page: Open Graph and X tags, absolute URLs, escaping
├── test/sync.test.ts               [implemented]  Screener row, reads, PNG card and X draft agree on each frozen case; frozen inputs locked
├── validation/forward/             [implemented]  forward-test locks, grades and the SHA-256 ledger (bundled with the API by vercel.json)
├── validation/cases.lock.json      [implemented]  SHA-256 of each frozen case's inputs
├── validation/labels.csv           [implemented]  hand-label ledger, header only, 0 labels
├── validation/controls/            [implemented]  controls C1: hashed expectations and recorded responses of eight deep markets
└── validation/cases/               [implemented]  11 frozen real cases with inputs, evidence links and expected output
```

## Data flow

1. The collector pages through trending and new Solana pools. Analyst mode seeds age buckets through Megafilter. Batch pool reads refresh previously observed markets.
2. The collector groups observations by mint, retains source labels and keeps the main pool among overlapping observations: the largest active pool with at least `mainPoolActiveShare` of the largest reserve, else the largest reserve. Metadata enrichment supplies sector and holder context.
3. The lifecycle rules use pool metrics and previous observations for state, score and explanation. A changed state creates a move with the metrics on both sides of it. The snapshot, its moves and its tokens are published by one manifest, so no reader sees a partial snapshot. The collector then thins the history by [the retention rule](#retention).
4. Market Pulse, Token Screener and Survival Study aggregate saved data. Autopsy loads recent trades, candles and metadata on demand, with additional holder and liquidity evidence when available. Autopsy keeps the two sources apart in its response: `token.signals` and `snapshotScore` are stored with the snapshot and decide the state; `sample` recounts the signals on the trade sample read when the page opened, and `sources` gives the snapshot time, the read time, the sample size and interval, and generated lines (`autopsy_source`). A stored snapshot other than the newest reads nothing on open (`sources.archived`). Links from findings carry `?snapshot=&move=`; the response's `pin` names that move and any move recorded after it ([Pinned findings](AUTOPSY_ANSWER.md#pinned-findings)). See [Two sources on one page](AUTOPSY_ANSWER.md#two-sources-on-one-page).
5. Wallet Check reads a wallet's balances on request, takes the state of each held token from the latest snapshot or a live read of its pools, and returns the summary without storing the address. The browser checks saved watchlist mints independently against the latest snapshot, even without an address.
6. After each snapshot the collector writes a new Daily Research edition when the latest is `reportEditionHours` (6h) older; a snapshot gets at most one edition. Reading a report adds a "Since publication" block computed from the snapshots stored after it, never saved with the report. A report UUID refers to a stored payload, from which PNG artwork is rendered. Token and cohort cards produce both their text and artwork from the same current analysis.

The local scheduler takes its interval from `SNAPSHOT_INTERVAL_MINUTES` in `.env` ahead of the inherited value. The default is 15 minutes. Set it to 0 to disable automatic collection. Restart the server after changing the value. It checks frequently and skips a snapshot if the last one is recent. The hosted app does not collect. `.github/workflows/snapshot.yml` runs at minutes 07 and 47 each hour and skips when the newest snapshot is less than 50 minutes old, so the second slot recovers a missed run without collecting twice in a normal hour. Concurrent collection calls in one process reuse the active snapshot task.

After collection, the workflow runs `pnpm storage:audit`: it checks every file against the manifest and prints the stored snapshots nearest 6h, 24h and 7 days before the newest one. A gap there means Liquidity Flow or a comparison has no earlier reading.

## CoinGecko API and caching

Successful responses are held in a process-local LRU of up to 2,000 entries. The cache key is the API mode, upstream path and normalized query. Identical pending calls share a promise. Analyst has up to four requests in flight with 150 ms between starts. Public calls are serial with 2.6 seconds between starts. Both modes back off on rate limits. Runtime instances keep independent caches. The snapshot store keeps product observations independently of the response TTLs. [Implementation](../server/coingecko.ts)

Successful collection records outbound CoinGecko attempts in snapshot `payload.requests` and returns `requests` from the collection endpoint. The count includes retries and enrichment and excludes cache hits and reads started by visitor requests. Older snapshots wrote a zero placeholder. `pnpm usage` reads account-wide CoinGecko credits across all keys and workloads.

| API call | Cache TTL | Access or caller |
| --- | --- | --- |
| `/onchain/networks/solana/trending_pools`, `new_pools` and `pools/multi/{pools}` | 5 min | Snapshot collector |
| `/onchain/pools/megafilter` | 5 min | Snapshot collector with Analyst |
| `tokens/{mint}/pools` | 10 min | Autopsy and Wallet Check when resolving an unsnapshotted mint |
| `/onchain/wallets/{address}/balances` | 10 min, cached without the address | Wallet Check with Analyst |
| `pools/{pool}/trades` | 5 min | Autopsy |
| `pools/{pool}/ohlcv/hour` | 10 min | Autopsy and Screener charts |
| `pools/{pool}/liquidity_events` | 30 min | Autopsy with Analyst |
| `tokens/{mint}/info` | 6 hours | Metadata enrichment and Autopsy |
| `tokens/{mint}/top_holders` | 60 min | Autopsy with Analyst |
| `/key` | No useful cross-run cache | One request in the Analyst quota CLI, which exits after printing usage |

Short paths in the table are relative to `/onchain/networks/solana`. Keyless mode maps `/onchain/…` to the public GeckoTerminal endpoint. The browser uses the application API. [Endpoint-to-product map](../README.md#how-coingecko-api-is-used)

## Application API

| Endpoint | Behavior |
| --- | --- |
| `GET /api/pulse?compare=7&scope=trending` | Snapshot finding, seven-state distribution and segments. `scope=all` includes all observed mints. `snapshot` selects a retained snapshot ID. The response includes recent snapshot choices. Survival, cohort flow and recent transitions use full snapshot coverage |
| `GET /api/tokens` | Latest saved token list, market context and each row’s three-step read, reference-position interpretation and State Durability level. `then` (a snapshot ID) with `thenScope` adds each row's state at that earlier snapshot for tokens in that Market Pulse view then, so a State Transition Matrix cell opens exactly the tokens it counts. `snapshot` selects a retained snapshot ID and returns 404 when unavailable. `movedSince` adds each token’s latest classified transition from the same window used by the Market Pulse brief. The Screener matches the recorded destination state and preserves snapshot coverage |
| `GET /api/feed?scope=trending` | Lifecycle Feed screen (`/feed`), with `snapshot`: what the newest snapshot recorded and read again in the scope ([Lifecycle Feed](LIFECYCLE_FEED.md)): the newest moves between classified states in the last day with reason, metric pairs, state now and the next snapshot's outcome. `scope=all` covers every observed token; `mints` (comma-separated, at most 200) narrows it to the reader's Watchlist and is not stored; `read` (ISO time of the reader's last read, kept in the browser) adds `sinceRead`: new moves and new outcomes since then ([Since your last read](LIFECYCLE_FEED.md#since-your-last-read)) |
| `GET /api/tokens?view=lite` | The same rows without `read`, `why`, `reason`, signal evidence and `metrics.pricePath`, for components outside Token Screener |
| `GET /api/tokens/{mint}/chart?pool={pool}` | Hourly candles and saved reserves for Screener |
| `GET /api/tokens/{mint}` | Main-pool state, wallet concentration, trade patterns, reserve changes, Exit Capacity and evidence links. `snapshot` opens a retained observation; with it, `move` (ISO time) pins the finding's move and returns `pin`. Without `snapshot`, the API uses the last stored observation if the mint has left the current snapshot. Archived observations omit live holder estimates and trade samples |
| `GET /api/survival` | Retention and cohort comparisons. Supports `launchpad`, `dex`, `sector`, `days` and `age`. `markers`: which Golden, Liquidity Flow and Exit Capacity markers 12h earlier came before fading |
| `GET /api/liquidity/pools` | Liquidity between pools of the newest snapshot, or of `snapshot`, for Survival Study: reserve then and now by venue and by launchpad, and tokens whose main pool changed between the readings ([Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow)) |
| `GET /api/liquidity` | Liquidity map of the newest snapshot, or of `snapshot`: counts by flow level, the largest Inflow and Outflow tokens, LP removed, reserve by DEX and state, the track record of flows 12h earlier and an X draft ([Liquidity Flow](POOL_ANALYTICS.md#liquidity-flow)) |
| `GET /api/research`, `GET /api/research/{id}` | Latest report and library, or a saved report, each with `update`: what changed since publication. `/api/research` also returns `now`, the current read of the newest snapshot, rendered on request and never stored ([Daily Research](DAILY_RESEARCH.md)) |
| `GET /api/research/{id}/card.png?v=8` | Versioned PNG. Missing report returns 404 and render failure returns 500 |
| `GET /api/tokens/{mint}/share`, `GET /api/survival/share` | JSON with `post: string[]` and base64 `png: string`. Token shares accept `snapshot`, `move` and optional `topic`, including `move-metrics` and `move-trading` from Lifecycle Feed. Survival uses the same filter parameters as the main view |
| `GET /api/pulse/share/{topic}?snapshot={id}` | Market finding with browser preview PNG and X draft. Topics: `hot`, `leaders`, `venues`, `track`, `confirm`. Confirmation accepts the public `scope` and `since` query so the card and evidence link preserve the window. |
| `POST /api/tokens/dex-map/share` | Reads the selected stored snapshot using the list of filtered mints from Token Screener. Returns the DEX map PNG and draft. `topic=category` on the token share route uses the same category read as the Screener depth route. |
| `GET /api/share/token/{mint}`, `GET /api/share/token/{mint}/card.png`, `GET /api/share/research/{id}`, `GET /api/share/market/{topic}`, `GET /api/share/market/{topic}/card.png` | Public share metadata and PNGs, see [Share links](#share-links) |
| `GET /api/tokens/{mint}/read` | Detailed read for one snapshot row, including before-and-after metrics for its last move. The Screener preview uses the loaded snapshot ID to add those metrics. No CoinGecko call |
| `POST /api/wallet` | Body `{"address": "…"}`, an address or an explorer link. Holdings with lifecycle state and Exit Capacity, mixes and generated summary. 400 for an invalid address, 404 for no Solana holdings. The address is not logged, stored or returned |
| `GET /api/tokens/{mint}/icon` | Token icon: a 302 to an allowed image host, or an SVG monogram when the token has no image. See [Token icons](#token-icons) |
| `POST /api/research` | Create a report from the latest snapshot, or return the edition already written for it |
| `GET /api/liquidity?fallback=1` | Live market liquidity map. If the newest snapshot has no comparable reserves, returns a prior readable map with its source snapshot ID and UTC timestamp. A `snapshot` parameter pins the read |
| `POST /api/snapshots/refresh` | Trigger collection. Local only (403 on a hosted deployment) and limited to 4 an hour |

Write routes accept the app's own origin only. The shared snapshot JSON endpoints `/api/pulse`, `/api/tokens`, `/api/feed`, `/api/survival`, `/api/liquidity`, `/api/liquidity/pools` and `/api/research` use `Cache-Control: private, max-age=120` and `CDN-Cache-Control: public, s-maxage=1200, stale-while-revalidate=60`. Public token evidence (Autopsy, chart, depth and move read) and individual research editions use a 120-second edge TTL, the same 60-second stale window and browser `private, no-cache`. Personal query keys (`since`, `mints`, `movedSince`, `read`), authorized requests, errors and Wallet Check use `no-store`. Successful conditional GETs can return a weak-ETag 304. Responses are gzip-compressed where applicable and carry `Server-Timing`. Content-hashed assets and the edition PNG use a one-year immutable cache. The deployment workflow warms default shared reads, including `/api/tokens?view=compact`. Each collection is a new deployment, so it also passes through this warm-up.

`/api/tokens?view=compact` projects the fields used by the shell, memory bar, ticker, Feed lanes, flow badges, Survival Study and Autopsy picker. `view=lite` keeps its earlier fields, and `/api/tokens` keeps the full Screener view. The 1,337-token benchmark and storage measurements are in [Capacity audit](CAPACITY.md#http-payloads). The process-local [read cache](../server/read-cache.ts) and [view cache](../server/views/cached.ts) stay keyed by the store version and snapshot ID. An origin request to a snapshot screen checks the manifest file, not the data. Local startup and collection warm the default views. Token Autopsy keeps its 10-second process cache for live evidence.

TanStack Query reuses live snapshot queries for five minutes and keeps inactive entries for 30 minutes. Live queries poll every five minutes in active tabs. When the shell sees a new snapshot ID, it refreshes active queries marked for snapshot changes. Pinned queries skip regular polling. Market Pulse keys a qualifying personal window by the resolved public snapshot ID and previous-visit time. Wallet Check sends its address in a POST body. Screen modules load when their route opens, and React, React Router and TanStack Query ship in a separate `framework` chunk. [Route implementation](../server/app.ts) · [Client queries](../web/src/lib/api.ts)

The local production server revalidates the SPA document with `Cache-Control: no-cache` and returns HTTP 404 for a missing bundled asset. If a route module fails to download, the router reloads the requested URL with its query and fragment, at most once a minute per tab. A persistent failure offers a manual reload. [Local HTTP entry point](../server/index.ts) · [Client router](../web/src/main.tsx)

## External links

[shared/links.ts](../shared/links.ts) builds every link out of the app, on the server (evidence and question links) and in React ([external.tsx](../web/src/components/external.tsx)). A pool, mint or wallet must be base58 that decodes to 32 bytes and a transaction signature to 64 bytes, or no link is made. GeckoTerminal links open the main pool (`/solana/pools/{pool}`), never the mint-only token page, which 404s for tokens GeckoTerminal does not index; every stored pool came from a CoinGecko onchain response, and GeckoTerminal serves the same index. Without a valid pool the GeckoTerminal button is dimmed (`aria-disabled`) and its tooltip asks to check the link by hand; CoinGecko is left out without a coin id. Lifecycle Feed and watchlist rows, which carry no pool, take it from the newest Token Screener rows. Source buttons use PNG versions of the official favicons, served under `/assets/providers/`, with accessible names at every width. Hot by liquidity cards and token detail panels show service names from 640 px. The header shows Powered by CoinGecko API on phones and service names from 1360 px. Repeated rows use compact icon links. Checks: [links.test.tsx](../test/links.test.tsx) offline and `pnpm validate:links` against the running API ([Validation ledger](VALIDATION_CASES.md#external-links)).

## Share links

Market finding links carry the snapshot ID through Open Graph, PNG and the evidence section on Market Pulse. The token topic goes through the token share link to its evidence section in Token Autopsy. Wallet Map and Pool depth use the pinned evidence section directly. The download keeps the supplemental trades and pools rendered when the author opened the card, since these reads may be unavailable on archived Autopsy views. [Card models and renderer](../server/media/card.ts) · [Share dialog](../web/src/screens/ShareDialog.tsx)

The share dialog copies a public link, `/api/share/token/{mint}?snapshot={id}&move={time}` or `/api/share/research/{id}`, instead of the screen URL. A token link opened from a finding keeps its move, so the page, `card.png` and the meta refresh read the same [pinned finding](AUTOPSY_ANSWER.md#pinned-findings). The link answers with a small HTML page ([unfurl.ts](../server/media/unfurl.ts)) carrying Open Graph and `twitter:card=summary_large_image` tags, so X, Telegram, Slack and Discord unfurl it as the same 1200 × 675 PNG card the dialog exports, with the card headline and the line under it as description: the State Durability line, or after a pinned move the moves recorded later. A reader is sent on to the Token Autopsy observation or the report with a meta refresh. The token card is rendered once and kept for 10 minutes per mint, snapshot and pinned move; `card.png` with a snapshot ID is cached for a day. Absolute URLs use `PUBLIC_ORIGIN` when set, else the forwarded host. No script runs on the page (`default-src 'none'`). Open Graph and edition images use the shared cover version for cache refreshes. The PNG renderer embeds stored PNG or JPEG token artwork from allowlisted icon hosts over HTTPS with no redirects, a 1.5-second timeout and a 256 KiB payload cap. Missing artwork renders as a state-colored monogram. Unfurling needs a public deployment: a `localhost` link does not unfurl.

## Token icons

Every avatar tries three sources in order: the `image` stored with the token, `/api/tokens/{mint}/icon`, then a monogram drawn in the browser. A source that fails or does not load within `iconTimeoutMs` (6 s) counts as failed. CoinGecko image URLs are rewritten from `coin-images.coingecko.com` to `assets.coingecko.com`, which serves the same paths. On networks without working IPv6 the first host never answers, and this left avatars empty on Research and Wallet Check.

The icon route tries:

1. The stored CoinGecko image.
2. CoinGecko's token record (`/onchain/networks/solana/tokens/{mint}`, 24 h).
3. The token's onchain metadata. This is the Token-2022 metadata extension or the Metaplex metadata account, read with `@solana/kit` from `SOLANA_RPC_URL` (public mainnet RPC by default). The route uses the `image` of that metadata JSON.

Images on CoinGecko, `gmgn.ai` or `pbs.twimg.com` get a redirect. Images on IPFS (through the Pinata and Filebase gateways, since `ipfs.io` no longer serves files), Arweave or Irys are fetched by the server and served from the app's origin. Any other host gets an SVG monogram.

A CoinGecko image found this way is saved to `tokens.image`. Results are cached 6 h in memory, and at most four onchain lookups run at once. In the snapshot of 2026-12-12, 251 of 3,366 tokens had no CoinGecko image. In a sample of 30 of them, 8 pointed to `gmgn.ai`, `pbs.twimg.com` or Irys, 2 to unusable links and 5 to metadata without an image.

## Security and privacy

The [track brief](BRIEF.md#what-to-submit) disqualifies leaked API keys, and its access terms forbid sharing the key or working around rate limits. Wallet Check handles visitors' addresses. Each control below is tested in [security.test.ts](../test/security.test.ts), which runs in `pnpm test`.

| Requirement | Control | Test |
| --- | --- | --- |
| Never commit API keys (brief) | `.env` and `/data/` are ignored. `.env.example` keeps `COINGECKO_API` empty. No tracked file holds a `CG-` key or a database URL with a password. The published store holds public market data only | `repository hygiene` |
| The key stays private (access terms) | Only the server reads `COINGECKO_API`. Browser code reads no environment and calls no CoinGecko host. The browser talks to `/api` only (`connect-src 'self'`) | `keeps the key on the server` |
| No one else spends the key (access terms) | Write routes accept the app's own origin only, matched exactly, so `localhost.example.com` fails. Wallet Check accepts `application/json` only, which other sites cannot send without a CORS preflight that fails. Limits: 6 checks a minute and 60 a day per connection, 2,000 a day overall. A hosted deployment cannot collect or write: collection runs in GitHub Actions with the key in a repository secret. All CoinGecko calls go through the shared, paced client, which requires Solana-scoped market paths or `networks=solana` for Pool Megafilter and wallet balances. Both upstream transports reject redirects | `API key protection` |
| Wallet addresses stay private | The address travels in a POST body, never a URL. It is not returned, logged or stored. Balances are read past the shared response cache and kept 10 minutes under a SHA-256 of the address, without the address. Upstream errors are reduced to their status. The connection asks only for the public address: no signature, no transaction, nothing in browser storage. Rate limits key on a hash of the IP | `wallet privacy` |
| No content from token creators runs in the app | The browser loads images only from CoinGecko and two platform CDNs (page CSP). The server reads metadata and images only from IPFS gateways, Arweave and Irys over https, without redirects, within 5 s, up to 64 KB of JSON or 256 KB of image. It serves only PNG, JPEG, WebP, GIF or AVIF, checked by their first bytes, never SVG. Monograms contain only letters and digits | `token icons` |
| Pages resist injection and framing | Page CSP: scripts, styles, fonts and requests from the app only, images from the icon hosts. API responses: `nosniff`, `no-referrer`, `DENY` framing and `default-src 'none'` | `sends protective headers`, `allows page images from the icon hosts only` |

Not covered: in-memory limits and caches are per process, so several serverless instances each keep their own; a shared store would make them global. Rate-limit keys trust `x-forwarded-for`, which Vercel sets and a direct local client can change.

## Storage

There is no database. The snapshot store is a directory of gzipped JSON files (`STORE_DIR`, default `data/store`) and one `manifest.json` that names them. The API reads the files it needs for a request and keeps the parsed ones in memory. [Files and lock](../server/storage/files.ts) · [Format](../server/storage/format.ts) · [Reads and writes](../server/storage/store.ts)

| File | Data | Read by |
| --- | --- | --- |
| `manifest.json` | Store version, the list of full snapshots (ID, time, access mode, token count) and every file with its size and SHA-256 | Every request |
| `snapshots/<time>-<id>` | One full snapshot: each token's state, rule code, score, trending rank, signal evidence, metric windows and reason, with upstream errors and the methodology version | Every screen. A comparison reads two of them: the snapshot shown and the one 6h, 24h or 7 days before it |
| `timeline` | State and pool reserve of every token in every snapshot of the last `history.days`, every move, and the trending totals of each snapshot | What came next, Golden retention, move confirmation, State Durability, time in a state |
| `history/<shard>` | The same readings by token with full metrics, in 64 shards by mint, and the token's moves | Token Autopsy, and the collector for the previous state |
| `moves/<day>` | Moves of one UTC day with the reason and the metrics before and at the move | Lifecycle Feed, Market Pulse |
| `tokens` | Mint, main pool, name, symbol, icon, launchpad, DEX, sector, first seen, sources | Every screen |
| `info` | CoinGecko token info: categories, description, holders, links | Token Autopsy |
| `reports` | Daily Research editions as published | Daily Research |
| `evidence/<mint>-<move>` | The trade sample and pool candles first read after a move ([The event record](AUTOPSY_ANSWER.md#the-event-record)) | Token Autopsy |

**Writes.** Every file name ends with a part of its own SHA-256, so a stored file never changes. A write adds the new files, replaces the manifest last and then deletes the files it no longer names. A reader sees the store before the write or after it. One process writes at a time: `<store>.lock` holds its PID, and a lock left by a process that is gone is taken over. Reading needs no lock.

### Comparisons over 6h and 24h

A comparison reads two snapshot files and never the whole history. The earlier side is the stored snapshot nearest the target time: for Liquidity Flow within `liquidityFlow.toleranceHours` of `liquidityFlow.hours` (6h ± 1h), for Market Pulse the newest snapshot at least the chosen number of days old. When there is none in the window, the reading is Unknown. Nothing is interpolated.

### Retention

| Age of a snapshot | Stored in full |
| --- | --- |
| Up to `history.hotHours` (72h) | Every snapshot |
| Up to `history.slotDays` (14 days) | The newest of each `history.slotHours` (6h) slot of the UTC day, so an older snapshot still has one about 6h and 24h before it |
| Up to `history.days` (35 days) | The newest of each UTC day |
| Older | Nothing. A token without a reading left is dropped with its metadata |

The window ends at the newest snapshot, so an outage thins nothing. The timeline keeps state and reserve of thinned snapshots for the full 35 days, a move keeps the metrics on both sides of it, and a token always keeps its last full reading, since the next snapshot classifies against it. Reports stay as published. A link to a thinned snapshot answers 404, and "Since publication" is left out of an edition whose snapshot was thinned.

### Hosted store

1. The hourly GitHub Actions job runs `pnpm store:pull`, `pnpm snapshot`, `pnpm storage:audit` and `pnpm store:push`. The push replaces the only commit of the `snapshots` branch, so the repository does not grow. It is refused if the branch moved since the pull.
2. The job calls the Vercel Deploy Hook. The install step in [vercel.json](../vercel.json) runs `scripts/store-pull.ts`, which checks every file against the manifest, and the function ships with `data/store`. A failed pull fails the build, and the previous deployment keeps serving.
3. The function only reads. Refresh and new editions answer 403, Token Autopsy does not keep new evidence there, and a deployment without a store answers 503.

Repository secrets: `COINGECKO_API`, `VERCEL_DEPLOY_HOOK` and `TOKEN_PULSE_URL`. The Vercel project needs `COINGECKO_API` for live reads. The `snapshots` branch carries its own `vercel.json` that turns off deployments for data commits.

`pnpm store:import` converts an earlier database once: set `PGLITE_DIR` to a stopped copy or `DATABASE_URL` to the hosted Postgres, and `STORE_DIR` to a new directory. It only reads the database. [Sizes and limits](CAPACITY.md)

The offline [CoinGecko source audit](SOURCE_AUDIT.md) stores captures, locks and digests in `validation/source-audit/`. [Source capture](../scripts/source-capture.ts) and [follow-up](../scripts/source-follow-up.ts) use the shared CoinGecko client without its response cache. The [Python reference](../scripts/source-audit.py) compares against a separate [production adapter](../scripts/source-observed.ts). [Panel capture](../scripts/source-panel.ts) freezes discovery pages, pinned pools and supplemental reads with a separate protocol digest. These commands do not read the snapshot store.

### Generated text storage

| Text | Kept in | Written |
| --- | --- | --- |
| Signal evidence, state reason, rule code | `snapshots/` | At the snapshot |
| Transition reason | `moves/`, `history/` | At the snapshot |
| Daily Research with post and card text | `reports` | Once per edition, immutable. A new edition follows when the latest is `reportEditionHours` older than the newest snapshot; one edition per snapshot |
| Daily Research "Since publication" | Not kept | On request: the report's snapshot against the newest one. Seed is report id + newest snapshot time |
| Screener reason, Market Pulse, Survival Study, Autopsy, token and cohort cards | Not kept | On request from the stored snapshot. Autopsy adds the live trade sample. The seed is subject + snapshot time, so a repeat request reads the same |

See [generated analytical text](GENERATED_TEXT.md) for rendering, template contexts and API fields.

The validation sample and forecast outcomes are planned. [Methodology](METHODOLOGY.md) · [Validation](VALIDATION.md)
