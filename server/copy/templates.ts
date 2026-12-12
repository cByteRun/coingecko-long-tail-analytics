/**
 * Template registry: the only place where analytical wording lives. See docs/METHODOLOGY.md#wording-rules.
 * Every `{{slot}}` must be present for a variant to qualify. Numbers in text come only from slots.
 */
export type Context =
  | 'signal' | 'state_reason' | 'state_short'
  | 'autopsy_why' | 'autopsy_exit' | 'exit_headline' | 'exit_basis' | 'autopsy_watch'
  | 'report_highlight' | 'report_title' | 'report_dek' | 'report_body' | 'report_why' | 'report_evidence' | 'report_bottom_line' | 'report_watch'
  | 'pulse_headline' | 'pulse_body' | 'pulse_point' | 'pulse_matters'
  | 'survival_headline' | 'survival_body' | 'survival_takeaway' | 'survival_week' | 'survival_limit'
  | 'card_dek' | 'x_post' | 'notice';

export interface Template {
  code: string;
  context: Context;
  variants: { text: string; weight?: number }[];
}

const t = (code: string, context: Context, ...variants: (string | { text: string; weight?: number })[]): Template =>
  ({ code, context, variants: variants.map((variant) => (typeof variant === 'string' ? { text: variant } : variant)) });

export const templates: Template[] = [
  // Signal evidence, one line per Zombie Detector signal.
  t('SIG_REPETITION', 'signal', '{{per_wallet}} trades per wallet in 24h'),
  t('SIG_CYCLING', 'signal', '{{share}} of wallets both bought and sold in 24h'),
  t('SIG_CONCENTRATION', 'signal', 'Top-5 wallets carry {{share}} of sampled volume'),
  t('SIG_TURNOVER', 'signal', '24h volume is {{turnover}} the pool reserve'),
  t('SIG_NO_EXPANSION', 'signal', '{{share}} of 24h wallets also traded in the last 6h'),
  t('COV_NO_TRADE_COUNTS', 'signal', 'No trade counts in the snapshot'),
  t('COV_NO_BUYERS_SELLERS', 'signal', 'No buyer and seller counts in the snapshot'),
  t('COV_NEEDS_TRADE_SAMPLE', 'signal', 'Scored on the trade sample in Token Autopsy'),
  t('COV_NO_RESERVE', 'signal', 'No reserve in the snapshot'),
  t('COV_FEW_WALLETS', 'signal', 'Fewer than {{min_wallets}} wallets in 24h to compare'),
  t('COV_YOUNG_POOL', 'signal', 'Pool is younger than {{expansion_age}} hours, so its 6h and 24h windows overlap'),

  // Why a token has its state. Stored with the observation and used as the transition reason.
  t('STATE_UNKNOWN_NO_DATA', 'state_reason',
    'CoinGecko returned no reserve or trade counts for the pool.',
    'The pool has no reserve or trade counts in this snapshot.'),
  t('STATE_DORMANT', 'state_reason', 'No trades in the last 24h.', 'The pool recorded zero trades in 24h.'),
  t('STATE_UNKNOWN_FEW_TRADES', 'state_reason',
    'Trades in 24h: {{trades_24h}}, below the {{min_trades}}-trade minimum for a classification.',
    'Too few trades to classify: {{trades_24h}} in 24h against a minimum of {{min_trades}}.'),
  t('STATE_ZOMBIE', 'state_reason',
    '{{score}} of {{signals_total}} signals fired: {{evidence}}. Manipulation not proven.',
    '{{evidence}}. That is {{score}} of {{signals_total}} Zombie signals. Manipulation not proven.'),
  t('STATE_REVIVING', 'state_reason',
    'The 6h volume rate is {{rate_ratio}} the earlier 18h and {{wallet_share}} of 24h wallets traded in the last 6h.',
    'After {{previous_state}}, the 6h volume rate is {{rate_ratio}} the earlier 18h and {{wallet_share}} of 24h wallets are recent.',
    'Volume returned after {{previous_state}}: the 6h rate is {{rate_ratio}} the earlier 18h, with {{wallet_share}} of 24h wallets active in the last 6h.'),
  t('STATE_DECLINING_RESERVE', 'state_reason',
    'Reserve fell {{reserve_drop}} since the previous snapshot, to {{reserve_usd}}.',
    'Liquidity dropped {{reserve_drop}} between snapshots. The reserve is now {{reserve_usd}}.'),
  t('STATE_DECLINING_VOLUME', 'state_reason',
    'Hourly volume of the last 6h is {{rate_change}} against the 24h average, after {{previous_rate_change}} at the previous snapshot.',
    'Hourly volume of the last 6h is {{rate_change}} against the 24h average.',
    'Trading slowed: the 6h hourly volume runs {{rate_change}} against the 24h average.'),
  t('STATE_DECLINING_HOLD', 'state_reason',
    'Still slowing after Declining: hourly volume of the last 6h is {{rate_change}} against the 24h average, and the state holds until it is less than {{decline_hold}} below.'),
  t('STATE_ALIVE', 'state_reason',
    '{{trades_24h}} trades from {{wallets_24h}} wallets in 24h, {{score}} of {{signals_total}} Zombie signals.',
    '{{wallets_24h}} wallets made {{trades_24h}} trades in 24h. {{score}} of {{signals_total}} Zombie signals fired.'),

  // Short reason for the Screener row.
  t('STATE_UNKNOWN_NO_DATA', 'state_short', 'No reserve or trade counts'),
  t('STATE_DORMANT', 'state_short', 'No trades in 24h'),
  t('STATE_UNKNOWN_FEW_TRADES', 'state_short', '{{trades_24h}} of {{min_trades}} trades needed in 24h'),
  t('STATE_ZOMBIE', 'state_short', '{{evidence}}'),
  t('STATE_REVIVING', 'state_short', '6h volume rate {{rate_ratio}} the earlier 18h, {{wallets_24h}} wallets'),
  t('STATE_DECLINING_RESERVE', 'state_short', 'Reserve {{reserve_change}} between snapshots'),
  t('STATE_DECLINING_HOLD', 'state_short', 'Still slowing: 6h volume rate {{rate_change}} vs 24h, {{wallets_24h}} wallets'),
  t('STATE_DECLINING_VOLUME', 'state_short', '6h volume rate {{rate_change}} vs 24h, {{wallets_24h}} wallets'),
  t('STATE_ALIVE', 'state_short', '{{trades_24h}} trades from {{wallets_24h}} wallets in 24h'),

  // Token Autopsy.
  t('AUTOPSY_STATE', 'autopsy_why', '{{ticker}} is {{state}} at the {{as_of}} snapshot.', '{{ticker}} reads {{state}} in the {{as_of}} snapshot.'),
  t('AUTOPSY_SAMPLE', 'autopsy_why',
    'With the {{sample_n}}-trade sample, {{score}} of {{signals_total}} Zombie signals fire.',
    'The {{sample_n}}-trade sample brings the count to {{score}} of {{signals_total}} Zombie signals.'),
  t('COV_NO_TRADE_SAMPLE', 'autopsy_why', 'CoinGecko returned no trade sample, so wallet concentration is not scored.'),
  t('AUTOPSY_REPEATING', 'autopsy_why', '{{repeat_share}} of sampled trades repeat a size near {{repeat_size}}.'),
  t('NOTE_ZOMBIE', 'autopsy_why', 'Manipulation not proven: repeated or automated trading alone is not manipulation.'),

  t('EXIT_BASIS_TOP', 'exit_basis', 'Top holder with {{supply_share}} of supply'),
  t('EXIT_BASIS_TOP10', 'exit_basis', 'Average top-10 holder (top-10 hold {{supply_share}})'),
  t('EXIT_BASIS_NONE', 'exit_basis', 'Holder data unavailable'),
  t('EXIT_HIGH', 'exit_headline', 'Position is {{share}} of the reserve, within the {{exit_high}} High limit.'),
  t('EXIT_MEDIUM', 'exit_headline', 'Position is {{share}} of the reserve, above the {{exit_high}} High limit.'),
  t('EXIT_LOW', 'exit_headline', 'Position is {{share}} of the reserve, above the {{exit_medium}} Medium limit.'),
  t('EXIT_UNKNOWN', 'exit_headline', 'Exit Capacity is Unknown.'),
  t('EXIT_HIGH', 'autopsy_exit',
    '{{basis}}: about {{holder_usd}} against a {{reserve_usd}} reserve. Estimate by reserve, not an execution simulation.'),
  t('EXIT_MEDIUM', 'autopsy_exit',
    '{{basis}}: about {{holder_usd}} against a {{reserve_usd}} reserve, so a sale of that size moves the price. Estimate by reserve, not an execution simulation.'),
  t('EXIT_LOW', 'autopsy_exit',
    '{{basis}}: about {{holder_usd}} against a {{reserve_usd}} reserve, more than the pool can absorb without a large price move. Estimate by reserve, not an execution simulation.'),
  t('EXIT_UNKNOWN', 'autopsy_exit', 'Holder positions or the pool reserve are unavailable, so there is no estimate by reserve.'),

  t('STATE_ZOMBIE', 'autopsy_watch',
    'Leaves Zombie when fewer than {{zombie_score}} signals fire. The strongest is {{signal}} at {{signal_ratio}} its threshold.'),
  t('STATE_ALIVE', 'autopsy_watch',
    'Closest Zombie signal: {{signal}} at {{signal_ratio}} its threshold. Zombie needs {{zombie_score}} of {{signals_total}}.',
    'No Zombie signal is close: the nearest, {{signal}}, sits at {{signal_ratio}} its threshold.'),
  t('STATE_ALIVE_CLEAR', 'autopsy_watch', 'No Zombie signal has a value to compare yet. Watch the next snapshots.'),
  t('STATE_DECLINING', 'autopsy_watch',
    'Reviving needs the 6h volume rate at {{revival_rate}} the earlier 18h. It is {{rate_ratio}} now.',
    'Turns Reviving when the 6h volume rate reaches {{revival_rate}} the earlier 18h, against {{rate_ratio}} now.'),
  t('STATE_DORMANT', 'autopsy_watch', 'Leaves Dormant on the next trade. Classification needs {{min_trades}} trades in 24h.'),
  t('STATE_REVIVING', 'autopsy_watch', 'Stays Reviving while the 6h volume rate holds {{revival_rate}} the earlier 18h. It is {{rate_ratio}} now.'),
  t('STATE_UNKNOWN', 'autopsy_watch',
    'Classified once the pool reports reserve and {{min_trades}} trades in 24h. It has {{trades_24h}}.',
    'Classified once the pool reports reserve and {{min_trades}} trades in 24h.'),

  // Daily Research.
  t('MKT_HIGHLIGHT', 'report_highlight', '{{share}} of Trending Pools'),
  t('MKT_ZOMBIE_SHARE_HIGH', 'report_title',
    'Zombie Attention: {{highlight}} Trade on a Narrow Base of Wallets',
    'Narrow Markets: {{highlight}} Show Zombie Signals'),
  t('MKT_ZOMBIE_SHARE_LOW', 'report_title',
    'Solana Trends Hold Up: Only {{highlight}} Trade Like Zombies',
    'Broad Trading Holds: {{highlight}} Show Zombie Signals'),
  t('MKT_ZOMBIE_COUNT', 'report_dek', '{{zombies}} of {{trending}} trending Solana tokens show at least {{zombie_score}} of {{signals_total}} Zombie signals'),
  t('MKT_ZOMBIE_SHARE_UP', 'report_dek', 'Up {{delta_pp}} from yesterday'),
  t('MKT_ZOMBIE_SHARE_DOWN', 'report_dek', 'Down {{delta_pp}} from yesterday'),
  t('MKT_ALIVE', 'report_dek', '{{alive_share}} still trade organically across {{reserve_usd}} of pool liquidity.'),
  t('MKT_WHAT', 'report_body',
    'CoinGecko lists {{trending}} trending Solana tokens in the {{as_of}} snapshot. Token Pulse ran each through the Zombie Detector: {{zombies}} ({{share}}) show at least {{zombie_score}} of {{signals_total}} signals'),
  t('MKT_TOP_SIGNAL', 'report_body', 'Most often “{{top_signal}}” ({{top_signal_count}} tokens)'),
  t('MKT_LIQUIDITY', 'report_body', 'Trending pools hold {{reserve_usd}} of liquidity against {{volume_usd}} of 24h volume.'),
  t('MKT_ZOMBIE_SHARE_HIGH', 'report_why',
    'Trending lists measure attention, not demand. With {{share}} of the list trading on a narrow base of wallets, the reserve behind a trending token is the first thing to check.'),
  t('MKT_ZOMBIE_SHARE_LOW', 'report_why',
    'Trending lists measure attention, not demand. Today {{share}} of the list shows Zombie signals, so most trending markets trade on a broad base of wallets.'),
  t('COH_SECTOR_LEADS', 'report_why', '{{sector}} tokens keep the highest alive rate today: {{rate}} of {{n}} classified tokens.'),
  t('EV_ZOMBIE_SHARE', 'report_evidence', '{{zombies}} of {{trending}} trending tokens ({{share}})'),
  t('EV_LIQUIDITY', 'report_evidence', '{{reserve_usd}} across trending pools'),
  t('EV_CHANGE', 'report_evidence', '{{change}} vs yesterday'),
  t('EV_TURNOVER', 'report_evidence', '{{volume_usd}} traded in 24h, {{turnover}} the pooled liquidity.'),
  t('EV_D1', 'report_evidence', '{{d1}} of {{n}} day-old launches still trade.'),
  t('COV_D1_PENDING', 'report_evidence', 'D1 survival appears once {{d1_min}} launch-cohort tokens are a day old.'),
  t('MKT_ZOMBIE_SHARE_HIGH', 'report_bottom_line',
    'Check wallets and reserve before following the trending list: {{zombies}} of {{trending}} names trade on a narrow base.'),
  t('MKT_ZOMBIE_SHARE_LOW', 'report_bottom_line',
    '{{alive_share}} of trending markets trade on a broad base of wallets today, against {{share}} with Zombie signals.'),
  t('WATCH_ROW', 'report_watch', '{{wallets_24h}} wallets, {{score}} of {{signals_total}} Zombie signals'),

  // Market Pulse.
  t('MKT_ZOMBIE_SHARE_HIGH', 'pulse_headline', '{{highlight}} trending pools are trading like zombies today.'),
  t('MKT_ZOMBIE_SHARE_LOW', 'pulse_headline', 'Only {{highlight}} trending pools trade like zombies today.'),
  t('MKT_HIGHLIGHT_COUNT', 'report_highlight', '{{zombies}} of {{total}}'),
  t('MKT_ZOMBIE_SHARE', 'pulse_body', '{{share}} of trending Solana tokens show at least {{zombie_score}} of {{signals_total}} Zombie signals'),
  t('MKT_TOP_SIGNAL', 'pulse_body', 'Most often “{{top_signal}}”'),
  t('MKT_PREVIOUS', 'pulse_body', 'Against {{previous_share}} yesterday'),
  t('MKT_ALIVE_COUNT', 'pulse_body', '{{alive}} trade with broad activity. Heuristic, manipulation not proven.'),
  t('PT_ZOMBIES', 'pulse_point', '{{zombies}} trending tokens with {{zombie_score}}+ Zombie signals'),
  t('PT_HEALTHY', 'pulse_point', '{{healthy}} Alive or Reviving with at most {{watch_score}} signal'),
  t('PT_MOVES', 'pulse_point', '{{moves}} state changes in the last 24h'),
  t('MKT_ZOMBIE_SHARE_HIGH', 'pulse_matters',
    '{{share}} of trending tokens show Zombie signals, at or above the {{zombie_share_high}} mark for Zombie Attention.'),
  t('MKT_ZOMBIE_SHARE_LOW', 'pulse_matters',
    '{{share}} of trending tokens show Zombie signals, below the {{zombie_share_high}} mark for Zombie Attention.'),
  t('MKT_HEALTHY', 'pulse_matters',
    '{{healthy}} of {{total}} trending tokens are Alive or Reviving with at most {{watch_score}} Zombie signal. Screener lists them.'),
  t('COH_SECTOR_LEADS', 'pulse_matters', '{{sector}} keeps the highest alive rate: {{rate}} of {{n}} classified tokens.'),
  t('COV_FEW_SECTORS', 'pulse_matters', 'Sector rates appear once a sector has {{sector_min}} classified tokens.'),

  // Survival Study.
  t('COH_ALIVE', 'survival_headline', '{{highlight}} of observed Solana launch-cohort tokens still trade.', '{{highlight}} of the observed launch cohort is still active.'),
  t('COH_STATES', 'survival_body',
    'Across {{launches}} launches observed in the last {{days}} days, {{alive_share}} still trade, {{zombie_share}} show Zombie signals and {{dormant_share}} are dormant.'),
  t('COH_SECTOR_VS_MEME', 'survival_body',
    '{{sector}} tokens stay active {{ratio}} as often as Meme tokens: {{sector_rate}} of {{sector_n}} against {{meme_rate}} of {{meme_n}}.'),
  t('COH_ALIVE_WOW', 'survival_takeaway', 'Cohort alive rate {{alive_share}}, {{delta_pp}} week over week'),
  t('COV_FIRST_WEEK', 'survival_takeaway', 'Cohort alive rate {{alive_share}}. No snapshot a week old to compare yet'),
  t('COH_SECTOR_LEADS', 'survival_takeaway', '{{sector}} leads sector survival at {{rate}} of {{n}} classified tokens'),
  t('COV_FEW_SECTORS', 'survival_takeaway', 'Sector survival needs {{sector_min}} classified tokens per sector'),
  t('COH_MEME_TRAILS', 'survival_takeaway', 'Meme survival {{rate}} of {{n}} classified tokens trails {{sector}}'),
  t('COH_MEME_LEADS', 'survival_takeaway', 'Meme survival {{rate}} of {{n}} classified tokens leads {{sector}}'),
  t('COH_MEME_ONLY', 'survival_takeaway', 'Meme survival {{rate}} of {{n}} classified tokens'),
  t('COV_ONLY_MEME', 'survival_takeaway', 'Meme is the only sector with {{sector_min}}+ classified tokens, so no sector comparison yet'),
  t('COV_MEME_SMALL', 'survival_takeaway', 'The Meme cohort has fewer than {{sector_min}} classified tokens'),
  t('COH_WEEK_UP', 'survival_week', 'Cohort survival improved {{delta_pp}} week over week.', 'Survival rose {{delta_pp}} against last week.'),
  t('COH_WEEK_DOWN', 'survival_week', 'Cohort survival weakened {{delta_pp}} week over week.', 'Survival fell {{delta_pp}} against last week.'),
  t('COH_WEEK_LEADER', 'survival_week', '{{sector}} leads at {{rate}}.'),
  t('COV_FIRST_WEEK', 'survival_week', 'First week of observation: the cohort baseline is being recorded.'),
  t('COH_TRACKED', 'survival_week', '{{tracked}} launch-cohort tokens are tracked at the {{as_of}} snapshot.'),
  t('LIMIT_DATA', 'survival_limit', 'Data: {{snapshots}} CoinGecko onchain snapshots of Solana pools, trades and token categories, latest {{as_of}}.'),
  t('LIMIT_STATES', 'survival_limit',
    'Active means Alive, Reviving or Declining. Zombie means at least {{zombie_score}} of {{signals_total}} signals. Dormant means no trades in 24h. Methodology {{version}}.'),
  t('LIMIT_COVERAGE', 'survival_limit',
    'The cohort starts when Token Pulse first sees a pool. A point needs {{curve_min}} tokens of that age, so D30 and D90+ fill over time.'),

  // Cards and X drafts.
  t('CARD_TOKEN', 'card_dek', '{{ticker}} (Solana): {{state}}, {{score}} of {{signals_total}} Zombie signals.', '{{ticker}} (Solana): {{state}}.'),
  // Non-Zombie states: the short rule reason, so the card says why without the dashboard.
  t('CARD_STATE', 'card_dek', '{{ticker}} (Solana): {{state}}, {{reason}}.', '{{ticker}} (Solana): {{state}}.'),
  t('CARD_EXIT', 'card_dek',
    'Exit Capacity {{level}}: top holder {{share}} of {{reserve_usd}} reserve (estimate by reserve).',
    'Exit Capacity {{level}}: no holder data for the {{reserve_usd}} reserve.',
    'Exit Capacity {{level}}.'),
  t('CARD_SIGNAL', 'card_dek', 'Top signal: {{signal}}.'),
  t('CARD_COHORT', 'card_dek', '{{cohort}}: {{launches}} launches, {{alive_share}} alive, {{zombie_share}} zombie, {{dormant_share}} dormant.'),
  t('CARD_FILTERS', 'card_dek', 'Filters: {{filters}}.'),
  t('NOTE_ZOMBIE', 'notice', 'Heuristic · Manipulation not proven'),
  t('NOTE_COHORT', 'notice', 'Lifecycle states are heuristic'),
  t('NOTE_ZOMBIE', 'x_post', 'Heuristic, manipulation not proven.'),
  t('NOTE_COHORT', 'x_post', 'Lifecycle states are heuristic.'),
  t('ATTRIBUTION', 'x_post', 'Data: CoinGecko API, snapshot {{as_of}}.'),
  // The share dialog adds the CoinGecko footer, so card posts carry only the snapshot time.
  t('SNAPSHOT', 'x_post', 'Snapshot {{as_of}}.'),
];
