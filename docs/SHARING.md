# Sharing research

A share gives an analyst a finding they can ask a colleague to check and gives a writer evidence they can cite. The reader should be able to say what changed, over which window, and where to check it. Start with one of the [four questions of a visit](PRODUCT_FOCUS.md#one-visit-four-questions). Choose the finding someone would send to a specific reader and the action it helps that reader take.

## 🧭 What people share

| Screen | What people can share | Why they would send it |
| --- | --- | --- |
| **Market Pulse** | Hot by liquidity, largest USD reserve gain and loss, Liquidity Flow track record, Daily Research | Point a colleague to where trading picked up on a backed pool, flag where reserve fell, or check what became of earlier flows before citing today's reading. |
| **Lifecycle Feed** | One recorded move, Golden checks, State Durability, a token's reserve change, market-wide liquidity leaders | Ask someone to check the rule behind a transition, show that a state survived several readings, or flag a reserve loss while the token still trades. |
| **Token Screener** | Token Card, reserve change, Golden checks, pool depth and depth rank from the selected token, plus the filtered DEX map | Send the rank when a colleague needs to compare the token with plausible peers. Send the map when they want to see which venues account for the selected market's reserve and where that reserve changed. |
| **Token Autopsy** | Token Card, Wallet Map, Liquidity Flow, historical 24h outcomes, State Durability, pool depth, Golden checks | Show the specific evidence someone asked for. Examples include which wallets accounted for the observed volume, how the reserve changed, and how often comparable historical states held. |
| **Wallet Check** | Public Token Card from a holding with a stored observation | Explain why a token deserves a closer look using public pool and lifecycle evidence. The card has no connected or pasted wallet address, holding size, position value or portfolio grade. |
| **Survival Study** | Filtered cohort study | Give a writer a cohort figure they can cite with its scope and classified sample, or ask a researcher to inspect why launch cohorts differ. |
| **Daily Research** | Published edition as PNG and X draft, X thread, Markdown brief | Give a researcher a dated market recap to quote, or publish a longer explanation with the evidence and attribution intact. |

## Export catalog

Each row documents one export, with all entry points that reuse it. Rows below are implemented. Topic keys come from [shared/share.ts](../shared/share.ts). The [share models](../server/media/card.ts) assemble the evidence, and [Methodology](METHODOLOGY.md#share-card-and-x-draft) owns the definitions and wording rules.

| Export / topic | Entry point | Question the reader can answer | PNG visual and required context | Link opens |
| --- | --- | --- | --- | --- |
| **Hot by liquidity** · `hot` | Market Pulse · **Share hot pools** | Where did trading pick up on a backed pool? | Ranked pool cards with fired heat signals, state, 24h volume and wallets, reserve, and qualified pools out of backed pools read. | Market Pulse · Hot by liquidity at the selected snapshot. |
| **Liquidity leaders** · `leaders` | Market Pulse · **Share biggest gain and loss**<br>Lifecycle Feed · **Share liquidity leaders** | Where did the main-pool USD reserve gain or lose the most? | Paired before/after bars for the two leaders, actual window and flow mix. A USD leader can read Steady under the percentage-based flow rule. | Market Pulse · Liquidity map at the selected snapshot. |
| **Liquidity Flow track record** · `track` | Market Pulse · **Share flow track record** | What happened to tokens after earlier Inflow, Steady or Outflow readings? | Bars by earlier flow, with faded counts out of tokens read again and the elapsed horizon. | Market Pulse · Liquidity Flow track record at the selected snapshot. |
| **Token Card** · default token export | Market Pulse and Lifecycle Feed · share a move<br>Token Autopsy and Wallet Check · **Share Token Card** | Which state or recorded move deserves a closer look, and what evidence explains it? | State chips and the recorded rule. A move can add before/at metrics and its later outcome. When included, Exit Capacity carries the reserve-estimate notice. | Token Autopsy at the selected snapshot and move when supplied. |
| **Snapshot finding** · `snapshot` | Token Screener row and side panel · **Share Token Card** | What explains the state in this Screener row? | The stored state reason, plus the same snapshot's main-pool reserve, volume and wallets. | Token Autopsy · Rule audit for the selected snapshot. |
| **Wallet Map** · `wallets` | Token Autopsy · **Who trades it** and **Wallet map** | Which observed wallet group accounted for the volume in this trade window? | Scatter of the busiest wallets by net side and log-scaled volume, plus a stacked volume bar by observed behavior. Include the trade interval and sample counts. | Token Autopsy · Wallet map. The PNG keeps the trade read used for the export. |
| **Liquidity Flow** · `liquidity` | Token Autopsy decision strip, Token Screener preview, Lifecycle Feed · **Active tokens losing liquidity** | How did the same main pool's reserve change over the measured window? | Before/after reserve bars, signed change and elapsed hours. Include price or depth evidence when available. | Token Autopsy · Liquidity in or out at the selected snapshot. |
| **24h outcomes** · `outcome` | Token Autopsy decision strip | What became of observed tokens a day after their first reading in this state? | Stacked destination states with a denominator and horizon. Comparable pool depth and the selected token's own earlier reading appear when available. | Token Autopsy · Historical state outcomes. |
| **State Durability** · `durability` | Token Autopsy decision strip, Lifecycle Feed · **Active states that held longest** | How consistently has this token read the same state across recent snapshots? | A strip of state blocks with one per stored observation, dates, current state count, and the rule evidence when available. | Token Autopsy · Does the state hold? |
| **Pool depth** · `depth` | Token Autopsy and Token Screener · **How deep is its pool?** | How large is the reference position relative to the observed main reserve? | Reserve bars by pool and a reference-position meter. Label the reserve source and include “estimate by reserve.” | Token Autopsy · Pool depth. The PNG keeps the supplemental pool read if the export used it. |
| **Depth rank in category** · `category` | Token Screener side panel · **Share depth rank** | Is this pool deep for its own sector or launchpad, and how much volume trades against that reserve? | Rank out of all eligible peers, reserve/turnover scatter with the selected token ringed, and its reserve, volume and wallet count. The plotted subset has a separate count. | Token Autopsy · Category map at the selected snapshot. |
| **Liquidity by DEX** · filtered map | Token Screener · **Share DEX map** | Which venues hold the reserve in my filtered view, and where did the observed reserve change? | DEX lanes, state-colored dots by main-pool reserve, current reserve and ~6h net with the paired-pool count in each lane. The post names the largest absolute net among the named lanes. | Token Screener · DEX map with public filters and snapshot restored. Attach the exported PNG to carry the chart. |
| **Golden checks** · `golden` | Token Autopsy rule audit, Token Screener preview, Lifecycle Feed · **Where large entries hold** | Which large entries still held and which Golden checks passed? | Stage, lifecycle state, held entries out of entries read, and a checklist with gaps. | Token Autopsy · Golden stage at the selected snapshot. |
| **Survival Study** · cohort | Survival Study · **Share Study** | What share of the observed launch cohort still trades? | Stacked cohort breakdown, classified count and launchpad figures when available. | Survival Study with the selected filters. |
| **Daily Research** · published report | Daily Research · **Share brief**, **Copy X thread** or **Copy research brief**<br>Market Pulse · **Share Daily Research** | What is the dated market finding, and what evidence can a writer cite? | The edition card pairs its title with metrics, evidence and selected tokens. The thread and Markdown carry the longer story. | The published Daily Research edition by report ID. |

## 🎨 Design and wording

| Layer | Design rule |
| --- | --- |
| **Share action** | Put the action in the evidence block's header or beside the specific row. Use a text label such as **Share hot pools** in roomy layouts. Give a compact icon an accessible name that identifies the finding. |
| **PNG headline** | Lead with the observable finding. Keep the subject, metric and direction readable at feed size. Use the 1200 × 675 card and the product's state palette. |
| **Chart** | Match the chart to the question: paired bars for before/after reserve, a scatter for wallet sides, a stack for a cohort breakdown, a sequence for state history, and a meter for position against reserve. Label quantities and direction in text as well as color. |
| **Context and footer** | Include the observation time in UTC, CoinGecko attribution, and the denominator, scope or measured window when they affect interpretation. Label a separate pool or trade read with its own scope or time. Keep required notices readable in the shared image. |
| **X draft** | Put the finding first, add the most useful evidence that fits, then keep the timestamp, attribution, required caveats and space for the public evidence URL within 280 characters. **Open X draft** opens the text. **Export PNG** supplies the image to attach. |
| **Interpretation** | Use precise observed wallet groups and reserve changes. Historical cohorts use counts such as `k of n`. Keep heuristic heat and Zombie signals distinct from lifecycle outcomes. Keep Exit Capacity tied to a position and a reserve. |

Use emoji as navigation in this guide. Analytical cards use chart marks, state chips and text labels to convey meaning. A finding should still make sense when the image is cropped from the app and sent on its own.

### Verified card examples

CoinGecko snapshot **2026-12-15 05:38 UTC**. The Wallet Map uses the trade window printed on the card. Select an image to inspect the full PNG. [Format check](VALIDATION.md#format-check)

| Market liquidity | Token participation |
| --- | --- |
| [![Liquidity leaders card showing UGR's earlier and current reserve, SPCX's reserve loss, and the flow mix](screenshots/share-reserve-leaders.png)](screenshots/share-reserve-leaders.png) | [![POIS Wallet Map showing the busiest wallets by net side and volume alongside the observed volume breakdown](screenshots/share-wallet-map.png)](screenshots/share-wallet-map.png) |

Token Screener examples from the **2026-12-15 07:09 UTC** CoinGecko snapshot.

| Category depth rank | DEX liquidity map |
| --- | --- |
| [![TRUMP ranks eighth among 205 Direct DEX tokens, with its scatter marker and snapshot metrics](screenshots/share-screener-category.png)](screenshots/share-screener-category.png) | [![Filtered DEX lanes with token dots, current reserve and six-hour net across paired pools](screenshots/share-screener-dex-map.png)](screenshots/share-screener-dex-map.png) |

## 🧪 How to add or revise an export

1. **Name the reader and their next action.** For example, a writer wants a denominator for a cohort claim, or an analyst wants a colleague to rerun the reserve comparison. If an existing card answers the same question, add the entry point to its row.
2. **Add one catalog row.** Fill the export/topic, exact UI entry point, reader's question, PNG visual and required context, and evidence destination. Update the screen summary when what people can share changes. Put proposals below as planned until the full path ships.
3. **Trace the claim.** Name its server model and input in Methodology when the reading changes. Add analytical wording to [templates.ts](../server/copy/templates.ts). Pin the observation or report and the move when one is named. Preserve study filters. Document any supplemental read or archive limitation.
4. **Verify the handoff.** Open the share action from its normal screen, inspect the actual PNG at preview size, and compare the draft, chart and linked evidence. Check the draft with the footer and public URL included. Check the public preview where supported and record the result in [Format check](VALIDATION.md#format-check).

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
| **Solana integration** | Start from a Wallet Check holding. Share its public Token Card and follow the Solana pool, mint or transaction evidence in Autopsy. |
| **Design & demo** | Follow the [three-minute demo](../README.md#demo) from a market finding to its token, wallet context and Daily Research export. |
