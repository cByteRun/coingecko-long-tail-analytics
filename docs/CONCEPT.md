# Token Pulse product concept

Token Pulse is a submission to the Long Tail Analytics, Data & Media track. It works as an onchain research desk and answers one question from CoinGecko Solana observations: **where is liquidity entering and leaving Solana pools, which tokens changed lifecycle state on it and on whose trading, is my wallet exposed, and did yesterday’s signals hold?** Its unit is a token over time: the state recorded at each snapshot, the move between two states with the metrics before and at it, the main pool's reserve against about six hours earlier, the wallets that traded around it as evidence, and what became of earlier states. Wallet Check applies the readings to held positions. My Watchlist flags saved mints against the latest snapshot. Daily Research publishes each finding as a dated edition, an X thread or a Markdown research brief. [Product focus](PRODUCT_FOCUS.md) breaks the question into the four questions of one visit. [Organizer brief](BRIEF.md#about-this-track)

## Organizer goals and product opportunities

| Organizer objective | Product response | User value |
| --- | --- | --- |
| Useful insight for a specific user | Hot by liquidity and Liquidity Flow on Market Pulse and Lifecycle Feed, Token Autopsy, Wallet Check | A token hunter sees where liquidity moves, opens the token behind it and checks whether the wallet's own positions sit in a draining pool |
| Meaningful use of CoinGecko data | Join pool observations over time and add targeted trade and holder evidence | Market conditions become interpretable across snapshots |
| Original, accurate insight | Lifecycle states tracked across snapshots, the transition matrix of earlier states, a forward test locked before its outcome, observed launch cohorts | A reader sees whether a call held and what followed it, not only a label |
| Meaningful Solana integration | Grade holdings by public address (Wallet Standard or pasted) and saved mints in Your watchlist against their Solana pools. Link pools, mints and transactions to explorers | Users see which of their own tokens slipped into Zombie, lost liquidity or reached Low Exit, and can inspect the transactions behind a finding |
| Clear design and execution | Liquidity finding → token evidence → wallet check → export | Judges can complete the research flow and export a result |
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

The primary user is a **Solana token hunter or onchain analyst** who scans new and trending markets several times a day and holds some of them. Old tokens can resurface, high turnover can coexist with a thin pool, a reserve can drain while the price still looks fine, and repeated trading can make a small circle of wallets appear broad. Checking it manually means inspecting trades, wallets and reserve history across tools, then checking each held token again.

The secondary user is a **crypto researcher or writer** who needs a timely finding with inspectable evidence. The product hypothesis is that an explainable lifecycle and liquidity view, read against earlier snapshots, lets a hunter notice active, liquid tokens and draining positions earlier with fewer tabs, while a daily snapshot and export create reasons to return and publish. The research hypothesis, tested forward, is that a Zombie or Declining state says something about what follows: such pools fade more often than Alive ones within 24h to 48h. Regular demand for Token Pulse still needs validation.

## Workflows and MVP scope

| Screen | Implemented workflow |
| --- | --- |
| Market Pulse | Read Hot by liquidity (heat on backed pools) and the Liquidity leaders, then the lead counts for trending markets: state transitions and states that held a day later. Read the Liquidity map (six-hour reserve changes and what became of earlier flows). Open a token or the corresponding Screener segment |
| Lifecycle Feed | Read the lanes Where large entries hold, Active states that held longest and Active tokens losing liquidity, then new moves and new outcomes since the last visit, each with its reserve then → now. The header links to the Liquidity map on Market Pulse |
| Token Screener | Filter by lifecycle and additional market attributes. Review reasons, scores, reserves and exit estimates. Select a token or export the filtered CSV |
| Token Autopsy | Read the recorded move, reserve waterfall, Pool depth, Wallet map and Top wallets by volume. Open Participation and state outcomes, the rule audit and Exit Capacity for further evidence |
| Wallet Check | Connect Phantom read-only when installed, paste a public address or use the public Pump.fun multisig. The Risk board grades the checked value Risk, Watch or Ok with gaining and slowing; Liquidity risk to your holdings shows positions in Outflow or LP removed pools against the reserve then and now. |
| My Watchlist | Check saved mints in the latest snapshot for state moves, reserve outflow and Low Exit against the reference position. Open Watchlist moves to filter Lifecycle Feed |
| Survival Study | Compare retention and launchpad, DEX and sector outcomes for observed launch cohorts. Export the selected scope |
| Daily Research | Open an immutable edition (a new one every 6h of snapshots), compare its observed trending Zombie share with newer snapshots, inspect Launchpad survival by age and export the PNG, X thread or Markdown research brief |

The canonical [three-minute demo](../README.md#demo) runs **Market Pulse (Hot by liquidity and the lead counts) → Lifecycle Feed lanes → pinned Token Autopsy and Token Card → Wallet Check and My Watchlist → Daily Research export**. The [judging map](../README.md#judges) gives one verification path for each of the five criteria. Originality, accuracy and shareability run across those criteria.

The MVP is read-only Solana research. Trading, transaction signing, other chains, a general-purpose terminal, standalone narrative rotation, messenger alerts and predictive machine learning are outside scope. Wallet Check uses a public address for holdings. The app never logs or stores the address. The browser keeps the watchlist.

## What the evidence supports

- **Lifecycle.** The seven states are Golden, Alive, Declining, Zombie, Dormant, Reviving and Unknown. Golden requires a qualifying setup and confirmation at the next snapshot. The Zombie Detector counts heuristic signals. Unknown records insufficient inputs. Manipulation remains unproven.
- **Participation.** Participant Breakdown counts buy-only, sell-only and two-way wallets. Top wallets by volume ranks the busiest wallets by traded volume in the displayed window and shows what each bought and sold. Large entries held is a Golden check on observed activity. Wallet roles and intent are outside the evidence.
- **Liquidity.** Liquidity Flow compares the same main pool's USD reserve about six hours apart. Supported constant-product pools estimate the price and depth components. Hot by liquidity counts five heat signals only on backed pools and moves no state. Exit Capacity is an **estimate by reserve** for a position against the main pool.
- **Wallet.** Wallet Check grades each holding by its state, recent move, Liquidity Flow and Exit Capacity. The grades count readings; they are not forecasts or advice.
- **Outcomes.** Move Confirmation uses the first later observation. Track Record and the State Transition Matrix compare states about a day apart. The Forward Test grades pre-registered hypotheses at 24h and 48h. Each result belongs to its own sample and horizon.
- **Cohorts.** Active at an age counts Golden, Alive, Reviving and Declining among observed launches old enough for that age. Launchpad identifies the launch source, while DEX identifies the observed pool venue. Each cohort result carries its snapshot and denominator.

[Methodology](METHODOLOGY.md) owns formulas, thresholds and wording. The [validation ledger](VALIDATION.md) owns measured results.

## Validation plan

| Question | Planned check |
| --- | --- |
| Is triage faster? | Give 3–5 token hunters the same list of new tokens and compare completion time and opened tabs with and without Screener |
| Are states accurate? | Manually label 30–50 tokens from trades and wallets. Store labels in `validation/labels.csv` and publish agreement by state in the [validation ledger](VALIDATION_LABELS.md#scoreboard) |
| Do states hold up over time? | Reclassify snapshot history and measure persistence or recovery after a horizon, seven days for labels and frozen cases, including Zombie, Dormant and Reviving. Implemented as `pnpm validate:persistence` |
| Does a liquidity reading come before fading? | Read Liquidity Flow markers against the state 6h and 12h later with `pnpm validate:flows`; Outflow and Inflow are also locked forward under rules F2. [Liquidity Flow track record](VALIDATION_OBSERVATIONS.md#liquidity-flow-track-record) |
| Does a state tell what comes next? | Lock a snapshot's states in the repository, then read the same pools after 24h and 48h: do Zombie and Declining pools fade more often than Alive ones? Rules written before the first lock. Implemented as `pnpm forward:lock` and `pnpm forward:grade`, first lock 2026-12-13 14:21 UTC. [Forward test](VALIDATION_FORWARD.md#forward-test) |
| Is research shared? | Measure saves, reposts and link clicks on Daily Research posts |
| Do users return? | Measure repeat visits to Market Pulse and Autopsy on a later snapshot |

The principal risks are heuristic misclassification, limited endpoint entitlements, young cohorts, incomplete pre-migration pool coverage and insufficient measured demand. Treat the first observed pool as a coverage boundary. [Architecture](ARCHITECTURE.md) · [Quickstart](../README.md#setup)
