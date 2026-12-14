# Token Pulse product concept

Token Pulse is a submission to the Long Tail Analytics, Data & Media track. It works as an onchain research desk and answers one question from CoinGecko Solana observations: **which Solana tokens changed state, by which rule and on whose trading, and did yesterday’s signals hold?** Its unit is a token over time: the state recorded at each snapshot, the move between two states with the metrics before and at it, the wallets that traded around it as evidence, and what became of earlier states. Daily Research publishes each finding as a dated edition, an X thread or a Markdown research brief. Exit Capacity adds what a move means for a position, now and before the move. [Organizer brief](BRIEF.md#about-this-track)

## Organizer goals and product opportunities

| Organizer objective | Product response | User value |
| --- | --- | --- |
| Useful insight for a specific user | Lifecycle Screener and Token Autopsy | A token hunter can triage markets quickly and investigate the reason for a flag |
| Meaningful use of CoinGecko data | Join pool observations over time and add targeted trade and holder evidence | Market conditions become interpretable across snapshots |
| Original, accurate insight | Lifecycle states tracked across snapshots, the transition matrix of earlier states, a forward test locked before its outcome, observed launch cohorts | A reader sees whether a call held and what followed it, not only a label |
| Meaningful Solana integration | Identify tokens by mint, use Solana DEX pools and link addresses and signatures to Solscan | Users can inspect the accounts and transactions behind a finding |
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
| Token Screener | Filter by lifecycle and additional market attributes. Review reasons, scores, reserves and exit estimates. Select a token or export the filtered CSV |
| Token Autopsy | Investigate the token’s state using trade and wallet evidence, reserve trend, Exit Capacity and explorer links |
| Wallet Check | Paste an address or connect a wallet read-only. See each held token's lifecycle state and how large the position is against its main pool reserve, then open its Autopsy |
| Survival Study | Compare retention and launchpad, DEX and sector outcomes for observed launch cohorts. Export the selected scope |
| Daily Research | Open an immutable edition (a new one every 6h of snapshots), see what changed since it was published, and prepare its PNG and X draft |

The demo follows **the day's moves on Market Pulse → the segment in Token Screener → why one token moved in Token Autopsy → whether earlier calls held (Track Record, State Transition Matrix, Forward Test) → share card**. Wallet Check runs the same analysis from the other end: from what a user holds to the token evidence. Adjacent workflows include checking whether a token revived, comparing launchpads and publishing a daily market finding from Daily Research.

Screeners and point-in-time token checks read a token at the moment it is opened: its volume, who trades it, whether holders could exit. Token Pulse uses those readings as evidence for a state and follows the state across snapshots. GeckoTerminal provides current market context, chart indicators and GT Score. Token Pulse adds a time dimension through stored lifecycle states, transitions and observed cohort retention, alongside evidence for its own rules. The MVP covers Solana only. Wallet connection is read-only, for Wallet Check. Trading, transaction signing, other chains, standalone narrative rotation, messenger alerts and predictive machine learning are outside scope.

## Lifecycle methodology v0.3

This section summarizes the rules. [Methodology](METHODOLOGY.md) is the full definition, with formulas, thresholds, coverage gaps and the way findings become text. Accuracy is tracked in the [validation ledger](VALIDATION.md). The [classifier](../server/lifecycle/classify.ts) applies rules in priority order. The [thresholds](../shared/methodology.ts) define the values used by the implementation.

| State | Rule |
| --- | --- |
| Unknown | Reserve or 24-hour trade count missing, or only 1–9 trades observed |
| Dormant | Zero trades in 24 hours with usable reserve and trade counts |
| Zombie | At least three of five heuristic signals fire |
| Reviving | At least 24 hours old, previously Dormant or Declining when known, with a recent 6-hour volume rate at least twice the preceding 18-hour rate and at least 40% of the 24-hour wallet count in the recent window |
| Declining | Reserve fell at least 30% since the previous snapshot, or a pool at least 12 hours old has a 6-hour hourly volume rate at most half its 24-hour average in two consecutive readings. A Declining token stays Declining until that rate is back within 25% of the average |
| Alive | Remaining classified pools |

Survival maps Alive, Reviving and Declining into the active group. Curves require at least three observations old enough for the point. History grows across snapshots. Analyst Megafilter age buckets can seed older cohorts, and narrow source coverage limits the generality of rates.

### Zombie Detector

1. **Trade repetition proxy.** At least six trades per unique wallet in 24 hours. Autopsy separately inspects repeated sizes in recent trades.
2. **Buy/sell overlap.** At least half of unique wallets estimated to participate on both sides, based on buyer and seller counts.
3. **Volume concentration.** At least 70% of sampled volume attributed to the top five wallets. Available from the Autopsy trade sample.
4. **Turnover relative to reserve.** 24-hour USD volume at least ten times the reserve.
5. **Lack of participant expansion.** At least 70% of 24-hour wallets also present in the last six hours, with at least five wallets in 24 hours and at least one quarter of 24-hour volume in the last six hours. Pools younger than 24 hours are not scored, because their 6-hour and 24-hour windows overlap.

Anomaly Score is a count of triggered signals. Snapshot classification uses aggregate evidence, and Autopsy can add trade-level concentration. Manipulation is not proven. Confidence and prediction claims require calibration.

### Exit Capacity

Screener sizes a $1K reference position against each main pool reserve. Autopsy compares the estimated value of a holder position to the main pool reserve. It uses the largest reported top holder that is not a liquidity account when available and can fall back to an estimated average top-ten position from metadata. The ratio yields High at up to 10%, Medium at up to 35%, Low above that and Unknown when inputs are insufficient. Route, fees and actual pool depth affect execution.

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
