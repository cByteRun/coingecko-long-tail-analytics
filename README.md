<div align="center">
  <img src="web/public/token-pulse.svg" width="64" height="64" alt="">
  <h1>Token Pulse</h1>
  <p><strong>Solana Token Lifecycle Research</strong></p>
  <p>Which Solana tokens changed state, and why?</p>
  <p><sub>Token Pulse tracks lifecycle changes across observed Solana tokens, links each finding to CoinGecko pool and trade evidence, and turns it into a shareable research brief.</sub></p>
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

**Product.** Token Pulse classifies observed tokens as **Alive, Declining, Zombie, Dormant, Reviving,** or **Unknown** and gives the reason. Zombie Detector shows the signals behind the state. Exit Capacity puts the main pool’s reserve in context. Snapshots track changes over time, and share cards carry the findings and attribution into a draft for X.

| What Token Pulse shows | Where to look and why it matters |
| --- | --- |
| **What changed since yesterday** | **Market Pulse → Daily Brief** opens with the snapshot’s headline finding and counts the tokens in view that moved between classified states since the reader’s last visit in this browser (or the last 24h): reached Zombie, turned Reviving, Declining, Dormant or Alive. Each count opens the matching Screener list. |
| **Do the flags hold?** | **Market Pulse → Track Record** reads the states recorded about a day earlier again in the current snapshot: how many Zombie flags stayed Zombie, went quiet or became active, and how many classified tokens kept their state, with the real horizon. It measures persistence, not correctness; hand labels in the [validation ledger](docs/VALIDATION.md) answer that. |
| **How a token’s state changed** | **Market Pulse → Latest State Transitions** surfaces recent moves between classified states. **Token Autopsy → Status Timeline** lists the reserve, volume, trades, wallets and Zombie signals before and at the latest move. **Token Autopsy → Status Timeline** shows one token’s history across CoinGecko snapshots of Solana markets, so users can see when its state changed. |
| **Why the state changed** | **Token Autopsy → Evidence Log** shows the transition time and the reason the server recorded for the new state. Users can see which rule fired. Zombie reasons describe observed heuristic signals. Manipulation remains unproven. |
| **How large a holder position is** | **Token Autopsy → Exit Capacity** compares an estimated holder position with the main pool’s reserve. This estimate by reserve puts the position size in context. When the inputs are insufficient, the result is **Unknown**. |

**Research baseline.** CoinGecko studied **18.67 million** Pump.fun tokens and found that **68.67%** last traded on the bonding curve on their creation day. Token Pulse tracks its own observed cohorts and includes activity after DEX migration where the API provides coverage. [CoinGecko Research](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)

## 💼 Business opportunities

- **Faster token triage.** Screen for weak, suspicious or reviving markets before reviewing trades manually. **Token Screener** makes the short list actionable with a reason for each state.
- **Evidence-led liquidity research.** Open **Token Autopsy** to see which wallets drive volume and how an estimated holder position compares with the pool reserve. This turns raw volume into a question the user can investigate.
- **Launchpad benchmarking.** Compare observed survival by launchpad, DEX, sector and age in **Survival Study**. Researchers can see where activity persists after launch and which cohorts are still too small or young to assess.
- **A check of what the user already holds.** **Wallet Check** reads a pasted address or a read-only connected wallet and shows which held tokens are Zombie, Declining or Dormant and which positions exceed what their main pool can absorb. Holders get the lifecycle analysis without searching each token, and each row opens its Autopsy.
- **A reason to return.** **Market Pulse** tracks lifecycle transitions and **Daily Research** publishes an immutable edition every 6h of snapshots and shows what changed since publication: the Zombie count then and now, tokens that reached or left Zombie and the current state of each token to watch. Users can revisit the same markets to see which states changed.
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
| `pnpm validate:freeze`, `pnpm validate:replay` | Freeze a real observation as a validation case, and replay all cases. See the [validation ledger](docs/VALIDATION.md#frozen-cases) |
| `pnpm build && pnpm start` | Builds and serves the production UI and API locally on port 8787 |

Vercel uses `COINGECKO_API`, `DATABASE_URL` and `CRON_SECRET`. The deployment builds `web/dist`, routes API requests to Hono and schedules an hourly snapshot. [Vercel configuration](vercel.json)

<a id="judges"></a>

## 🏁 For judges

| Judging criterion | What Token Pulse delivers | Where to verify |
| --- | --- | --- |
| Usefulness | A reason to investigate a market and an estimate of position size relative to its main pool reserve | Open **Reached Zombie** on Market Pulse. Select a token in the matching transition list and compare **Why this state** with **Exit Capacity** in Autopsy |
| CoinGecko data at work | Pool snapshots, wallet-level evidence and cohort analysis drive the findings | Trace the inputs and outputs in the [API table](#how-coingecko-api-is-used) |
| Execution | A working path from a live snapshot to an evidence-backed export | Follow the [quickstart](#setup) and download a token PNG |
| Solana integration | Mint-level analysis, DEX pools, trader addresses, transaction signatures and a read-only wallet connection | Open `/wallet`, click **Try the public Pump.fun multisig** (labeled on the [PUMP buybacks dashboard](https://dune.com/asxn_research/pump-buybacks)) or connect Phantom, then open a holding's Autopsy. [Solana integration](#how-solana-is-used) |
| Design and demo | The finding comes first, with evidence and export within the same workflow | Run the [three-minute demo](#demo) and view the screenshots |
| Originality | Lifecycle changes, launchpad survival and wallet-level activity in a single workflow | Compare states in [Market Pulse](http://localhost:5173/pulse) and cohorts in [Launchpad Comparison](http://localhost:5173/survival#launchpads) |
| Accuracy | Inspectable heuristics, explicit missing data and a documented validation plan | Compare Autopsy evidence with the [detector](server/detectors/zombie.ts) and [thresholds](shared/methodology.ts). Run `pnpm test` (225 tests) to check every cutoff at its parameter and against an oracle written from Methodology, replay 8 frozen real cases and compare their screens, card and X draft, `pnpm validate:formats <mint>` to compare one finding across every format, and `pnpm validate:snapshot` to check that every count, state and text on the dashboard matches the stored snapshot (1,338 of 1,338 states on the 2026-12-13 14:03 UTC snapshot). The [validation ledger](docs/VALIDATION.md) records 0 hand labels, the agent review of the cases and the discrepancies they exposed, among them a fix that removed 120 of 170 Zombie calls on pools under a day old and a Declining rule that no longer flickers at its cutoff |
| Explains what the data means | Market Pulse, Token Autopsy and Daily Research open with **The read**: what happened, why (signals and metric pairs) and what it means for a position (Exit Capacity), with each state in plain words | Open [Market Pulse](http://localhost:5173/) and any Token Autopsy |
| Shareability | 1200 × 675 PNG and X draft for a token, a filtered cohort or the daily report. Each leads with the finding, then why (fired signals, the move and its metric pairs) and what it means for a position (Exit Capacity bar), with snapshot values highlighted and CoinGecko attribution | Use **Create Token Share Card**, **Share Study** or the Daily Research share controls |

<a id="demo"></a>

## 🎬 Three-minute demo

The Market Pulse hero features the latest recorded transition in the selected token universe and brief window, with its timestamp and stored reason. **Inspect live signals** and **Compare live position sizes** open the same token in live Autopsy. Autopsy opens with three evidence steps. **Exit Capacity** aligns the Screener reference and the holder estimate on a shared scale with the pool’s approximate USD boundaries. **Analyst Summary** links to a matching cohort in Token Screener. **Create Token Share Card** offers PNG and X from that live read.

**Tokens to watch** adds Golden, Revival and Clean grades alongside lifecycle states, with an example and its evidence from the same snapshot. Select **Snapshot Watchlist** to restrict the lifecycle view to eligible CoinGecko trending tokens. **Watch Grade Track Record** shows which earlier candidates kept a grade, changed, left the list or could not be re-read.

1. **0:00–0:35 · Finding.** In Market Pulse, compare how many **CoinGecko Trending** Solana tokens are classified Zombie now with how many reached Zombie during the brief window. Daily Research covers the CoinGecko trending subset.
2. **0:35–1:05 · Segment.** Click **Reached Zombie** in **Lifecycle moves** to see the exact set counted in that window. In Token Screener, read the recorded move, **Why this state** and **Position vs. reserve**. Select a token and click **Open Autopsy**.
3. **1:05–2:15 · Evidence.** In Token Autopsy, compare the signal explanations, wallet concentration and holder position against the pool reserve. Open a transaction from **Evidence Log** when one is available.
4. **2:15–3:00 · Share.** Open **Create Token Share Card** and check the finding, snapshot and attribution. **Export PNG** downloads the artwork. **Open X draft** opens a draft with a link to the pinned Autopsy observation when served from a public origin. For a Golden token, both exports explain why it earned the grade.

## 🖼️ Product screens

Screenshots from locally running Token Pulse with saved CoinGecko snapshots.

![Market Pulse with a daily finding, lifecycle states and recent transitions](docs/screenshots/market-pulse.jpg)

<details>
<summary>Token Autopsy and Survival Study</summary>

![Token Autopsy with trading signals, wallet concentration and exit capacity](docs/screenshots/token-autopsy.jpg)

![Survival Study with retention curves, launchpad outcomes and cohort flow](docs/screenshots/survival-study.jpg)

![Daily Research showing candidate coverage, Golden checks and CoinGecko evidence for a dated edition](docs/screenshots/research-golden.jpg)

</details>

| Screen | Route | What it does |
| --- | --- | --- |
| Market Pulse | `/pulse` | Opens the latest snapshot by default. Choose a retained date and a comparison horizon to review historical states |
| Token Screener | `/screener` | Filter presets surface recorded transitions, Zombie evidence and Low Exit Capacity for the reference position. **Snapshot watchlist** shows Golden, Revival and Clean grades for the loaded snapshot. Each row explains the reference position against the pool reserve. Its preview shows the three-step read from the same snapshot. Narrow it to one grade with `grade=Golden`, `Revival` or `Clean`. Open a dated snapshot from Daily Research to screen its selection or export the filtered rows as CSV |
| Token Autopsy | `/autopsy/{mint}` | Explains the state using trades, wallet concentration and exit capacity |
| Wallet Check | `/wallet` | Reads a wallet's Solana holdings, gives each token its lifecycle state and compares each position with its main pool reserve. The address goes in a POST body and never in the page URL |
| Survival Study | `/survival` | Compares observed cohorts by launchpad, DEX, sector and age |
| Daily Research | `/research`, `/research/{id}` | Opens the latest or a historical report and its share artwork |
| Watchlist | `/screener?watch=1` | Add or remove tokens from Screener and Autopsy. Revisit saved mints, including ones outside the latest snapshot |
| Saved drafts | `/saved` | Choose a saved card, copy the post, download its PNG, or open the X composer. Saves are local to the browser |

**App shell.** Screens sit as tabs in the header. The left **Key insights** rail follows the read every screen leads with — 1 What happened, 2 Why it happened, 3 Position impact — then opens each lens: Lifecycle state, State transitions, Why it was flagged, Position vs. reserve (Exit Capacity High, Medium and Low counts for the reference position), Tokens to watch (Golden, Revival and Clean counts), Evidence and Daily insight, plus anchors of the screen in view. On Token Autopsy the three steps open that token's own sections. The footer ticker shows the latest snapshot with CoinGecko attribution and snapshot time: the Daily Research title, the trending Zombie count, recorded state moves and graded tokens to watch. Each item opens Token Autopsy or the screen behind it, a star adds or removes the token from My watchlist, and **Open in Screener** applies a preset (all observed, CoinGecko trending, Snapshot watchlist, one grade, My watchlist).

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
| `{solana}/pools/{pool}/ohlcv/hour` | Hourly pool candles · **10 min** | Screener and Autopsy show recent price and volume context | Readable data storytelling |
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
- **Survival Study** measures observed cohorts and requires at least three eligible tokens for a retention point. Missing points remain pending. The labels file exists with 0 hand labels. State persistence is measured from snapshot history: over 2.2 hours 474 of 497 states held. Declining held 21 of 27 after v0.2 required a repeated decay, up from 12 of 24. The seven-day read needs seven days of history. Eight frozen real cases replay in the tests, and an agent review of them is in the ledger. Exit Capacity counts only the main pool, so liquid tokens traded across many pools and exchanges read lower than their real depth. **Wallet Check** inherits that limit, checks the 20 largest tokens with at least $1K in pools, and classifies tokens outside the snapshot from a single live read, so Declining by reserve or volume cannot apply to them. [Methodology](docs/METHODOLOGY.md) · [Validation ledger](docs/VALIDATION.md)

<a id="docs"></a>

## 🧱 Architecture and documentation

**Data flow** · CoinGecko → snapshot collector and lifecycle rules → Postgres → Hono → React and server-rendered PNGs.

- [Track brief](docs/BRIEF.md) · organizer goals, judging criteria and submission requirements
- [Product concept](docs/CONCEPT.md) · user needs, product scope and research methodology
- [Methodology](docs/METHODOLOGY.md) · state flow, Zombie Detector, parameters and text generation
- [Validation ledger](docs/VALIDATION.md) · frozen real cases, format check, blind labels, seven-day persistence, text checks and scoreboard
- [Architecture](docs/ARCHITECTURE.md) · runtime, data contracts, storage and cache behavior
- [Repository instructions](AGENTS.md) · documentation and product rules

Repository history starts on December 8, 2026. Work during the track includes Solana snapshot collection, lifecycle classification, five research screens and evidence-backed exports for X.
