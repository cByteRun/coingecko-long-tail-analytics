# Token Pulse repository instructions

**Token Pulse — onchain lifecycle research for Solana tokens**, built on CoinGecko data for the CoinGecko × Superteam Long Tail track. Its main question: **where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday’s signals hold?**

| Document | Owns |
| --- | --- |
| [docs/CONCEPT.md](docs/CONCEPT.md) | The question, users, screens, rules, cutoffs, limits and methodology version history |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Data flow, code map, CoinGecko endpoints, API, storage, hosting and security |
| [validation/README.md](validation/README.md) | Measured results, forward test rules, frozen cases and labeling |
| [validation/calculations.json](validation/calculations.json) | Each result from its CoinGecko field to formula, code, screen and tests |
| [README.md](README.md) | Product case, quickstart, demo, judging map, CoinGecko and Solana use |
| [CHANGELOG.md](CHANGELOG.md) | What changed for the reader, by date |

Put new documentation in one of these files. Add another file only when the owner asks.

## Scope

- The unit of analysis is a token over time: its state, its moves and its pool reserve. Do not turn the product into a point-in-time scanner, a signal service or a trading tool.
- The product is read-only and covers Solana only. Trading, signing and other networks are out of scope.
- Liquidity Flow, Hot by liquidity, Exit Capacity and wallet sides are evidence for a state, its move and a position. They move no state, except through the Golden checks. Never present an Inflow or a hot pool as a reason to enter.
- Do not infer wallet roles (whale, bot, insider), intent or manipulation. The Anomaly Score counts heuristic signals.
- Use Unknown when an input is missing. Never read a missing value as zero.
- Do not state a probability or a forecast. Show counts as `k of n` with their time and sample.
- Keep the Zombie share tied to observed trending tokens. Keep launchpad and DEX as separate dimensions. Quote the CoinGecko Pump.fun study with its own sample and cutoff.
- Real CoinGecko data powers screens and exports. Label a synthetic example as illustrative where it appears.
- Show the snapshot time and CoinGecko attribution on screens, cards and exports.

## Development

Use Node.js 24 and pnpm 11.25.0 on Ubuntu. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Run `pnpm test`, `pnpm typecheck` and `pnpm build` before a commit.

- Route every CoinGecko call through [server/coingecko.ts](server/coingecko.ts).
- Keep credentials in `.env` or deployment secrets. Keep `data/` out of Git.
- Wallet Check requests no signature. Never log, store or return a wallet address, or put it in a URL. Never share a holding, a position value or a private grade.
- Keep cutoffs in [shared/methodology.ts](shared/methodology.ts) and analytical wording in [server/copy/templates.ts](server/copy/templates.ts). React renders server findings and owns interface copy only.
- A share action sits beside its evidence. The PNG, the X draft and the linked page read the same snapshot and move. Check the real PNG and draft in the UI before you ship a new one.

### Snapshot store safety

`data/store` holds the snapshot history as gzipped JSON files named by `manifest.json` ([Storage](docs/ARCHITECTURE.md#storage)). There is no database.

- **Write through `writeStore`** in `server/storage/store.ts`. Never edit a store file by hand, and do not delete `data/store.lock` while its process is alive. Reading beside a running server is safe.
- **Back up before risky work.** Before a format change, an import or a repair, copy `data/store` and keep the copy until `pnpm storage:audit` passes. Try collection changes on a copy with `STORE_DIR=<copy>`.
- **A format change** needs a new `storeFormat` and a converter in the same change.
- **Publishing.** `pnpm store:push` replaces the public `snapshots` branch, which the hosted app is built from. Run it by hand only with the owner's approval. The store may hold public market data only: no wallet addresses a user entered, no keys.
- **The earlier database.** `data/pglite` and its copies hold every snapshot of December 12–27, 2026 in full. Do not edit, move or delete them without the owner's approval. PGlite allows one process per directory, so read it only from a stopped copy.

## When a rule or a calculation changes

1. Change the cutoff in `shared/methodology.ts` and the row in [Parameters](docs/CONCEPT.md#parameters) when the key is listed there. Update the rule in the concept.
2. When results move, raise the version, and add a [Version history](docs/CONCEPT.md#version-history) line with figures before and after and a [Scoreboard](validation/README.md#scoreboard) row. Old rows stay.
3. Update the entry in `validation/calculations.json`, or add one for a new result. Each entry names four or five tests by their exact title. Then run `pnpm validate:proof`.
4. When a frozen case changes on purpose, run `pnpm validate:replay --write` and say why in the commit.
5. A new endpoint, route, cache time or storage rule goes into the architecture.

## Validation

- **Forward test.** Lock with `pnpm forward:lock` within an hour of a snapshot, then commit and push `validation/forward/` at once. Grade with `pnpm forward:grade` inside each window and record every result, whatever it shows. Never edit a lock or a grade, never grade a missed window later, and never change the rules of an existing lock.
- **Hand labels.** Label blind, before you see the model output. Never edit a label after the model columns are filled. An agent's reading never fills `labels.csv` or the Scoreboard.
- **Persistence.** Seven days after a row's `as_of`, run `pnpm validate:persistence --fill`. Report a shorter horizon with its length, never as seven days.
- **Frozen cases** hold real observations only. Freeze with `pnpm validate:freeze` within the snapshot interval.
- **Source audit.** Files in `validation/source-audit/` are locked by hash. Do not edit them.
- Report the real status, zero included.

## Changelog

1. Add an entry under `## Unreleased` in the same change when a screen, API response, text, rule, storage format, command or setup changes. Skip refactors, tests and edits a reader does not see.
2. On merge into `main`, move entries into the block of that UTC date, `## YYYY-MM-DD`, newest first. One block per date.
3. Use `### Added`, `### Changed`, `### Fixed`, `### Removed` in that order and leave out empty groups.
4. One bullet per change: `- **Short title** — what changed and what it means for the reader.` In a dated block, end with links to its commits.
5. Name the methodology version when results move and the store format when it changes. Start with `**Breaking:**` when a field, route, parameter or command is removed or renamed. Give before and after figures for speed and size.
6. Do not announce planned work. Do not rewrite a dated block except to fix a wrong fact or a broken link.

## Writing

Write in English with plain words and short sentences. Describe what the code does now. Give each figure its snapshot time and sample. Keep the README headings `How CoinGecko API is used` and `How Solana is used`, the setup steps, two to four screenshots with alt text, and the demo: the track requires them. Check relative links and anchors after every edit.
