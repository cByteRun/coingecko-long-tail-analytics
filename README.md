<div align="center">
  <img src="web/public/token-pulse.svg" width="64" height="64" alt="">
  <h1>Token Pulse</h1>
  <p><strong>Solana Token Lifecycle Research</strong></p>
  <p>Which Solana tokens changed state, why, and did yesterday’s signals hold?</p>
  <p><sub>Token Pulse follows observed Solana tokens across CoinGecko snapshots, records each move between lifecycle states with the metrics before and at it, checks what became of earlier calls, and turns the finding into a shareable research brief.</sub></p>
  <p>
    <a href="docs/BRIEF.md#about-this-track"><img alt="Long Tail hackathon" src="https://img.shields.io/badge/Hackathon-Long%20Tail-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-coingecko-api-is-used"><img alt="CoinGecko Onchain API" src="https://img.shields.io/badge/Data-CoinGecko%20Onchain%20API-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-solana-is-used"><img alt="Solana network" src="https://img.shields.io/badge/Network-Solana-9945ff?style=flat-square&amp;labelColor=08150f"></a>
  </p>
  <p><a href="#setup">5-minute quickstart</a> · <a href="#judges">For judges</a> · <a href="#demo">Demo</a> · <a href="#docs">Documentation</a></p>
</div>

## 🎯 The challenge, the user, and the product

**Organizer goal.** The CoinGecko × Superteam Earn Long Tail track asks builders to turn Solana market data into original, accurate insights people can use and share. Token Pulse combines two directions from the brief: launchpad survival research and a daily market recap. [Track brief](docs/BRIEF.md#about-this-track)

**User need.** A Solana token hunter screens new and trending tokens before spending time on individual trades and wallets. High turnover can hide a thin reserve or a small group of traders repeatedly buying and selling. Analysts and writers face the same evidence problem when they want to explain a market finding publicly.

**Product.** Token Pulse studies a token **over time**, not at one moment. Every snapshot classifies observed tokens as **Alive, Declining, Zombie, Dormant, Reviving,** or **Unknown** with the rule that matched. A change between two snapshots becomes a recorded move with its reason and the metrics before and at it. Track Record, the State Transition Matrix and a forward test locked before its outcome show what became of earlier calls. Zombie Detector shows the signals behind a state, Exit Capacity what a move means for a position, and share cards carry the finding and attribution into a draft for X.

| What Token Pulse shows | Where to look and why it matters |
| --- | --- |
| **What changed since yesterday** | **Market Pulse → Daily Brief** opens with the snapshot’s headline finding and counts the tokens in view that moved between classified states since the reader’s last visit in this browser (or the last 24h): reached Zombie, turned Reviving, Declining, Dormant or Alive. Each count opens the matching Screener list. |
| **Do the flags hold?** | **Market Pulse → Track Record** reads the states recorded about a day earlier again in the current snapshot: how many Zombie flags stayed Zombie, went quiet or became active, and how many classified tokens kept their state, with the real horizon. It measures persistence, not correctness; hand labels in the [validation ledger](docs/VALIDATION.md) answer that. |
| **How a token’s state changed** | **Lifecycle Feed** lists recent moves between classified states, new ones since your last read first, and **Token Screener** shows each row's previous state and how long ago it moved. **Token Autopsy → Lifecycle Story** draws one token across every snapshot that read it: the state per snapshot, reserve, 24h volume, wallets, Zombie signals and a fixed position against the reserve on one time axis, with the last move's values before, at and now, and how long the state has held since. |
| **Why the state changed** | **Token Autopsy → Evidence Log** shows the transition time and the reason the server recorded for the new state. Users can see which rule fired. Zombie reasons describe observed heuristic signals. Manipulation remains unproven. |
| **Did earlier calls hold, and what came next?** | **Market Pulse → State Transition Matrix** counts where each state of about a day earlier went. **Market Pulse → Forward Test** shows the newest lock of states committed to this repository before their outcome and graded 24h and 48h later by rules written in advance: do Zombie and Declining pools fade more often than Alive ones? The result is published whatever it shows. [Forward test](docs/VALIDATION.md#forward-test) |
| **What a move means for a position** | **Token Autopsy → Exit Capacity** compares an estimated holder position with the main pool’s reserve, and **Exit over time** holds the same position against the reserve before the last move and now. This estimate by reserve puts the position size in context. When the inputs are insufficient, the result is **Unknown**. |

**Research baseline.** CoinGecko studied **18.67 million** Pump.fun tokens and found that **68.67%** last traded on the bonding curve on their creation day. Token Pulse tracks its own observed cohorts and includes activity after DEX migration where the API provides coverage. [CoinGecko Research](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)

**How Token Pulse differs.** Point-in-time tools answer questions about a token at the moment it is opened.

| Tool | Its question | Token Pulse |
| --- | --- | --- |
| Screeners | What are the volume, trades, holders and liquidity now? | Which tokens moved between lifecycle states since the last snapshot, and the rule behind each move |
| Point-in-time token checks | Is the trading real, could holders exit right now? | Uses trading and reserve readings as evidence for a state, then follows the state: what it was, what it became and what followed it |
| Launch studies | How long do launches trade? | Applies the same lifecycle states to observed cohorts by launchpad, DEX and sector, and tests forward whether a state says something about the next day |

## 💼 Business opportunities

- **Faster token triage.** Screen for weak, suspicious or reviving markets before reviewing trades manually. **Token Screener** makes the short list actionable with a reason for each state.
- **Evidence-led liquidity research.** Open **Token Autopsy** to see which wallets drive volume and how an estimated holder position compares with the pool reserve. This turns raw volume into a question the user can investigate.
- **Launchpad benchmarking.** Compare observed survival by launchpad, DEX, sector and age in **Survival Study**. Researchers can see where activity persists after launch and which cohorts are still too small or young to assess.
- **A check of what the user already holds.** **Wallet Check** reads a pasted address or a read-only connected wallet and shows which held tokens are Zombie, Declining or Dormant and which positions exceed what their main pool can absorb. Holders get the lifecycle analysis without searching each token, and each row opens its Autopsy.
- **A reason to return.** **Market Pulse** tracks lifecycle transitions. **Lifecycle Feed** opens with what is new since the reader's last read (new moves, and earlier moves that now have an outcome), then lists every move of the last day with whether it held, and **Daily Research** publishes an immutable edition every 6h of snapshots and shows what changed since publication: the Zombie count then and now, tokens that reached or left Zombie and the current state of each token to watch. Users can revisit the same markets to see which states changed.
- **Distribution for researchers and writers.** Export a token, filtered cohort or market finding as a PNG and an X draft. Each publication can carry the source, snapshot and supporting metrics, turning CoinGecko data into shareable research.

<a id="setup"></a>

## 🚀 Run and check it in five minutes

Use **Ubuntu, Node.js 24 and pnpm 11.25.0**. Start in a checkout of the repository.

```sh
[ -f .env ] || cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

For the quickest data-backed check, set `COINGECKO_API` to an Analyst key in your local `.env` before starting. Use [`.env.example`](.env.example) as the template. Leave `DATABASE_URL` empty to use embedded Postgres via PGlite. Keyless mode uses the rate-limited public GeckoTerminal API. Installation and the first live snapshot depend on network and API response times.

| Time | What to do | What to check |
| --- | --- | --- |
| 0–2 min | Start the dev server and open [Market Pulse](http://localhost:5173/pulse) | Vite serves the UI on port 5173 and proxies requests to Hono on port 8787 |
| 2–3 min | Wait for a snapshot timestamp, then open [Token Screener](http://localhost:5173/screener) | Review the state, reason and anomaly score in a real token row |
| 3–4 min | Select a token and click **Open Autopsy** | Read the signal evidence and **Exit Capacity**. Follow a wallet or transaction link if available |
| 4–5 min | Click **Create Token Share Card**, or open [Daily Research](http://localhost:5173/research) | Inspect the evidence and CoinGecko attribution, then export the PNG |

On a clean database, the app shows its first-snapshot state until ingestion finishes. Transition history starts with the second snapshot. With the dev server running, trigger collection manually through its API:

```sh
curl -fsS -X POST http://localhost:5173/api/snapshots/refresh
```

| Setting or command | Purpose |
| --- | --- |
| `COINGECKO_API` | Analyst access for Megafilter and paid evidence. Optional for public mode |
| `DATABASE_URL` | Neon connection string. Omit locally to store data in `data/pglite` |
| `SNAPSHOT_INTERVAL_MINUTES` | Local snapshot interval. Defaults to 15 minutes |
| `CRON_SECRET` | Protects the Vercel snapshot cron |
| `pnpm typecheck` | Checks TypeScript |
| `pnpm test` | Runs the rule tests (each cutoff at its parameter, state order, 3,000 seeded random observations), the documentation-matches-code test, the generated-text checks, the replay of frozen real cases and the cross-surface test that the Screener, Autopsy, PNG card and X draft agree on each case |
| `pnpm validate:formats <mint>` | Compares one token across Screener, Autopsy, Market Pulse, X draft and PNG on a running API |
| `pnpm validate:snapshot` | Audits one stored snapshot against a database copy (`PGLITE_DIR`): states reclassified and checked by the Methodology oracle, Market Pulse and Tokens to watch counts recounted, every generated text checked, extreme tokens listed and, with `--live`, read again from CoinGecko. See the [snapshot audit](docs/VALIDATION.md#snapshot-audit) |
| `pnpm validate:persistence` | Compares states with the same tokens N hours later (`--hours`, default 168) and fills due seven-day reads with `--fill` |
| `pnpm validate:moves`, `pnpm validate:controls` | Move confirmation over the stored history (database copy), and the pre-registered control markets scored from a new CoinGecko recording. See [Move confirmation](docs/VALIDATION.md#move-confirmation) and [Controls](docs/VALIDATION.md#controls) |
| `pnpm forward:lock`, `pnpm forward:grade` | Lock the latest snapshot's states before their outcome (against a database copy, `PGLITE_DIR`), and grade every lock 24h and 48h later from CoinGecko. See the [forward test](docs/VALIDATION.md#forward-test) |
| `pnpm validate:freeze`, `pnpm validate:replay` | Freeze a real observation as a validation case, and replay all cases. See the [validation ledger](docs/VALIDATION.md#frozen-cases) |
| `pnpm build && pnpm start` | Builds and serves the production UI and API locally on port 8787 |

Vercel uses `COINGECKO_API`, `DATABASE_URL` and `CRON_SECRET`. The deployment builds `web/dist`, routes API requests to Hono and schedules an hourly snapshot. [Vercel configuration](vercel.json)

<a id="judges"></a>

## 🏁 For judges

| Judging criterion | What Token Pulse delivers | Where to verify |
| --- | --- | --- |
| Usefulness | What changed since the last visit, why each token moved, and whether earlier calls held: a reason to open it daily. Each screen names the one question it answers under its title | Open **Lifecycle Feed** twice across a snapshot (about 15 minutes apart): **Since your last read** lists the new moves and the earlier moves that now have an outcome, marked in the same row. Open **Reached Zombie** on Market Pulse, then the token's **Lifecycle Story** in Autopsy (before, at and since the move), then **State Transition Matrix** and **Forward Test** on Market Pulse. Each move on Market Pulse, in the Lifecycle Feed and in Wallet Check carries its evidence path: **Who traded** (Trading Structure, with Solscan transactions), **Which pool** (Pool Migration: did trading stop or move to another pool) and **Did it hold** (State Durability with the distance to the next state) |
| CoinGecko data at work | Pool snapshots, wallet-level evidence and cohort analysis drive the findings | Trace the inputs and outputs in the [API table](#how-coingecko-api-is-used) |
| Execution | A working path from a live snapshot to an evidence-backed export | Follow the [quickstart](#setup) and download a token PNG |
| Solana integration | Mint-level analysis, DEX pools, trader addresses, transaction signatures and a read-only wallet connection | Open `/wallet`, click **Try the public Pump.fun multisig** (labeled on the [PUMP buybacks dashboard](https://dune.com/asxn_research/pump-buybacks)) or connect Phantom, then open a holding's Autopsy. [Solana integration](#how-solana-is-used) |
| Design and demo | The finding comes first, with evidence and export within the same workflow. One question per screen: Market Pulse for the market, Lifecycle Feed for what is new for me, Token Autopsy for one move, Daily Research for the finding of the day ([screen roles](docs/ARCHITECTURE.md#screens-and-components)). Token Autopsy's first block keeps the move, the rule's metric and the outcome, plus only the evidence that changes how to read the move | Run the [three-minute demo](#demo) and view the screenshots |
| Originality | The token over time: lifecycle states across snapshots, the moves between them with their before and after, a transition matrix of earlier calls, a forward test of what states say about the next day, Exit Capacity before and after a move, and **State Durability** beside Exit Capacity: how long the state has held, whether the token keeps moving, and how often the same move held across the stored history. **Pool Migration** checks whether a state's move reflects the token or only its main pool: across the token's pools, did trading fade or move? | [Market Pulse](http://localhost:5173/pulse#outcomes), Autopsy **Exit over time**, cohorts in [Launchpad Comparison](http://localhost:5173/survival#launchpads) |
| Accuracy | Four checks on the states, shown on Market Pulse under **Did yesterday’s calls hold?**: **Move Confirmation** (does each move survive the next snapshot), **Controls** (deep markets with expectations hashed before scoring), the **State Transition Matrix**, and a **Forward Test** locked before its outcome | Move confirmation over the whole history: 1,457 of 2,131 moves held at the next snapshot, and it named the weak move (Alive → Declining, 192 of 797); v0.11 fixed its rule, and on the reclassified history moves that went back fell from 349 to 20. Controls C1: 7 of 8 deep markets under v0.10 (ORCA missed as Reviving), 8 of 8 under v0.11 on the same recording and 8 of 8 on a fresh recording (2026-12-13 16:04 UTC), none read Zombie or Dormant ([Controls](docs/VALIDATION.md#controls)); `pnpm test` replays the recorded CoinGecko responses offline. The first lock (727 states, 2026-12-13 14:21 UTC) is in [`validation/forward/`](validation/forward/) with its SHA-256 and an OpenTimestamps proof (16:05 UTC); its 24h grade is due 2026-12-14 14:21 UTC and its 48h grade 2026-12-15 14:21 UTC ([Forward test](docs/VALIDATION.md#forward-test)). Every link from a finding opens Token Autopsy on the finding's snapshot and move, and says when a later move was recorded ([Pinned findings](docs/METHODOLOGY.md#pinned-findings)); the PNG card and X draft read the same snapshot. Token Autopsy tags each block **At snapshot** (stored, decides the state) or **Read on open** (trades and pools read when the page opened), and compares who traded around a move only when each side holds `structure.compareMinTrades` trades ([Two sources on one page](docs/METHODOLOGY.md#two-sources-on-one-page)). Compare Autopsy evidence with the [detector](server/detectors/zombie.ts) and [thresholds](shared/methodology.ts). Run `pnpm test` (320 tests) to check every cutoff at its parameter and against an oracle written from Methodology, replay 8 frozen real cases and compare their screens, card and X draft, `pnpm validate:formats <mint>` to compare one finding across every format, and `pnpm validate:snapshot` to check that every count, state and text on the dashboard matches the stored snapshot (1,338 of 1,338 states on the 2026-12-13 14:03 UTC snapshot). The [validation ledger](docs/VALIDATION.md) records 0 hand labels, the agent review of the cases and the discrepancies they exposed, among them a fix that removed 120 of 170 Zombie calls on pools under a day old and a Declining rule that no longer flickers at its cutoff |
| Explains what the data means | Market Pulse, Token Autopsy and Daily Research open with **The read**: what happened, why (signals and metric pairs) and what it means for a position (Exit Capacity), with each state in plain words | Open [Market Pulse](http://localhost:5173/) and any Token Autopsy |
| Shareability | A share link that unfurls on X and in chat apps as the card (Open Graph and X card tags, see [Share links](docs/ARCHITECTURE.md#share-links)), plus a 1200 × 675 PNG and X draft for a token, a filtered cohort or the daily report. Token cards carry the State Durability line. Each leads with the finding, then why (fired signals, the move and its metric pairs) and what it means for a position (Exit Capacity bar), with snapshot values highlighted and CoinGecko attribution | Use **Create Token Share Card**, **Share Study** or the Daily Research share controls |

<a id="demo"></a>

## 🧭 Two routes through the product

| Route | User question | CoinGecko data | Where the judge checks it |
| --- | --- | --- | --- |
| **A · A token's move** | Which token changed state, why, and did it hold? | Pool snapshots (`tokens/{mint}/pools`, trending pools), trades (`pools/{pool}/trades`), hourly candles (`pools/{pool}/ohlcv/hour`) | Lifecycle Feed **Since your last read**, or Market Pulse **Inspect transition** → Token Autopsy pinned to that snapshot and move: **The move and what the next snapshot showed** → **Trading Structure** → a transaction on Solscan → **State Durability** → **Share this finding** |
| **B · A launch segment** | Which sector or launchpad moved, did its moves hold, and what share of its launches past an age still reads Active? | Snapshot pools with launchpad, sector and pool age | Market Pulse **Lifecycle moves by sector and launchpad** (which segment moved and whether its moves held) → its moved tokens in Token Screener; Survival Study **Active at an age** (`k of n` and coverage) → **Launchpad Comparison** for launches aged n+ days → **View cohort**, the same launches in Token Screener |

Route A is the product's main finding; Route B places one move in what was observed for launches of the same type. Each screen's components, their rank and the question each answers are mapped in [Screens and components](docs/ARCHITECTURE.md#screens-and-components).

## 🎬 Three-minute demo

The story is one question: which Solana tokens changed state, why, and did yesterday’s signals hold? Tokens to watch, the watchlist and saved drafts stay in the product but are not part of the three minutes.

1. **0:00–0:30 · What changed on the market.** Market Pulse opens on **CoinGecko Trending** with its question under the title, two counts (the tokens that changed state and the states that held a day later) and one move with why the rule fired and what the next snapshot showed. **The read on this snapshot** says what happened, why and what it means for a position.
2. **0:30–1:00 · What is new for me.** Open **Lifecycle Feed**. On a return visit it opens with **Since your last read**: moves recorded since then, and earlier moves that now have an outcome (held, went back, moved on), outlined in the same row. On a first visit it lists the moves of the last 24h with their outcomes; reopen it after the next snapshot to see the block. Click a move.
3. **1:00–1:50 · Why it moved.** Token Autopsy opens on that move at that snapshot; the pinned bar says whether a later move was recorded. The first block holds the move, the rule's metric with Before, At move and Now and its base (for the reserve rule, the 24h high), the stored reason, and **What the next snapshot showed**. Next to it stays only evidence that changes how to read the move, each tagged **At snapshot** or **Read on open** with its sample size and interval; the rest is one link below (**Trading Structure** with Solscan transactions, **Pool Migration**, **State Durability**). On a token like CBUCKS the trade sample has too few trades after the move, and the page says who traded is not compared rather than showing a jump.
4. **1:50–2:30 · Did yesterday's calls hold?** Back on Market Pulse, **Move Confirmation**, the **State Transition Matrix** and **Forward Test** show where earlier states went, with a lock committed before its outcome.
5. **2:30–3:00 · Share.** **Share this finding** in the move block keeps the pinned snapshot and move: the PNG card, the X draft and the link that unfurls as the card read the same move, reason and values, with the snapshot time and CoinGecko attribution.

## 🖼️ Product screens

Screenshots from locally running Token Pulse with saved CoinGecko snapshots.

![Market Pulse at the 2026-12-13 21:24 UTC CoinGecko trending snapshot: 54 of 93 tokens changed state in 24h, 45 of 65 states held a day later, and the WOMAN Declining to Zombie move with its rule and outcome, above The read on this snapshot](docs/screenshots/market-pulse.jpg)

<details>
<summary>Token Autopsy and Survival Study</summary>

![Token Autopsy for BEAT: the Alive to Declining move with the reserve rule (35% below its 24h high), held at the next snapshot, sources tagged At snapshot and Read on open, and the two signal counts named](docs/screenshots/token-autopsy.jpg)

![Survival Study with retention curves, launchpad outcomes and cohort flow](docs/screenshots/survival-study.jpg)

![Daily Research showing candidate coverage, Golden checks and CoinGecko evidence for a dated edition](docs/screenshots/research-golden.jpg)

</details>

| Screen | Route | What it does |
| --- | --- | --- |
| Market Pulse | `/pulse` | Opens the latest snapshot by default. Choose a retained date and a comparison horizon to review historical states |
| Token Screener | `/screener` | Filter presets surface recorded transitions, Zombie evidence and Low Exit Capacity for the reference position. **Snapshot watchlist** shows Golden, Revival and Clean grades for the loaded snapshot. Each row explains the reference position against the pool reserve. Its preview shows the three-step read from the same snapshot. Narrow it to one grade with `grade=Golden`, `Revival` or `Clean`. Open a dated snapshot from Daily Research to screen its selection or export the filtered rows as CSV |
| Token Autopsy | `/autopsy/{mint}` | Opens on the Lifecycle Story (the token across snapshots, the last move before, at and now, and what followed), then the signals, trades, wallet concentration and Exit Capacity behind it |
| Wallet Check | `/wallet` | Reads a wallet's Solana holdings, gives each token its lifecycle state and compares each position with its main pool reserve. The address goes in a POST body and never in the page URL |
| Survival Study | `/survival` | Compares observed cohorts by launchpad, DEX, sector and age |
| Lifecycle Feed | `/feed` | First, what is new since your last read: moves recorded after it and earlier moves read again after it, marked in the same rows (the last read stays in the browser). Then every move between classified states in the last 24h, newest first, with the recorded reason, metric pairs, state now and what the next snapshot showed; scopes My Watchlist (the default when it holds tokens), CoinGecko trending and All observed. Follows the newest snapshot, like the header |
| Daily Research | `/research`, `/research/{id}` | Opens with **Now**, a read of the newest snapshot rewritten with every snapshot: what became of the last day's moves (or the most common move, or that nothing moved), the trending Zombie share against a day earlier, what this snapshot added, and the moves behind it, each opening Token Autopsy. Below it, the latest or a historical published edition and its share artwork. A line under the edition title says whether the edition is the latest snapshot's or a published one with newer snapshots after it, and when the next edition is written |
| Watchlist | `/screener?watch=1` | Add or remove tokens from Screener and Autopsy. Revisit saved mints, including ones outside the latest snapshot |
| Saved drafts | `/saved` | Choose a saved card, copy the post, download its PNG, or open the X composer. Saves are local to the browser |

**App shell.** Screens sit as tabs in the header. The left **Key insights** rail follows the read every screen leads with — 1 What happened, 2 Why it happened, 3 Position impact — then opens each lens: Lifecycle state, State transitions, Why it was flagged, Position vs. reserve (Exit Capacity High, Medium and Low counts for the reference position), Tokens to watch (Golden, Revival and Clean counts), Evidence, Lifecycle Feed and Daily insight, plus anchors of the screen in view. On Token Autopsy the three steps open that token's own sections. The footer ticker shows the latest snapshot with CoinGecko attribution and snapshot time: the Daily Research title, the trending Zombie count, recorded state moves and graded tokens to watch. Each item opens Token Autopsy or the screen behind it, a star adds or removes the token from My watchlist, and **Open in Screener** applies a preset (all observed, CoinGecko trending, Snapshot watchlist, one grade, My watchlist).

The dashboard uses brief entrance motion and respects the system reduced-motion setting.

## How CoinGecko API is used

The [server client](server/coingecko.ts) uses the official TypeScript SDK in Analyst mode and public GeckoTerminal HTTP endpoints when the key is absent. The browser calls Hono. Successful upstream responses sit in a **server-side in-memory LRU** keyed by path and query, with a maximum of 2,000 entries. Concurrent identical requests share a promise. Postgres stores observations, transitions and reports separately from this response cache.

Paths below use `{solana}` for `/onchain/networks/solana`. TTLs are configured in [snapshot ingestion](server/snapshot.ts), [Token Autopsy](server/views/autopsy.ts) or [Wallet Check](server/wallet.ts).

| CoinGecko endpoint | Data and response TTL | Product result and user value | Organizer goal |
| --- | --- | --- | --- |
| `{solana}/trending_pools`, `{solana}/new_pools` | Trending ranks, new pool creation times, reserves and trading counts · **5 min** | Market Pulse and Screener show which markets are attracting attention and why they were flagged | Daily market insight from live data |
| `/onchain/pools/megafilter` | Solana pools sampled by age · **5 min**, Analyst | Survival Study seeds older launch cohorts for earlier comparison | Launchpad survival research |
| `{solana}/pools/multi/{pools}` | Batch reserves, volume and trading activity · **5 min** | Refreshes previously observed pools so users can track state changes beyond the trending list: validation tokens every snapshot, then the newest and the longest-unread pools | Repeatable insight across snapshots |
| `{solana}/tokens/{mint}/pools` | Token pools and DEX metadata · **10 min** | Gives Autopsy a main pool for a mint outside the latest snapshot | Useful, verifiable Solana coverage |
| `{solana}/pools/{pool}/trades` | Recent sides, USD values, wallet addresses and transaction hashes · **5 min** | Autopsy shows repeated trades, top-five wallet concentration and transactions the user can inspect | Evidence behind the finding |
| `{solana}/pools/{pool}/ohlcv/hour` | Hourly pool candles · **10 min** | Screener and Autopsy show recent price and volume context; Pool Migration sums the hourly volume of up to three pools of the token before and after a move | Readable data storytelling |
| `{solana}/pools/{pool}/liquidity_events` | Liquidity additions and removals, when available · **30 min**, Analyst | Autopsy connects liquidity changes to an evidence log | Traceable on-chain evidence |
| `{solana}/tokens/{mint}/info` | Categories, metadata and holder distribution · **6 hours** | Adds sector context to Survival Study and holder evidence to Autopsy | Cohort comparisons and useful context |
| `/onchain/wallets/{address}/balances` | A wallet's Solana holdings with USD value, 24h price change and total pool reserve per token · **10 min**, Analyst, cached without the address | Wallet Check shows which held tokens are still trading and how large each position is against its pool | Wallet-level insight from CoinGecko onchain data |
| `{solana}/tokens/{mint}/top_holders` | Up to ten holders with position values or supply shares · **60 min**, Analyst | Autopsy compares a holder position with the main pool reserve | Actionable interpretation of pool data |

The daily report PNG has a separate, versioned HTTP cache of **one year**. Other API responses default to `no-store`. CoinGecko attribution appears in the product and share cards. [HTTP routes and cache rules](docs/ARCHITECTURE.md#application-api)

## How Solana is used

- **Network and assets.** All observations come from Solana pools. Token mint addresses identify assets, and pool and DEX identifiers connect them to observed launchpad and trading activity.
- **Wallets and transactions.** CoinGecko supplies trade sender addresses, transaction signatures and holder information. Autopsy uses those addresses for concentration and exit context, with Solscan links for inspection.
- **Wallet connection.** Wallet Check discovers installed Solana wallets (Phantom, Solflare, Backpack) through the Wallet Standard and calls only `standard:connect` to receive the public address. It requests no signature or transaction and saves nothing in the browser. A pasted address or Solscan / Solana Explorer link works the same way. [Wallet connection](web/src/lib/wallet.ts) · [Wallet Check analysis](server/wallet.ts)
- **Token metadata.** When CoinGecko has no image for a token, `/api/tokens/{mint}/icon` reads the mint's Token-2022 metadata extension or Metaplex metadata account over Solana RPC (`SOLANA_RPC_URL`, public mainnet by default) and uses the image it declares. [Token icons](server/icons.ts)
- **Integration libraries.** The CoinGecko SDK supplies network data. Zod validates the base58-shaped mint input, and `isAddress` from `@solana/kit` validates wallet addresses. Nothing signs or sends a transaction. [API routes](server/app.ts) · [Autopsy analysis](server/views/autopsy.ts)
- **Security and privacy.** The CoinGecko key stays on the server and out of Git. Write routes accept the app's own origin only, Wallet Check is rate-limited, and a wallet address is never returned, logged, stored or placed in a URL. `pnpm test` checks each of these. [Security and privacy](docs/ARCHITECTURE.md#security-and-privacy)

## 🔎 Reading the findings

- **Anomaly Score** counts up to five heuristics: trade frequency per wallet, buy/sell overlap, top-five wallet concentration, turnover relative to reserve and lack of participant expansion. Concentration is evaluated in Autopsy when the trade sample is available. Detected signals describe the observed activity. Manipulation is not proven.
- **Exit Capacity** in Screener is the level of a $1K reference position (`positionProbeUsd`) against the main pool reserve, by the same High / Medium / Low limits. Autopsy compares a holder position with the main pool reserve and uses **Unknown** when the estimate lacks inputs. Actual execution depends on the route and available liquidity.
- **Survival Study** measures observed cohorts and requires at least three eligible tokens for a retention point. Missing points remain pending. The labels file exists with 0 hand labels. The forward test has one lock of 727 states (2026-12-13 14:21 UTC) awaiting its 24h and 48h grades; no forward result exists yet. Read back on the stored history in-sample, 3 of 12 Zombie and 3 of 46 Alive tokens of the first snapshot (2026-12-12 15:58 UTC) had faded at their first reading at least 20h later, a gap that does not meet the pre-registered test (one-sided Fisher p 0.10). State persistence is measured from snapshot history: over 2.2 hours 474 of 497 states held. Declining held 21 of 27 after v0.2 required a repeated decay, up from 12 of 24. The seven-day read needs seven days of history. Eight frozen real cases replay in the tests, and an agent review of them is in the ledger. Exit Capacity counts only the main pool, so liquid tokens traded across many pools and exchanges read lower than their real depth. **Wallet Check** inherits that limit, checks the 20 largest tokens with at least $1K in pools, and classifies tokens outside the snapshot from a single live read, so Declining by reserve or volume cannot apply to them. [Methodology](docs/METHODOLOGY.md) · [Validation ledger](docs/VALIDATION.md)

<a id="docs"></a>

## 🧱 Architecture and documentation

**Data flow** · CoinGecko → snapshot collector and lifecycle rules → Postgres → Hono → React and server-rendered PNGs.

- [Track brief](docs/BRIEF.md) · organizer goals, judging criteria and submission requirements
- [Product concept](docs/CONCEPT.md) · user needs, product scope and research methodology
- [Methodology](docs/METHODOLOGY.md) · state flow, Zombie Detector, parameters and text generation
- [Daily Research](docs/DAILY_RESEARCH.md) · the current read rewritten with every snapshot, the published edition and its exports
- [Lifecycle Feed](docs/LIFECYCLE_FEED.md) · what counts as an event, its outcome, scopes and the newest snapshot line
- [Validation ledger](docs/VALIDATION.md) · frozen real cases, format check, blind labels, seven-day persistence, text checks and scoreboard
- [Architecture](docs/ARCHITECTURE.md) · runtime, data contracts, storage and cache behavior
- [Repository instructions](AGENTS.md) · documentation and product rules

Repository history starts on December 8, 2026. Work during the track includes Solana snapshot collection, lifecycle classification, seven research screens and evidence-backed exports for X.
