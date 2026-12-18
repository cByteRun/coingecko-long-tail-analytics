# Generated analytical text

The server turns deterministic rule codes and measured values into short reasons, coverage notices and publishable copy. Charts and tables carry their own values, axes and units. Use prose where it explains why a rule fired, qualifies the reading or makes it understandable outside the app. [Math spec](MATH_SPEC.md) traces the calculations, and [Sharing research](SHARING.md#share-card-and-x-draft) specifies the published evidence.

## Pipeline

[snapshot.ts](../server/snapshot.ts) stores an observation per mint. [classify.ts](../server/lifecycle/classify.ts) records its state and reason code. [render.ts](../server/copy/render.ts) fills and checks the matching entry in [templates.ts](../server/copy/templates.ts). Earlier observations without a code use `legacyCode()`; old reserve-drop reasons reuse stored wording when the baseline is absent. [Architecture](ARCHITECTURE.md#generated-text-storage) covers persistence.

## Code families

The registry defines every code and context. The lifecycle path uses `STATE_`, `SIG_` and `TRANS_` for reasons and evidence. The remaining families follow their owning calculation or export. Start with the calculation ID below and trace the corresponding API field to its renderer.

| Registry entries |
| --- |
| `STATE_`, `TRANS_`, `SIG_`, `EXIT_`, `AUTOPSY_`, `MKT_` |
| `COH_`, `EV_`, `PT_`, `WATCH_`, `STAND_`, `SURV_`, `UPD_`, `TRACK_` |
| `FEED_`, `NOW_`, `MARGIN_`, `GHOLD_`, `POOLS_`, `GOLD_` |
| `GFAIL_`, `GSTAGE_`, `STRUCT_`, `TRADERS_`, `SEG_`, `EVID_` |
| `SRC_`, `EVENT_`, `REVISIT_`, `ASK_`, `PIN_`, `DUR_` |
| `STORY_`, `CONF_`, `CTRL_`, `SCR_`, `FWD_`, `FLOW_` |
| `BRIEF_`, `LIQ_`, `COV_`, `WALLET_`, `WFLAG_`, `WGRADE_`, `WTREND_` |
| `LIMIT_`, `NOTE_`, `CARD_`, `COVER_`, `ATTRIBUTION`, `SNAPSHOT`, `POST_`, `SHARE_`, `PLAIN_`, `READ_`, `ANSWER_`, `HOLD_`, `CHANGE_`, `OFTEN_`, `BASIS_`, `POSITION_`, `BACK_`, `DEPTH_`, `PEER_` |
| `REG_`, `WHO_`, `NEXT_`, `HOT_` |

## Where each text appears

| Evidence | Context and API field | Reader-facing use |
| --- | --- | --- |
| [STATE-01](MATH_SPEC.md#state-01), [STATE-02](MATH_SPEC.md#state-02), [HIST-01](MATH_SPEC.md#hist-01) | `signal` → `signals[].evidence`; `state_reason` → `why` and transition `reason`; `transition` → details and metric pairs | Rule audit, Feed move reason and the move verdict under **Evidence** in pinned Token Autopsy. Keep the recorded reason and comparison window with the move. Token Screener keeps the recorded reason on the tile and uses the same lifecycle read in its side panel and narrow-screen dialog |
| [LIQ-01](MATH_SPEC.md#liq-01)–[LIQ-04](MATH_SPEC.md#liq-04) | `liquidity_flow`, `liquidity_hot`, `autopsy_answer` → flow text, `hot.rows[].text`, `answer.liquidity` | Liquidity Flow detail and Hot by liquidity. Market Pulse and the shared liquidity navigation on every screen use `GET /api/liquidity?fallback=1` in live views and the selected snapshot in pinned views. The desktop rail and mobile drawer show `text[0]` under Liquidity Flow and label the source snapshot in UTC. Market Pulse shows the UTC time of a prior readable snapshot when selected. Autopsy’s waterfall uses reserve history and shows the backing verdict, turnover and cutoff as fields. Recorded LP events have their own markers |
| [TRADE-02](MATH_SPEC.md#trade-02), [TRADE-03](MATH_SPEC.md#trade-03) | `autopsy_strip`, `autopsy_traders` → `who.text`, `traders.text`; Golden checks in `golden` | Who trades it shows group interpretation. Top wallets by volume uses caveats from `traders.text` and displays USD amounts in the table. Wallet map labels its coverage from `who.window` |
| [HIST-01](MATH_SPEC.md#hist-01), [HIST-02](MATH_SPEC.md#hist-02) | `feed_summary` → `text`; `autopsy_strip` → `outcome.text` | Explain when a move was read again and state the population and horizon on **{hours}h after reading {state}** in the Token Autopsy decision strip |
| [WALLET-01](MATH_SPEC.md#wallet-01), [EXIT-01](MATH_SPEC.md#exit-01) | `wallet_flag`, `wallet_liquidity` → `holdings[].flags[].text`, `liquidity.rows[].text` | Grade reasons and position share before and now, with coverage and estimate labels |
| [COHORT-01](MATH_SPEC.md#cohort-01), [COHORT-02](MATH_SPEC.md#cohort-02) | `research_now`, `report_*`, `report_update` → `now.text`, edition fields, `update.text` | Daily Research finding, evidence since publication, X thread and Markdown brief. The desktop rail and mobile drawer render the edition headline from `GET /api/pulse` → `research.title` beside a link to the edition evidence. |
| [POOL-03](MATH_SPEC.md#pool-03), [EXIT-01](MATH_SPEC.md#exit-01) | `autopsy_strip` → `depth.text` and `category.text` | The depth card shows reserve shares and USD Exit limits from fields. The pool-depth share can use the generated band caption. Category map beside pool depth keeps its coverage and peer comparisons. |
| [VAL-01](MATH_SPEC.md#val-01) | `pulse_forward` → `GET /api/proof/forward` → `forward.results[].text` | Proof & Trust shows the registered verdict. The schedule labels derive from the lock time window. `GET /api/pulse` retains the forward fields for API readers. `FWD_AGE_CONTEXT` explains the origin of the exploratory split in the selected grade’s `forward.results[].ageBreakdown` and the scope of the registered age hypothesis |
| [LIQ-01](MATH_SPEC.md#liq-01) | `SHARE_RESERVE_CARD` → `GET /api/tokens/:mint/share?topic=liquidity` → `png` | Liquidity Flow opens with the signed same-pool change and elapsed hours. X keeps the public token and before/after USD values with the same window. The mobile drawer and desktop rail show the public reserve evidence for the liquidity leaders. |
| [COHORT-01](MATH_SPEC.md#cohort-01) | `SHARE_STUDY_AGE*` → `GET /api/survival/share?minAge=…` → `headline`, `post`, `png` | Launchpad Comparison carries the selected minimum age, active counts, sample size and meaning of Active |
| [COHORT-02](MATH_SPEC.md#cohort-02) | `SHARE_EDITION_ZOMBIE`, `NOTE_ZOMBIE` → `GET /api/research/:id/share/zombie` → `headline`, `post`, `png` | Daily Research → Zombie share exports the publication denominator and heuristic notice |
| [Share catalog](SHARING.md#export-catalog) · [Cover hooks](SHARING.md#long-tail-cover-system) | `card_dek`, `x_post`, `notice` → `headline`, `dek`, `post`, `png` | Carry the selected observation or pinned move, coverage, UTC time and CoinGecko attribution into PNGs and X drafts. PNG-only `COVER_*` templates lead with a research question; the existing generated finding answers it above the scoped evidence. Move covers keep the state pair, move time, reason and before/at readings |

In Token Autopsy → **Exit Capacity** ([EXIT-01](MATH_SPEC.md#exit-01)), `exit.text` (`autopsy_exit`, `exit_comparison`) and `exit.holderBasis` (`exit_basis`) appear under **About this estimate**. When available, `exit.trend.text` (`exit_trend`) appears under **Has selling room changed?**.

### Context index

| Registry entries |
| --- |
| `signal`, `state_reason`, `transition`, `autopsy_event`, `autopsy_questions`, `autopsy_revisit` |
| `autopsy_evidence`, `state_short`, `liquidity_flow`, `liquidity_tag`, `liquidity_map`, `liquidity_hot` |
| `liquidity_pools`, `liquidity_track`, `exit_basis`, `exit_headline`, `exit_comparison` |
| `autopsy_exit`, `feed_summary`, `research_now`, `autopsy_margins`, `autopsy_answer`, `autopsy_strip` |
| `regime`, `golden_hold`, `autopsy_pools`, `autopsy_golden`, `golden_fail`, `golden_stage` |
| `autopsy_traders`, `autopsy_structure`, `autopsy_durability`, `autopsy_story`, `exit_trend` |
| `autopsy_pin`, `autopsy_source`, `pulse_headline`, `pulse_body`, `pulse_point`, `pulse_matters` |
| `pulse_brief`, `pulse_track`, `pulse_confirm`, `pulse_controls`, `screener_headline`, `pulse_forward` |
| `watch_coverage`, `watch_reason`, `pulse_flow`, `pulse_survival`, `pulse_segment`, `report_*` |
| `watch_check`, `watch_condition`, `watch_interest`, `watch_standout`, `watch_tag`, `watch_meaning` |
| `report_update`, `survival_*`, `wallet_headline`, `wallet_body`, `wallet_point`, `wallet_note` |
| `wallet_flag`, `wallet_liquidity`, `wallet_grade`, `wallet_reason`, `wallet_exit`, `card_dek` |
| `x_post`, `notice`, `read_what`, `read_why`, `read_position`, `read_tag` |
| `state_tag`, `state_plain` |


## Wording rules

1. **One registry.** Analytical wording lives only in [templates.ts](../server/copy/templates.ts). Each code and context pair appears once, with one or more weighted variants.
2. **Typed slots.** Values enter text through `slot.usd`, `pct`, `pp`, `points`, `change`, `count`, `x`, `num`, `text`, `ticker` or `time`, and one formatter prints them. Parameters such as `{{zombie_score}}` are slots as well.
3. **Fullest variant first.** Among variants whose slots are all filled, the one using the most slots wins. A weighted FNV-1a hash of code, context and seed breaks ties. No qualifying variant means no clause.
4. **Checked before use.** A clause with an empty value, a number that is not a slot value or a forbidden word is dropped and logged. Literal digits are allowed only in windows (`24h`), survival days (`D30`) and top-N groups (`Top-5`).
5. **Required notices.** Zombie reasons give the fired signal count and supporting evidence. Exit text says "estimate by reserve". Cohort text names its classified sample. Posts carry the snapshot time and end with the CoinGecko footer.
6. **Never written.** Probabilities, forecasts, trading advice, and words of intent such as scam, rug, wash trading or manipulated. The pattern is `forbidden` in [render.ts](../server/copy/render.ts).
7. **No language model.** Plain TypeScript interpolation.
8. **The server names the kind of a line.** A screen draws a generated line as a finding, a change, a risk or a caveat. Where the kind depends on the rule, the API sends it with the text; React does not infer it from the wording.
9. **Snapshot values are marked.** `say()` wraps every slot value taken from a snapshot in two invisible marks (`shared/marks.ts`). Methodology parameters (`parameterSlots` in render.ts, checked against `constants` by `pnpm test`) stay plain. Screens underline marked values; a value that differs from the previous read on the same screen (another snapshot, edition or a live refresh) gets an amber marker with the earlier value in its tooltip. PNG cards, X drafts, `check()` and frozen-case replays use the plain text. A text slot of more than four words is a passage, such as a stored reason, and is not marked as one value. Text stored before marks existed shows without them.
10. **Interface copy stays in React.** Titles, chart descriptions, metric definitions, empty, loading and error states are not findings.
