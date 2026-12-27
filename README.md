<div align="center">
  <img src="web/public/assets/token-pulse-avatar.png" width="92" height="92" alt="Token Pulse · Solana Long Tail">
  <h1>Token Pulse</h1>
  <p><strong>Onchain lifecycle research for Solana tokens</strong></p>
  <p>Independent research project · <a href="https://www.coingecko.com/en/api">Powered by CoinGecko API</a></p>
  <a href="https://www.youtube.com/watch?v=BzXn4aBBIVw&amp;t=8s"><img src="docs/screenshots/token-pulse-demo-banner.jpg" width="100%" alt="Watch the Token Pulse demo: Solana long-tail research, lifecycle states and pool liquidity. Powered by CoinGecko API."></a>
  <p><strong><a href="https://www.youtube.com/watch?v=BzXn4aBBIVw&amp;t=8s">▶ Watch the product demo on YouTube</a></strong> · <a href="https://token-pulse-blue.vercel.app/pulse">Open Market Pulse</a></p>
  <p>Where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday’s signals hold?</p>
  <p>
    <a href="docs/BRIEF.md#about-this-track"><img alt="Long Tail hackathon" src="https://img.shields.io/badge/Hackathon-Long%20Tail-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-coingecko-api-is-used"><img alt="CoinGecko Onchain API" src="https://img.shields.io/badge/Data-CoinGecko%20Onchain%20API-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-solana-is-used"><img alt="Solana network" src="https://img.shields.io/badge/Network-Solana-9945ff?style=flat-square&amp;labelColor=08150f"></a>
  </p>
  <p><a href="#setup">5-minute quickstart</a> · <a href="#judges">For judges</a> · <a href="#demo">Demo walkthrough</a> · <a href="#screens">Screens</a> · <a href="#proof--trust">Proof &amp; Trust</a> · <a href="#docs">Documentation</a></p>
</div>

## 🎯 The challenge, the user, and the product

**Organizer goal.** The Long Tail track asks for Solana market data turned into original, accurate insight that people read and share. Token Pulse is built for its **Analytics, Data & Media** side: an onchain research desk that combines two ideas from the brief, launchpad survival research and a daily market recap, and publishes each finding with its evidence. [Track brief](docs/BRIEF.md#about-this-track)

**User need.** Most launches stop trading within days. CoinGecko found that **68.67%** of **18.67 million** Pump.fun tokens last traded on their creation day ([CoinGecko Research](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)). The default **Market Pulse** pairs this study with a replayable lifecycle comparison showing how a shrinking reserve changes the same sale’s share of the pool and links to **Token Screener**, **Lifecycle Feed**, **Wallet Check** and the demo. **Exit Capacity** helps spot when selling may be difficult, even while a token is Alive or Hot by liquidity. It compares a sale of a given size with the value in the main trading pool and shows how that comparison changes as the pool shrinks or grows. A token hunter sees a token with $3M in volume and a 150% price rise (an illustrative case). Ten minutes later the pool reserve may be gone, or the volume may turn out to be a few wallets trading back and forth. Point-in-time screens show the volume, not where the liquidity went, who kept their entries, or whether the hunter's own positions now sit in a draining pool.

**Product.** Token Pulse follows each observed Solana token **over time**. Every snapshot gives it one of seven states, **Golden, Alive, Declining, Zombie, Dormant, Reviving** or **Unknown**, with the rule that matched, and stores its main pool's reserve. A change between snapshots becomes a recorded **move** with its reason and the metrics before and at it. One visit answers four questions ([Product focus](docs/PRODUCT_FOCUS.md)):

1. **Where is trading heating up, and where is liquidity leaving?** **Hot by liquidity** counts five heat signals (price, pace, buyers, wallets, inflow) only on pools that keep their reserve. **Liquidity Flow** reads each main pool's USD reserve against about six hours earlier: Inflow, Outflow, LP added or removed. At 2026-12-15 09:45 UTC, 9 of 76 backed pools were hot, and over 6h 9 of 108 tokens with an earlier reading took in liquidity and 3 lost it.
2. **Which tokens changed state, by which rule, on whose trading?** 69 of 96 CoinGecko trending tokens moved in 24h, each with its rule's metric before and at the move. The evidence is who traded: large entries that still hold, the busiest wallets of the trade window with their buys and sells, and the share of wallets that bought and sold.
3. **Is my wallet exposed?** **Wallet Check** grades each holding Risk, Watch or Ok: its state, a recent move, an Outflow or LP removed, and the position against the pool reserve now and 6h earlier (**Exit Capacity**, an estimate by reserve). **My Watchlist** flags saved tokens from the same snapshot, using a reference position.
4. **Did yesterday’s signals hold?** 130 of 184 moves held at the next snapshot and 32 of 65 states held a day later (2026-12-15 09:45 UTC). A forward test locked before its outcome grades what the states say about the next day.

| Point-in-time tools ask | Token Pulse asks |
| --- | --- |
| What are volume, holders and liquidity now? | Where did liquidity go since my last visit, which tokens moved between lifecycle states on it and on whose trading, which of my positions sit in a draining pool, and did earlier calls hold? |

Who traded is counted, never named: no wallet is called a whale, a bot or an insider ([limits](#findings-limits)).

<a id="judges"></a>

## 🏁 For judges

| Criterion | What Token Pulse delivers | How to verify |
| --- | --- | --- |
| Usefulness | Where liquidity enters and leaves, which tokens moved state on it, and whether the user's own holdings are exposed, in one visit | **Market Pulse** → **Hot by liquidity** and **Inspect transition**; **Wallet Check** → **Try the public Pump.fun multisig** |
| CoinGecko data at work | Stored pool reserves give six-hour Liquidity Flow; trade sides, USD values and wallet addresses show who traded; holder series confirm Golden; wallet balances drive Wallet Check | **Market Pulse** → **Hot by liquidity** and **Liquidity map**; **Lifecycle Feed** lanes; **Token Autopsy** → **Top wallets by volume**. [Endpoint map](#how-coingecko-api-is-used) |
| Execution | A recorded move opens on its snapshot, shows its outcome and exports a matching PNG and X draft. Focused cards export directly from market and token evidence. | **Market Pulse** → **Share hot pools** or **Lifecycle Feed** → share a move → **Export PNG** and **Open X draft**. [Quickstart](#setup) · [Accuracy checks](#accuracy) |
| Solana integration | A read-only Wallet Standard connection or a pasted address grades the user's holdings against their Solana pools; mints, pools and Solscan transactions behind every reading | **Wallet Check** → connect Phantom, paste an address or try the public Pump.fun multisig. [Solana details](#how-solana-is-used) |
| Design & demo | One route from a market finding to a token's evidence, the user's wallet and an attributed export, with an in-app **How to use** guide | Open **How to use Token Pulse** at the top of the left rail, follow the [three-minute demo](#demo) and use the [reading guide](docs/READING_GUIDE.md) for sample sizes and horizons |

### Where to go next

- [Run it](#setup) — open the live app or run it locally.
- [Follow the three-minute demo](#demo) — go from Market Pulse to a token case, Wallet Check and a research export.
- [See the research workflow](#-user-value--research-workflow) — see what users can investigate, verify and share.
- [Check the integrations](#how-coingecko-api-is-used) — trace the CoinGecko inputs and see [how Solana is used](#how-solana-is-used).
- [Review the evidence](#accuracy) — see what the validation found and read the [limits of the findings](#findings-limits).

<a id="accuracy"></a>

### Accuracy at a glance

| Check | Result | Horizon |
| --- | --- | --- |
| Move Confirmation over the stored history | 1,457 of 2,131 moves held at the next snapshot. The weak move (Alive → Declining) was found and its rule fixed in v0.11: moves that went back fell from 349 to 20 on the reclassified history | Next snapshot |
| Controls: 8 deep markets (JUP, BONK, WIF, RAY, PYTH, JTO, POPCAT, ORCA), expectations hashed before scoring | 8 of 8 read Alive with Exit High (fresh recording 2026-12-13 16:04 UTC); none Zombie or Dormant | One snapshot |
| Snapshot audit | 1,338 of 1,338 states on the 2026-12-13 14:03 UTC snapshot match the Methodology oracle, with every count and text | One snapshot |
| Forward Test | 727 states locked 2026-12-13 14:21 UTC with SHA-256 recorded in the lock ledger. Both grades re-read 727 of 727 pools. Neither hypothesis was supported at 24.5h or 48.2h. Select either horizon in **Proof & Trust**. [Results](docs/VALIDATION_FORWARD.md#locks-and-grades) | 24h, 48h |

Known limit: a reserve hovering near the 30% drop cutoff can flip a token between Alive and Declining. See [Moves that flip](docs/READING_GUIDE.md#moves-that-flip).

## 🎯 User Value & Research Workflow

Token hunters and onchain analysts follow a Solana token across snapshots. Researchers and writers can share the same observation with readers who want to check it.

| Value | User question | Token Pulse solution | User outcome | Analytical evidence |
| --- | --- | --- | --- | --- |
| **Opportunity** | What deserves a closer look today? | Hot by liquidity, Liquidity leaders, Lifecycle Feed | Pick a token to investigate where trading has picked up, then check how its pool reserve changed. | [LIQ-03](docs/MATH_SPEC.md#liq-03), [LIQ-01](docs/MATH_SPEC.md#liq-01) |
| **Protection** | Which holding needs review? | Wallet Check, Liquidity Flow, Exit Capacity | See which holdings are graded Risk or Watch and whether a reserve outflow or a large position relative to the reserve contributed. | [WALLET-01](docs/MATH_SPEC.md#wallet-01), [LIQ-01](docs/MATH_SPEC.md#liq-01), [EXIT-01](docs/MATH_SPEC.md#exit-01) |
| **Efficiency** | How quickly can I put this pool in context? | Token Screener, Token Autopsy, Pool depth, Wallet map | Narrow the list, compare a pool with its depth peers and inspect the wallets behind the sampled trades in one investigation. | [POOL-02](docs/MATH_SPEC.md#pool-02), [TRADE-02](docs/MATH_SPEC.md#trade-02) |
| **Understanding** | Why did this token change state? | Lifecycle Feed, Token Autopsy | Find the rule behind the recorded move, compare the metrics before and at the move, and check whether liquidity backs the new state. | [STATE-01](docs/MATH_SPEC.md#state-01), [STATE-02](docs/MATH_SPEC.md#state-02), [TRADE-04](docs/MATH_SPEC.md#trade-04), [LIQ-04](docs/MATH_SPEC.md#liq-04) |
| **Media** | What can my readers verify? | Survival Study, Daily Research, PNG cards and X drafts | Cite activity by age for an observed launch cohort or share a dated market finding with its evidence and CoinGecko attribution. | [COHORT-01](docs/MATH_SPEC.md#cohort-01), [COHORT-02](docs/MATH_SPEC.md#cohort-02) |

**Discover → Investigate → Understand → Assess exposure → Share → Revisit.** On the next visit, use Track Record to see what became of an earlier state.

### Analytical Value Chain

**CoinGecko API → Mathematical features → Analytical rules → Validation → Visual evidence → User outcome**

For example, Token Pulse pairs two CoinGecko reserve readings for the same pool, computes the change and classifies Liquidity Flow. A switch of main pool makes that comparison Unknown. The reserve waterfall in Token Autopsy lets a reader inspect the movement behind the reading. [Liquidity Flow specification](docs/MATH_SPEC.md#liq-01)

Pool trades, holder observations, OHLCV and wallet balances support other readings. The mathematical specification links inputs and formulas to rules, code and screens. Frozen cases check whether those rules still produce the recorded results. Forward tests compare locked hypotheses with later observations. Maps, cards and generated explanations communicate the findings. [Generated text contract](docs/GENERATED_TEXT.md) · [Validation ledger](docs/VALIDATION.md)

| Research evidence | What you can verify |
| --- | --- |
| [MATH_SPEC](docs/MATH_SPEC.md) | 24 calculation IDs trace CoinGecko endpoints and fields through Token Pulse’s formulas and interpretation to the backend API and frontend screens or exports. |
| [MATH_SPEC validation](docs/MATH_SPEC_VALIDATION.md) | Business invariants and linked tests for each ID. For example, a main-pool switch yields Unknown Liquidity Flow. The matrix identifies which checks exercise the calculation, HTTP response and UI. |
| [Validation ledger](docs/VALIDATION.md) | Results from real snapshot audits, controls, frozen cases and preregistered forward tests, with sample sizes, horizons and coverage limits. |

<a id="setup"></a>

## 🚀 Run and check it in five minutes

**No install:** open the [live app](https://token-pulse-blue.vercel.app/pulse). It runs the same code on Vercel without a database: each hourly CoinGecko snapshot ships as JSON files with a new deployment. The [How to use](https://token-pulse-blue.vercel.app/guide) screen walks through the daily routine.

**Local run:** use **Ubuntu, Node.js 24 and pnpm 11.25.0**.

```sh
[ -f .env ] || cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev:portless` serves the same app at `http://token-pulse.localhost:1355`.

Set `COINGECKO_API` to an Analyst key in `.env` ([`.env.example`](.env.example)) for the full data path. Without a key, Token Pulse uses the rate-limited public GeckoTerminal API. Snapshots are stored as gzipped JSON in `data/store`. `pnpm store:pull` downloads the published history once the `snapshots` branch exists.

| Time | Do | Check |
| --- | --- | --- |
| 0–2 min | Open [Market Pulse](https://token-pulse-blue.vercel.app/pulse) | Vite serves the UI on 5173 and proxies `/api` to Hono on 8787. With an empty store the first snapshot takes a few minutes |
| 2–3 min | Read **Hot by liquidity** and the two counts, then **Inspect transition** on the featured move | Token Autopsy pins the move. Read the decision strip, then open **The move and the market around it** under **Evidence** for the rule’s metric Before, At move and Now |
| 3–4 min | Open [Wallet Check](https://token-pulse-blue.vercel.app/wallet) → **Try the public Pump.fun multisig** | The Risk board and each holding's state, Liquidity Flow and position against the pool |
| 4–5 min | **Share this finding** in Autopsy | The PNG card and X draft carry the same values and CoinGecko attribution |

Moves start with the second snapshot. The local server uses `SNAPSHOT_INTERVAL_MINUTES` from `.env` (15 minutes by default, 0 disables automatic collection). Restart `pnpm dev` after changing the interval. The API logs the effective schedule at startup. To collect one now, run `curl -fsS -X POST http://localhost:5173/api/snapshots/refresh`.

| Command | Purpose |
| --- | --- |
| `pnpm test` | Checks cutoff boundaries, agreement with the Methodology oracle, generated text, frozen case replay and consistency across Screener, Autopsy, PNG and X drafts |
| `pnpm typecheck` | TypeScript |
| `pnpm build && pnpm start` | Production UI and API on port 8787 |
| `pnpm validate:proof` | Run the full Vitest suite and export the [calculation map and test evidence](validation/evidence.json) |
| `pnpm forward:lock`, `pnpm forward:grade` | Lock states before their outcome, grade them after 24h and 48h ([Forward test](docs/VALIDATION_FORWARD.md#forward-test)) |
| `pnpm validate:snapshot`, `validate:moves`, `validate:controls`, `validate:links`, `validate:formats <mint>` | Audits of a stored snapshot, move confirmation, control markets, external links of every token and one token across formats ([Validation ledger](docs/VALIDATION.md)) |

**Hosting.** The [hourly GitHub Actions job](.github/workflows/snapshot.yml) takes a snapshot, publishes the store to the `snapshots` branch and calls a Vercel Deploy Hook. The Vercel install step pulls the store, and the function serves it read-only ([vercel.json](vercel.json)). A second slot at minute 47 recovers a missed run and skips when the newest snapshot is less than 50 minutes old. To set it up:

1. Publish the local store once: `pnpm store:push`.
2. In Vercel, set `COINGECKO_API` and create a Deploy Hook for `main`.
3. In GitHub, set the repository secrets `COINGECKO_API`, `VERCEL_DEPLOY_HOOK` and `TOKEN_PULSE_URL`.

<a id="demo"></a>

## 🎬 Three-minute demo

[Watch the product demo on YouTube](https://www.youtube.com/watch?v=BzXn4aBBIVw&t=8s) · [Download the recorded demo (MP4, 2:40, 34 MB)](docs/token-pulse-demo.mp4). The recording follows $AGENC from Market Pulse through Lifecycle Feed and Token Autopsy, checks exposure in Wallet Check, reviews the forward test in Proof & Trust, and closes with a Daily Research export.

On phones, choose **Open navigation** in the sticky header to find Liquidity leaders, 6h Liquidity Flow, Liquidity between pools, the Daily Research edition shortcut, screen links and Methodology. The desktop left rail carries the same liquidity sections on every screen. Swipe the snapshot metrics or use their arrow button. On screens with a section index, On this screen highlights the section you’re reading and links to the other sections. Find it below the snapshot metrics on phones and at the top of the left rail on desktop.

Follow the steps below in the live app using the newest snapshot. The featured token changes with the market. At 2026-12-15 09:45 UTC, $BASILISK moved from Alive to Zombie on 3 of 5 Zombie signals and held that state at the next snapshot. [Open Market Pulse](https://token-pulse-blue.vercel.app/pulse)

1. **0:00–0:40 · Where is liquidity moving?** Open [Market Pulse](https://token-pulse-blue.vercel.app/pulse) on CoinGecko Trending. **Hot by liquidity** lists pools where trading heats up on a reserve that holds, with **Share hot pools** above the tiles. On smaller screens, **Open navigation** reveals the same liquidity shortcuts in the left drawer. The rail's **Liquidity leaders** show the largest USD gain and loss over 6h. **Liquidity Flow** opens the map and **Liquidity between pools** opens the venue and launchpad breakdown. If a collection gap leaves the latest snapshot without comparable reserves, Market Pulse shows the most recent comparable liquidity map and ranks with their UTC timestamp. Links to the token evidence carry that snapshot. Read the two lead counts for state changes and persistence over the displayed interval. Open **Why trust Token Pulse?** in the left rail. In **Forward Test**, select the 24h F1 grade and the pool-age breakdown. At 24.5h, 6 of 13 Zombie and 181 of 273 Alive pools faded, and neither registered hypothesis was supported. The age split was exploratory. [Validation ledger](docs/VALIDATION_FORWARD.md#locks-and-grades)
2. **0:40–1:00 · What moved and where liquidity leaves.** Open [Lifecycle Feed](https://token-pulse-blue.vercel.app/feed). The lanes show **Where large entries hold**, **Active states that held longest** and **Active tokens losing liquidity**. The share icon on a move exports its reason and next-snapshot outcome. The lane share icons export the evidence specific to each lane.
3. **1:00–1:50 · Follow one token.** Select a move in Lifecycle Feed and open its pinned **Token Autopsy**. In **Token Autopsy**, point to the reserve waterfall and **Wallet map**, then open **The move and the market around it** under **Evidence** to show the rule’s metric Before, At move and Now. In **Top wallets by volume**, point to the trade window to show buys, sells and net USD in the displayed window, with holder matches where available and a Solscan transaction. Click **Share Token Card**, then **Add to Watchlist**.
4. **1:50–2:30 · Is my wallet exposed?** Open [Wallet Check](https://token-pulse-blue.vercel.app/wallet) and choose **Try the public Pump.fun multisig**, paste a Solana address or connect Phantom read-only. **Holdings risk** opens first with grade reasons, fired Zombie signals and observed large entries for covered trade windows. The **Risk board** splits the checked value by grade; **Liquidity risk to your holdings** shows positions in Outflow pools against the reserve then and now. Open **My Watchlist** to check the saved token for Zombie and Low Exit without a wallet. **Watchlist moves** opens the filtered Lifecycle Feed.
5. **2:30–3:00 · Publish the research.** Open [Daily Research](https://token-pulse-blue.vercel.app/research). Show the Zombie count among observed trending tokens at the edition time and **Launchpad survival by age** for the observed cohorts. The comparison groups by launchpad attribution and pool age. Use **Copy X thread** or **Copy research brief**; both carry CoinGecko attribution. On Market Pulse, **Save X draft** on the Daily Research card keeps the draft and its PNG under Saved drafts. [Evidence map](docs/MATH_SPEC.md#the-evidence-shown-in-the-demo)

The 16:9 share covers pair a long-tail research question with an observed finding and its chart, source, window and sample. Token covers show the token’s saved artwork with a lifecycle-colored ring. A public X draft links to the underlying evidence. Share a holding’s public pool-reserve change from Wallet Check, the publication’s trending Zombie share from Daily Research, or the selected age comparison from Survival Study. **Export PNG** downloads the image for attachment. [Shareable findings by screen and PNG examples](docs/SHARING.md)

### Screens

Four screens follow the research from market activity to a single token. The captures use stored CoinGecko data from December 15, 2026, 23:16 UTC. Token Autopsy opens the GETTR Token move recorded at 22:31 UTC. Select a preview to open its full-size PNG.

On phones, the snapshot ticker stays in view while you read Market Pulse or Lifecycle Feed. It shows saved tokens first when available, then recent liquidity and lifecycle evidence. Tap a token to inspect the stored reading in Token Autopsy.

#### Desktop · 1920 × 1080

| Market Pulse | Lifecycle Feed |
| --- | --- |
| [![Market Pulse with state-change counts, the featured GETTR Token move and Hot by liquidity](docs/screenshots/desktop-1920/market-pulse.png)](docs/screenshots/desktop-1920/market-pulse.png) | [![Lifecycle Feed with market context and lanes for large entries and lifecycle persistence](docs/screenshots/desktop-1920/lifecycle-feed.png)](docs/screenshots/desktop-1920/lifecycle-feed.png) |
| See where trading heats up and whether the latest moves held. | Review recorded moves alongside reserve and trading evidence. |

| Token Screener | Token Autopsy |
| --- | --- |
| [![Token Screener results with lifecycle states and pool metrics](docs/screenshots/desktop-1920/token-screener.png)](docs/screenshots/desktop-1920/token-screener.png) | [![GETTR Token Autopsy with the pinned Alive to Declining transition and pool evidence](docs/screenshots/desktop-1920/token-autopsy.png)](docs/screenshots/desktop-1920/token-autopsy.png) |
| Narrow the observed tokens by state and liquidity flow. | Trace the GETTR Token move to the rule and observation behind it. |

<details>
<summary>Phone screenshots · 390 × 844</summary>

| Market Pulse | Lifecycle Feed |
| --- | --- |
| [![Hot by liquidity on a phone, showing ranked Solana pools and their reserve readings](docs/screenshots/mobile-390/market-pulse.png)](docs/screenshots/mobile-390/market-pulse.png) | [![Lifecycle Feed on a phone, showing the lane for large entries](docs/screenshots/mobile-390/lifecycle-feed.png)](docs/screenshots/mobile-390/lifecycle-feed.png) |

| Token Screener | Token Autopsy |
| --- | --- |
| [![Token Screener on a phone, showing a token card with its state and fired signals](docs/screenshots/mobile-390/token-screener.png)](docs/screenshots/mobile-390/token-screener.png) | [![GETTR Token Autopsy on a phone with its lifecycle state, fired signals and Token Card action](docs/screenshots/mobile-390/token-autopsy.png)](docs/screenshots/mobile-390/token-autopsy.png) |

</details>

Continue the demo in [Wallet Check](https://token-pulse-blue.vercel.app/wallet) and [Daily Research](https://token-pulse-blue.vercel.app/research). Open [Survival Study](https://token-pulse-blue.vercel.app/survival) for launchpad cohorts or [Proof &amp; Trust](#proof--trust) for validation results.

## Proof & Trust

In the left rail, **How to use Token Pulse** follows a frozen CoinGecko pool observation from trending activity through the rule audit to position exposure. **Why trust Token Pulse?** opens the companion calculation map and forward evidence. The registered F1 grades re-read 727 of 727 pools at each horizon. Neither F1 hypothesis was supported at either horizon. See the [validation ledger](docs/VALIDATION_FORWARD.md#locks-and-grades) for the counts, pool-age split and next lock windows.

Run `pnpm validate:proof` to rerun the test suite and regenerate the [JSON evidence](validation/evidence.json). The proof screen offers the original lock JSON, SHA-256, timestamp receipt, ledger CSV and outcomes CSV. [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide)

## How CoinGecko API is used

The [calculation map](docs/MATH_SPEC.md) traces these inputs to the published findings and the [validation matrix](docs/MATH_SPEC_VALIDATION.md) lists the checks. The [server client](server/coingecko.ts) uses the official TypeScript SDK with an Analyst key, or public GeckoTerminal endpoints without one. The browser calls only Hono. Upstream responses sit in a **server-side in-memory LRU** (2,000 entries, keyed by API mode, path and normalized query). Identical concurrent reads share one promise. The Analyst client overlaps up to four calls with starts paced at 150 ms or more apart. Public calls run one at a time, at least 2.6 seconds apart. **Persistent snapshots** (observations, moves and reports) live in the JSON snapshot store. Paths use `{solana}` for `/onchain/networks/solana`.

The shared client accepts market data only for Solana. Pool Megafilter and wallet balances require `networks=solana`. The Analyst quota command uses `/key` for account usage.

| Endpoint | Data · TTL | Product use and user value | Organizer goal |
| --- | --- | --- | --- |
| `{solana}/trending_pools`, `{solana}/new_pools` | Ranks, creation times, reserves, trades · 5 min | The tokens each snapshot classifies | Daily market insight |
| `/onchain/pools/megafilter` | Pools sampled by age · 5 min, Analyst | Older launch cohorts for Survival Study | Launchpad survival research |
| `{solana}/pools/multi/{pools}` | Batch reserves and activity · 5 min | Re-reads known pools so moves are tracked beyond the trending list; the stored `reserve_in_usd` of each reading feeds Liquidity Flow | Repeatable insight |
| `{solana}/tokens/{mint}/pools` | A token's pools · 10 min | Main pool and Pool Migration in Autopsy | Verifiable coverage |
| `{solana}/pools/{pool}/trades/range`, `{solana}/pools/{pool}/trades` | Sides, USD values, wallets, transaction hashes over the trade window · 5 min | Trading Structure, Top wallets by volume and Solscan links | Evidence behind a finding |
| `{solana}/pools/{pool}/ohlcv/hour` | 4h and hourly candles · 10 min | Price and volume context, volume around a move | Readable data stories |
| `{solana}/pools/{pool}/liquidity_events` | Liquidity adds and removals · 30 min, Analyst | Evidence log beside the LP added or LP removed read | Traceable onchain evidence |
| `{solana}/tokens/{mint}/info` | Categories, metadata, holders, `coingecko_coin_id` · 6 h | Sectors for cohorts, holder context, the CoinGecko coin link in Token Autopsy | Segmented research |
| `{solana}/tokens/{mint}/holders_chart` | Holder count series, 7 days · 60 min, Analyst | Holder growth for the Golden setup; holders over time in Token Autopsy | Verifiable confirmation |
| `{solana}/tokens/{mint}/top_holders` | Up to ten holders · 60 min, Analyst | Holder position for Exit Capacity and current top-ten matches for ranked wallets | Actionable interpretation |
| `{solana}/tokens/{mint}/top_traders` | CoinGecko leaderboard endpoint outside the available key entitlement | Top wallets by volume is computed over the covered `trades/range` window | Traceable participation coverage |
| `/onchain/wallets/{address}/balances` | Holdings, USD value, pool reserve · 10 min, Analyst, cached without the address | Wallet Check | Wallet-level insight |

**Liquidity Flow from stored reserves.** No extra call: each snapshot stores the main pool's `reserve_in_usd`, price and volume from the endpoints above. Liquidity Flow reads the reserve now against the same pool's stored reading `liquidityFlow.hours` (6h) earlier, within `liquidityFlow.toleranceHours`. A change of at least +10% reads **Inflow**, at most −10% **Outflow**, anything between **Steady**, and no earlier reading **Unknown**. On constant-product pools the change is split into price and depth, and depth beyond ±5% reads **LP added** or **LP removed**. `GET /api/liquidity` serves the Liquidity map: counts by level, the largest Inflow and Outflow tokens with their wallets traded in 24h, reserve by DEX and by state, and the track record of flows 12h earlier. The map appears on Market Pulse and Daily Research; Lifecycle Feed links to it. **Hot by liquidity** (`hot` in the same response) counts five heat signals on backed pools, and **Liquidity leaders** (`leaders`) rank the largest USD gain and loss. Wallet Check reads the same flows as risk to the wallet's own holdings (the position against the pool reserve then and now), and Survival Study reads them between pools (`GET /api/liquidity/pools`: reserve by venue and launchpad, tokens whose main pool changed). Token Screener rows, Token Autopsy, the snapshot memory bar and the footer ticker carry the same read. Wallet Check reads a live-read holding against its stored reading 6h earlier when one exists. The forward lock of 2026-12-14 19:49 UTC (rules F2) records each token's flow so Outflow and Inflow can be graded against Steady. Rules F3 add LP removed, Exit Low, Golden, the Wallet Check risk reading and pool age as pre-registered tests for the next lock. [Liquidity Flow](docs/POOL_ANALYTICS.md#liquidity-flow)

**External links.** The header links to CoinGecko API, the Solana ecosystem, Solscan and Solana pools on GeckoTerminal. Every token row, preview and Token Autopsy links to the main pool's chart on GeckoTerminal (`geckoterminal.com/solana/pools/{pool}`), to the mint on Solscan and, when `coingecko_coin_id` is set, to its CoinGecko coin page. A link is made only from a valid Solana address or signature; a token without a known pool gets a dimmed GeckoTerminal button that asks to check the link by hand, instead of a token page that can 404. `pnpm validate:links` found 1,348 of 1,348 main pools of the 2026-12-14 20:51 UTC snapshot on CoinGecko's pool index, each trading its own mint. [links.ts](shared/links.ts) · [external.tsx](web/src/components/external.tsx)

**Platform and token links.** The header groups the app’s integrations around CoinGecko API. Source buttons use official icons. On desktop, the header, Hot by liquidity cards and token detail panels also show service names. Repeated rows use compact icon links. The mobile header shows Powered by CoinGecko API alongside the integration icons. Token Screener shows **Pool liquidity** in the table and on each tile, with the size of an example $1,000 sale as a share of the main pool’s value. On narrow screens, tap a Token Screener tile to open its evidence in a scrollable dialog. **Token links** in the preview open the selected pool on GeckoTerminal and the selected mint on Solscan.

**Application and HTTP caching.** Shared snapshot JSON is fresh for 20 minutes on Vercel and two minutes in the browser, with a weak ETag. Public Token Autopsy evidence uses a two-minute edge TTL. Live snapshot queries poll every five minutes. Market Pulse requests a qualifying previous-visit window once per snapshot per tab while the query remains cached. The shell uses the smaller `/api/tokens?view=compact` projection. Personal windows and Wallet Check use `no-store`. CoinGecko attribution and the snapshot time appear on screens, cards and exports. [HTTP rules](docs/ARCHITECTURE.md#application-api)

**Snapshot store.** Gzipped JSON files and one manifest, no database. A 6h or 24h comparison reads two snapshot files. Every snapshot is kept for 72 hours, then one per 6h up to 14 days, then one per day up to 35 days; state and reserve of every reading stay for the full 35 days. `pnpm storage:audit` checks the files and prints the 6h, 24h and 7-day pairs. [Storage](docs/ARCHITECTURE.md#storage) · [Sizes and limits](docs/CAPACITY.md)

## How Solana is used

- **Network and assets.** Every observation is a Solana pool. Mint addresses identify tokens. Pool and DEX identifiers link them to launchpads (Pump.fun, LetsBonk and others) and DEX venues such as Raydium, PumpSwap, Meteora and Orca. Pool depth, migration and the Liquidity map compare reserves and activity across those venues.
- **Wallets and transactions.** Trade sender addresses and transaction signatures from CoinGecko drive Trading Structure and Top wallets by volume (each wallet's buys, sells and net in the window, matched to the ten largest holders), with Solscan links for each. Every token also links to its mint on Solscan and its main pool on GeckoTerminal.
- **Wallet connection.** Wallet Check discovers Phantom, Solflare and Backpack through the Wallet Standard and calls only `standard:connect` to read the public address. No signature, no transaction, nothing stored. A pasted address or explorer link works the same way. The watchlist saved in the browser is checked beside the holdings, with no address at all. [wallet.ts](web/src/lib/wallet.ts) · [server/wallet.ts](server/wallet.ts)
- **Token metadata.** Without a CoinGecko image, `/api/tokens/{mint}/icon` reads Token-2022 or Metaplex metadata over Solana RPC (`SOLANA_RPC_URL`). [icons.ts](server/icons.ts)
- **Libraries.** CoinGecko SDK for data, `@solana/kit` `isAddress` and Zod for input validation.
- **Privacy.** The API key stays on the server. A wallet address is never returned, logged, stored or put in a URL; `pnpm test` checks this. [Security and privacy](docs/ARCHITECTURE.md#security-and-privacy)

<a id="findings-limits"></a>

## 🔎 Limits of the findings

- **Anomaly Score** counts up to five heuristic Zombie signals. It describes observed trading; manipulation is unproven.
- **Hot by liquidity and Liquidity Flow** move no state and are not forecasts. In one day of history, tokens with an Inflow faded about as often as tokens with an Outflow ([track record](docs/VALIDATION_OBSERVATIONS.md#liquidity-flow-track-record)), so an Inflow is a reading to check, not a reason to enter. Heat parameters are uncalibrated.
- **Who traded** is counted, not identified: Participant Breakdown and the Accumulation preset count wallet sides, and Top wallets by volume ranks wallets by window volume. No role (whale, bot, market maker) is named, and no profit is read because CoinGecko `top_traders` is not available to the key.
- **Exit Capacity** is an estimate by reserve of the main pool only, not an execution simulation. Tokens traded on many venues read less liquid than they are. **Unknown** when inputs are missing.
- **Cohorts** cover only observed launches; a survival point needs at least three tokens. Ages without enough tokens stay pending.
- **Validation status.** Neither registered F1 hypothesis was supported at 24.5h or 48.2h. The available 2.2h persistence check found that 474 of 497 states held. The ledger has 0 hand labels, and the seven-day persistence study is pending. [Methodology](docs/METHODOLOGY.md) · [Validation ledger](docs/VALIDATION.md)

<a id="docs"></a>

## 🧱 Architecture and documentation

**Data flow.** CoinGecko → snapshot collector and lifecycle rules → JSON snapshot store → Hono API → React screens and server-rendered PNG cards.

- [Product focus](docs/PRODUCT_FOCUS.md) · the question, the user, one visit in four questions
- [Reading guide](docs/READING_GUIDE.md) · the key figures, where they appear and why two can differ
- [Track brief](docs/BRIEF.md) · organizer goals, judging criteria, submission requirements
- [Product concept](docs/CONCEPT.md) · audience, hypotheses and the seven-screen MVP scope
- [Math spec](docs/MATH_SPEC.md) · CoinGecko inputs, Token Pulse calculations, decision rules and where the evidence appears
- [Math spec validation](docs/MATH_SPEC_VALIDATION.md) · Business invariants and coverage from CoinGecko fields to the API, UI and exports
- [Methodology](docs/METHODOLOGY.md) · lifecycle model, Zombie Detector, Wallet Check grades and parameters
- [Pool and trade analytics](docs/POOL_ANALYTICS.md) · liquidity, exit, pool migration and wallet behavior
- [Market and cohort analytics](docs/MARKET_ANALYTICS.md) · scope, denominators, segmentation and comparisons over time
- [Validation ledger](docs/VALIDATION.md) · frozen cases, controls, forward test, scoreboard
- [Architecture](docs/ARCHITECTURE.md) · runtime, screens and components, storage, cache
- [Generated analytical text](docs/GENERATED_TEXT.md) · template codes, API fields and wording checks
- [Daily Research](docs/DAILY_RESEARCH.md) · [Lifecycle Feed](docs/LIFECYCLE_FEED.md) · [Token Autopsy](docs/AUTOPSY_ANSWER.md) · [Repository instructions](AGENTS.md)
- [Changelog](CHANGELOG.md) · what changed, by date

**Built during the track.** Repository history starts on December 8, 2026. The [changelog](CHANGELOG.md) lists the changes by date. All of it was built for this track: Solana snapshot collection, lifecycle classification, seven research screens, the validation suite and the forward test, and evidence-backed exports for X.
