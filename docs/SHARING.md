# Sharing research

A share gives an analyst a finding they can ask a colleague to check and gives a writer evidence they can cite. The reader should be able to say what changed, over which window, and where to check it. Start with one of the [four questions of a visit](PRODUCT_FOCUS.md#one-visit-four-questions). Choose the finding someone would send to a specific reader and the action it helps that reader take.

## 🧭 What people share

| Screen | What people can share | Why they would send it |
| --- | --- | --- |
| **Market Pulse** | Hot by liquidity, largest USD reserve gain and loss, reserve change by DEX, Liquidity Flow track record, Move Confirmation, Daily Research | Send a backed pool for closer inspection, identify where reserve gains and losses were concentrated, or put a market claim in context with its observed follow-up. |
| **Lifecycle Feed** | Metrics at a move, trading around a move, pool depth, Golden checks, State Durability, reserve change, market liquidity leaders and reserve change by DEX | Give a reader the rule and the reserve, volume or trades behind a transition. Use the trading card when they ask how concentrated the volume was, or share the market context to show where the biggest reserve changes occurred. |
| **Token Screener** | Token Card, reserve change, Golden checks, pool depth and depth rank from the selected token, plus the filtered DEX map | Send the rank when a colleague needs to compare the token with plausible peers. Send the map when they want to see which venues account for the selected market's reserve and where that reserve changed. |
| **Token Autopsy** | Token Card, Wallet Map, Liquidity Flow, historical 24h outcomes, State Durability, pool depth, Golden checks | Show the specific evidence someone asked for. Examples include which wallets accounted for the observed volume, how the reserve changed, and how often comparable historical states held. |
| **Wallet Check** | Public state or recorded move and same-pool reserve comparison from a holding with stored evidence | Explain why a token deserves a closer look using public pool and lifecycle evidence. The card has no connected or pasted wallet address, holding size, position value or portfolio grade. |
| **Survival Study** | Filtered cohort study and selected-age launchpad comparison | Give a writer a cohort figure they can cite with its scope and classified sample, or ask a researcher to inspect why launch cohorts differ. |
| **Daily Research** | Published edition, trending Zombie share, liquidity trend and launchpad comparison as PNG and X draft, plus X thread and Markdown brief | Give a researcher a dated market recap to quote, or publish a longer explanation with the evidence and attribution intact. |

## Export catalog

Each row documents one export, with all entry points that reuse it. Rows below are implemented. Topic keys come from [shared/share.ts](../shared/share.ts). The [share models](../server/media/card.ts) assemble the evidence, and the [share contract](#share-card-and-x-draft) describes their field selection. The [wording rules](GENERATED_TEXT.md#wording-rules) apply to each published claim.

| Export / topic | Entry point | Question the reader can answer | PNG visual and required context | Link opens |
| --- | --- | --- | --- | --- |
| **Hot by liquidity** · `hot` | Market Pulse · **Share hot pools** | Which backed pool is worth opening to inspect its activity and reserve? | Five individual heat checks for the lead pool, reserve change and 24h activity, plus the ranking and backed-pool denominator. Draft leads with the pool and includes its reserve and volume when they fit. | Market Pulse · Hot by liquidity at the selected snapshot. |
| **Liquidity leaders** · `leaders` | Market Pulse · **Share biggest gain and loss**<br>Lifecycle Feed · **Share liquidity leaders** | Where did the main-pool USD reserve gain or lose the most? | Paired before/after bars for the two leaders, actual window and flow mix. A USD leader can read Steady under the percentage-based flow rule. | Market Pulse · Liquidity map at the selected snapshot. |
| **Reserve change by DEX** · `venues` | Market Pulse · Liquidity map · **Share DEX reserve change**<br>Lifecycle Feed · Market context | Which venues account for the largest reserve gains and losses over the measured window? | Diverging USD bars on one scale. Each lane gives earlier and later reserve for the pools read twice, with the main gain and loss in the draft. | Market Pulse · Reserve by DEX at the selected snapshot. |
| **Liquidity Flow track record** · `track` | Market Pulse · **Share flow track record** | What happened to tokens after earlier Inflow, Steady or Outflow readings? | Comparable active/faded bars among tokens read again, with count, unread count and elapsed horizon. The draft can compare Outflow and Inflow as counts. | Market Pulse · Liquidity Flow track record at the selected snapshot. |
| **Move Confirmation** · `confirm` | Market Pulse · **Share move confirmation** | How many recorded transitions held at the first later observation in this view? | Held, moved on and went back bars by transition. The headline and draft give held out of moves read again, and the window labels pending outcomes separately. | Market Pulse · Move Confirmation with snapshot, scope and window start restored. |
| **Token Card** · default token export | Market Pulse · **Share move**<br>Token Autopsy · **Share Token Card** | Which state or recorded move deserves a closer look, and what evidence explains it? | State chips and the recorded rule. A move can add before/at metrics and its later outcome. When included, Exit Capacity carries the reserve-estimate notice. | Token Autopsy at the selected snapshot and move when supplied. |
| **Metrics at the move** · `move-metrics` | Lifecycle Feed move tile · **Share move**<br>Wallet Check · **Share public card for $TOKEN** in a holding row or **Share public token evidence** in its preview (a dialog on narrow screens) when a move is available | What was different when the state changed? | Up to three changed metric pairs from the tile, arranged as before/at readings beside the recorded rule and next outcome when available. The X draft leads with the timestamped transition and adds the rule and pairs as space allows. | Token Autopsy · Move verdict for the pinned move. |
| **Trading around the move** · `move-trading` | Lifecycle Feed move tile · **Share trading** | Did the busiest wallets account for more or less of observed volume around the move? | Two sample bars show the top five share, with trade counts, USD volume and share from wallets that traded both sides. If there is no comparable split, show one Wallet Map sample with its own window or stored pool measures with a coverage note. | Token Autopsy · Trading Structure for the pinned move. Attach the downloaded PNG to preserve the trade read. |
| **Snapshot finding** · `snapshot` | Token Screener row and selected-token preview · **Share Token Card**<br>Token Screener tile footer · **Share**<br>Wallet Check · **Share public card for $TOKEN** in a holding row or **Share public token evidence** in its preview (a dialog on narrow screens) when the token has a stored state | What explains the state at this snapshot? | The stored state reason, plus the same snapshot's main-pool reserve, volume and wallets. | Token Autopsy · Rule audit for the selected snapshot. |
| **Wallet Map** · `wallets` | Token Autopsy · **Wallet map** and decision strip → **Who trades it** | Which observed wallet group accounted for the volume in this trade window? | Scatter of the busiest wallets by net side and log-scaled volume, plus a stacked volume bar by observed behavior. Include the trade interval and sample counts. | Token Autopsy · Wallet map. The PNG keeps the trade read used for the export. |
| **Liquidity Flow** · `liquidity` | Token Autopsy decision strip, Token Screener preview, Lifecycle Feed · **Active tokens losing liquidity**<br>Wallet Check · holding detail **Share pool reserve change** | How did the same main pool's reserve change over the measured window? | Before/after reserve bars, signed change and elapsed hours. Include price or depth evidence when available. | Token Autopsy · Liquidity in or out at the selected snapshot. |
| **24h outcomes** · `outcome` | Token Autopsy decision strip | What became of observed tokens a day after their first reading in this state? | Stacked destination states with a denominator and horizon. Comparable pool depth and the selected token's own earlier reading appear when available. | Token Autopsy · Historical state outcomes. |
| **State Durability** · `durability` | Token Autopsy decision strip, Lifecycle Feed · **Active states that held longest** | How consistently has this token read the same state across recent snapshots? | A strip of state blocks with one per stored observation, dates, current state count, and the rule evidence when available. | Token Autopsy · Does the state hold? |
| **Pool depth** · `depth` | Token Autopsy and Token Screener · **How deep is its pool?**<br>Lifecycle Feed move tile · **Pool depth** | How large is the reference position relative to the observed main reserve? | Reserve bars by pool and a reference-position meter. Label the reserve source and include “estimate by reserve.” | Token Autopsy · Pool depth. The PNG keeps the supplemental pool read if the export used it. |
| **Depth rank in category** · `category` | Token Screener selected-token preview · **Share depth rank** | Is this pool deep for its own sector or launchpad, and how much volume trades against that reserve? | Rank out of all eligible peers, reserve/turnover scatter with the selected token ringed, and its reserve, volume and wallet count. The plotted subset has a separate count. | Token Autopsy · Category map at the selected snapshot. |
| **Liquidity by DEX** · filtered map | Token Screener · **Share DEX map** | Which venues hold the reserve in my filtered view, and where did the observed reserve change? | DEX lanes, state-colored dots by main-pool reserve, current reserve and ~6h net with the paired-pool count in each lane. The post names the largest absolute net among the named lanes. | Token Screener · DEX map with public filters and snapshot restored. Attach the exported PNG to carry the chart. |
| **Golden checks** · `golden` | Token Autopsy rule audit, Token Screener preview, Lifecycle Feed · **Where large entries hold** | Which large entries still held and which Golden checks passed? | Stage, lifecycle state, held entries out of entries read, and a checklist with gaps. | Token Autopsy · Golden stage at the selected snapshot. |
| **Survival Study** · cohort | Survival Study · **Share Study** | What share of the observed launch cohort still trades? | Stacked cohort breakdown, classified count and launchpad figures when available. | Survival Study · Study Insight at the selected snapshot and filters. |
| **Launchpad Comparison** · `minAge` | Survival Study · **Share 7d+ comparison** (label follows selected age) | How many observed launches at least this old read Active, overall and by launch source? | Same age and filters as the screen. Comparable bars from 0–100%, with counts, rates and small samples labeled. Direct DEX stays a launch-source category. | Survival Study · Launchpad Comparison with snapshot, age and cohort filters restored. |
| **Daily Research** · published report | Daily Research · **Share edition**, **Copy X thread** or **Copy research brief**<br>Market Pulse · **Share Daily Research**, or **Save X draft** on the Daily Research card (saves the draft and PNG to Saved drafts) | What is the dated market finding, and what evidence can a writer cite? | The edition card pairs its title with publication reserve and 24h volume, prior-day deltas, the reserve series, and the stored Zombie-share and turnover evidence. The thread and Markdown carry the longer story. | The published Daily Research edition by report ID. |
| **Trending Zombie share** · `zombie` | Daily Research · **Share Zombie share** | How many CoinGecko trending Solana tokens read Zombie at publication? | A proportional bar distinguishes Zombie, other classified states and Unknown. The publication evidence preserves the prior-day comparison when available. The heuristic notice appears on the PNG and in the draft. | Published edition · Zombie share at `#edition-zombie-share`. |
| **Trending liquidity and volume** · `trend` | Daily Research edition · trend block share | How did reserve and 24h volume of trending Solana pools change across the edition's days of snapshots? | Before/now reserve and 24h volume with the days covered and the notice that CoinGecko trending membership can change between snapshots. | Daily Research edition at `#edition-trend`. |
| **Launchpad survival by age** · `cohorts` | Daily Research edition · **Launchpad survival by age** share | How many observed launches of a given age still read Active, by launchpad? | Active out of classified launches per launchpad and age group, with the notice that age groups overlap. | Daily Research edition at `#launchpad-survival`. |

## 🎨 Design and wording

| Layer | Design rule |
| --- | --- |
| **Share action** | Put the action in the evidence block's header or beside the specific row. Use a text label such as **Share hot pools** in roomy layouts. Give a compact icon an accessible name that identifies the finding. |
| **PNG headline** | Lead with a short research question and answer it immediately with the scoped finding. At feed size, the 1200 × 675 cover prioritizes the hook and the subject. The full image carries the chart and context. The same artwork serves PNG downloads and social previews. |
| **Chart** | Match the chart to the question: paired bars for before/after reserve, a scatter for wallet sides, a stack for a cohort breakdown, a sequence for state history, and a meter for position against reserve. Label quantities and direction in text as well as color. |
| **Context and footer** | Include the observation time in UTC, CoinGecko attribution, and the denominator, scope or measured window when they affect interpretation. Label a separate pool or trade read with its own scope or time. Keep required notices readable in the shared image. |
| **X draft** | Put the finding first, add the most useful evidence that fits, then keep the timestamp, attribution, required caveats and space for the public evidence URL within 280 characters. **Open X draft** opens the text. **Export PNG** supplies the image to attach. |
| **Interpretation** | Use precise observed wallet groups and reserve changes. Historical cohorts use counts such as `k of n`. Keep heuristic heat and Zombie signals distinct from lifecycle outcomes. Keep Exit Capacity tied to a position and a reserve. |

Use emoji as navigation in this guide. Analytical cards use chart marks, state chips and text labels to convey meaning. A finding should still make sense when the image is cropped from the app and sent on its own.

### Long-tail cover system

The cover header uses the same [Token Pulse avatar](../web/public/assets/token-pulse-avatar.png) as the app and README.

The reader wants to know whether a token still trades, what supports that activity and what happened at later observations. Each hook asks one piece of that question. The first line draws attention to the relevant uncertainty. The finding beneath it answers with observed evidence. Historical comparisons name the horizon and sample. Zombie readings describe heuristics and manipulation remains unproven.

- **Composition.** Use a wide 16:9 frame with one question on the left and one visual subject on the right. Keep both inside the post frame. Use three levels of type for the hook, answer and evidence. Leave whitespace around the hook and keep the brand, timestamp and attribution at the edges. [YouTube thumbnail and title tips](https://support.google.com/youtube/answer/12340300) · [NN/g on visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)
- **Identity.** Use the stored token artwork for one-token findings and the two observed leaders for reserve comparisons. A missing or slow image falls back to the token’s monogram. The ring uses the recorded lifecycle state color, with the state printed in text on token cards. Aggregate covers use a research motif and the measured chart.
- **Evidence.** Preserve the finding, coverage and references used by the share flow. Concentration uses observed trade samples, capacity uses a reserve estimate and follow-up uses measured observations. Review the hook and the evidence together at feed size and at full resolution. YouTube’s own comparison tool evaluates thumbnails with watch time. Token Pulse’s cover audit checks legibility and evidence fidelity. [YouTube thumbnail experiments](https://support.google.com/youtube/answer/16391400)

| Export | Cover hook | Visual subject |
| --- | --- | --- |
| Hot by liquidity | Activity with reserve behind it? | Lead token and heat checklist |
| Liquidity leaders | Where did reserve move? | Gain and loss avatars and before/after reserve |
| Reserve change by DEX | Which DEX gained reserve? | Diverging reserve changes |
| Liquidity Flow track record | What followed the reserve move? | Active and faded outcome bars |
| Move Confirmation | Which moves held up? | Held, advanced and reverted tracks |
| Token Card | What keeps it trading? | State ring and recorded readings |
| Token Card with a move | Why did the state change? | Same token with the previous and new state chips |
| Metrics at the move | What changed at the move? | Token and recorded pairs |
| Trading around the move | Who drove the move? | Token and comparable wallet samples when available |
| Snapshot finding | Activity backed by depth? | Token and the reserve, volume and wallet reading |
| Wallet Map | Who made the volume? | Token and wallet-side scatter |
| Liquidity Flow | Is liquidity leaving? | Token and before/after same-pool bars |
| 24h outcomes | What held a day later? | Token and historical destination states |
| State Durability | Has the state held? | Token and sequence of observed states |
| Pool depth | How much can the pool absorb? | Token and reference-position meter |
| Depth rank in category | Deep for its peers? | Token and highlighted peer rank |
| Liquidity by DEX | Where is reserve concentrated? | Reserve map grouped by venue |
| Golden checks | Did large entries hold? | Token and entry/coverage checks |
| Survival Study | Which launches still trade? | Stacked cohort states |
| Launchpad Comparison | Which launch sources held up? | Comparable launch-source rows |
| Daily Research | What changed in the long tail? | Publication reserve timeline and trading evidence |
| Trending Zombie share | How many tokens read Zombie? | Zombie, classified and Unknown segments |
| Trending liquidity and volume | Is reserve keeping up? | Two timelines with prior and current readings |
| Launchpad survival by age | How does survival vary with age? | Age-by-launch-source grid |

### Cover examples

The following covers use the **2026-12-15 14:56 UTC** CoinGecko snapshot. [Format check](VALIDATION_CASES.md#format-check)

| Market Pulse | Lifecycle Feed |
| --- | --- |
| [![Liquidity leaders showing UGR gained $168.3K and GTR lost $198.1K over 6.1 hours](screenshots/share-cover-market.png)](screenshots/share-cover-market.png) | [![PENGUIN moved from Declining to Alive, with its earlier and later reserve, volume and trades](screenshots/share-cover-lifecycle.png)](screenshots/share-cover-lifecycle.png) |

| Token Screener | Token Autopsy |
| --- | --- |
| [![Filtered DEX map showing $2.1B in Solana pool reserve across 1,306 tokens](screenshots/share-cover-screener.png)](screenshots/share-cover-screener.png) | [![PENGUIN’s transition from Declining to Alive, with the recorded rule and market changes](screenshots/share-cover-autopsy.png)](screenshots/share-cover-autopsy.png) |

| Survival Study | Daily Research |
| --- | --- |
| [![Seven-day launch-source comparison with the Active count and cohort size](screenshots/share-cover-survival.png)](screenshots/share-cover-survival.png) | [![Daily Research reports 11 of 94 trending Solana tokens reading Zombie at 22:31 UTC](screenshots/share-cover-research-zombie.png)](screenshots/share-cover-research-zombie.png) |

The Daily Research example uses the **2026-12-15 22:31 UTC** edition.

### Earlier verified card examples

These exports use the **2026-12-15 14:56 UTC** CoinGecko snapshot. The PENGUIN trading cards show a supplemental sample through **15:25 UTC**. [Format check](VALIDATION_CASES.md#format-check)

| Why send it | PNG | Example X draft excerpt |
| --- | --- | --- |
| Explain PENGUIN’s move from Declining to Alive | [![Move card showing PENGUIN’s reserve rising from $153K to $156.6K](screenshots/share-feed-move-metrics.png)](screenshots/share-feed-move-metrics.png) | “1,635 wallets made 7,277 trades in 24h. Pool reserve: $153K → $156.6K.” |
| Show who accounted for observed volume in the trade sample | [![PENGUIN wallet scatter and group shares showing buy-only wallets accounted for 56% of observed volume](screenshots/share-feed-move-trading.png)](screenshots/share-feed-move-trading.png) | “56% of observed volume came from buy-only wallets, across 200 trades.” |

| What to send | PNG | Example X draft excerpt |
| --- | --- | --- |
| A backed pool that merits inspection | [Hot by liquidity](screenshots/share-pulse-hot.png) | “$LAST led Hot by liquidity: 5 of 5 signals, Alive state. 8 of 70 backed pools qualified.” |
| The largest reserve changes by token | [Liquidity leaders](screenshots/share-pulse-leaders.png) | “Biggest gain: $UGR +$168.3K. Biggest loss: $GTR −$198.1K.” |
| Where reserve gains and losses concentrated | [Reserve change by DEX](screenshots/share-pulse-venues.png) | “PumpSwap: +$276.59K across 57 pools. Pump.fun: −$706.99 across 4 pools.” |
| A comparison of earlier flow groups | [Liquidity Flow track record](screenshots/share-pulse-track.png) | “5 of 8 tokens read again 12.1h after Outflow were Declining, Zombie or Dormant. Faded after Inflow: 4 of 6 read again.” |
| A next-snapshot check on the market’s moves | [Move Confirmation](screenshots/share-pulse-confirm.png) | “180 of 240 Solana moves held at the next snapshot (All observed).” |

| Market liquidity | Token participation |
| --- | --- |
| [![Liquidity leaders card showing UGR’s reserve gain, GTR’s reserve loss, and the flow mix](screenshots/share-reserve-leaders.png)](screenshots/share-reserve-leaders.png) | [![PENGUIN Wallet Map showing net side and volume for sampled wallets, alongside their observed volume shares](screenshots/share-wallet-map.png)](screenshots/share-wallet-map.png) |

| Category depth rank | DEX liquidity map |
| --- | --- |
| [![TRUMP ranks seventh among 203 Direct DEX tokens, with its scatter marker and snapshot metrics](screenshots/share-screener-category.png)](screenshots/share-screener-category.png) | [![Direct DEX map of 203 tokens across seven venues, with reserve and six-hour change for paired pools](screenshots/share-screener-dex-map.png)](screenshots/share-screener-dex-map.png) |

#### Wallet Check, Daily Research and Survival Study

These PNGs were exported from the app at the **2026-12-15 14:56 UTC** CoinGecko snapshot. Select an image to inspect the full card. [Format check](VALIDATION_CASES.md#format-check)

| When to send it | PNG | Evidence to check |
| --- | --- | --- |
| A token’s trading pattern merits a second read | [![HAMX reads Zombie, with 24h volume at 128.4 times its pool reserve and 9.5 trades per wallet](screenshots/share-wallet-public.png)](screenshots/share-wallet-public.png) | The recorded Zombie reason and the public main-pool reading at the snapshot. |
| A large reserve change deserves a closer look | [![HAMX reserve fell 21% over 6.1 hours, from $33.38K to $26.28K, with price and depth contributions listed separately](screenshots/share-wallet-flow.png)](screenshots/share-wallet-flow.png) | The same pool before and at the wallet check’s snapshot. The price component explains most of the USD change. |
| Cite the edition’s headline finding | [![12 of 96 CoinGecko trending Solana tokens read Zombie, with the other 84 classified separately and zero Unknown](screenshots/share-research-zombie.png)](screenshots/share-research-zombie.png) | The denominator, the prior-day difference when available, and the heuristic notice. |
| Brief a colleague on the market at publication | [![Daily Research edition with trending reserve and 24h volume versus the prior day, a reserve chart, and Zombie share and turnover evidence](screenshots/share-research-edition.png)](screenshots/share-research-edition.png) | The dated figures, chart and evidence behind the headline. |
| Compare launch sources at a common age | [![At 7 days or older, 15 of 225 launches read Active, including 6 of 191 Pump.fun launches and 9 of 28 Direct DEX launches](screenshots/share-survival-age.png)](screenshots/share-survival-age.png) | The selected age and launch window, each eligible sample size, and rows below the minimum. |

## Share card and X draft

<details>
<summary>Share model, card and post field contracts</summary>

The [export catalog](#export-catalog) identifies each topic and its entry points. The contract below details how exports preserve the selected calculation and recorded evidence.

The lifecycle card and post present the observed change, the rule or signal behind it and, when relevant, the position against the pool reserve.

A token share is built once by `tokenShareModel` in [card.ts](../server/media/card.ts) and then drawn, so the PNG, the X draft and the share dialog read one model. Its invariants are tested in [share.test.ts](../test/share.test.ts):

- **A move is told as recorded.** With a move in focus (the pinned move, else the last move into the current state), the headline, the X draft and the first card column print the reason stored with the move (`transitions.reason`) and the card prints the metric pairs stored with it. No figure of a later snapshot's metrics appears under the move's direction and time. Example (MET, Alive → Declining at 2026-12-14 01:49 UTC): the draft says −51%, as recorded, even when the 02:21 snapshot reads −56%.
- **The grade is a chip.** A Golden, Clean or Revival grade of the snapshot viewed never replaces the move as the headline or the first column.
- **How the move did.** The draft names how the move held when State Durability measures that same move: `POST_RUN_HELD` (later snapshots and hours), `POST_RUN_PENDING`, `POST_RUN_REVERTED`, `POST_RUN_ONWARD`. A later move is named with `POST_LATER` instead.
- **No empty position.** Without a holder estimate the card and the draft size the reference position (`POST_EXIT_PROBE`, "$1K reference" meter) and never print Exit Unknown. Exit Capacity is optional on a move draft and joins only when the move, its rule and its outcome fit.

- **Token card, move** (`tokenShare` in [card.ts](../server/media/card.ts)). Headline `CARD_HEAD_MOVE`: the move, its time and the main clause of the recorded reason. Under it `CARD_DEK_LATER` or the State Durability line. Columns: Why the rule fired (the whole recorded reason), What changed in the market (`questions.lead` and the other answers, only for the move the page explains), Recorded at the move (stored metric pairs), then the Exit Capacity meter if a column is free.
- **Token card, state.** `CARD_HEAD_ZOMBIE` (signal count and reserve), `CARD_HEAD_GOLDEN`, `CARD_HEAD_WATCH_GRADE` or `CARD_HEAD_STATE`; up to three fired signals or the rule reason or the Golden checks; the holder Exit Capacity meter, else the reference meter.
- **Token post, move.** `POST_TOKEN_MOVE` (without the time when the move is the snapshot's own, `POST_TOKEN_MOVE_TIME` with the time only when the date is the snapshot's) or `POST_TOKEN_MOVE_ZOMBIE`; `POST_LATER`; `POST_RULE` with the recorded reason, shortened to its first sentence or main clause (`POST_RULE_SHORT`) only when the post would not fit; `POST_RUN_*`; optional `POST_MARKET`; optional `POST_EXIT*` or `POST_EXIT_PROBE`; the Zombie notice; `SNAPSHOT`.
- **Token post, state.** `POST_TOKEN_ZOMBIE` (state, signal count and the state before the move) or `POST_TOKEN_STATE`; `POST_WHY` (required outside Zombie: the rule reason; optional for Zombie: the strongest fired signal); `POST_EXIT` with "estimate by reserve", `POST_EXIT_SHORT` when the full line would leave no room for the page link, or `POST_EXIT_PROBE` without a holder estimate; the Zombie notice; `SNAPSHOT`. The PNG carries the full position figures.
- **Survival card and post.** `CARD_HEAD_COHORT`, a stacked bar of the three shares, the takeaways with caveats drawn quieter, and the alive rate by launchpad with its classified n. The post is `POST_COHORT`, optional `POST_TAKEAWAY` (first finding), `NOTE_COHORT`, optional filters and `SNAPSHOT`.
- **Daily Research card and post.** The stored title, reserve and 24h volume with prior-day change, a reserve series ending at publication, and the stored Zombie-share and turnover evidence. The post (`researchPost`, served as `share` on `/api/research/:id`) is `POST_RESEARCH`, optional `POST_WATCH` and one evidence line, the Zombie notice and `SNAPSHOT`.

The focused cards reuse the following screen reads. A topic with missing evidence returns 404 from its share route.

| Card | Reading used in PNG and X |
| --- | --- |
| Screener depth rank and DEX map | The rank uses the full set of observed sector or launchpad peers with positive reserve, while the plot uses `depthMap.peerTokens` and keeps the selected token. The DEX map uses the same filtered mints and venue aggregation as the screen. Reserve sums use all plotted rows, while net change uses only paired reserve readings. |
| Screener snapshot finding | The stored reason and main-pool metrics of the selected Screener row. The X draft uses the full reason or its first metric clause when space is limited. |
| Lifecycle Feed move metrics and trading | Move metrics use the changed pairs stored with the pinned event. Trading uses the comparable split in Trading Structure, with the printed interval of each sample, or a single Wallet Map read. When wallet-level evidence is unavailable, it uses before/at Trading Structure aggregates and discloses the gap. |
| Wallet Check · public token evidence and Liquidity Flow | The request uses the mint and the wallet check’s snapshot ID. It opens Metrics at the move when the holding has a recorded move and Snapshot finding otherwise. The reserve export uses the public same-pool pair and state at that snapshot. |
| Survival Study · Launchpad Comparison | The headline uses the selected `ages[]` cell. The bars use `launchpadAges[].ages[]` at the same threshold. Small rows retain their sample counts and withhold rates. |
| Daily Research · Trending Zombie share | The share uses the exact snapshot behind the edition, including Unknown in the CoinGecko Trending denominator. The PNG also carries the edition’s stored Zombie-share evidence. |
| Hot by liquidity | The first ranked pool, its fired heat count and lifecycle state, and qualified pools out of the backed sample. The PNG adds volume, wallets, reserve and the leading rows. |
| Liquidity leaders | The largest positive and negative changes in main-pool USD reserve among classified tokens read twice, with the actual interval. These USD ranks can include Steady pools. The PNG charts earlier and current reserve for each leader and shows the count by flow class. |
| Reserve change by DEX | Paired reserve change in USD, drawn on the same signed axis for every displayed venue. The view and card show the positive and negative leaders followed by the remaining largest absolute changes. Each venue shows the paired pool count. |
| Liquidity Flow track record | Historical read-again count after Inflow, Steady and Outflow. Faded means Declining, Zombie or Dormant. The draft leads with Outflow when its outcome is available. |
| Move Confirmation | Held, moved-on and reverted counts at the next observation. The export preserves the Market Pulse scope and start time passed by the confirmation block. Pending outcomes stay outside the read-again denominator. |
| Wallet map | Trade-window volume by wallet group and the busiest wallets plotted by net side and log-scaled volume. The PNG names the trade interval and the sample; the draft names the group with the largest observed share and the trade count. |
| Liquidity Flow | The same main pool's reserve before and at the selected observation with signed change and elapsed hours. The PNG includes the price/depth reading when available. |
| 24h outcomes and State Durability | The first-reading cohort's historical outcome counts, or this token's own recent state sequence and durability evidence. |
| Pool depth and Golden checks | The reference position's share of the main reserve and Exit Capacity, or the count of large entries still held and the observed Golden checks. Pool depth identifies whether the reserve came from the snapshot or a supplemental pool read. |

Cards highlight marked values and carry CoinGecko attribution and snapshot time. Posts use plain text. `fitPost` in [share.ts](../shared/share.ts) reserves space for the CoinGecko footer and an evidence link. The share dialog adds the footer and attaches a public link when available.

</details>

## 🧪 How to add or revise an export

1. **Name the reader and their next action.** For example, a writer wants a denominator for a cohort claim, or an analyst wants a colleague to rerun the reserve comparison. If an existing card answers the same question, add the entry point to its row.
2. **Add one catalog row.** Fill the export/topic, exact UI entry point, reader's question, PNG visual and required context, and evidence destination. Update the screen summary when what people can share changes. Put proposals below as planned until the full path ships.
3. **Trace the claim.** Name its server model and input in Methodology when the reading changes. Add analytical wording to [templates.ts](../server/copy/templates.ts). Pin the observation or report and the move when one is named. Preserve study filters. Document any supplemental read or archive limitation.
4. **Verify the handoff.** Open the share action from its normal screen, inspect the actual PNG at preview size, and compare the draft, chart and linked evidence. Check the draft with the footer and public URL included. Check the public preview where supported and record the result in [Format check](VALIDATION_CASES.md#format-check).

Use this row when adding a distinct export:

```markdown
| **Name** · `topic` | Screen · exact label | What can this reader check or decide? | Chart, metric, comparison, scope, time and caveat | Screen · evidence anchor and snapshot, move, report or filters |
```

### Planned exports

Add a proposal here with its intended reader, the evidence available and the decision it supports. Move it into the catalog when a reader can open its export and follow the evidence link.

## 🏁 What judges can verify

| Criterion | Verification |
| --- | --- |
| **Usefulness** | Open a move from Lifecycle Feed. Its recipient can check the rule and next-snapshot outcome. |
| **CoinGecko data at work** | Open Liquidity leaders and compare the reserve figures, interval and CoinGecko attribution with Market Pulse. |
| **Execution** | Open a draft, export its PNG, and follow its evidence link to the matching observation. |
| **Solana integration** | Start from a Wallet Check holding. Share its public token evidence and follow the Solana pool, mint or transaction evidence in Autopsy. |
| **Design & demo** | Follow the [three-minute demo](../README.md#demo) from a market finding to its token, wallet context and Daily Research export. |
