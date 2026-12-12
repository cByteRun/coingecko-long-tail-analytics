import type { states } from './methodology.ts';

export type State = (typeof states)[number];
export type Source = 'trending' | 'new' | 'launch' | 'cohort';
export type Sector = 'Meme' | 'AI' | 'DeFi' | 'GameFi' | 'Social' | 'Infra' | 'Unclassified';

export interface Signal {
  key: 'repetition' | 'cycling' | 'concentration' | 'turnover' | 'noExpansion';
  label: string;
  value: number | null;
  threshold: number;
  hit: boolean;
  evidence: string;
}

/** Pool metrics as observed in one snapshot. */
export interface Metrics {
  priceUsd: number | null;
  /** Price path rebuilt from CoinGecko price change windows: -24h, -6h, -1h, -30m, -15m, -5m, now. */
  pricePath: (number | null)[];
  priceChange24h: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  reserveUsd: number | null;
  volume: { m5: number | null; h1: number | null; h6: number | null; h24: number | null };
  trades: { h1: number | null; h6: number | null; h24: number | null };
  buys24h: number | null;
  sells24h: number | null;
  wallets: { h1: number | null; h6: number | null; h24: number | null };
  buyers24h: number | null;
  sellers24h: number | null;
}

export interface TokenRow {
  mint: string;
  pool: string;
  symbol: string;
  name: string;
  image: string | null;
  dex: string;
  launchpad: string;
  sector: Sector;
  poolCreatedAt: string | null;
  firstSeenAt: string;
  sources: Source[];
  trendingRank: number | null;
  metrics: Metrics;
  state: State;
  previousState: State | null;
  changedAt: string | null;
  score: number;
  signals: Signal[];
  why: string;
}

export interface Transition {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  from: State;
  to: State;
  at: string;
  reason: string;
  marketCapUsd: number | null;
  volume24h: number | null;
  poolCreatedAt: string | null;
}

export interface Meta {
  asOf: string | null;
  source: 'pro' | 'public';
  snapshots: number;
  collecting: boolean;
  methodology: string;
}

export interface StateCount {
  state: State;
  count: number;
  share: number;
  /** Change of share in percentage points vs the comparison snapshot, null without history. */
  deltaPp: number | null;
}

export interface SegmentRate {
  name: string;
  tokens: number;
  aliveRate: number | null;
  zombieRate: number | null;
  dormantRate: number | null;
}

export interface SurvivalBucket {
  key: string;
  label: string;
  hint: string;
  tokens: number;
  trading: number;
  share: number | null;
}

export interface Pulse {
  meta: Meta;
  insight: { zombies: number; total: number; share: number | null; previousShare: number | null };
  compareLabel: string | null;
  states: StateCount[];
  flow: {
    launched: number;
    dexPools: number;
    windowDays: number;
    states: { state: State; count: number; share: number }[];
  };
  survival: SurvivalBucket[];
  sectors: SegmentRate[];
  launchpads: SegmentRate[];
  transitions: Transition[];
  research: ResearchSummary | null;
}

export interface ScreenerResponse {
  meta: Meta;
  tokens: TokenRow[];
  context: {
    volume24h: number;
    volumeChange: number | null;
    newTokens48h: number;
    zombieToReviving48h: number;
    transitions48h: number;
  };
}

export interface Candle { t: number; o: number; h: number; l: number; c: number; v: number }

export interface Trade {
  at: string;
  kind: 'buy' | 'sell';
  usd: number;
  wallet: string;
  tx: string;
}

export interface WalletShare { wallet: string; volume: number; share: number; trades: number }

export interface LiquidityEvent {
  at: string;
  kind: 'add' | 'remove';
  usd: number;
  after: number | null;
  source: 'coingecko' | 'snapshots';
  tx: string | null;
}

export interface EvidenceItem {
  at: string;
  kind: 'State Transition' | 'Liquidity Remove' | 'Liquidity Add' | 'Large Sell' | 'Large Buy';
  detail: string;
  source: 'Token Pulse' | 'Solscan' | 'GeckoTerminal';
  url: string | null;
}

export interface Autopsy {
  meta: Meta;
  token: TokenRow;
  info: { description: string | null; holders: number | null; top10Share: number | null; gtScore: number | null; websites: string[] };
  priceChange7d: number | null;
  marketCapChange7d: number | null;
  reserveChange: number | null;
  volumeChange: number | null;
  holdersChange: number | null;
  timeline: { state: State | 'Launch'; at: string }[];
  candles: Candle[];
  reserveHistory: { t: number; reserve: number }[];
  trades: { window: string; count: number; sample: Trade[] };
  repeating: { size: number | null; count: number; share: number | null; series: { t: number; usd: number; repeat: boolean }[] };
  wallets: { top: WalletShare[]; top5Share: number | null; top5Volume: number };
  liquidity: LiquidityEvent[];
  exit: {
    level: 'High' | 'Medium' | 'Low' | 'Unknown';
    reserveUsd: number | null;
    holderValueUsd: number | null;
    holderBasis: string;
    shareOfReserve: number | null;
    buffer2x: number | null;
  };
  evidence: EvidenceItem[];
  summary: { title: string; text: string }[];
}

export interface ResearchSummary {
  id: string;
  asOf: string;
  title: string;
  highlight: string;
  dek: string;
  tags: string[];
}

export interface ResearchReport extends ResearchSummary {
  readMinutes: number;
  kpis: { label: string; value: number | null; format: 'usd' | 'count' | 'pct'; change: number | null; changeFormat: 'pct' | 'pp' }[];
  series: { t: number; reserve: number; volume: number }[];
  whatHappened: string;
  whyItMatters: string;
  evidence: { label: string; text: string }[];
  watch: { mint: string; symbol: string; name: string; image: string | null; state: State; change: number | null; why: string }[];
  bottomLine: string;
  post: string;
  url: string;
}

export interface LiveShareCard {
  post: string[];
  png: string;
}

export interface SurvivalStudy {
  meta: Meta;
  insight: { aliveShare: number | null; zombieShare: number | null; dormantShare: number | null; launches: number; days: number; bestSector: string | null; bestRatio: number | null };
  takeaways: string[];
  curves: { key: string; label: string; n: number; points: { day: string; share: number | null }[] }[];
  launchpads: SegmentRate[];
  breakdown: (SegmentRate & { launchpad: string; sector: string })[];
  flow: {
    launchpads: { name: string; count: number }[];
    dexes: { name: string; count: number }[];
    states: { state: State; count: number }[];
    links: { from: string; to: string; count: number; layer: 0 | 1 }[];
    total: number;
  };
  week: { headline: string; text: string; rows: { label: string; value: number | null; deltaPp: number | null }[] };
}
