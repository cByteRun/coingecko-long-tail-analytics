# Changelog

All notable changes to Token Pulse are recorded here, newest first, grouped by date (UTC). The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/): each date lists **Added**, **Changed**, **Fixed** and **Removed**, in that order, and leaves out empty groups. Token Pulse ships from `main` and has no release numbers; analytical rules carry the methodology version from [shared/methodology.ts](shared/methodology.ts), whose full record is the [Version history](docs/CONCEPT.md#version-history). How to write an entry: [Changelog rules](AGENTS.md#changelog).

## Unreleased

### Added

- **Snapshot store commands** — `pnpm store:pull` and `pnpm store:push` download and publish the history on the `snapshots` branch.

- **Named local URL** — `pnpm dev:portless` starts the API and the web app through portless at `http://token-pulse.localhost:1355`. `pnpm dev` still serves 5173.

- **Quick Exit Check** — Market Pulse links to Haircut, the $1,000 sale simulator split out of Token Pulse. The button shows on the portless address and stays hidden elsewhere until Haircut has a public address.

- **Production capacity** — `/api/tokens?view=compact` serves the shell's snapshot fields at 195 KB gzip versus 315 KB for `view=lite` on the 1,337-token audit snapshot. `pnpm cache:audit` compares local payloads and HTTP cache headers.

- **CoinGecko source audit** — `pnpm validate:source` checks SHA-256 inputs and independently replays pool selection, reference Exit Capacity, wallet sides, liquidity changes first-read states, detector signals, trade samples, pool depth and F1 forward grades. A frozen source panel records later reads of the same eight pools and reports gaps in CoinGecko coverage.

- **Proof & Trust** — `/proof` shows the locked forward grades, SHA-256 verification against the lock ledger, CSV and JSON downloads, the calculation map and documented test fixtures. `pnpm validate:proof` regenerates the evidence from both specs and a full Vitest run.

- **Focused share cards** — Wallet Check shares public token and reserve evidence from the checked snapshot, Daily Research shares its published trending Zombie count, and Survival Study exports the selected minimum-age launchpad comparison with a pinned evidence link.

- **My Watchlist** — `/watchlist` checks saved tokens for lifecycle moves, liquidity outflow and Low Exit Capacity without a wallet address. **Watchlist moves** opens the filtered Lifecycle Feed.

- **`GET /api/tokens?view=lite`** — the token list without each row's `read`, `why`, `reason`, signal evidence and price path: 2.15 MB of JSON versus 4.53 MB for the full list (353 KB versus 506 KB gzip) on the 1,340-token snapshot at 11:21 UTC on 2026-12-15. The header, memory bar, ticker, Feed lanes, flow badges, Survival Study and the Autopsy picker read it, so only Token Screener and the Wallet Check watchlist load the full list.
- **How to use Token Pulse** — a new `/guide` screen, opened from the top of the left rail and the top-bar menu: the five-step daily routine (Market Pulse, Lifecycle Feed, Token Autopsy, Wallet Check, share), what to filter in Token Screener when you hold or trade a token, a path for writers, the seven states, and the notice that readings are signals, not advice.

### Changed

- **Shorter documentation** — the product rules are in `docs/CONCEPT.md`, the system in `docs/ARCHITECTURE.md` and measured results in `validation/README.md`. The other 21 files in `docs/` are gone and stay readable in Git history. The record now says that the second forward lock missed both grade windows.

- **Calculation map as data** — `pnpm validate:proof` and **Proof & Trust** read `validation/calculations.json` instead of two Markdown tables.

- **Market Pulse intro example** — the reserve is drawn as 40 dots of $1K. In 6h, 35 of them leave the pool, and the same $1K sale grows from 2.5% to 20% of what is left. Without motion the block shows the result at once.

- **Breaking: snapshots are JSON files, not a database** — Token Pulse stores its history as compressed JSON in `data/store` (`STORE_DIR`), and a hosted deployment ships with it. On the December 12–27 history a 1.4 GB database became 53 MB, and Market Pulse at an earlier snapshot opened in 0.9 s instead of 17.7 s in one local run. `DATABASE_URL`, `PGLITE_DIR`, `HOSTED_DAILY_HISTORY` and `CRON_SECRET` are no longer read.

- **History retention** — every snapshot is stored in full for 72 hours, then one per 6h up to 14 days, then one per day up to 35 days, so older snapshots keep one about 6h and 24h before them. State and reserve of every reading stay for 35 days. Moves older than 35 days are dropped. `history.hotHours`, `history.slotHours` and `history.slotDays` replace `history.hostedRows` and `history.hostedHotHours`.

- **Hosted collection** — GitHub Actions takes the hourly snapshot itself and starts a new deployment. A hosted deployment is read-only: writing a Daily Research edition there answers 403.

- **`pnpm storage:audit`** — checks every store file against its checksum and prints sizes and the snapshots nearest 6h, 24h and 7 days back.

- **Market Pulse introduction** — the default view pairs CoinGecko’s Pump.fun launch-day trading study with a two-observation lifecycle example. A replay shows the same pool losing reserve and the same sale taking up a larger share. The cropped demo artwork opens the walkthrough, and the comparison links to Lifecycle Feed, Token Screener and Wallet Check. The Vercel build includes the demo banner.

- **Pool liquidity in Token Screener** — the table and token cards show how large an example $1,000 sale is relative to the main pool’s reserves.

- **Exit Capacity in Token Autopsy** — the header shows the example sale size and its exit grade. The card compares sale sizes with the main pool’s value and shows how selling room changed when earlier data is available.

- **Token Pulse branding** — the README features the demo banner and YouTube walkthrough. The app, favicon and research covers use the Token Pulse avatar.

- **Token Pulse share covers** — PNG downloads and social previews use branded 16:9 research covers with topic-specific long-tail research questions, state-colored token portraits, supporting charts and CoinGecko attribution.

- **Shared snapshot caching** — Vercel freshness increased from 5 to 20 minutes in code, browser freshness from immediate revalidation to 2 minutes, and live polling from 1 to 5 minutes. Market Pulse loads qualifying previous-visit data by snapshot. New token metadata omits unused Twitter and launchpad details.

- **CoinGecko source audit** — `pnpm validate:source` verifies all 11 frozen cases and compares Exit Capacity, applicable rule margins and trade samples in Python. `pnpm validate:source:panel --cases` freezes fresh replies for those case pools.

- **Validation ledger** — Market Pulse links directly to the forward grades. The ledger indexes the protocols, checks and results by topic.

- **Snapshot collection and database traffic** — collection reports CoinGecko request attempts and skips unchanged token writes. The Vercel fallback skips recent collections, scheduled GitHub runs skip screen warming, and public screen reads stay fresh on the edge for five minutes. On the 2026-12-16 snapshot copy, first-load SQL results for Market Pulse fell from 28.3 MB to 8.2 MB and a warm previous-visit read fell from 2.37 MB to 0.68 MB. New snapshots store signal evidence more compactly (70.8 MB → 58.5 MB for 32,100 states including indexes).

- **Daily Research in the mobile drawer** — the desktop edition shortcut and its headline are available from the mobile menu. It opens the evidence for the edition.

- **Liquidity navigation** — every screen offers Hot by liquidity, Liquidity leaders, 6h Liquidity Flow and Liquidity between pools in the desktop rail and mobile drawer. The drawer groups screen links, methodology and saved drafts.

- **Mobile snapshot ticker** — the fixed footer leads with saved tokens, reserve changes and a recent lifecycle move. Tap a token to open its evidence in Token Autopsy. The ticker uses the available footer width.

- **Source links** — Hot by liquidity, Lifecycle Feed and other screens use official CoinGecko, GeckoTerminal and Solscan icons, with desktop labels in the header, Hot by liquidity cards and token detail panels. Repeated rows use compact icon links.

- **Section navigation** — the index includes more of each screen’s evidence, including This segment’s moves, State Distribution and Liquidity by DEX in Token Screener.

- **On this screen** — the section index highlights the current section as readers scroll. The section links stay in the desktop left rail and in a swipeable bar below the snapshot metrics on phones.

- **Token Screener preview** — on narrow screens, token cards put labeled GeckoTerminal and Solscan links with their logos below the token name, and give Share and Open Autopsy dedicated buttons. Tapping the card opens a scrollable evidence dialog. Wide screens keep the side panel.

- **Wallet Check holding detail** — tapping a holding opens its grade reasons, reserve and lifecycle evidence in a scrollable dialog on narrow screens. Closing it returns to the same place in the holdings list.

- **Header integrations** — the platform bar highlights CoinGecko API and groups the general Solana, Solscan and GeckoTerminal links.

- **Market Pulse on narrow screens** — the left drawer includes Hot by liquidity, Liquidity leaders and Liquidity Flow from the same snapshot as the desktop rail. The header and footer link to CoinGecko API with its logo. The header keeps extra screen links in More where space is limited.

- **Mobile research screens** — a navigation drawer, snapshot metrics with swipe and arrow navigation and a static CoinGecko footer make room for the evidence. Token Autopsy adds a sticky section index and two-column metrics. Wallet Check stacks each holding’s evidence at narrow widths. The narrow pool-depth card uses rows for position sizes and reserve shares, Daily Research wraps edition titles, and Survival Study exposes the cohort connections in expandable rows at narrow widths.

- **Daily Research edition PNG** — the card leads with publication reserve, 24h volume and prior-day changes, with a reserve chart and the evidence behind the Zombie headline.

- **Market Pulse and How to use Token Pulse** — Market Pulse shows the elapsed Track Record interval. Forward grades live in Proof & Trust. The guide follows a frozen ELON observation and links each step to its calculation and tests.

- **Token Autopsy evidence** — the decision strip leads with wallet participation, reserve flow, historical outcomes and state durability. Wallet map and Lifecycle Story follow, then pool depth and Category map. Open **The move and the market around it** under **Evidence** for the recorded move.

- **Wallet Check leads with Holdings risk** — holdings show their grade reasons, last lifecycle move, reserve change, position share then and now, fired Zombie signals and large entries where the trade read is complete. The watchlist shows the same trading evidence beside its reference Exit Capacity.

- **Faster screens on slow CPUs** — the header art moves its glyphs with a transform instead of `left`, which had re-laid out the page on every frame (main-thread work while Market Pulse loads, 6× CPU slowdown: 6.1 s → 3.2 s). Number and time formatters are built once, Token Screener counts its presets once per data change, feed tiles share one pool and flow map, and off-screen feed tiles skip layout until scrolled to. Median blocking time from browser long tasks over three loads per build at 6× CPU slowdown and 10 Mbps on the same local API: Lifecycle Feed 2,147 → 1,622 ms, Daily Research 1,579 → 1,373 ms, Market Pulse 1,450 → 1,271 ms and Token Screener 4,182 → 2,419 ms. Token Screener requests both lists and had a later median largest paint (1,680 → 3,992 ms).
- **Edge cache for shared reads** — on Vercel, snapshot reads without a visit time, watchlist or window carry `CDN-Cache-Control: public, s-maxage=60, stale-while-revalidate=3600`, so Vercel can serve them from the edge. The hourly workflow requests the default reads twice after each successful snapshot and production deployment.
### Fixed

- **Move counts over 24h and 48h** — Market Pulse and Token Screener count every recorded move. The query stopped at 5,000 moves: at the snapshot of 2026-12-19 07:48 UTC it counted 1,787 moves between classified states in 48h instead of 9,314.

- **Wallet check on a named local URL** — the dev proxy sent the wrong host, so a wallet check through portless was refused. It works on both local addresses.

- **Mobile hints** — tap an information or detector signal icon to keep its explanation open. Tap the icon again or tap outside to dismiss it.

- **Retry Market Pulse** — the API can reconnect after a temporary local database startup failure. The screen shows the API error and retries failed liquidity evidence for the selected snapshot.

- **Lifecycle Feed section navigation** — On this screen returns to the desktop rail and mobile section bar and links to the market context, lanes and move lists that are visible.

- **Provider icons** — official CoinGecko, GeckoTerminal and Solscan marks are bundled with the interface and load when navigating back to Market Pulse.

- **Liquidity Flow cards** — token symbols and pool details wrap on phones and desktop. Lifecycle and flow badges have their own row, and the before-and-after reserves stay together.

- **Mobile header and source icons** — the header shows Powered by CoinGecko API on phones. Source buttons load PNG marks from the static asset path.

- **CoinGecko network scope** — the shared server client rejects market requests outside Solana in Analyst and public modes.

- **Local snapshot schedule** — `SNAPSHOT_INTERVAL_MINUTES` in `.env` takes precedence over a value inherited from the shell. The server logs the effective schedule at startup.

- **Token Autopsy navigation and source links** — the desktop rail shows seven numbered steps in **This token over time** and highlights the active section in **On this screen**. Other research screens show their own question in a separate **The question** block. Section links keep their highlight while the page scrolls to the chosen card. The token summary shows labeled GeckoTerminal and Solscan buttons with their logos on desktop and phones.

- **Screen navigation after a release** — if a screen module fails to download, Token Pulse retries the requested URL once and offers a reload action if the failure persists. The built-in server returns 404 for missing bundled assets.

- **Snapshot database outages** — API reads return HTTP 503 when hosted database startup fails. Once connectivity returns, a later request can reconnect without a server restart.

- **Liquidity navigation** — Liquidity Flow and Liquidity between pools stay visible in the sidebar. When the latest snapshot lacks comparable reserves, Market Pulse and the sidebar show the last readable Liquidity map, Liquidity leaders and Hot by liquidity with their source timestamp and pinned token links.
- **Hourly snapshot recovery** — GitHub Actions has a second scheduled slot and retries transient HTTP failures. Scheduled calls skip collection if a snapshot was taken less than 50 minutes earlier. After collection, the workflow logs the snapshot's Liquidity Flow coverage and warns if no reserve pairs could be verified.

- **Share card preview** — Token Autopsy and Daily Research can display the downloaded PNG in the share dialog.

- **First snapshot load** — Market Pulse renders the shared snapshot while loading the since-last-visit view. Market Pulse and Token Screener allow 30 seconds per attempt, with automatic retries for transient failures.

- **Top wallets by volume** — an unavailable holder value or supply share stays unread.

- **My Watchlist totals** — repeated saved mint entries count once in the matched and missing totals.

- **Historical liquidity links** — Hot by liquidity, Liquidity leaders and liquidity rows keep the evidence snapshot when opening their linked views.

- **Lifecycle Feed scope** — saved tokens filter moves only when **My Watchlist** is selected. The default is **CoinGecko trending**, with **All observed** available.
- **Forward grade collection** — `pnpm forward:grade` leaves the grade unwritten when a CoinGecko batch fails or the read is empty, so it can be retried inside its registered window.

- **Daily Research card on Market Pulse** — the bookmark only stored the edition id and gave no feedback. **Save X draft** now saves the edition's X draft with its PNG to Saved drafts and turns into **Saved**, a link to them. The download icon, which printed Market Pulse, now downloads the research PNG.

### Removed

- **Breaking: `GET /api/cron/snapshot`** — removed with its `vercel.json` cron. The GitHub Actions job collects instead.

- **Breaking: `pnpm db:generate`** — removed with the SQL migrations.

- **Breaking:** `GET /api/tokens/:mint` dropped the Autopsy `narrative` and `summary` fields. The recorded reason is available as `token.why`, the move reason as `lastMove.reason` and rule distances as `margins`.

- **Breaking:** Proof & Trust retired the `/api/proof/forward/:id/ots` download and the `timestampReceipt` field. The Solana forward evidence still includes the original JSON, ledger and SHA-256 verification.

## 2026-12-28

### Added

- **Free CoinGecko Demo key** — with `COINGECKO_DEMO_API` a snapshot reads the public endpoints in at most 40 requests, 5,960 in a 31-day month of the 10,000 the plan includes. Snapshots move to it when CoinGecko refuses the Analyst key. Golden, launch samples, holders and Wallet Check still need an Analyst key ([f926d89](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f926d89)).

- **Pause for live reads** — when only the credits for collection are left in the month, Token Autopsy's live evidence and Wallet Check pause until the quota renews, and snapshots go on ([f926d89](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f926d89)).

- **CoinGecko quota guard** — a snapshot is skipped while the CoinGecko account has used more credits than its monthly plan allows by that time: 90% of the credits, spread evenly over the month. Collection then slows down and does not use up the month. The screens keep the last snapshot with its time, and a manual refresh answers 429 with the figures ([6c1c4fd](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/6c1c4fd)).

- **`format=packed` for `GET /api/tokens`** — the same token list with each key written once. The app reads its lists this way: 405 KB → 261 KB on the network for Token Screener and 183 KB → 149 KB for the shell, on the 1,341-token snapshot of 2026-12-27 19:49 UTC. Without the parameter the response keeps its fields ([4de75fe](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/4de75fe)).

### Changed

- **Fewer CoinGecko requests** — a snapshot took 173 requests on December 28, 2026 instead of 511 to 537. Golden reads the holder count first and the trades only where the holders grew enough, and known pools are read 50 at a time. No rule changed, so the methodology stays v0.14 ([f926d89](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f926d89)).

- **Hosted snapshots about every five hours** — at most one in 300 minutes, 149 in a month. The local default is 300 minutes too, it was 15. Token Autopsy names the next snapshot by this interval ([f926d89](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f926d89)).

- **Published store in a release** — `pnpm store:pull` and `pnpm store:push` use the `store` release of the repository instead of the `snapshots` branch, so old copies are deleted and the repository stops growing. The branch is gone, and a build without a published store fails instead of reading an old one ([f926d89](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f926d89)).

- **Longer edge cache** — hosted snapshot responses and icons stay on the edge until the next deployment, at most 7 days, instead of 20 minutes. Token evidence stays 10 minutes instead of 2 ([f926d89](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f926d89)).

- **Smaller snapshot store, format 2** — store files hold packed JSON compressed with Zstandard, with every value kept: 53 MB → 43 MB on the December 12–27 history. A format 1 store is read as it is and converted by its next write ([4de75fe](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/4de75fe)).

- **Brotli responses** — the API compresses with Brotli where the client reads it, and streams a body over 4 MB to a client without compression, so the token list cannot reach Vercel's 4.5 MB response limit. Price paths in Token Screener rows have six significant digits ([4de75fe](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/4de75fe)).

### Fixed

- **Warm edge cache** — the hourly job warms the copy of each screen that browsers read. It used to warm one without compression, which no browser asks for ([4de75fe](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/4de75fe)).

### Removed

- **Database packages** — `pg`, `@electric-sql/pglite` and the one-time import script are gone. Nothing in the repository opens a database ([4de75fe](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/4de75fe)).

## 2026-12-15

### Added

- **Share Daily Research findings** — an edition now exports its trending reserve and volume change (`trend`) and Launchpad survival by age (`cohorts`) as attributed PNGs and X drafts through `GET /api/research/{id}/share/{topic}`, with a public preview at `/api/share/research/{id}/{topic}`.
- **Hourly snapshot from GitHub Actions** — `.github/workflows/snapshot.yml` calls `/api/cron/snapshot` with `CRON_SECRET` every hour (repository secrets `TOKEN_PULSE_URL` and `CRON_SECRET`), so the hosted app keeps hourly history on the Vercel Hobby plan.
- **Lifecycle Feed evidence cards** — share the recorded before/at metrics of a move, the wallets and volume around it, or the pool's depth. The new Market context block also exports the biggest token and DEX reserve changes.
- **Share Market Pulse evidence** — Liquidity Map exports paired reserve changes by DEX, and Move Confirmation exports the next-snapshot outcomes for the current scope and window. Hot by liquidity includes individual heat checks, and the flow track record compares historical outcomes with unread counts shown separately. Liquidity Map sits directly below the hot pools.
- **Share Screener comparison charts** — export the selected token's category depth rank and reserve/turnover scatter, or the filtered Liquidity by DEX map with reserve and paired ~6h net by venue.
- **Share individual findings** — Market Pulse exports Hot by liquidity, USD reserve leaders and the Liquidity Flow track record. Lifecycle Feed shares individual moves and lane evidence. Token Autopsy and Token Screener export evidence such as Wallet Map, reserve change, historical 24h outcomes, State Durability, pool depth and Golden checks as attributed PNGs and X drafts.
- **Share Daily Research from the Market Pulse lead** — the edition export is visible beside the snapshot timestamp.
- **Pool depth, category map and Liquidity by DEX in Token Screener** — the side panel adds How deep is its pool? and Where does it sit among its category? for the selected token, from the new `GET /api/tokens/:mint/depth`; clicking a token on the category map opens it in the panel. Above the table, Liquidity by DEX shows the tokens of the current view as dots on one lane per DEX by pool reserve and state, with each DEX's reserve and 6h net change; a DEX name filters the view by it.
- **Pool depth and category map** — Token Autopsy adds two answers below the Wallet map. **How deep is its pool?** shows where the token launched, its pools by DEX and reserve, and $100 to $100K positions (plus the holder-sized one) against the main pool reserve with the Exit High, Medium and Low bands. **Where does it sit among its category?** maps every token of the same sector (or launchpad) by pool reserve and 24h turnover, coloured by state, with this token's depth rank and how many tokens at each depth band read Golden, Alive or Reviving. API fields `depth` and `category`, parameters `depthMap.*`; the left rail lists them as steps 5 and 6.
- **Four reads** — Token Screener, Wallet Check, Market Pulse and Survival Study read every token by the four questions of the Token Autopsy decision strip: who trades it (24h wallet sides), liquidity (Liquidity Flow, LP removal), a day later (how often tokens of the same state and pool depth read Dormant or Unknown 24h after their first reading) and does it hold (State Durability). Each read is good, neutral or risk, and together they give Holds steady, Watch, At risk of a state change or Not read. Token Screener adds a Four reads column, filter (`regime`), sort and two presets, plus a Four reads block at the top of the side panel. Wallet Check adds a Holds steady or at risk panel (value by verdict, holdings by group and a regime map of Liquidity Flow against the day-later base rate), a column in Checked Holdings and the watchlist, and the block in the holding preview. Each mark opens its card in Token Autopsy. New parameters `regime.*`.
- **A day later, by pool depth** — `/api/tokens`, `/api/pulse`, `/api/survival` and `POST /api/wallet` return `outcomes`: tokens by first-reading state, depth band ($1K position's Exit Capacity) and state 24h later over stored history. Market Pulse and Survival Study show it as two halves: each state's tokens a day later, and the faded share by state and depth band. Survival Study adds the deep-against-thin line. The Token Autopsy A day later card adds the count at this token's pool depth (`outcome.depth`), and the API adds `reads`.
- **Token Autopsy decision strip** — the page opens with four cards of the same shape for every token: **Who trades it** (the trade window's USD volume by wallet group: Large entry held, Bought only, Bought and sold, Sold only, with CoinGecko's 24h wallet sides beneath), **Liquidity in or out** (the Liquidity answer with the main-pool reserve hour by hour over the Liquidity Flow window and LP events), **A day later** (`k of n` observed tokens of this state by their state 24h after their first reading in it) and **Does the state hold?** (the Hold answer with the last 24 snapshots as squares). A **Wallet map** scatter of the window's busiest wallets sits beside the Lifecycle Story. API fields `who` and `outcome`; new parameter `strip`. Counts, not probabilities; no state moves.
- **Hot by liquidity** — Market Pulse opens with tiles for tokens whose trading heats up on a pool that keeps its liquidity: five heat signals (price, pace, buyers, wallets, inflow) counted on backed pools only (flow read, not Outflow, no LP removal, reserve at least `heat.minReserve`), hot at `heat.minSignals` or more. Each tile shows the signals, the reserve then → now, volume against reserve and buyers against sellers, with the lifecycle state beside it, so a hot Zombie token says the heat is not the state. `GET /api/liquidity` adds `hot` and `leaders`; parameters `heat.*`.
- **Does liquidity back it?** — Token Autopsy adds a third answer card beside Does the state hold? and What is the state made of?: LP removed, Draining, Thin for its volume, Not read, Filling, Price-led or Steady from Liquidity Flow and its price and depth split and the reserve against 24h volume, with the five busiest wallets' net sides and the $1K position against the reserve (`answer.liquidity`).
- **Liquidity risk to your holdings** — Wallet Check replaces its copy of the Market Pulse Liquidity map with a block about the wallet's own pools: the share of the checked value in Outflow pools, with LP removed, whose Exit Capacity level fell, and in Inflow pools, then each affected holding with the same position against the pool reserve then and now (Exit then → now), worst first. API field `liquidity` on `POST /api/wallet`.
- **Liquidity between pools** — `GET /api/liquidity/pools` and a Survival Study panel in place of the Liquidity map: net reserve by venue (DEX) and by launchpad for pools read twice in about 6h, the launchpad whose pools lost liquidity most often, and the tokens whose main pool changed between the readings (old pool reserve → new pool reserve, into which venue).
- **`pnpm validate:links`** — checks every token of the newest snapshot through the running API: each main pool must exist in CoinGecko onchain `pools/multi` (GeckoTerminal's index) and trade the token's own mint, and each mint must be a valid Solana address. First run on the 2026-12-14 20:51 UTC snapshot: 1,348 of 1,348 pools found and trading their own mint, 1,348 of 1,348 mints valid.
- **Forward test rules F3** — new locks carry rules F3, which keep H1 to H4 and add H5 (LP removed fades more often than Steady), H6 (a $1K position at Exit Low fades more often than at Exit High), H7 (Alive fades more often than Golden), H8 (tokens with any Wallet Check risk reading fade more often than tokens with none) and H9 (Alive pools under 24h old fade more often than older ones). Locks under F1 and F2 keep their rules. API field `forward.markerTests` on `/api/pulse`; Market Pulse shows each graded test.
- **External links on every token** — Token Screener rows, cards and side panel, Lifecycle Feed moves, the Liquidity map, the lanes, Tokens to watch, Wallet Check rows and preview, and Token Autopsy link to the main pool on GeckoTerminal and the mint on Solscan; Token Autopsy adds the CoinGecko coin page when `coingecko_coin_id` is set. Token Autopsy shows the buttons next to Add to Watchlist and Share Token Card.
- **Liquidity Flow** — every classified token reads its main-pool reserve against the same pool 6h earlier: Inflow at +10% or more, Outflow at −10% or less, Steady between. On constant-product pools (PumpSwap, Raydium AMM and CP) the change is split into the price part and the depth part, and depth beyond ±5% reads as LP added or LP removed. Generated text names the reserve then and now, the 24h buyer and seller counts and, for a Golden read, how many large entries still hold. No state rule reads it; stored states, frozen cases and controls do not move (methodology v0.14). API fields `tokens[].liquidity`, `liquidityFlow` on Token Autopsy and `holdings[].liquidity` on Wallet Check; new parameters `liquidityFlow` and `liquidityPools`.
- **Liquidity map** — `GET /api/liquidity` and a panel on Market Pulse and Daily Research, linked from Lifecycle Feed: how many classified tokens took in or lost liquidity, the largest moves each way, reserve by DEX then and now, the pools where LP was removed, what became of the flows read 12h earlier, and a Copy X draft with the CoinGecko attribution and snapshot time.
- **Signals before fading** — Survival Study opens with which markers came before a token faded: every classified token of the snapshot 12h earlier, grouped by Golden, Golden setup, Inflow, Steady, Outflow, LP removed and Exit Capacity level, against its state now (active, faded or unread). API field `markers` on `/api/survival`.
- **`pnpm validate:flows`** — the Liquidity Flow track record over the stored snapshots, read through the running API so it never opens the database. First run in [Liquidity Flow track record](https://github.com/cByteRun/coingecko-long-tail-analytics/blob/e9a8cf1/docs/VALIDATION_OBSERVATIONS.md#liquidity-flow-track-record).
- **Forward test rules F2** — `pnpm forward:lock` now locks each token's Liquidity Flow with its state (rules F2) and reports Golden as its own row; `pnpm forward:grade` and Market Pulse add H3 (Outflow fades more often than Steady) and H4 (Inflow fades more often than Steady), tested like H1 and H2. Locks under F1 keep F1. First F2 lock: 859 states of the 2026-12-14 19:49 UTC snapshot, in `validation/forward/`. API fields `forward.flows`, `forward.flowTests` and `forward.pending.flows` on `/api/pulse`.
- **Liquidity cases** — frozen cases 09 ORDILINK, 10 ELON and 11 MASK pin the Liquidity Flow reading next to state, score and Exit Capacity. Cases frozen from now on also keep the 24h reserve high and rule code the snapshot classified against, so a reserve-rule Declining replays as stored.
- **Lifecycle Feed lanes** — three lanes above the feed: where large entries of a Golden read still hold, active states that held longest (Settled), and active tokens losing liquidity. Each move in the feed carries its token's Liquidity Flow badge and a stripe in the color of the state it moved to.

- **Whale & Top Trader Activity** — Token Autopsy ranks the busiest wallets of the trade window it read from CoinGecko `trades/range`, with USD bought, sold and net, buy and sell counts, share of volume and, when the wallet is among the ten largest holders now, its rank and share of supply. Wallets whose net is within 5% of their own volume are marked ≈ even. API field `traders`; new parameter `traders`. No profit is shown: CoinGecko `top_traders` is not available to the key.
- **Accumulation pattern** — Token Screener gains an Accumulation preset and a Trading pattern filter (`pattern=Accumulation`): active tokens whose 24h wallets are at least half bought-only and at least twice the sold-only wallets. Participant Breakdown tags such tokens. New parameter `accumulation`; no state moves.
- **Watchlist in Wallet Check** — Wallet Check reads the tokens on the browser watchlist from the latest snapshot and flags those in Zombie, Declining or Dormant or at Low Exit for a $1K position, with or without a connected wallet. The watchlist never leaves the browser.
- **Copy research brief** — Daily Research copies the edition as a Markdown brief for Substack or a newsletter: what happened, why it matters, evidence, tokens to watch and the bottom line, with the snapshot time and CoinGecko attribution.
- **Golden lifecycle state** — Golden (`STATE_GOLDEN`) is a lifecycle state with its own color, filter, Screener preset and recorded moves Alive ↔ Golden, and counts as active and as Alive wherever Alive counts. Since methodology v0.14 it takes two snapshots: a **Golden setup** (`STATE_ALIVE_GOLDEN_SETUP`, still Alive) needs no Zombie signal, a reserve of at least $30,000, one-way buys beating one-way sells by 20% in 1h and 6h, two-way wallets under 30%, at least two large entries (≥ 1.5% of the reserve) keeping 85% of their buys and holder growth of 3% over 6h; it becomes Golden only if those entries still hold and the reserve falls no more than 5% at the next snapshot, else `STATE_ALIVE_GOLDEN_LOST` with the failed conditions. Reads use CoinGecko `trades/range` and `holders_chart` (Analyst key) for up to 40 candidates a snapshot. New parameter `golden`; `watch.goldenScore`, `watch.goldenWallets` and `watch.goldenBuyerRatio` are removed. Earlier observations are not reclassified.
- **Participant Breakdown** — the Token Screener side panel splits the main pool's 24h wallets into Bought only, Bought and sold and Sold only, from CoinGecko counts, with the Zombie signal cutoff named.
- **Holders over time** — Token Autopsy reads CoinGecko `tokens/{mint}/holders_chart` (Analyst key) and shows the holder count over 7 days with its 6h and 24h change; the Holders figure gains its 24h change. New parameter `holders`; API fields `holdersHistory` and `holdersChange6h`.
- **Copy X thread** — Daily Research copies the edition as a numbered X thread: the edition post with the CoinGecko footer, then what happened, the evidence, the Golden count and the bottom line with attribution. API field `thread` on `/api/research`.

- **Trade window in Token Autopsy** — Token Autopsy reads the main pool's trades from CoinGecko `trades/range` over the last 24h, reaching 6h before a recent move, instead of the latest 300 trades, so who traded can be compared before and after a move more often. A window read to its end is named complete (`all N listed trades`); a busy pool that hits the 10-page limit, kept evidence and the keyless fallback are named samples. New parameter `tradeWindow`; `sources.trades` gains `source`, `complete` and `windowFrom`. Methodology v0.12: stored states and scores do not move.
- **Did the signals hold over time?** — Market Pulse opens with a strip of four counts: moves held at the next snapshot, each forward-test hypothesis with its faded counts and grade, and controls read as expected. Each links to the card that explains it.
- **Launchpad survival by age** — Daily Research shows, per launchpad, how many observed launches 1+, 7+ and 30+ days old read Active in the latest snapshot, from `/api/survival`, with a link to Survival Study.
- **Shared data version** — every snapshot, enrichment pass and Daily Research edition moves the `data_version` sequence (migration `0003`). Each server instance checks it on a screen read and drops its caches when it moved, so new snapshots and new token metadata show on every instance from its next request instead of after a cache TTL.
- **Golden retention in SQL** — `goldenPicks` picks each token's reading inside the database, so only four counts leave it instead of the whole history. `test/golden-sql.test.ts` checks that it picks the same readings as the TypeScript rule, edge values included. Results unchanged (methodology v0.11).
- **Hosted history cap** — new parameter `history: { days: 35, hostedRows: 350,000 }`. On a hosted Postgres at most 350,000 token states are kept, whole snapshots, oldest first, so a 1 GB Neon free database never fills and collection never stops on a failed write. Local PGlite keeps 35 days as before.
- **`token_states_as_of` index** — migration `0003`; pruning and time windows read by index instead of scanning every stored state.

- **Wallet grade** — Wallet Check grades every checked holding At risk, Watch, Holding up or Not graded, with its reasons worst first (Zombie, Declining or Dormant, a move into them, Outflow or LP removed, Low or Medium exit, an Unsettled state, a failed Golden setup, Inflow), and a gaining or slowing trend. The summary opens with a Risk board and the Gaining and Slowing groups, each with its share of the checked value and token avatars. Holdings are a Screener-style table with grade filters and a preview panel on the right: why the grade, the position against the pool, Liquidity Flow and the state's rule, with Open Autopsy and Share Token Card. API fields `holdings[].grade`, `trend`, `flags`, and `grades`, `trends` on `POST /api/wallet`.

- **Snapshot memory bar** — every screen opens with one line under the header: moves in 24h and how many held at the next snapshot, Inflow, Outflow and LP removed over 6h, Golden and setups, the trending Zombie share and the forward lock waiting for its grade, each linking to the screen behind it. The Lifecycle Feed tab shows the 24h move count and the Wallet Check tab the watched tokens in a faded state or losing liquidity.

### Changed

- **Vercel cron runs daily** — the cron in `vercel.json` now runs once a day as a fallback (`37 3 * * *`), the most the Vercel Hobby plan accepts; the hourly `0 * * * *` schedule failed the deployment.
- **Links into Token Autopsy** — links from Hot by liquidity, Liquidity leaders, Lifecycle Feed and Wallet Check land on the decision strip card that answers them (`#liquidity-pulse`, `#state-hold`) instead of a closed evidence section. The jump now waits up to 20s for the card, re-aligns it below the top bar while the page loads, stops at any scroll or key by the reader, and briefly rings the card it reached.
- **Research presets** — Token Screener presets lay out by the section's own width, so they no longer overlap when the side panel is open.
- **Token Autopsy layout** — the headline sentence, the Hold and Basis text cards, Why is this token…? and the numbered sections no longer lead the page. Below the decision strip, evidence sits in sections that open on request or from a card's link: wallets of the trade window (with filters for large entries, wallets that bought and sold, and top-10 holders) and a Rule audit of each signal against its cutoff open by default; the move, trading structure and durability, liquidity and exit, and the evidence log on request. The token strip shows the five Zombie signals as pips.
- **Screen questions** — Market Pulse, Token Screener, Token Autopsy and Wallet Check now state the liquidity part of their question under the title: where trading heats up on backed pools, whether liquidity backs a token, and which held or watched tokens are losing liquidity. The README, Product focus and the other documents follow the same main question: where liquidity enters and leaves, which tokens changed state on it and on whose trading, whether the wallet is exposed, and whether yesterday's signals held.
- **Liquidity leaders in the left rail** — Featured move gave way to Liquidity leaders: the hottest backed pool, the token with the most USD added to its reserve and the one with the most USD lost, each with its state and flow tag.
- **Lifecycle Feed tiles** — moves read as tiles in two or three columns: token and its from → to states, the recorded reason, the changed metrics as chips, the outcome and state now, a liquidity strip with the reserve then → now, and the evidence route with external links in the footer. The Liquidity map left Lifecycle Feed and stays on Market Pulse, linked from the header.
- **Token Autopsy liquidity and pool depth** — the Liquidity Flow card now sits under the move beside Volume vs. Liquidity; the Wallet Concentration card was removed, its top-5 share is in the answer cards and Top traders.
- **Wallet Check sample** — Try a sample wallet now opens a public trader wallet from the ORDILINK trade window that holds Alive, Declining and Zombie tokens, several in Outflow.
- **Wallet Check Liquidity Flow** — a holding read live, or without a reading 6h before the snapshot, is read against its own stored observation about 6h earlier by the same rule, instead of showing no flow. Rows and the preview show wallets and volume traded in 24h.
- **Sticky snapshot memory bar** — the bar under the header stays in view while the page scrolls; side panels start below it.
- **Footer ticker** — adds Golden tokens and setups, Liquidity entering and Liquidity leaving (LP removed first) for the last 6h, each with its flow badge and state. A Your watchlist group comes first with each token's state, flow and wallets. The liquidity groups show wallets traded in 24h. `/api/liquidity` rows carry `pool` and `wallets24h`.
- **Token Screener with the side panel open** — below 2xl the table folds the trading sides, Zombie signals, volume and price columns so Liquidity flow, Liquidity · exit and Share stay in view.
- **Screen headers** — the screen question and description keep their width; actions wrap below them instead of squeezing the text.
- **Token Screener liquidity** — a Liquidity flow (6h) column with the level, a centred meter, the reserve then and now, LP added or removed and large entries holding; a fourth preset group, Where is liquidity moving? (Liquidity inflow, Liquidity outflow, LP removed); a Liquidity Flow filter, Liquidity inflow and outflow sorts and three CSV columns. A Share button on each table row and grid card opens the Token Card dialog next to Autopsy, and the side panel adds a Liquidity Flow card.
- **Token Autopsy token strip** — the token strip now leads every view, above the answer cards: icon with its Golden mark, name, sector, launch age and launchpad, the state with its plain tag and rule reason, Golden stage, Liquidity Flow, LP mark, Exit Capacity and State Durability chips, a Share Token Card button, and six figures including Liquidity Flow. Supporting context adds the Liquidity Flow card. The token's X draft adds a liquidity line when it fits.
- **Wallet Check holdings** — the holdings and watchlist tables show each token with its icon and Golden mark, value with a weight bar, state with Golden stage, move, durability and signal count, Liquidity Flow and the position's Exit Capacity with a meter. A holding or watched token with liquidity Outflow or LP removed is flagged with Zombie, Declining, Dormant and Low Exit.
- **Tokens to watch and the left rail** — Market Pulse and Daily Research watch rows show the token's Liquidity Flow in the newest snapshot. The left rail gains a Liquidity group (Inflow, Outflow and LP removed counts, Signals before fading), and the screen questions of Token Screener, Lifecycle Feed and Survival Study name liquidity and fading.
- **Token Screener table, presets and side panel** — presets are grouped under three questions (Which tokens changed state? Did yesterday's signals hold? On whose trading?) with counts, including Golden held, Golden setups, Reverted moves and Golden candidates. The table shows the lifecycle move, the rule with a six-segment Golden meter and stage chip, whether the move held, whose trading (wallet sides bar), Zombie signals and liquidity with exit. New filters for Golden stage and Golden check, new sorts Held and Golden. The side panel opens with the move, three figures (next snapshot, kept, signals) and the Golden ladder. API field `tokens[].golden`.
- **Token Autopsy Golden stage** — a Golden ladder (setup, then held at the next snapshot) with the six checks and the large entries and whether each held, API field `golden`; the stage chip in the token strip; Whale & Top Trader Activity gains a Group column (large entry held, two-way, one way).
- **Product positioning** — Token Pulse reads as onchain lifecycle research for Solana tokens. Each screen's question now names the rule, the wallets that traded and whether past signals held; the Key insights rail asks Which rule fired and Did past signals hold. Participant Breakdown moved into step 2 (Why) of The read in the Token Screener side panel.
- **Refresh order in SQL** — the collector orders refresh candidates in the database and reads only the chosen pools, about 0.15 MB a snapshot instead of every known token (5.2 MB). Among candidates last read at the same time the order is now by mint instead of arbitrary.
- **Smaller `/api/tokens`** — rows leave out signal evidence (`ScreenerPage`); Token Autopsy still sends it. 535 KB → 444 KB gzip for 1,340 tokens.
- **Neon connection** — `.env.example` asks for the pooled connection string; the Postgres pool times out a connection after 15 seconds.

### Fixed

- **Selected token in the category map** — the selected token stays in its comparison group when a newer category label fills the snapshot row's classification gap.
- **Token Screener share evidence** — row and preview exports use the selected snapshot's reason and pool metrics. A historical move stays shareable from Lifecycle Feed as its own finding.

- **GeckoTerminal and Solscan links that led to 404** — a token without a known main pool linked to GeckoTerminal's token page, which 404s for tokens GeckoTerminal does not index (Wallet Check holdings without a pool, Lifecycle Feed and watchlist rows). Links now come from one builder (`shared/links.ts`): GeckoTerminal opens only the main pool, Solscan only a valid mint, wallet or transaction signature, and an unavailable link shows as a dimmed button whose tooltip says to check the external link by hand. Feed and watchlist rows take the main pool from the newest snapshot.
- **Wallet Concentration window** — the Token Autopsy card no longer says "last 300 trades"; it names the trades read: every listed trade of the window, the window up to its page limit, or the latest-trades sample.

## 2026-12-14

### Added

- **Lifecycle Feed screen** — every move of the last 24h with its recorded reason and what the next snapshot showed, and what is new since the reader's last visit ([e7b9767](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/e7b9767), [9035b23](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/9035b23), [c39251b](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/c39251b)).
- **Moves by sector and launchpad** — Market Pulse compares moves, held moves and moves into Zombie per segment, each row opening its tokens in Token Screener ([cad9c9f](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/cad9c9f), [c622b65](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/c622b65)).
- **Event evidence** — the trade sample and pool candles first read after a move are stored with it (migration `0002`), so an older finding keeps its evidence; Token Autopsy shows the next readings after the move ([a15bcb2](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/a15bcb2)).
- **Market changes around a move** — Token Autopsy explains what changed in the market before and at the move, and summarizes state durability ([8815756](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/8815756), [5d56550](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/5d56550)).
- **PGlite lock** — the server writes `data/pglite.lock` with its PID and refuses a second process on the same directory ([b5a32ff](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/b5a32ff)).

### Changed

- **Confirmed moves first** — findings lead with moves a later snapshot read again ([53a4941](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/53a4941)).
- **Faster screens** — snapshot views are cached and computed again after each snapshot; a snapshot, its states and its transitions are written in one transaction; API reads are gzip-compressed and revalidated with ETags; screen modules load on demand. Market Pulse 1.35 s → 12 ms, Token Screener 3.7 s and 5 MB → 70 ms and 535 KB, Lifecycle Feed and Daily Research 1.5 s → under 15 ms ([a89af32](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/a89af32)).
- **README screenshots** refreshed from the running product ([33dc567](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/33dc567)).

### Fixed

- **Pinned moves** — transition evidence stays tied to its snapshot and move across screens and exports ([9955a2f](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/9955a2f), [b5a32ff](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/b5a32ff)).
- **Recorded reasons in exports** — cards and X drafts keep the reason stored with the transition ([0b7e2e4](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/0b7e2e4)).
- **Evidence matches rule inputs** — lifecycle evidence names the same metrics and windows the rules read ([95c05cb](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/95c05cb)).

## 2026-12-13

### Added

- **Forward validation** — states of a snapshot are locked in `validation/forward/` before their outcome and graded at 24h and 48h by pre-registered rules; first lock at 2026-12-13 14:21 UTC ([46f2497](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/46f2497)).
- **Daily Brief and Track Record** — Market Pulse opens with the moves since the last visit and what became of yesterday's states ([1cf5349](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/1cf5349)).
- **Daily Research editions** — an immutable edition every 6h with a "Since publication" block ([962a9c1](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/962a9c1), [a24bd19](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/a24bd19)).
- **Tokens to watch** — Golden, Revival and Clean grades in Token Screener, Token Autopsy and Market Pulse, with grade history and Golden coverage (methodology v0.9) ([6fb91e7](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/6fb91e7), [70dd67e](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/70dd67e), [78549b1](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/78549b1)).
- **State durability and move confirmation** — whether a move held, went back or moved on at the next snapshot ([827243a](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/827243a), [f9982ae](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/f9982ae)).
- **Shell** — screen tabs, Key insights rail and the snapshot ticker ([1c7b169](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/1c7b169)).
- **Snapshot audit** — `pnpm validate:snapshot` checks a stored snapshot against the rules ([8687928](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/8687928)).
- **Screener presets** and a snapshot watchlist ([8ca2848](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/8ca2848)).

### Changed

- **Reserve rule** — Declining compares the reserve with its 24h high instead of the previous snapshot; Reviving on a first observation needs an earlier 18h without volume (methodology v0.11). Moves held at the next snapshot 919 of 1,468 → 1,002 of 1,221.
- **Methodology v0.4 to v0.10** — thin reserves read Unknown, trending and all-observed scopes, comparisons of matching age, Golden grades and Reviving after a quiet pool. Figures in the [Version history](https://github.com/cByteRun/coingecko-long-tail-analytics/blob/e9a8cf1/docs/METHODOLOGY.md#version-history).
- **Lead with the read** — main screens, cards and X drafts open with what happened, why and the position ([816701b](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/816701b), [0d34fb8](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/0d34fb8)).
- **Marked values** — snapshot values in generated text are marked, and findings have their own visual style ([ec902ac](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/ec902ac), [cf6bc03](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/cf6bc03)).

### Fixed

- **Exit Capacity** — reference and holder positions are told apart and explained at both sizes ([e69f7e2](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/e69f7e2), [9c9fb77](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/9c9fb77)).
- **Snapshot loading** recovers after an error, and token reads stay available ([afdd3ed](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/afdd3ed), [25cd2b5](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/25cd2b5)).
- **Findings from Screener to share** keep their lifecycle evidence ([647c4ea](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/647c4ea)).

## 2026-12-12

### Added

- **Token Pulse** — Market Pulse, Token Screener, Token Autopsy and Survival Study rebuilt on React with live CoinGecko data and stored snapshots (migration `0000`) ([9d8690c](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/9d8690c), [31ceeda](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/31ceeda)).
- **Generated text** — every verdict, reason and post is built from rule codes and templates (migration `0001`), with the Methodology, validation ledger and wording rules (methodology v0) ([536a230](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/536a230), [0e2ae98](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/0e2ae98)).
- **Validation tools** — frozen real cases, format checks and persistence reads ([c8471e3](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/c8471e3)).
- **Wallet Check** — a read-only wallet read that asks only for the public address and never stores it (methodology v0.3) ([53831a6](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/53831a6)).
- **Share cards** — token and survival PNG cards and X drafts with CoinGecko attribution ([a31c8f1](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/a31c8f1)).
- **Saved drafts** and navigation between retained snapshots ([b190137](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/b190137)).

### Changed

- **Pivot to lifecycle states** — the product moved from the Alpha Desk terminal to token lifecycle research with six states and the Zombie Detector ([c5d4ad7](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/c5d4ad7), [252e30a](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/252e30a)).
- **Methodology v0.1 to v0.3** — fixes found by frozen cases, Declining confirmed over two readings, and the main pool chosen among pools that traded.
- **Market Pulse scopes** — CoinGecko Trending by default, all observed tokens as an option ([609f205](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/609f205), [49225c8](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/49225c8)).

### Fixed

- **Screener loading** is bounded and offers a retry ([31ca86c](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/31ca86c)).
- **Share previews** and X sharing with snapshot metrics ([917563e](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/917563e), [5cfbfd1](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/5cfbfd1)).

## 2026-12-08

### Added

- **Solana Alpha Desk** — the first workspace: refreshable Solana snapshots, a market and DEX dashboard and launch survival targets, superseded on 2026-12-12 ([bb94173](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/bb94173), [ae43d27](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/ae43d27), [7fd51ed](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/7fd51ed), [ee0a5ee](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/ee0a5ee)).
- **Terminal design** — color palette, typography, design tokens and module illustrations ([580ed4d](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/580ed4d), [e2cfcb6](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/e2cfcb6)).

### Changed

- **Workspace layout** — client and server in one flat repository ([67e3d33](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/67e3d33)).
