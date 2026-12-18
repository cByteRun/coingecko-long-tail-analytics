import { plain } from './marks.ts';

export const tokenShareTopics = {
  snapshot: { title: 'Snapshot finding', anchor: 'token-evidence' },
  'move-metrics': { title: 'Metrics at the move', anchor: 'move-verdict' },
  'move-trading': { title: 'Trading around the move', anchor: 'trading-structure' },
  wallets: { title: 'Wallet map', anchor: 'wallet-map' },
  liquidity: { title: 'Liquidity Flow', anchor: 'liquidity-pulse' },
  outcome: { title: '24h outcomes', anchor: 'state-outcome' },
  durability: { title: 'State Durability', anchor: 'state-hold' },
  depth: { title: 'Pool depth', anchor: 'pool-depth' },
  category: { title: 'Depth rank in category', anchor: 'category-map' },
  golden: { title: 'Golden checks', anchor: 'golden-stage' },
} as const;
export type TokenShareTopic = keyof typeof tokenShareTopics;

export const marketShareTopics = {
  hot: { title: 'Hot by liquidity', anchor: 'hot' },
  leaders: { title: 'Liquidity leaders', anchor: 'liquidity-map' },
  venues: { title: 'Reserve change by DEX', anchor: 'reserve-by-dex' },
  track: { title: 'Liquidity Flow track record', anchor: 'liquidity-track' },
  confirm: { title: 'Move Confirmation', anchor: 'move-confirmation' },
} as const;
export type MarketShareTopic = keyof typeof marketShareTopics;
export const researchShareTopics = {
  zombie: { title: 'Trending Zombie share', anchor: 'edition-zombie-share' },
  trend: { title: 'Trending liquidity and volume', anchor: 'edition-trend' },
  cohorts: { title: 'Launchpad survival by age', anchor: 'launchpad-survival' },
} as const;
export type ResearchShareTopic = keyof typeof researchShareTopics;
export const shareCoverVersion = 10;
export const researchPng = (id: string) => `/api/research/${id}/card.png?v=${shareCoverVersion}`;
/** X post budget shared by the server, which assembles the lines, and the share dialog, which adds the footer and page link. */
export const xLimit = 280;
export const xFooter = 'Powered by CoinGecko API @coingecko_api\nhttps://www.coingecko.com/en/api';
/** X counts every URL as 23 characters; allow two per non-ASCII code point in token tickers. */
export const xLength = (text: string) => text.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).replace(/[^\x00-\x7F]/gu, 'xx').length;
const linkRoom = 24;

/** Whether these lines, the CoinGecko footer and a page link fit one X post. */
export const fitsPost = (lines: (string | null | undefined)[]) => xLength([...lines.filter(Boolean).map((line) => plain(line!)), xFooter].join('\n')) + linkRoom <= xLimit;

/**
 * Keep every required line and add optional lines while the post, footer and a page link still fit.
 * Required lines carry the finding, the mandatory notices and the snapshot time, so the share dialog never drops one.
 */
export function fitPost(input: { text: string | null | undefined; required: boolean }[]): string[] {
  const lines = input.map((line) => ({ ...line, text: line.text == null ? line.text : plain(line.text) }));
  const kept = lines.filter((line) => line.text && line.required);
  for (const line of lines) {
    if (!line.text || line.required) continue;
    const trial = lines.filter((other) => other.text && (other.required || other === line || kept.includes(other)));
    if (xLength([...trial.map((other) => other.text), xFooter].join('\n')) + linkRoom <= xLimit) kept.push(line);
  }
  return lines.filter((line) => kept.includes(line)).map((line) => line.text!);
}
