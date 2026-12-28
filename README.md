<div align="center">
  <img src="web/public/assets/token-pulse-avatar.png" width="92" height="92" alt="Token Pulse · Solana Long Tail">
  <h1>Token Pulse</h1>
  <p><strong>Onchain lifecycle research for Solana tokens</strong></p>
  <p>Independent research project · <a href="https://www.coingecko.com/en/api">Powered by CoinGecko API</a></p>
  <a href="https://www.youtube.com/watch?v=BzXn4aBBIVw&amp;t=8s"><img src="docs/screenshots/token-pulse-demo-banner.jpg" width="100%" alt="Watch the Token Pulse demo: Solana long-tail research, lifecycle states and pool liquidity. Powered by CoinGecko API."></a>
  <p><strong><a href="https://www.youtube.com/watch?v=BzXn4aBBIVw&amp;t=8s">▶ Watch the product demo on YouTube</a></strong> · <a href="https://token-pulse-blue.vercel.app/pulse">Open Market Pulse</a></p>
  <p>Which changes in Solana pool activity persist beyond a single snapshot?</p>
</div>

## What held up in testing

**1,457 of 2,131 state changes (68.4%)** persisted at the next observation in the December 12–13 sample. This measures short-term persistence. A separate forward test on 727 locked states supported neither hypothesis at 24 or 48 hours.

[Inspect the validation files](validation/) · [Explore the latest published snapshot](https://token-pulse-blue.vercel.app/pulse)

CoinGecko pool snapshots feed a set of lifecycle rules. The dashboard shows transitions, liquidity changes and wallet exposure. Check the snapshot timestamp before comparing tokens.

<div align="center">
  <p>
    <a href="#judges"><img alt="Long Tail hackathon" src="https://img.shields.io/badge/Hackathon-Long%20Tail-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-coingecko-api-is-used"><img alt="CoinGecko Onchain API" src="https://img.shields.io/badge/Data-CoinGecko%20Onchain%20API-27e38a?style=flat-square&amp;labelColor=08150f"></a>
    <a href="#how-solana-is-used"><img alt="Solana network" src="https://img.shields.io/badge/Network-Solana-9945ff?style=flat-square&amp;labelColor=08150f"></a>
  </p>
  <p><a href="#setup">5-minute quickstart</a> · <a href="#judges">For judges</a> · <a href="#demo">Demo walkthrough</a> · <a href="#screens">Screens</a> · <a href="#accuracy">Accuracy</a> · <a href="#docs">Documentation</a></p>
</div>

## 🎯 The problem and the product

Most launches stop trading within days. CoinGecko found that **68.67%** of **18.67 million** Pump.fun tokens last traded on the bonding curve on their creation day ([CoinGecko Research](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)). A screen of the current moment shows volume. It does not show where the liquidity went, who kept their entries, or whether your own position now sits in a draining pool.

Token Pulse follows each observed token **over time**. Every snapshot gives it one of seven states, **Golden, Alive, Declining, Zombie, Dormant, Reviving** or **Unknown**, with the rule that matched and the reserve of its main pool. One visit answers four questions:

1. **Where is trading heating up, and where is liquidity leaving?** Hot by liquidity and Liquidity Flow compare each pool's reserve with about six hours earlier.
2. **Which tokens changed state, by which rule, on whose trading?** Each move keeps its metrics before and at the change, and the wallets that traded.
3. **Is my wallet exposed?** Wallet Check grades each holding Risk, Watch or Ok, and compares the position with the pool reserve.
4. **Did yesterday’s signals hold?** Earlier states are read again, and a forward test locks states before their outcome.

It is for token hunters and onchain analysts, and for researchers and writers who publish: findings export as a PNG card, an X draft or a Markdown brief with the time and source. The rules are in the [product concept](docs/CONCEPT.md).

<a id="judges"></a>

## 🏁 For judges

| Criterion | What to look at | How to verify |
| --- | --- | --- |
| Usefulness | Market moves and the user's own holdings in one visit | **Market Pulse** → **Inspect transition**, then **Wallet Check** → **Try the public Pump.fun multisig** |
| CoinGecko data at work | Stored reserves give Liquidity Flow, trades show who traded, balances drive Wallet Check | **Lifecycle Feed** lanes, **Token Autopsy** → **Top wallets by volume**. [Endpoints](#how-coingecko-api-is-used) |
| Execution | A recorded move opens on its own snapshot and exports a matching PNG and X draft | **Lifecycle Feed** → share a move. [Quickstart](#setup) |
| Solana integration | Read-only wallet connection, mints, pools and transactions behind each reading | **Wallet Check** → connect Phantom or paste an address. [Details](#how-solana-is-used) |
| Design & demo | One path from a finding to its evidence, the wallet and a share | [Three-minute demo](#demo) |

<a id="accuracy"></a>

### Accuracy at a glance

| Check | Result |
| --- | --- |
| Forward test, 727 states locked on 2026-12-13 14:21 UTC | Neither registered hypothesis was supported at 24h or 48h. The second lock missed its grade windows |
| Move confirmation, 2026-12-12 to 12-13 | 1,457 of 2,131 moves held at the next snapshot. The weakest rule was fixed after this check |
| Controls, 8 deep markets, 2026-12-13 16:04 UTC | 8 of 8 read Alive with Exit High |
| Hand labels | 0, so the accuracy of the states is not measured |

**Proof & Trust** in the app shows the locks, the grades and the calculation map. The full record is in [validation](validation/README.md).

<a id="setup"></a>

## 🚀 Run and check it in five minutes

Use **Ubuntu, Node.js 24 and pnpm 11.25.0**.

```sh
[ -f .env ] || cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:5173`. Set `COINGECKO_API` in `.env` ([`.env.example`](.env.example)) to an Analyst key for the full data. With a free Demo key in `COINGECKO_DEMO_API`, or without a key, the app uses the public endpoints, which have no Golden state and no Wallet Check balances.

With an empty store the first snapshot takes a few minutes, and moves start with the second one. Liquidity Flow needs a reading about six hours older. The server collects every 300 minutes (`SNAPSHOT_INTERVAL_MINUTES`, 0 turns it off). To collect now:

```sh
curl -fsS -X POST http://localhost:5173/api/snapshots/refresh
```

| Command | Purpose |
| --- | --- |
| `pnpm test`, `pnpm typecheck` | Rules, texts, frozen cases, exports and documentation checks |
| `pnpm build && pnpm start` | Production build on port 8787 |
| `pnpm dev:portless` | The same app at `http://token-pulse.localhost:1355`. Needs portless installed once per machine: `npm install -g portless@0.19.0` |
| `pnpm validate:proof` | Runs the tests and exports the [calculation map with results](validation/evidence.json) |
| `pnpm storage:audit` | Checks the snapshot store and prints its size |

**Hosted app.** [token-pulse-blue.vercel.app](https://token-pulse-blue.vercel.app/pulse) runs the same code on Vercel. It serves the newest published snapshot, and the time of that snapshot is on every screen. To set up hosting:

1. Create the release and publish the local store once: `gh release create store --latest=false`, then `pnpm store:push`.
2. In Vercel, set `COINGECKO_API` and create a Deploy Hook for `main`.
3. In GitHub, set the secrets `COINGECKO_API` (Analyst) or `COINGECKO_DEMO_API` (free), `VERCEL_DEPLOY_HOOK` and `TOKEN_PULSE_URL`.

The [scheduled job](.github/workflows/snapshot.yml) then collects a snapshot about every five hours and deploys it. [How it works](docs/ARCHITECTURE.md#hosted-store) · [Monthly budget](docs/ARCHITECTURE.md#budget)

<a id="demo"></a>

## 🎬 Three-minute demo

[Watch on YouTube](https://www.youtube.com/watch?v=BzXn4aBBIVw&t=8s) or [download the MP4](docs/token-pulse-demo.mp4) (2:40, 34 MB). The steps work on any snapshot, and the featured token changes with the market.

1. **0:00–0:40 · Market Pulse.** The opening example shows why a pool's reserve matters. Read **Hot by liquidity** and the counts of moves.
2. **0:40–1:00 · Lifecycle Feed.** The lanes show large entries that hold, states that lasted, and active tokens losing liquidity.
3. **1:00–1:50 · Token Autopsy.** Open a move. Check the rule's metric before, at the move and now, then **Top wallets by volume**. Export the Token Card and add the token to the watchlist.
4. **1:50–2:30 · Wallet Check.** Try the public Pump.fun multisig, paste an address or connect a wallet read-only. **My Watchlist** needs no wallet.
5. **2:30–3:00 · Daily Research.** Show the Zombie share of trending tokens and copy the X thread or the research brief.

### Screens

Stored CoinGecko data of December 15, 2026, 23:16 UTC. Select an image for full size.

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

## How CoinGecko API is used

The [server client](server/coingecko.ts) uses the official TypeScript SDK with an Analyst key or a free Demo key, or public GeckoTerminal endpoints without one. The browser never calls CoinGecko. Responses are cached in memory for the time shown. Snapshots are kept separately in the [JSON store](docs/ARCHITECTURE.md#storage).

| Endpoint, under `/onchain/networks/solana` unless noted | Cache | What the user gets |
| --- | --- | --- |
| `trending_pools`, `new_pools` | 5 min | The tokens each snapshot classifies |
| `/onchain/pools/megafilter` | 5 min | Older launches for Survival Study |
| `pools/multi/{pools}` | 5 min | Known tokens read again, so a state has a history and Liquidity Flow has an earlier reserve |
| `tokens/{mint}/pools` | 10 min | Main pool, Pool Migration and depth |
| `pools/{pool}/trades/range`, `pools/{pool}/trades` | 5 min | Who traded, with Solscan links |
| `pools/{pool}/ohlcv/hour` | 10 min | Price and volume around a move |
| `pools/{pool}/liquidity_events` | 30 min | Liquidity added and removed |
| `tokens/{mint}/info` | 6 h | Category, holders, CoinGecko coin link |
| `tokens/{mint}/holders_chart`, `tokens/{mint}/top_holders` | 60 min | Holder growth, Exit Capacity |
| `/onchain/wallets/{address}/balances` | 10 min, without the address | Wallet Check |

Every screen, card and export credits CoinGecko and shows the snapshot time.

## How Solana is used

- **Network and assets.** Every observation is a Solana pool. Mint addresses identify tokens. Pool and DEX identifiers link them to launchpads (Pump.fun, LetsBonk and others) and DEX venues such as Raydium, PumpSwap, Meteora and Orca. Pool depth, migration and the Liquidity map compare reserves and activity across those venues.
- **Wallets and transactions.** Trade sender addresses and transaction signatures from CoinGecko drive Trading Structure and Top wallets by volume (each wallet's buys, sells and net in the window, matched to the ten largest holders), with Solscan links for each. Every token also links to its mint on Solscan and its main pool on GeckoTerminal.
- **Wallet connection.** Wallet Check discovers Phantom, Solflare and Backpack through the Wallet Standard and calls only `standard:connect` to read the public address. No signature, no transaction, nothing stored. A pasted address or explorer link works the same way. The watchlist saved in the browser is checked beside the holdings, with no address at all. [wallet.ts](web/src/lib/wallet.ts) · [server/wallet.ts](server/wallet.ts)
- **Token metadata.** Without a CoinGecko image, `/api/tokens/{mint}/icon` reads Token-2022 or Metaplex metadata over Solana RPC (`SOLANA_RPC_URL`). [icons.ts](server/icons.ts)
- **Libraries.** CoinGecko SDK for data, `@solana/kit` `isAddress` and Zod for input validation.
- **Privacy.** The API key stays on the server. A wallet address is never returned, logged, stored or put in a URL; `pnpm test` checks this. [Security and privacy](docs/ARCHITECTURE.md#security-and-privacy)

<a id="findings-limits"></a>

## 🔎 Limits

- **Anomaly Score** counts heuristic signals. Manipulation is unproven.
- **Hot by liquidity and Liquidity Flow** are not forecasts and not reasons to enter.
- **Exit Capacity** is an estimate by the reserve of one pool, not a simulated sale.
- **Wallets** are counted by what they did. No role or intent is named.
- **Cutoffs** are judgment values without calibration, and cohorts cover observed launches only.

More in the [concept](docs/CONCEPT.md#limits).

<a id="docs"></a>

## 🧱 Documentation

- [Product concept](docs/CONCEPT.md) · question, users, rules, cutoffs and limits
- [Architecture](docs/ARCHITECTURE.md) · data flow, API, storage, hosting and security
- [Validation record](validation/README.md) · measured results, forward test and labeling
- [Changelog](CHANGELOG.md) · [Repository instructions](AGENTS.md)

**Built during the track.** Repository history starts on December 8, 2026. Everything here was built for this track.
