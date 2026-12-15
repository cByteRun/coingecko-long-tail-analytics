# Token Pulse product concept

Token Pulse is a submission to the Long Tail Analytics, Data & Media track. It works as an onchain research desk and answers one question from CoinGecko Solana observations: **which Solana tokens changed state, by which rule and on whose trading, and did yesterday’s signals hold?** Its unit is a token over time: the state recorded at each snapshot, the move between two states with the metrics before and at it, the wallets that traded around it as evidence, and what became of earlier states. Daily Research publishes each finding as a dated edition, an X thread or a Markdown research brief. Exit Capacity adds what a move means for a position, now and before the move. [Organizer brief](BRIEF.md#about-this-track)

## Organizer goals and product opportunities

| Organizer objective | Product response | User value |
| --- | --- | --- |
| Useful insight for a specific user | Token Screener and Token Autopsy | A token hunter can triage markets quickly and investigate the reason for a flag |
| Meaningful use of CoinGecko data | Join pool observations over time and add targeted trade and holder evidence | Market conditions become interpretable across snapshots |
| Original, accurate insight | Lifecycle states tracked across snapshots, the transition matrix of earlier states, a forward test locked before its outcome, observed launch cohorts | A reader sees whether a call held and what followed it, not only a label |
| Meaningful Solana integration | Check holdings by public address and saved mints in Your watchlist. Link Solana pools, mints and transactions to explorers | Users can inspect the accounts and transactions behind a finding |
| Clear design and execution | Finding → segment → evidence → export | Judges can complete the research flow and export a result |
| Shareability and return visits | Daily Research, state transitions and evidence-backed PNG cards | Writers can share a finding, and users have a reason to revisit on later snapshots |

## Research baseline

CoinGecko analyzed **18.67 million Pump.fun tokens** created between January 14, 2024 and June 18, 2026. It measured calendar days from creation to the last bonding-curve trade.

| Last trade | Share |
| --- | ---: |
| Creation day | 68.67% |
| Next day | 11.70% |
| 2–89 days later | 15.08% |
| 90 days or later | 4.55% |

**80.37%** last traded on the creation day or the next calendar day. These figures describe bonding-curve activity. The study excludes external DEX trades after migration. Token Pulse measures its own observed cohort, including post-migration trading where available. [CoinGecko Research](https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens)

## Users and hypothesis

The primary user is a **Solana token hunter** who scans new and trending markets. Old tokens can resurface, high turnover can coexist with a thin pool, and repeated trading can make a small circle of wallets appear broad. Checking the reason manually means inspecting trades, wallets and reserve history across tools.

The secondary user is a **crypto analyst or writer** who needs a timely finding with inspectable evidence. The product hypothesis is that an explainable lifecycle view reduces time and tabs needed for triage, while a daily snapshot and export create reasons to return and publish. The research hypothesis, tested forward, is that a Zombie or Declining state says something about what follows: such pools fade more often than Alive ones within 24h to 48h. Regular demand for Token Pulse still needs validation.

## Workflows and MVP scope

| Screen | Implemented workflow |
| --- | --- |
| Market Pulse | Read the finding for trending markets, see state transitions and open the corresponding Screener segment |
| Lifecycle Feed | Read new moves and new outcomes since the last visit. The Liquidity map shows six-hour reserve changes and the outcomes of earlier flows. |
| Token Screener | Filter by lifecycle and additional market attributes. Review reasons, scores, reserves and exit estimates. Select a token or export the filtered CSV |
| Token Autopsy | Investigate the token’s state using trade and wallet evidence, reserve trend, Exit Capacity and explorer links |
| Wallet Check | Connect Phantom read-only when installed, paste a public address or use the public Pump.fun multisig. The Risk board and holding previews show lifecycle state, liquidity and position against reserve. Your watchlist checks saved mints, including Zombie and Low Exit flags, without requiring a wallet. |
| Survival Study | Compare retention and launchpad, DEX and sector outcomes for observed launch cohorts. Export the selected scope |
| Daily Research | Open an immutable edition (a new one every 6h of snapshots), compare its observed trending Zombie share with newer snapshots, inspect Launchpad survival by age and export the PNG, X thread or Markdown research brief |

The canonical [three-minute demo](../README.md#demo) runs **Market Pulse → Token Screener segment → pinned Token Autopsy and Token Card → Wallet Check and Your watchlist → Daily Research export**. The [judging map](../README.md#judges) gives one verification path for each of the five criteria. Originality, accuracy and shareability run across those criteria.

The MVP is read-only Solana research. Trading, transaction signing, other chains, a general-purpose terminal, standalone narrative rotation, messenger alerts and predictive machine learning are outside scope. Wallet Check uses a public address for holdings. The app never logs or stores the address. The browser keeps the watchlist.

## What the evidence supports

- **Lifecycle.** The seven states are Golden, Alive, Declining, Zombie, Dormant, Reviving and Unknown. Golden requires a qualifying setup and confirmation at the next snapshot. The Zombie Detector counts heuristic signals. Unknown records insufficient inputs. Manipulation remains unproven.
- **Participation.** Participant Breakdown counts buy-only, sell-only and two-way wallets. Whale & Top Trader Activity ranks the busiest wallets by traded volume in the displayed window and shows what each bought and sold. Large entries held is a Golden check on observed activity. Wallet roles and intent are outside the evidence.
- **Liquidity.** Liquidity Flow compares the same main pool's USD reserve about six hours apart. Supported constant-product pools estimate the price and depth components. Exit Capacity is an **estimate by reserve** for a position against the main pool.
- **Outcomes.** Move Confirmation uses the first later observation. Track Record and the State Transition Matrix compare states about a day apart. The Forward Test grades pre-registered hypotheses at 24h and 48h. Each result belongs to its own sample and horizon.
- **Cohorts.** Active at an age counts Golden, Alive, Reviving and Declining among observed launches old enough for that age. Launchpad identifies the launch source, while DEX identifies the observed pool venue. Each cohort result carries its snapshot and denominator.

[Methodology](METHODOLOGY.md) owns formulas, thresholds and wording. The [validation ledger](VALIDATION.md) owns measured results.

## Validation plan

| Question | Planned check |
| --- | --- |
| Is triage faster? | Give 3–5 token hunters the same list of new tokens and compare completion time and opened tabs with and without Screener |
| Are states accurate? | Manually label 30–50 tokens from trades and wallets. Store labels in `validation/labels.csv` and publish agreement by state in the [validation ledger](VALIDATION.md#scoreboard) |
| Do states hold up over time? | Reclassify snapshot history and measure persistence or recovery after a horizon, seven days for labels and frozen cases, including Zombie, Dormant and Reviving. Implemented as `pnpm validate:persistence` |
| Does a state tell what comes next? | Lock a snapshot's states in the repository, then read the same pools after 24h and 48h: do Zombie and Declining pools fade more often than Alive ones? Rules written before the first lock. Implemented as `pnpm forward:lock` and `pnpm forward:grade`, first lock 2026-12-13 14:21 UTC. [Forward test](VALIDATION.md#forward-test) |
| Is research shared? | Measure saves, reposts and link clicks on Daily Research posts |
| Do users return? | Measure repeat visits to Market Pulse and Autopsy on a later snapshot |

The principal risks are heuristic misclassification, limited endpoint entitlements, young cohorts, incomplete pre-migration pool coverage and insufficient measured demand. Treat the first observed pool as a coverage boundary. [Architecture](ARCHITECTURE.md) · [Quickstart](../README.md#setup)
