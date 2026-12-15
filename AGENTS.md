# Token Pulse repository instructions

**Token Pulse — onchain lifecycle research for Solana tokens.** A CoinGecko-powered research platform that explains the lifecycle of observed Solana tokens through seven states: Golden, Alive, Declining, Zombie, Dormant, Reviving and Unknown. Its main question: **where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday’s signals hold?** The primary user is a token hunter or onchain analyst; the secondary user is a researcher or writer who publishes. [Product focus](docs/PRODUCT_FOCUS.md) owns the question, the users and the four questions of one visit. Liquidity (Hot by liquidity, Liquidity Flow), who traded (large entries, wallet sides, the busiest wallets of a trade window) and Exit Capacity are evidence for a state, its move and a position, read against an earlier snapshot. They are never a role, a forecast or a verdict on their own. The unit of analysis is a token over time — its state, its transitions, its pool reserve and its history — not a token at one moment. Zombie Detector is the signature feature. The project is for the CoinGecko × Superteam Long Tail track. Submission deadline: December 15, 2026, 23:59 UTC.

## Hackathon deliverables

- Answer the main question on Market Pulse: where trading heats up on backed pools (Hot by liquidity, Liquidity leaders), the moves between states since the last visit with the reason each was recorded, and what became of earlier states (Track Record and the State Transition Matrix).
- In Token Autopsy, explain one token's move with the metrics before and at it, whether liquidity backs the state, and who traded in the window. Exit Capacity is supporting context: the position against the reserve now and before the move (Exit over time).
- In Wallet Check, grade the user's holdings and watchlist (Risk, Watch, Ok) by state, recent move, Liquidity Flow and Exit Capacity.
- Show forward that the states mean something: lock a snapshot's states in `validation/forward/` before their outcome and grade them after 24h and 48h by the pre-registered rules. Publish the result whatever it shows.
- Track lifecycle transitions and publish Daily Research so there is a reason to return.
- Provide evidence-backed PNG cards and X drafts with CoinGecko attribution. Use the [sharing catalog](docs/SHARING.md) to decide which findings earn a share action and what makes them useful to the recipient.
- Demo the path from where liquidity moves to one token's evidence, the user's wallet and a share draft.
- Map each judging criterion to a runnable screen, route or source file.
- Track manual validation in the planned `validation/labels.csv` and measure outcomes after seven days. Report their actual status.
- Do not position the product as a point-in-time scanner or a signal service. Liquidity, wallet and exit readings are compared over time and serve as evidence for a state, its move and a position. Do not present Hot by liquidity or an Inflow as a reason to enter.

## Development and product scope

Use Node.js 24 and pnpm 11.25.0 in Ubuntu. Run `pnpm install --frozen-lockfile` and `pnpm dev` from the repository root. Keep credentials in local `.env` or deployment secrets. Exclude local `data/` from Git. Route CoinGecko calls through the shared server client.

Use the five [judging criteria](docs/BRIEF.md#what-judges-look-for): Usefulness, CoinGecko data at work, Execution, Solana integration and Design & demo. The product is read-only Solana lifecycle and liquidity research for token hunters, analysts, researchers and onchain writers in Analytics, Data & Media. Keep one canonical [three-minute demo](README.md#demo): Market Pulse (Hot by liquidity and the lead counts) → Lifecycle Feed lanes → pinned Token Autopsy and Token Card → Wallet Check and Your watchlist → Daily Research export.

The seven research screens are Market Pulse, Lifecycle Feed, Token Screener, Token Autopsy, Wallet Check, Survival Study and Daily Research. The [scope table](docs/CONCEPT.md#workflows-and-mvp-scope) defines their roles. Keep the token across snapshots as the unit of analysis. Wallet sides and trade-window rankings describe observed participation. Golden large-entry confirmation, Hot by liquidity, Liquidity Flow and Exit Capacity support lifecycle interpretation and move no state. Do not infer wallet roles (whale, bot, insider), intent or manipulation from these readings.

Wallet Check uses the public address from a read-only Wallet Standard connection or pasted input. It requests no signature or transaction and never logs or stores the address. Show holdings with their grade, Liquidity Flow and position against the pool reserve, and flag saved watchlist tokens from the latest snapshot independently of wallet connection. Include Zombie and Low Exit in the demo. Daily Research carries snapshot time and CoinGecko attribution into X and Markdown exports. Keep Zombie share tied to observed trending tokens. Report launchpad cohorts and DEX venues as distinct dimensions. Other networks, trading, transaction signing, a general-purpose terminal and standalone narrative rotation are outside the MVP.

Use the CoinGecko Pump.fun study as published, with its sample and cutoff. Keep Token Pulse cohort results tied to their own inputs and snapshot. Describe anomaly scores as counts of heuristic signals and state that manipulation is unproven. Reserve probability claims for calibrated models. Use Unknown for insufficient classification inputs. Real CoinGecko snapshots power the interface and exports. Clearly label synthetic examples in documentation.

### Local database safety

`data/pglite` holds the only snapshot history, which the forward test grades against. PGlite allows one process per directory: a second process corrupts the WAL, and the database then stops opening.

- **Never open the live directory from a second process.** That includes a script, a test or a one-off `node` call while `pnpm dev` or `pnpm start` runs. `server/db/client.ts` writes `data/pglite.lock` with the owner's PID and refuses a second opener; do not delete a lock whose process is alive.
- **Work on a copy.** Stop the server first, then copy, for example `cp -a data/pglite data/pglite-copy-$(date -u +%Y%m%dT%H%MZ)`, restart the server and run the script with `PGLITE_DIR=<copy>`. A copy taken while the server runs may not open.
- **Back up before risky work.** Before a migration, a `--write` or `--fill` run, or any repair, take a stopped copy and keep it until the result is checked. Never edit, move or delete `data/pglite` itself without the owner's approval.
- **When it will not open,** do not point `.env` at a new empty directory: the server would start a fresh history. Keep the damaged directory, repair a copy, and switch only after the copy opens and its snapshot, state and transition counts check out.
- **`PGLITE_DIR` changes need a full restart** of `pnpm dev`. `node --watch` keeps the environment of its parent process.

## Analytics and generated text

Judges score the accuracy of the analysis first. Each published sentence must trace to a rule in [Methodology](docs/METHODOLOGY.md), and the [validation ledger](docs/VALIDATION.md) must show how well it holds.

- **No static analytical copy.** Verdicts, reasons, outlooks, risk text, report titles, takeaways, card text and X drafts are assembled on the server from rule codes and snapshot values. React renders strings from the API and draws no conclusion of its own. Titles, metric definitions, empty, loading and error states remain interface copy.
- **Pipeline.** Collect → Classify (signals, state, rule code) → Phrase (templates and checks) → Keep and serve. Text tied to an observation, transition or report is stored with it. Other text is rendered on request from the stored snapshot with a seed of subject and snapshot time, so a screen, its PNG card and its X draft read the same values.
- **Templates.** Add wording only to [server/copy/templates.ts](server/copy/templates.ts), following the [wording rules](docs/METHODOLOGY.md#wording-rules). A clause with an empty slot is skipped. Use no external language model.
- **Wording.** Count signals, never state intent, give no probability or forecast and give no trading advice. Keep the required notices: "estimate by reserve" for Exit Capacity, the classified sample for cohorts, and CoinGecko attribution with the snapshot time in posts.
- **Parameters live in [shared/methodology.ts](shared/methodology.ts).** Do not write a numeric cutoff anywhere else, including React.

### Keeping Methodology current

1. **Signal.** Add it to the Zombie Detector table with value, firing parameter, evidence code and blind spot. Add new fields to Metrics from CoinGecko fields.
2. **State rule.** Update the flow diagram and, when the condition does not fit a box, the exact-condition table. Add its effect to When data is missing if it introduces a gap.
3. **Parameter.** Add the key, value, reason and calibration status to Parameters, grouped by component.
4. **Text.** Add the template, its family to Code families if new, and its context with the API field to Where each text appears. Run `pnpm test`.
5. **Any change that moves results.** Raise the version in `shared/methodology.ts`, add a Version history line, and record Scoreboard figures before and after.
6. Mark synthetic examples as illustrative. Keep the At a glance table true.

### Keeping the sharing catalog

1. **Purpose.** Start with the reader, the [product question](docs/PRODUCT_FOCUS.md#one-visit-four-questions), and what the recipient can check, compare or cite. Add a share action when the evidence supports that use. Reuse the same export when several screens show the same finding.
2. **One row per export.** Update [Sharing research](docs/SHARING.md#export-catalog) in the same change as a new or revised post, PNG, action or evidence URL. Record the stable topic key or export name, exact UI entry points, recipient's question, PNG visual and required context, and evidence destination. Update the screen summary when the reader-facing options change. Put proposed exports under Planned exports until the full path works.
3. **Design for the recipient.** Put the share action beside its evidence. Label compact controls for assistive technology. Give the PNG one finding and a chart suited to it. Keep magnitude, direction, window, denominator and notices readable in a feed preview. Use emoji sparingly for navigation in the guide and keep meaning in the labels and chart.
4. **Use the same evidence.** Derive the PNG and X draft from the server reading and check the linked observation, move or edition. Preserve scope and filters, UTC time and CoinGecko attribution. Name any supplemental trade or pool read and carry required caveats. In Wallet Check, share public token evidence only. Do not include the connected or pasted address, holding size, position value or private portfolio grade.
5. **Check the complete share.** Inspect the real PNG and draft from the UI, including the X character budget with attribution and the public link. Follow the evidence link and verify the public preview where supported. Record export verification in [Format check](docs/VALIDATION.md#format-check). Store reusable real PNG examples in `docs/screenshots/` with alt text and the observation time in the catalog. Keep metric definitions, cutoffs and analytical wording in Methodology and the server templates.

### Keeping the validation ledger

1. Label blind, then append rows to [`validation/labels.csv`](validation/labels.csv). Never edit a hand label once the model columns are filled.
2. Update the Labeled column of the sample plan, the Scoreboard row and the matrix for the current version. Write rates as `k of n`.
3. Seven days after a row's `as_of`, run `pnpm validate:persistence --fill` against a copy of the database, then update the persistence column and State persistence results. Report shorter horizons with their length, never as seven days.
4. A new methodology version gets a new Scoreboard row. Old rows stay.
5. Update At a glance and Log. Report the real status in the README, zero included.
6. **Frozen cases.** Freeze real observations with `pnpm validate:freeze` against a copy of the database, within the snapshot interval. Each case needs a question, a sample-plan group and evidence links. Keep synthetic data out of `validation/cases/`.
7. A change that moves any case output fails `pnpm test`. When the change is intended, run `pnpm validate:replay --write`, then add the before and after to Discrepancies or the Log.
8. Review state and text separately: read the evidence before the API output, then check that the text names the reason with its metric and window, or says what is missing. Mark an agent review as such. It never fills `labels.csv` or the Scoreboard.
9. Run `pnpm validate:formats <mint>` on the demo case and on each new case before a release, and record the result in Format check.
10. **Forward test.** Lock with `pnpm forward:lock` against a copy of the database within an hour of a snapshot, then commit and push `validation/forward/` at once. Grade with `pnpm forward:grade` inside each window and record every graded horizon in [Locks and grades](docs/VALIDATION.md#locks-and-grades), whatever it shows. Never edit a lock or grade file, and never change the F1 rules for an existing lock.

## Keeping the changelog

[CHANGELOG.md](CHANGELOG.md) tells a reader what changed for them and when. It summarizes the work; the commit history and the methodology [Version history](docs/METHODOLOGY.md#version-history) keep the detail.

1. **When.** Add the entry in the same change as the work: the commit or pull request that changes a screen, an API response, a generated text, a rule or parameter, the schema, storage, caching, collection, a CLI command or the setup. Skip refactors, tests, typo fixes and docs edits that change nothing a reader sees or runs.
2. **Where.** New entries go under `## Unreleased` at the top. When the work is merged into `main`, move them into the block for that date, `## YYYY-MM-DD` in UTC, newest first. Add to an existing date block instead of creating a second one.
3. **Groups.** Use `### Added`, `### Changed`, `### Fixed`, `### Removed`, in that order, and leave out an empty group. Added is a new screen, route, command, parameter or table. Changed is different behavior of something that exists, including speed and size. Fixed is wrong output or a failure corrected. Removed is something a reader or a script can no longer use.
4. **Entry.** One bullet per change a reader would notice: `- **Short title** — what changed and what it means for the reader, in past tense or as a fact.` Use the UI names, API paths, commands and parameter keys as written in code. Group several commits for one change into one bullet.
5. **Links.** In a dated block, end the bullet with its commits as short SHAs linked to the commit on GitHub: `([abc1234](https://github.com/cByteRun/coingecko-long-tail-analytics/commit/abc1234))`. Entries under Unreleased have no links yet; add them when you date the block.
6. **Required notes.** Name the methodology version when results move (`methodology v0.12`) and keep the figures in the Version history, not here. Name a new migration (`migration 0004`). Start the bullet with `**Breaking:**` when an API field, route, parameter or command is removed or renamed. Give before and after figures for performance and size changes, with what was measured.
7. **Truth.** Describe what the code does now. Report validation results as they are, and do not announce planned work: it goes in when it ships.
8. **Never rewrite a dated block** except to fix a wrong fact or a broken link.

## Writing and maintaining the README

Write repository documentation in English. Use the product’s UI names and preserve API paths, source labels and command names as written in code.

1. **Header.** Center the project mark, name, tagline and main user question. Use compact badges for the track, data provider and network. Link to quickstart, judging criteria, demo and documents. Use the product palette and reserve emoji for major headings. Add public app and video links after verifying unauthenticated access.
2. **Product case.** Lead with the organizer’s business goal from the brief, then the user’s decision or pain point, then what the product delivers. List concrete business opportunities with the feature, audience and resulting user value. Attribute external research and label product findings with the snapshot and sample.
3. **Quickstart.** Put the five-minute local check near the top. Give exact prerequisites, commands, a link to `.env.example`, the Analyst and keyless modes, what the user should see, and how first-snapshot wait times affect the check.
4. **Judging and demo.** Map every criterion to the product behavior and a concrete verification step. Include a three-minute flow from finding to evidence and share export. Use 2–4 screenshots or GIFs from the running product in `docs/screenshots/`, with relative paths, descriptive alt text and real attributed data.
5. **Integration and methodology.** Keep the exact headings `How CoinGecko API is used` and `How Solana is used`. For CoinGecko, show endpoints, data, cache location and TTL, product use, user value and organizer goal. Separate response caching from persistent snapshots and HTTP asset caching. For Solana, identify the network, mints, pools, wallet data, transaction links and libraries actually used. State the limits of Anomaly Score, Exit Capacity and cohort coverage, plus the current validation status.
6. **Architecture and submission.** Link to the brief, concept and architecture, and give the shortest useful flow of data. For a continuation of an existing project, summarize the work done since December 1, 2026 using repository history. Check the [submission requirements](docs/BRIEF.md#what-to-submit), internal links and published assets before submission.

| Document | Owns | Update when |
| --- | --- | --- |
| [CHANGELOG.md](CHANGELOG.md) | What changed for the reader, by date | Any change a reader sees or runs, in the same commit ([rules](#keeping-the-changelog)) |
| [README.md](README.md) | Product case, opportunities, quickstart, judging map, demo and integrations | User-visible features, setup, endpoints, TTLs or submission links change |
| [Product focus](docs/PRODUCT_FOCUS.md) | The main question, the users, the four questions of one visit and what the product does not claim | The question, the audience or the screen that answers a question changes |
| [Sharing research](docs/SHARING.md) | Who would share a finding, why its recipient would use it, the export catalog, card design and evidence destinations | A post, PNG, share action, link target, export status or design rule changes |
| [Product concept](docs/CONCEPT.md) | Organizer goals, audience, hypotheses, scope, a methodology summary and the product validation plan | The audience, criteria or MVP scope changes, or the summary no longer matches Methodology |
| [Methodology](docs/METHODOLOGY.md) | Data model, metrics, Zombie Detector, state flow, Exit Capacity, findings, missing data, text generation and parameters | A metric, rule, parameter, template or screen text changes |
| Screen notes: [Lifecycle Feed](docs/LIFECYCLE_FEED.md), [Daily Research](docs/DAILY_RESEARCH.md), [Token Autopsy answer cards](docs/AUTOPSY_ANSWER.md) | How one screen builds its events, text and exports, and why it is shaped that way | That screen's events, blocks or text change |
| [Reading guide](docs/READING_GUIDE.md) | The demo checkpoints, term levels, key figures with definition, denominator and horizon, why two figures differ, known limits | A figure, its definition or where it appears changes, or a new figure could be read as contradicting another |
| [Validation ledger](docs/VALIDATION.md) | Blind labeling, labels.csv columns, metrics, sample plan, persistence, text checks and scoreboard | Labels are added, a seven-day read is done, a check changes or the methodology version changes |
| [Architecture](docs/ARCHITECTURE.md) | Runtime, file map, data flow, integrations, storage and HTTP behavior | Significant files move or integration, deployment, cache, contracts or storage changes |
| [Track brief](docs/BRIEF.md) | Organizer’s published requirements | The organizer changes the track requirements |

Document implemented behavior from code. Mark planned features explicitly. Keep the architecture file map current and verify relative links and anchors whenever you revise the documentation.
