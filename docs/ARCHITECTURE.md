# Token Pulse architecture

Token Pulse collects Solana pool observations, stores explainable lifecycle states, and serves five research screens and evidence-backed share cards. [Product concept](CONCEPT.md) · [Local setup](../README.md#setup)

## Stack

| Layer | Implementation | Purpose |
| --- | --- | --- |
| Runtime | Node.js 24, strict TypeScript and Hono | Shared types across the API and browser. Local Node runs server TypeScript directly. Vercel calls the same Hono app |
| CoinGecko | Official `@coingecko/coingecko-typescript` SDK and public GeckoTerminal HTTP API | Analyst access when configured, with a keyless public fallback |
| Storage | Drizzle and Postgres via Neon or embedded PGlite | Durable observations, transitions and reports with shared SQL migrations |
| Client | React, React Router, Vite and TanStack Query | Routes, query state, polling and dev API proxy |
| UI | Tailwind CSS, shadcn/ui, Radix and Recharts | Dashboard controls, tables and evidence charts. Cohort flows use SVG |
| Media | Satori and `@resvg/resvg-js` | Server-rendered 1200 × 675 PNGs |
| Validation | Zod | Base58-shaped Solana address inputs and report UUIDs |
| Deployment | Vercel static output, Hono function and hourly cron | One deployment for browser, API and hosted snapshots |

## Modules and business value

| Module | Responsibility | User outcome |
| --- | --- | --- |
| Snapshot and universe | Discover and normalize pools, group by mint, track source, launchpad, sector and DEX | A repeatable set of markets and cohorts to compare |
| Lifecycle and detector | Apply explainable rules and record status transitions | Screen tokens with reasons and investigate a change |
| Autopsy and survival | Calculate wallet concentration, exit estimates, retention and cohort flows | Check individual evidence and compare launch outcomes |
| Media | Save daily reports and render token, cohort and market cards | Share a finding with supporting numbers and attribution |
| Validation | Frozen cases, format check, persistence read from snapshot history, planned manual labels | Measure where the rules agree with evidence and whether states persist |

## File map

```text
token-pulse/
├── README.md                       [implemented]  judge guide, setup and integration map
├── AGENTS.md                       [implemented]  project and documentation rules
├── docs/
│   ├── BRIEF.md                     [implemented]  organizer requirements
│   ├── CONCEPT.md                   [implemented]  product scope and methodology summary
│   ├── METHODOLOGY.md               [implemented]  states, signals, parameters and text generation
│   ├── VALIDATION.md                [implemented]  validation ledger: labels, persistence, text checks
│   ├── ARCHITECTURE.md              [implemented]  runtime and data contracts
│   └── screenshots/                [implemented]  live product captures for README
├── package.json                    [implemented]  development and build commands
├── tsconfig.json                   [implemented]  strict types and import aliases
├── vite.config.ts                  [implemented]  Vite build and API proxy
├── vercel.json                     [implemented]  build, rewrites, cron and validation files for the function
├── .env.example                    [implemented]  local and hosted configuration
├── api/index.ts                    [implemented]  hosted Hono entry point
├── drizzle/                        [implemented]  SQL migrations and metadata
├── scripts/
│   ├── snapshot.ts                 [implemented]  manual snapshot
│   ├── usage.ts                    [implemented]  Analyst quota inspection
│   ├── freeze-case.ts              [implemented]  freezes a real observation as a validation case
│   ├── cases.ts                    [implemented]  case format and offline replay
│   ├── replay-cases.ts             [implemented]  replays cases, accepts intended changes with --write
│   ├── check-formats.ts            [implemented]  compares one token across Screener, Autopsy, Pulse, X draft and PNG
│   └── persistence.ts              [implemented]  state persistence over a horizon, fills seven-day reads
├── shared/
│   ├── methodology.ts              [implemented]  v0.2 thresholds, sample floors and state groups
│   ├── share.ts                    [implemented]  X post budget shared by cards and the share dialog
│   └── types.ts                    [implemented]  data contracts
├── server/
│   ├── index.ts                    [implemented]  local HTTP server and scheduler
│   ├── app.ts                      [implemented]  HTTP routes and response policy
│   ├── coingecko.ts                [implemented]  SDK, public fallback, queue and LRU
│   ├── snapshot.ts                 [implemented]  collection and persistence
│   ├── store.ts                    [implemented]  database queries
│   ├── db/                         [implemented]  database clients and schema
│   ├── universe/pools.ts           [implemented]  pool normalization and labels
│   ├── copy/                       [implemented]  template registry, slot formatter, checks and narratives
│   ├── detectors/zombie.ts         [implemented]  signal calculations
│   ├── exit.ts                     [implemented]  Exit Capacity estimate from holder data and reserve
│   ├── tracked.ts                  [implemented]  validation mints the snapshot re-reads every time
│   ├── lifecycle/classify.ts       [implemented]  lifecycle state rules
│   ├── views/                      [implemented]  Pulse, Screener, Autopsy and Survival
│   └── media/                      [implemented]  report aggregation and PNG rendering
├── web/
│   ├── public/                     [implemented]  brand asset and bundled fonts
│   └── src/                        [implemented]  screen routes, UI and API query layer
├── test/copy.test.ts               [implemented]  generated-text checks and classifier reasons
├── test/cases.test.ts              [implemented]  replays every frozen case
├── validation/labels.csv           [implemented]  hand-label ledger, header only, 0 labels
└── validation/cases/               [implemented]  8 frozen real cases with inputs, evidence links and expected output
```

## Data flow

1. The collector pages through trending and new Solana pools. Analyst mode seeds age buckets through Megafilter. Batch pool reads refresh previously observed markets.
2. The collector groups observations by mint, retains source labels and favors the largest reported reserve among overlapping observations. Metadata enrichment supplies sector and holder context.
3. The lifecycle rules use pool metrics and previous observations for state, score and explanation. A changed state creates a transition row. The collector prunes token state rows older than 35 days.
4. Market Pulse, Token Screener and Survival Study aggregate saved data. Autopsy loads recent trades, candles and metadata on demand, with additional holder and liquidity evidence when available.
5. The first eligible snapshot supports a daily report. A report UUID refers to a stored payload, from which PNG artwork is rendered. Token and cohort cards produce both their text and artwork from the same current analysis.

The local scheduler uses a default 15-minute interval. It checks frequently and skips a snapshot if the last one is recent. Vercel triggers `/api/cron/snapshot` hourly. Concurrent collection calls in one process reuse the active snapshot task.

## CoinGecko API and caching

Successful responses are held in a process-local LRU of up to 2,000 entries. The cache key is the upstream path and query string. Identical pending calls share a promise. Requests are serialized and spaced by mode, with backoff for rate limiting. Runtime instances keep independent caches. Postgres persists product observations, independently of the response TTLs. [Implementation](../server/coingecko.ts)

| API call | Cache TTL | Access or caller |
| --- | --- | --- |
| `/onchain/networks/solana/trending_pools`, `new_pools` and `pools/multi/{pools}` | 5 min | Snapshot collector |
| `/onchain/pools/megafilter` | 5 min | Snapshot collector with Analyst |
| `tokens/{mint}/pools` | 10 min | Autopsy when resolving an unsnapshotted mint |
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
| `GET /api/pulse?compare=7` | Trending market finding, state distribution, survival, cohort flow, segments and recent transitions |
| `GET /api/tokens` | Latest saved token list and market context. Returns an empty list with a null timestamp before the first snapshot, or 503 if storage cannot be read. The client caps a request at 15 seconds and provides retry |
| `GET /api/tokens/{mint}/chart?pool={pool}` | Hourly candles and saved reserves for Screener |
| `GET /api/tokens/{mint}` | Main-pool state, wallet concentration, trade patterns, reserve changes, Exit Capacity and evidence links |
| `GET /api/survival` | Retention and cohort comparisons. Supports `launchpad`, `dex`, `sector`, `days` and `age` |
| `GET /api/research`, `GET /api/research/{id}` | Latest report and library, or a saved report |
| `GET /api/research/{id}/card.png?v=3` | Versioned PNG. Missing report returns 404 and render failure returns 500 |
| `GET /api/tokens/{mint}/share`, `GET /api/survival/share` | JSON with `post: string[]` and base64 `png: string`. Survival uses the same filter parameters as the main view |
| `POST /api/research` | Create a report from the latest snapshot |
| `POST /api/snapshots/refresh`, `GET /api/cron/snapshot` | Trigger collection. Hosted cron checks the bearer secret when configured |

Application responses default to `Cache-Control: no-store`. The report PNG uses `public, max-age=31536000, immutable`. TanStack Query keeps its own client query state and refetch intervals. [Route implementation](../server/app.ts) · [Client queries](../web/src/lib/api.ts)

## Storage

| Table | Data |
| --- | --- |
| `tokens` | Mint, main pool, name, symbol, launchpad, DEX, sector, timestamps, sources and optional metadata |
| `snapshots` | Timestamp, access mode, trending mints and upstream errors |
| `token_states` | Snapshot ID, mint, state, rule code, score, trending rank, signal evidence, metric windows and generated reason |
| `transitions` | Mint, timestamp, previous state, next state and reason |
| `reports` | UUID, timestamp and saved research payload including findings, source numbers, series and post text |

Generated text is stored where its subject is stored: the state reason and signal evidence in `token_states`, transition reasons in `transitions` and the whole report in `reports`. Screens, cards and X drafts render the rest on request from the same snapshot with a fixed variant seed. [Text generation](METHODOLOGY.md#text-generation)

Drizzle runs migrations against either `DATABASE_URL` or the local PGlite directory. The validation sample and forecast outcomes are planned. [Schema](../server/db/schema.ts) · [v0 methodology](METHODOLOGY.md) · [Validation](VALIDATION.md)
