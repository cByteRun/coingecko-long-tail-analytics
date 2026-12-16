# Product focus

Figures below come from the 2026-12-15 02:52 UTC CoinGecko snapshot (methodology `v0.14`) unless a line says otherwise.

## The question

**Where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday’s signals hold?**

Token Pulse is read-only onchain research for the Long Tail track's **Analytics, Data & Media** side. Its unit is a token over time: the lifecycle state at each snapshot, the move between two states with the rule that recorded it, the pool reserve around it and the wallets that traded it. Liquidity, wallets and exits are read the same way: now against about six hours earlier, or before and at a move, never as a verdict on one moment.

## How the focus evolved

The lifecycle pivot (`c5d4ad7`) set the product apart from its earlier market dashboard. Deterministic text (`536a230`) gave each state a reason that could travel with the observation. Stored outcomes and forward locks (`1cf5349`, `46f2497`) made that reason testable against later snapshots. Trade windows, Golden confirmation and Wallet map (`2f9efcb`, `3fc65ee`, `ae6debc`) added address-level evidence. Same-pool liquidity, depth by venue and holdings risk (`fd53dce`, `708e5a6`, `da8c35d`) connected the market finding to the pool and the user's position. The [demo](../README.md#demo) presents that chain through charts and evidence tables, with text for rule reasons, coverage and publication.

## Who it is for

| User | Visit | Decision the product supports |
| --- | --- | --- |
| **Token hunter, onchain analyst** (primary) | Several times a day, between snapshots | Which tokens to open now, which to drop, whether a held or watched position needs attention |
| **Researcher, onchain writer** (secondary) | Daily | What to publish, with its sample, snapshot time and CoinGecko attribution |

## One visit, four questions

A hunter opens the app, scans the market, opens a token, checks the wallet, and leaves with a decision or a draft. Each question has one screen that leads with it.

| # | Question | Where it is answered | What the user reads |
| --- | --- | --- | --- |
| 1 | **Where is trading heating up, and where is liquidity leaving?** | Market Pulse: **Hot by liquidity**, the rail's **Liquidity leaders**, the **Liquidity map**. Lifecycle Feed lanes | Pools where price, pace, buyers, wallets and inflow fire together on a reserve that holds (4 of 67 backed pools). The largest USD gain and loss over 6h. Over 6h, Inflow 6 and Outflow 9 of 86 classified tokens. **Active tokens losing liquidity** |
| 2 | **Which tokens changed state, by which rule, on whose trading?** | Market Pulse lead and Lifecycle Feed. Token Autopsy for one token | 65 of 95 trending tokens moved in 24h; each move with its rule's metric before and at it. Into Golden or Alive, into Zombie or Declining. **Where large entries hold**, the ranked wallets of the trade window, their net buys and sells, and matches to the current top ten holders |
| 3 | **Is my wallet exposed?** | Wallet Check and My Watchlist | Each holding graded Risk, Watch or Ok with its reasons: state, recent move, Outflow or LP removed, Exit Capacity of the position against the pool reserve now and 6h earlier. Gaining against slowing. My Watchlist separately flags saved Solana tokens using snapshot evidence and a reference position |
| 4 | **Did yesterday’s signals hold?** | Market Pulse **Did the signals hold over time?**, State Transition Matrix, Forward Test, Liquidity Flow track record | 134 of 185 moves held at the next snapshot; 37 of 61 states held a day later; locked forward grades published whatever they show |

Daily Research turns the same readings into a dated edition, an X thread and a Markdown research brief.

An analyst can also send one finding for review, and a writer can cite its chart with the sample, window and CoinGecko credit. [Sharing research](SHARING.md) maps the questions to the available posts, their visuals and the evidence a recipient can open.

## Why this is useful

- **Earlier than a price chart.** Hot by liquidity and Liquidity Flow mark a pool whose trading and reserve both rise, or whose reserve drains while price still looks fine, at the snapshot it happens (every 15 minutes locally, hourly on Vercel). A move into Golden needs a setup and its confirmation at the next snapshot, so the earliest call is still a checked one.
- **Liquid and active, not only loud.** Hot is read only on a backed pool: Liquidity Flow read, no Outflow, no LP removed, reserve at least `heat.minReserve`. A Zombie token can still be hot, and the text says so.
- **Position first.** Wallet Check reads the user's own holdings against their pools, so a position that has outgrown a draining reserve shows up before the user goes looking for it.
- **Calls with a record.** Every move is read again at the next snapshot, and a forward test locked before its outcome grades what the states say about the next day.

## Who makes the volume: what the product shows and what it does not

A trader wants to know whether volume comes from wallets that buy and hold or from a few wallets trading back and forth. Token Pulse shows the readings behind that question and never names the role:

| Shows (counted, with Solscan links) | Does not claim |
| --- | --- |
| Large entries: wallets that each bought at least `golden.entryShare` of the reserve and kept at least `golden.holdConviction` of it (Golden read, **Where large entries hold**) | That a wallet is a whale, an insider or a fund |
| The busiest wallets of the trade window with buys, sells, net USD and matches to the current top ten holders where available (Top wallets by volume) | Profit or loss: CoinGecko `top_traders` is not available to the key |
| Wallets that bought and sold, repeating trade sizes, trades per wallet, volume against the reserve (Zombie Detector, Trading Structure) | That a wallet is a bot, an arbitrageur or a wash trader. Anomaly Score is a count of heuristic signals; manipulation is unproven |

## How the readings fit the judging criteria

| Criterion | Answered by |
| --- | --- |
| Usefulness | Questions 1–3 in one visit: where liquidity moves, which token to open, whether the wallet is exposed |
| CoinGecko data at work | Stored `reserve_in_usd` per snapshot (Liquidity Flow), `trades/range` sides and wallets, `holders_chart`, `top_holders`, `liquidity_events`, `wallets/{address}/balances` |
| Execution | One finding reads the same on the screen, the PNG card and the X draft; `pnpm test` replays frozen real cases |
| Solana integration | Read-only Wallet Standard connection (Phantom, Solflare, Backpack) or a pasted address; mints, pools and Solscan transactions behind every reading |
| Design & demo | The [three-minute demo](../README.md#demo) follows the four questions in order |

## What it is not

Not a trading terminal, not a signal service and not a point-in-time scanner. No trading, signing, alerts, forecasts or probabilities. Hot by liquidity and Liquidity Flow move no state; in one day of history tokens with an Inflow faded about as often as those with an Outflow ([Liquidity Flow track record](VALIDATION_OBSERVATIONS.md#liquidity-flow-track-record)), so an Inflow is a reading to check, not a reason to enter. Exit Capacity is an estimate by reserve, not an execution simulation.

[Concept and MVP scope](CONCEPT.md#workflows-and-mvp-scope) · [Methodology](METHODOLOGY.md) · [Validation ledger](VALIDATION.md) · [Reading guide](READING_GUIDE.md)
