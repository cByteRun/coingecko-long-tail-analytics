<div align="center">
  <img src="web/public/token-pulse.svg" width="64" height="64" alt="">
  <h1>Token Pulse</h1>
  <p><strong>Onchain lifecycle research for Solana tokens</strong></p>
  <p>Which Solana tokens changed state, by which rule and on whose trading, and did yesterday’s signals hold?</p>
  <p>
    <a href="docs/BRIEF.md#about-this-track"><img alt="Long Tail hackathon" src="https://img.shields.io/badge/Hackathon-Long%20Tail-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-coingecko-api-is-used"><img alt="CoinGecko Onchain API" src="https://img.shields.io/badge/Data-CoinGecko%20Onchain%20API-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-solana-is-used"><img alt="Solana network" src="https://img.shields.io/badge/Network-Solana-9945ff?style=flat-square&amp;labelColor=08150f"></a>
  </p>
  <p><a href="#setup">5-minute quickstart</a> · <a href="#judges">For judges</a> · <a href="#demo">Demo</a> · <a href="docs/READING_GUIDE.md">Reading guide</a> · <a href="#docs">Documentation</a></p>
</div>

## 🎯 The challenge, the user, and the product

**Organizer goal.** The Long Tail track asks for Solana market data turned into original, accurate insight that people read and share. Token Pulse is built for its **Analytics, Data & Media** side: an onchain research desk that combines two ideas from the brief, launchpad survival research and a daily market recap, and publishes each finding with its evidence. [Track brief](docs/BRIEF.md#about-this-track)

**User need.** Most launches stop trading within days. CoinGecko found that **68.67%** of **18.67 million** Pump.fun tokens last traded on their creation day ([CoinGecko Research](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)). Consider an illustrative market with $3M in volume and a 150% price rise. The headline figures leave open how much pool reserve remains and whether trading is spread across many wallets or concentrated among a few. A holder, a token hunter or a market writer needs to know what changed: which tokens are fading or turning into Zombie markets, why, and whether such a call means anything a day later.

**Product.** Token Pulse studies a token **over time**. Every snapshot gives each observed token one of seven states, **Golden, Alive, Declining, Zombie, Dormant, Reviving** or **Unknown**, with the rule that matched. A change between snapshots becomes a recorded **move** with its reason and the metrics before and at it. The next snapshots show whether it held, and a forward test locked before its outcome checks what the states say about the next day. The research workflow answers three questions:

1. **Which state, by which rule?** The lifecycle state and the rule code that recorded the move, with the metric before and at it.
2. **Whose trading?** Evidence for the state: the 24h wallets split into Bought only, Bought and sold and Sold only (Participant Breakdown), and in Token Autopsy the busiest wallets of the trade window, what each bought and sold, and which still hold.
3. **Did past signals hold?** In the CoinGecko Trending view at 2026-12-14 21:35 UTC, 134 of 178 moves checked again held at the next snapshot. The State Transition Matrix, controls and forward test answer different questions about those signals.

| Point-in-time tools ask | Token Pulse asks |
| --- | --- |
| What are volume, holders and liquidity now? Is the trading real right now? | Which tokens moved between lifecycle states since my last visit, by which rule, on whose trading, and did earlier calls hold? |

## 💼 Business opportunities

| Opportunity | Feature | Audience | Value |
| --- | --- | --- | --- |
| Check what you hold and watch | **Wallet Check** with a public address and the browser watchlist | Holders | Which held or watched tokens are Zombie, Declining or Dormant, and which positions are flagged Low Exit by the reserve estimate, without searching each token |
| Daily reason to return | **Market Pulse**, **Lifecycle Feed**, **Daily Research** | Traders, analysts | What moved since the last visit, and what became of earlier moves |
| Evidence-led triage | **Token Autopsy**, **Token Screener** (Golden and Accumulation presets) | Token hunters | The rule, the wallets that traded and the Solscan trades behind a state, before spending time on a token |
| Launchpad benchmarking | **Survival Study** | Researchers, launchpads | Share of observed launches active at an age, grouped by launch source, pool venue or sector |
| Onchain research and media | **Daily Research**: Copy X thread, Copy research brief, PNG cards, unfurling links | Writers, newsletters | A dated edition written by rules, ready for X or Substack, with its source, snapshot time and CoinGecko attribution |

<a id="setup"></a>

## 🚀 Run and check it in five minutes

Use **Ubuntu, Node.js 24 and pnpm 11.25.0**.

```sh
[ -f .env ] || cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

Set `COINGECKO_API` to an Analyst key in `.env` ([`.env.example`](.env.example)) for the full data path. Without a key, Token Pulse uses the rate-limited public GeckoTerminal API. Leave `DATABASE_URL` empty to store data in embedded Postgres (`data/pglite`).

| Time | Do | Check |
| --- | --- | --- |
| 0–2 min | Open [Market Pulse](http://localhost:5173/pulse) | Vite serves the UI on 5173 and proxies `/api` to Hono on 8787. On a clean database the first snapshot takes a few minutes |
| 2–3 min | Read the two counts and the featured move, then **Inspect transition** | Token Autopsy opens on that move: the rule's metric Before, At move and Now |
| 3–4 min | Open [Wallet Check](http://localhost:5173/wallet) → **Try the public Pump.fun multisig** | Each holding's state and its position against the pool |
| 4–5 min | **Share this finding** in Autopsy | The PNG card and X draft carry the same values and CoinGecko attribution |

Moves start with the second snapshot (every `SNAPSHOT_INTERVAL_MINUTES`, default 15). To collect one now: `curl -fsS -X POST http://localhost:5173/api/snapshots/refresh`.

| Command | Purpose |
| --- | --- |
| `pnpm test` | 434 tests: every cutoff at its parameter, an oracle written from Methodology, generated-text checks, replay of 8 frozen real cases and the cross-format check (Screener, Autopsy, PNG, X draft) |
| `pnpm typecheck` | TypeScript |
| `pnpm build && pnpm start` | Production UI and API on port 8787 |
| `pnpm forward:lock`, `pnpm forward:grade` | Lock states before their outcome, grade them after 24h and 48h ([Forward test](docs/VALIDATION.md#forward-test)) |
| `pnpm validate:snapshot`, `validate:moves`, `validate:controls`, `validate:links`, `validate:formats <mint>` | Audits of a stored snapshot, move confirmation, control markets, external links of every token and one token across formats ([Validation ledger](docs/VALIDATION.md)) |

Vercel uses `COINGECKO_API`, `DATABASE_URL` and `CRON_SECRET`, serves `web/dist`, routes `/api` to Hono and takes an hourly snapshot ([vercel.json](vercel.json)).

<a id="judges"></a>

## 🏁 For judges

| Criterion | What Token Pulse delivers | How to verify |
| --- | --- | --- |
| Usefulness | Find where trading activity changed, why a token moved, and whether the move held | **Market Pulse** → open a state count in **Token Screener** or follow **Inspect transition** |
| CoinGecko data at work | Stored pool reserves show six-hour Liquidity Flow; trade sides, USD values and addresses explain the activity around a move | **Lifecycle Feed** → **Liquidity map**; **Token Autopsy** → **Whale & Top Trader Activity**. [Endpoint map](#how-coingecko-api-is-used) |
| Execution | A recorded move opens on its snapshot, shows its outcome and exports a matching PNG and X draft | **Token Autopsy** → **Share Token Card**; [quickstart](#setup), `pnpm test` and [accuracy checks](#accuracy) |
| Solana integration | Solana pool and mint links, Solscan transactions, and a public-address check of holdings and saved tokens | **Wallet Check** → connect Phantom, paste an address or try the public Pump.fun multisig. [Solana details](#how-solana-is-used) |
| Design & demo | A market finding leads to a segment, one token's evidence and an attributed export | Follow the [three-minute demo](#demo) and use the [reading guide](docs/READING_GUIDE.md) for sample sizes and horizons |

<a id="accuracy"></a>

### Accuracy at a glance

| Check | Result | Horizon |
| --- | --- | --- |
| Move Confirmation over the stored history | 1,457 of 2,131 moves held at the next snapshot. The weak move (Alive → Declining) was found and its rule fixed in v0.11: moves that went back fell from 349 to 20 on the reclassified history | Next snapshot |
| Controls: 8 deep markets (JUP, BONK, WIF, RAY, PYTH, JTO, POPCAT, ORCA), expectations hashed before scoring | 8 of 8 read Alive with Exit High (fresh recording 2026-12-13 16:04 UTC); none Zombie or Dormant | One snapshot |
| Snapshot audit | 1,338 of 1,338 states on the 2026-12-13 14:03 UTC snapshot match the Methodology oracle, with every count and text | One snapshot |
| Forward Test | 727 states locked 2026-12-13 14:21 UTC with SHA-256 and an OpenTimestamps proof. Graded at 24h and 48h by rules written in advance, published whatever they show | 24h, 48h |
| Hand labels | 0 so far | — |

Known limit: a reserve hovering near the 30% drop cutoff can flip a token between Alive and Declining. See [Moves that flip](docs/READING_GUIDE.md#moves-that-flip).

<a id="demo"></a>

## 🎬 Three-minute demo

1. **0:00–0:35 · Start with a market finding.** Open [Market Pulse](http://localhost:5173/pulse) on CoinGecko Trending. Read the move count and the states that held about a day later. Open a state count to see its segment in **Token Screener**, then return to the featured move.
2. **0:35–1:30 · Follow one token.** Click **Inspect transition**. In **Token Autopsy**, read Before, At move and Now for the rule's metric, then what the next snapshot showed. Open **Whale & Top Trader Activity** to see each ranked wallet's buys and sells in the displayed window and follow a Solscan link. **Liquidity Flow** compares the same pool over about six hours. On supported pools it separates the price and depth components. Click **Share Token Card** to see the same finding as a PNG and X draft, then **Add to Watchlist** for the next step.
3. **1:30–2:10 · Check a wallet and the watchlist.** Open [Wallet Check](http://localhost:5173/wallet) and choose **Try the public Pump.fun multisig**. You can also paste a Solana address or connect Phantom read-only if it is installed. Show the **Risk board** for the checked value, open a holding to see its state and position against the pool reserve, and find the saved token under **Your watchlist**. Flags include Zombie and Low Exit Capacity. The watchlist works without a wallet connection.
4. **2:10–3:00 · Publish the research.** Open [Daily Research](http://localhost:5173/research). Show the Zombie finding with its sample and snapshot time, and **Launchpad survival by age** for observed launches still active at each age. Use **Copy X thread** or **Copy research brief** for a newsletter or Substack. Both carry CoinGecko attribution. The **Liquidity map** gives a market-wide view of inflow, outflow and LP removal, also available in **Lifecycle Feed**.

![Market Pulse at the December 14, 21:35 UTC CoinGecko snapshot, showing recent moves, day-later Track Record and the featured Alive-to-Zombie move](docs/screenshots/market-pulse.png)

<details>
<summary>Token Autopsy, Wallet Check and Lifecycle Feed</summary>

![Token Autopsy opened on the recorded lifecycle move and its evidence](docs/screenshots/token-autopsy.png)

![Wallet Check showing the public Pump.fun multisig risk board and checked holdings](docs/screenshots/wallet-check.png)

![Lifecycle Feed Liquidity map at the December 14, 21:35 UTC CoinGecko snapshot, showing six-hour inflow and outflow, LP removal and follow-up states](docs/screenshots/lifecycle-feed.png)

[Daily Research screenshot with publishing actions](docs/screenshots/daily-research.png)

</details>

| Screen | Route | Question |
| --- | --- | --- |
| Market Pulse | `/pulse` | Which tokens changed state, by which rule, and did earlier signals hold? |
| Token Autopsy | `/autopsy/{mint}` | Why did this token move, who traded around it, and did the move hold? |
| Wallet Check | `/wallet` | Have the tokens I hold or watch slipped into Zombie or Low Exit Capacity? |
| Lifecycle Feed | `/feed` | What moved since my last read, where is liquidity leaving, and did earlier moves hold? |
| Daily Research | `/research` | What is today’s publishable finding, with its evidence and outcome? An edition when a snapshot reaches the six-hour cadence, plus a read of the newest snapshot |
| Token Screener | `/screener` | Which tokens sit in each state, who is trading them, and where is liquidity moving? |
| Survival Study | `/survival` | Which launches stay active, and which signals came before a token faded? |

What each figure means and why two of them can differ (a published edition against the newest snapshot, the next snapshot against a day later) is in the [Reading guide](docs/READING_GUIDE.md).

## How CoinGecko API is used

The [server client](server/coingecko.ts) uses the official TypeScript SDK with an Analyst key, or public GeckoTerminal endpoints without one. The browser calls only Hono. Upstream responses sit in a **server-side in-memory LRU** (2,000 entries, keyed by API mode, path and normalized query). Identical concurrent reads share one promise. The Analyst client overlaps up to four calls with starts paced at 150 ms or more apart. Public calls run one at a time, at least 2.6 seconds apart. **Persistent snapshots** (observations, transitions and reports) live in Postgres. Paths use `{solana}` for `/onchain/networks/solana`.

| Endpoint | Data · TTL | Product use and user value | Organizer goal |
| --- | --- | --- | --- |
| `{solana}/trending_pools`, `{solana}/new_pools` | Ranks, creation times, reserves, trades · 5 min | The tokens each snapshot classifies | Daily market insight |
| `/onchain/pools/megafilter` | Pools sampled by age · 5 min, Analyst | Older launch cohorts for Survival Study | Launchpad survival research |
| `{solana}/pools/multi/{pools}` | Batch reserves and activity · 5 min | Re-reads known pools so moves are tracked beyond the trending list; the stored `reserve_in_usd` of each reading feeds Liquidity Flow | Repeatable insight |
| `{solana}/tokens/{mint}/pools` | A token's pools · 10 min | Main pool and Pool Migration in Autopsy | Verifiable coverage |
| `{solana}/pools/{pool}/trades/range`, `{solana}/pools/{pool}/trades` | Sides, USD values, wallets, transaction hashes over the trade window · 5 min | Trading Structure, Whale & Top Trader Activity and Solscan links | Evidence behind a finding |
| `{solana}/pools/{pool}/ohlcv/hour` | 4h and hourly candles · 10 min | Price and volume context, volume around a move | Readable data stories |
| `{solana}/pools/{pool}/liquidity_events` | Liquidity adds and removals · 30 min, Analyst | Evidence log beside the LP added or LP removed read | Traceable onchain evidence |
| `{solana}/tokens/{mint}/info` | Categories, metadata, holders, `coingecko_coin_id` · 6 h | Sectors for cohorts, holder context, the CoinGecko coin link in Token Autopsy | Segmented research |
| `{solana}/tokens/{mint}/top_holders` | Up to ten holders · 60 min, Analyst | Holder position for Exit Capacity; which top traders still hold | Actionable interpretation |
| `/onchain/wallets/{address}/balances` | Holdings, USD value, pool reserve · 10 min, Analyst, cached without the address | Wallet Check | Wallet-level insight |

**Liquidity Flow from stored reserves.** No extra call: each snapshot stores the main pool's `reserve_in_usd`, price and volume from the endpoints above. Liquidity Flow reads the reserve now against the same pool's stored reading `liquidityFlow.hours` (6h) earlier, within `liquidityFlow.toleranceHours`. A change of at least +10% reads **Inflow**, at most −10% **Outflow**, anything between **Steady**, and no earlier reading **Unknown**. On constant-product pools the change is split into price and depth, and depth beyond ±5% reads **LP added** or **LP removed**. `GET /api/liquidity` serves the Liquidity map: counts by level, the largest Inflow and Outflow tokens with their wallets traded in 24h, reserve by DEX and by state, and the track record of flows 12h earlier. The map appears on Market Pulse, Lifecycle Feed and Daily Research. Wallet Check reads the same flows as risk to the wallet's own holdings (the position against the pool reserve then and now), and Survival Study reads them between pools (`GET /api/liquidity/pools`: reserve by venue and launchpad, tokens whose main pool changed). Token Screener rows, Token Autopsy, the snapshot memory bar and the footer ticker carry the same read. Wallet Check reads a live-read holding against its stored reading 6h earlier when one exists. The forward lock of 2026-12-14 19:49 UTC (rules F2) records each token's flow so Outflow and Inflow can be graded against Steady. Rules F3 add LP removed, Exit Low, Golden, the Wallet Check risk reading and pool age as pre-registered tests for the next lock. [Liquidity Flow](docs/METHODOLOGY.md#liquidity-flow)

**External links.** Every token row, preview and Token Autopsy links to the main pool's chart on GeckoTerminal (`geckoterminal.com/solana/pools/{pool}`), to the mint on Solscan and, when `coingecko_coin_id` is set, to its CoinGecko coin page. A link is made only from a valid Solana address or signature; a token without a known pool gets a dimmed GeckoTerminal button that asks to check the link by hand, instead of a token page that can 404. `pnpm validate:links` found 1,348 of 1,348 main pools of the 2026-12-14 20:51 UTC snapshot on CoinGecko's pool index, each trading its own mint. [links.ts](shared/links.ts) · [external.tsx](web/src/components/external.tsx)

**Application and HTTP caching.** Collection publishes a snapshot, its states and its transitions in one transaction. Common Market Pulse, Token Screener, Lifecycle Feed and Daily Research results are cached per data version: a database sequence moved by every snapshot, enrichment pass and report, checked on each read, so every server instance shows new data and new token metadata from its next request. The default screens are computed again after each snapshot and on server start. Token Autopsy keeps a 10-second window because it reads live trades. Reads with a visit time or a watchlist are computed per request. Snapshot reads are gzip-compressed and sent with `private, no-cache` and a weak ETag, so an unchanged repeat read answers 304. Wallet Check and write routes stay `no-store`. Every API response carries `Server-Timing`. The daily report PNG has a versioned one-year HTTP cache. CoinGecko attribution with the snapshot time appears on every screen, card and post. [HTTP rules](docs/ARCHITECTURE.md#application-api)

**Hosted database.** Set `DATABASE_URL` to Neon's pooled connection string. A token state takes about 2 KB, so the hosted history is capped at `history.hostedRows` (350,000 states, about ten days of hourly snapshots) to stay inside the 1 GB free plan; whole snapshots go, oldest first. Queries that span the history (Golden retention, run lengths, the refresh order) return aggregates from the database, which keeps the plan's monthly transfer for screen reads. [Size and the Neon free plan](docs/ARCHITECTURE.md#storage)

## How Solana is used

- **Network and assets.** Every observation is a Solana pool. Mint addresses identify tokens. Pool and DEX identifiers link them to launchpads (Pump.fun, LetsBonk and others) and venues.
- **Wallets and transactions.** Trade sender addresses and transaction signatures from CoinGecko drive Trading Structure and Whale & Top Trader Activity (each wallet's buys, sells and net in the window, matched to the ten largest holders), with Solscan links for each. Every token also links to its mint on Solscan and its main pool on GeckoTerminal.
- **Wallet connection.** Wallet Check discovers Phantom, Solflare and Backpack through the Wallet Standard and calls only `standard:connect` to read the public address. No signature, no transaction, nothing stored. A pasted address or explorer link works the same way. The watchlist saved in the browser is checked beside the holdings, with no address at all. [wallet.ts](web/src/lib/wallet.ts) · [server/wallet.ts](server/wallet.ts)
- **Token metadata.** Without a CoinGecko image, `/api/tokens/{mint}/icon` reads Token-2022 or Metaplex metadata over Solana RPC (`SOLANA_RPC_URL`). [icons.ts](server/icons.ts)
- **Libraries.** CoinGecko SDK for data, `@solana/kit` `isAddress` and Zod for input validation.
- **Privacy.** The API key stays on the server. A wallet address is never returned, logged, stored or put in a URL; `pnpm test` checks this. [Security and privacy](docs/ARCHITECTURE.md#security-and-privacy)

## 🔎 Limits of the findings

- **Anomaly Score** counts up to five heuristic Zombie signals. It describes observed trading; manipulation is unproven.
- **Who traded** is counted, not identified: Participant Breakdown and the Accumulation preset count wallet sides, and Whale & Top Trader Activity ranks wallets by window volume. No role (whale, bot, market maker) is named, and no profit is read because CoinGecko `top_traders` is not available to the key.
- **Exit Capacity** is an estimate by reserve of the main pool only, not an execution simulation. Tokens traded on many venues read less liquid than they are. **Unknown** when inputs are missing.
- **Cohorts** cover only observed launches; a survival point needs at least three tokens. Ages without enough tokens stay pending.
- **Validation status.** 0 hand labels. Forward test at 24h: neither hypothesis supported (Zombie faded 6 of 13, Alive 181 of 273); 48h grade due 2026-12-15 14:21 UTC. State persistence over 2.2h: 474 of 497 states held; the seven-day read needs seven days of history. [Methodology](docs/METHODOLOGY.md) · [Validation ledger](docs/VALIDATION.md)

<a id="docs"></a>

## 🧱 Architecture and documentation

**Data flow.** CoinGecko → snapshot collector and lifecycle rules → Postgres → Hono API → React screens and server-rendered PNG cards.

- [Reading guide](docs/READING_GUIDE.md) · the key figures, where they appear and why two can differ
- [Track brief](docs/BRIEF.md) · organizer goals, judging criteria, submission requirements
- [Product concept](docs/CONCEPT.md) · audience, hypotheses and the seven-screen MVP scope
- [Methodology](docs/METHODOLOGY.md) · states, Zombie Detector, parameters, text generation
- [Validation ledger](docs/VALIDATION.md) · frozen cases, controls, forward test, scoreboard
- [Architecture](docs/ARCHITECTURE.md) · runtime, screens and components, storage, cache
- [Daily Research](docs/DAILY_RESEARCH.md) · [Lifecycle Feed](docs/LIFECYCLE_FEED.md) · [Repository instructions](AGENTS.md)
- [Changelog](CHANGELOG.md) · what changed, by date

**Built during the track.** Repository history starts on December 8, 2026. The [changelog](CHANGELOG.md) lists the changes by date. All of it was built for this track: Solana snapshot collection, lifecycle classification, seven research screens, the validation suite and the forward test, and evidence-backed exports for X.
