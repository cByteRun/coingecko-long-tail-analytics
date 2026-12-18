import type { states } from './methodology.ts';

export type State = (typeof states)[number];
export type Source = 'trending' | 'new' | 'launch' | 'cohort';
/** Lifecycle rule that matched, see docs/METHODOLOGY.md#lifecycle-states. */
export type StateCode = 'STATE_UNKNOWN_NO_DATA' | 'STATE_DORMANT' | 'STATE_UNKNOWN_FEW_TRADES' | 'STATE_ZOMBIE' | 'STATE_REVIVING'
  | 'STATE_DECLINING_RESERVE' | 'STATE_DECLINING_VOLUME' | 'STATE_DECLINING_HOLD' | 'STATE_ALIVE' | 'STATE_GOLDEN' | 'STATE_UNKNOWN_THIN_RESERVE'
  | 'STATE_ALIVE_GOLDEN_SETUP' | 'STATE_ALIVE_GOLDEN_LOST';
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
  /** Main pool the metrics were read from. Stored with observations from v0.11 on; absent before. */
  pool?: string;
  /** Golden evidence read at the snapshot for Golden candidates (v0.14, Analyst key), docs/METHODOLOGY.md#golden-setup-and-confirmation. */
  golden?: GoldenEvidence;
}

/** USD bought and sold by wallets that traded one way in a window; two-way wallets are counted, not summed. */
export interface CleanFlow { buyUsd: number; sellUsd: number; wallets: number; twoWay: number }

/** A wallet that bought at least `golden.entryShare` of the reserve in the setup window, with its totals since then. */
export interface LargeEntry { wallet: string; boughtUsd: number; soldUsd: number; entryShare: number | null }

export interface GoldenEvidence {
  /** `setup`: the last `golden.flowHours` read whole; `hold`: the trades since the previous snapshot, added to the setup. */
  read: 'setup' | 'hold';
  readAt: string;
  /** Trades read from CoinGecko `trades/range` and whether every page was read. */
  from: string; to: string; trades: number; complete: boolean;
  /** Time of the setup read these figures come from. */
  setupAt: string;
  /** Clean net flow at the setup, in the last 1h and the last `golden.flowHours`. */
  flow1h: CleanFlow | null; flow6h: CleanFlow | null;
  /** Large entries of the setup with their totals through this read, largest first. */
  entries: LargeEntry[];
  /** Holder count from CoinGecko `holders_chart` at the setup, and its change over `golden.holderHours`. */
  holders: number | null; holderChange: number | null;
  /** Hold reads: reserve change against the previous reading. */
  reserveChange?: number | null;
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
  /** Rule that matched. */
  code: StateCode;
  /** Generated reason for the state, stored with the observation. */
  why: string;
  /** Generated short reason for table rows. */
  reason: string;
  /** Token Screener only: a `positionProbeUsd` position against the main pool reserve, with its Exit Capacity level. */
  probe?: { share: number | null; level: ExitLevel; impact?: string };
  /** Three-step read of this exact Screener snapshot. */
  read?: LifecycleRead;
  /** Token Screener only: later snapshots that read the token after its last move, all keeping the current state. */
  held?: { since: string; snapshots: number };
  /** State Durability level, from the same rule as Token Autopsy. */
  durability?: DurabilityLevel;
  /** State at the earlier snapshot requested with `then`, for a State Transition Matrix cell. */
  thenState?: State;
  /** Latest classified move within the requested Market Pulse brief window. */
  briefMove?: Pick<Transition, 'from' | 'to' | 'at' | 'reason'>;
  /** The token's newest move in the 24h before the snapshot and what the next snapshot showed (Move confirmation). */
  moveCheck?: { from: State; to: State; at: string; check: 'held' | 'reverted' | 'onward' | 'pending' };
  /** Token Screener only: the watch lens of a trending token on the watchlist, ranked against the snapshot's trending tokens. */
  lens?: TokenLens;
  /** Token Screener only: the token's stage on the way to Golden, when it was read as a candidate or holds a Golden stage. */
  golden?: GoldenStage;
  /** Token Screener only: Liquidity Flow of the main pool over `liquidityFlow.hours`, docs/METHODOLOGY.md#liquidity-flow. */
  liquidity?: LiquidityFlow;
}

/** Liquidity Flow level: where USD entered or left the main pool between two reserve readings. */
export type FlowLevel = 'Inflow' | 'Outflow' | 'Steady' | 'Unknown';

/** The main-pool reserve against its reading `liquidityFlow.hours` earlier. Evidence for the reader: no state rule reads it. */
export interface LiquidityFlow {
  level: FlowLevel;
  /** Time of the earlier reading and the hours between the two. */
  from: string | null;
  hours: number | null;
  reserveBefore: number | null;
  reserveNow: number | null;
  /** Reserve now ÷ reserve then − 1. */
  change: number | null;
  /** Constant-product pools only: the part a price move explains (√ of the price ratio − 1) and the depth part. */
  price: number | null;
  depth: number | null;
  /** Depth beyond ±`liquidityFlow.lpMove`: liquidity added to or removed from the pool. */
  lp: 'added' | 'removed' | null;
  /** 24h buyer and seller counts of the main pool. */
  buyers: number | null;
  sellers: number | null;
  /** Large entries of the Golden read and how many still hold (Analyst key, Golden candidates only). */
  entries: { held: number; of: number } | null;
  /** Generated: a short tag and the sentence behind it. */
  tag: string;
  text: string[];
}

/** A token in the Liquidity map. */
export interface FlowRow {
  mint: string; pool: string; symbol: string; name: string; image: string | null; state: State; trending: boolean;
  dex: string; launchpad: string;
  /** Unique wallets that traded the main pool in 24h. */
  wallets24h: number | null;
  flow: LiquidityFlow;
  golden: GoldenStage['stage'] | null;
  durability: DurabilityLevel | null;
}

/** Heat signals of Hot by liquidity, docs/METHODOLOGY.md#hot-by-liquidity. */
export type HeatKey = 'price' | 'pace' | 'buyers' | 'wallets' | 'inflow';

/** A token read Hot by liquidity: heat signals that fired on a backed pool, with the figures behind them. */
export interface HotRow extends FlowRow {
  signals: { key: HeatKey; hit: boolean; value: number | null; cutoff: number }[];
  fired: number;
  /** 24h price change as a fraction (CoinGecko gives percent). */
  priceChange24h: number | null;
  volume24h: number | null;
  reserveUsd: number | null;
  /** 24h volume ÷ reserve. */
  turnover: number | null;
  buyers: number | null;
  sellers: number | null;
  /** Zombie Detector score stored with the state. */
  score: number;
  /** Generated: what fired, then how the lifecycle state reads beside it. */
  text: string[];
}

/** A marker read on a token at the earlier snapshot of a track record. */
export type MarkerKey = 'golden' | 'setup' | 'inflow' | 'steady' | 'outflow' | 'lpRemoved' | 'exitHigh' | 'exitMedium' | 'exitLow';

/** What became of the tokens read in each flow level `liquidityFlow.outcomeHours` earlier. */
export interface FlowTrack {
  at: string; outcomeAt: string; hours: number;
  rows: { level: Exclude<FlowLevel, 'Unknown'>; n: number; active: number; faded: number; unread: number; to: Partial<Record<State, number>> }[];
  /** The same outcome by marker at the earlier snapshot: Golden stage, Liquidity Flow and Exit Capacity of the reference position. */
  markers: { key: MarkerKey; group: 'Golden' | 'Liquidity Flow' | 'Exit Capacity'; label: string; n: number; active: number; faded: number; unread: number }[];
  text: string[];
}

/** GET /api/liquidity: where liquidity entered and left in the snapshot, by token, DEX and state, and what earlier flows became. */
export interface LiquidityMap {
  meta: Meta;
  snapshotId: number | null;
  hours: number;
  /** Classified tokens with a reading in both snapshots. */
  read: number;
  counts: Record<FlowLevel, number>;
  inflow: FlowRow[];
  outflow: FlowRow[];
  /** Pools where depth changed beyond the price move: liquidity removed, largest first. */
  removed: FlowRow[];
  byDex: { dex: string; tokens: number; inflow: number; outflow: number; before: number; now: number }[];
  byState: { state: State; tokens: number; inflow: number; outflow: number; before: number; now: number }[];
  track: FlowTrack | null;
  /** Hot by liquidity: backed tokens with at least `heat.minSignals` heat signals, most signals first. */
  hot: { count: number; read: number; rows: HotRow[]; text: string[] };
  /** The largest reserve gain and loss in USD (the lists above rank by percent). */
  leaders: { added: FlowRow | null; lost: FlowRow | null };
  /** Generated: the headline, then where the USD went by DEX and state. */
  text: string[];
  notices: string[];
  /** X draft lines, plain text, with CoinGecko attribution and the snapshot time. */
  post: string[];
}

/** Survival Study: liquidity between pools, by venue and launchpad, and main-pool switches. GET /api/liquidity/pools. */
export interface PoolFlowMap {
  meta: Meta;
  snapshotId: number | null;
  hours: number;
  /** Real hours between the two readings; null without an earlier snapshot in the window. */
  window: number | null;
  /** Classified pools read twice (same pool, Liquidity Flow not Unknown). */
  read: number;
  venues: PoolFlowGroup[];
  launchpads: PoolFlowGroup[];
  /** Tokens whose main pool changed between the readings: the old pool's reserve against the new pool's. */
  switches: {
    count: number;
    /** Tokens in the earlier snapshot. */
    read: number;
    rows: { mint: string; symbol: string; image: string | null; state: State; venue: string; launchpad: string; poolBefore: string; poolNow: string; reserveBefore: number | null; reserveNow: number | null }[];
    /** Venue of the new pool, by count. */
    into: { name: string; tokens: number }[];
  };
  /** Generated: total reserve then and now, venues that gained and lost most, launchpad, main-pool switches. */
  text: string[];
  notices: string[];
}

export interface PoolFlowGroup { name: string; tokens: number; inflow: number; outflow: number; steady: number; before: number; now: number; net: number }

export interface Transition {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  from: State;
  to: State;
  at: string;
  reason: string;
  detail: string;
  marketCapUsd: number | null;
  volume24h: number | null;
  poolCreatedAt: string | null;
  /** Metric pairs from the observation before the move and the one at it, formatted on the server. */
  changes?: { label: string; before: string; after: string }[];
}

/** GET /api/feed: newest moves between classified states with the reason recorded at the move and the next snapshot's outcome. */
export type MoveOutcome = 'held' | 'reverted' | 'onward' | 'pending';
export interface MoveTally { held: number; reverted: number; onward: number; pending: number }

/** One recorded move with what its first later observation showed, when that came, and the state now. */
export type MoveEvent = Transition & {
  check: MoveOutcome;
  /** Time of the first later classified observation, null while pending. */
  checkedAt: string | null;
  stateNow: State | null;
  /** Recorded in the newest snapshot. */
  isNew: boolean;
  /** Set when the request names a last read: recorded after it, or first read again after it. */
  sinceRead?: 'move' | 'outcome';
};

/** What the newest snapshot did to a list of moves: moves it recorded and earlier moves it read again. */
export interface SnapshotDelta {
  at: string;
  /** The snapshot before it, null for the first one. */
  previous: string | null;
  added: number;
  reread: MoveTally;
}

export interface LifecycleFeed {
  meta: Meta;
  scope: 'trending' | 'all';
  since: string | null;
  items: MoveEvent[];
  /** The newest snapshot's changes in this scope; null before the first snapshot. */
  snapshot: SnapshotDelta | null;
  /** Generated: the window summary, then what the newest snapshot changed. */
  text: string[];
  /** Present when the request names the reader's last read: what is new since then. */
  sinceRead?: {
    readAt: string;
    /** The later of the last read and the window start. */
    from: string;
    /** The last read is older than the feed window. */
    older: boolean;
    added: number;
    /** Earlier moves first read again after the last read. */
    outcomes: MoveTally;
    /** New moves and new outcomes, latest change first. */
    items: MoveEvent[];
    text: string | null;
  };
}

/**
 * Daily Research, the read of the newest snapshot (docs/DAILY_RESEARCH.md#the-current-read). Rendered on request from the
 * stored snapshot; the published edition below it stays as published.
 */
export interface ResearchNow {
  asOf: string;
  snapshotId: number;
  /** Which rule chose the headline: outcomes of earlier moves, the most common move, or none in the window. */
  lead: 'outcome' | 'top_move' | 'quiet';
  window: { since: string; hours: number; moves: number; tally: MoveTally };
  /** The most common move type in the window and how often it held when read again. */
  top: { from: State; to: State; count: number; read: number; held: number } | null;
  zombies: { now: number; tokens: number; day: number | null; dayTokens: number | null; dayAt: string | null };
  snapshot: SnapshotDelta;
  /** The moves behind the headline, newest first. */
  evidence: MoveEvent[];
  /** Generated. `headline`: the lead line and its support or coverage line; `market`: the Zombie share against a day
   * earlier; `change`: what this snapshot added and read again. */
  text: { headline: string[]; market: string | null; change: string | null };
}

export interface Meta {
  asOf: string | null;
  snapshotId?: number;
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
  /** Tokens with a state other than Unknown: the denominator of the rates. */
  classified: number;
  aliveRate: number | null;
  zombieRate: number | null;
  dormantRate: number | null;
}

export type SegmentKind = 'sector' | 'launchpad';
export type SegmentMetric = 'moved' | 'held' | 'zombie';
/** A segment's lifecycle moves in the Market Pulse window, docs/METHODOLOGY.md#lifecycle-moves-by-segment. */
export interface SegmentMoves {
  name: string;
  /** Tokens of the segment in view. */
  tokens: number;
  /** Tokens with a move between classified states in the window (latest move per token). */
  moved: number;
  /** Those moves by the state they reached. */
  into: Partial<Record<State, number>>;
  /** Every move of the segment in the window at its first later read. */
  outcomes: MoveTally;
  /** At least `segments.minTokens` tokens: compared in the findings. */
  comparable: boolean;
  /** At least `segments.minRead` moves read again: compared on how often moves held. */
  readable: boolean;
}

export interface SurvivalBucket {
  key: string;
  label: string;
  hint: string;
  tokens: number;
  trading: number;
  share: number | null;
}

/** Generated text block: a headline with the part to emphasize, a body, short points and labeled notes. */
export type ExitLevel = 'High' | 'Medium' | 'Low' | 'Unknown';

/** Move confirmation: moves between classified states read against each token's next observation. */
export interface MoveConfirmation {
  since: string;
  held: number; reverted: number; onward: number; pending: number;
  byMove: { from: State; to: State; held: number; reverted: number; onward: number; pending: number }[];
  text: string[];
}

/** One row of a transition matrix: tokens in `state` at the earlier time and where each is now. */
export interface TransitionMatrixRow {
  state: State;
  n: number;
  to: Record<State, number>;
  unread: number;
}

/** A graded forward-test lock: locked state against the outcome read after `hours`. See docs/VALIDATION_FORWARD.md#forward-test. */
export interface ForwardSummary {
  lock: string;
  snapshotAsOf: string;
  horizon: number;
  hours: number;
  gradedAt: string;
  methodology: string;
  rules: string;
  rows: {
    state: State; locked: number; read: number; unread: number; faded: number;
    to: Record<State, number>; exitNarrowed: number; exitRead: number;
  }[];
  tests: { id: string; state: State; against: State; k: number; n: number; baseK: number; baseN: number; p: number | null; supported: boolean }[];
  ageBreakdown: { state: State; age: 'under24h' | 'atLeast24h' | 'unknown'; locked: number; read: number; faded: number }[];
  /** Rules F2 and later: the Liquidity Flow locked with each token, by level, and its pre-registered tests against Steady. */
  flows?: { level: FlowLevel | 'LP removed'; locked: number; read: number; faded: number }[];
  flowTests?: { id: string; level: FlowLevel; against: FlowLevel; k: number; n: number; baseK: number; baseN: number; p: number | null; supported: boolean }[];
  /** Rules F3 and later: LP removed, Exit Low, Golden, the Wallet Check risk readings and pool age, each against its base. */
  markerTests?: { id: string; label: string; against: string; k: number; n: number; baseK: number; baseN: number; p: number | null; supported: boolean }[];
}

/** One holding in a Wallet Check, largest first. */
export interface WalletHolding {
  mint: string;
  /** Main pool, when the token has one: for the GeckoTerminal chart link. */
  pool?: string | null;
  /** Unique wallets and USD volume of the main pool in 24h. */
  wallets24h?: number | null;
  volume24h?: number | null;
  symbol: string;
  name: string;
  image: string | null;
  valueUsd: number;
  /** Share of the checked value. */
  share: number;
  priceChange24h: number | null;
  /** snapshot: the latest Token Pulse snapshot; live: classified now from the main pool, without history; none: no pool. */
  source: 'snapshot' | 'live' | 'none';
  state: State | null;
  code: StateCode | null;
  score: number | null;
  /** Main-pool Zombie Detector inputs from the same read as the state. */
  signals?: Signal[];
  /** Counts from the stored Golden trade window, with wallet addresses omitted. */
  largeEntries?: { of: number; held: number; read: GoldenEvidence['read']; at: string };
  reason: string;
  reserveUsd: number | null;
  /** Position value ÷ main pool reserve. */
  positionShare: number | null;
  exit: ExitLevel;
  exitText: string;
  /** The token's last recorded move into its current state, when it falls within `wallet.movedHours` of the snapshot. */
  move?: { from: State; to: State; at: string } | null;
  /** State Durability level of the snapshot row, see docs/METHODOLOGY.md#state-durability. */
  durability?: DurabilityLevel;
  /** Snapshot rows only: Liquidity Flow of the main pool and the Golden stage, as on Token Screener. */
  liquidity?: LiquidityFlow;
  golden?: GoldenStage['stage'];
  /** 24h buyer and seller counts of the main pool, for the who-trades read. */
  buyers24h?: number | null;
  sellers24h?: number | null;
  /** The four reads: who trades it, liquidity, a day later, does it hold. */
  reads?: FourReads;
  /**
   * Wallet grade, docs/METHODOLOGY.md#wallet-check: risk when any risk flag fired, watch when any watch flag did,
   * ok otherwise; unread without a classified state. `trend` names the direction of the last move or pool change.
   */
  grade: WalletGrade;
  trend: 'gaining' | 'slowing' | null;
  /** Generated: each reading behind the grade, worst first. */
  flags: { kind: 'risk' | 'watch' | 'good' | 'info'; key: string; text: string }[];
}

export type WalletGrade = 'risk' | 'watch' | 'ok' | 'unread';

/** POST /api/wallet. The address is not returned or stored. */
export interface WalletCheck {
  meta: Meta;
  readAt: string;
  totals: {
    valueUsd: number | null; holdings: number; read: number;
    checked: number; checkedUsd: number; baseUsd: number;
    thin: number; thinUsd: number; beyond: number; beyondUsd: number; live: number;
    /** Holdings whose token changed state within `wallet.movedHours`, and their share of the checked value. */
    moved: number; movedShare: number;
  };
  mix: { state: State; count: number; valueUsd: number; share: number }[];
  exits: { level: ExitLevel; count: number; share: number }[];
  /** Holdings by wallet grade and by trend, with their share of the checked value. Generated `text` per group. */
  grades: { grade: WalletGrade; count: number; share: number; mints: string[]; text: string }[];
  trends: { trend: 'gaining' | 'slowing'; count: number; share: number; mints: string[]; text: string }[];
  narrative: Narrative;
  holdings: WalletHolding[];
  /** Liquidity risk to the holdings themselves: each holding's Liquidity Flow set against this position. */
  liquidity: WalletLiquidityRisk;
  /** Holdings by their four reads: hold steady, watch, at risk of a state change. Generated `text`. */
  regime: RegimeSummary;
  outcomes: OutcomeTable | null;
}

/** Token Autopsy pool depth, docs/METHODOLOGY.md#depth-and-category. Shares are of the main pool reserve; estimate by reserve. */
export interface PoolDepth {
  launchpad: string;
  dex: string;
  pools: { pool: string; dex: string; main: boolean; reserveUsd: number }[];
  mainReserve: number | null;
  allReserve: number | null;
  /** `depthMap.ladderUsd` positions against the main reserve with their Exit level. */
  ladder: { usd: number; share: number | null; level: ExitLevel }[];
  /** The largest position within Exit High and within Medium. */
  bands: { highUsd: number; mediumUsd: number } | null;
  /** The holder-sized position Exit Capacity reads, when holders were read. */
  holderUsd: number | null;
  text: string[];
}

/** Pool depth and category map of one token, `GET /api/tokens/:mint/depth`. */
export interface TokenDepth { mint: string; asOf: string; depth: PoolDepth; category: CategoryMap }

/** Token Autopsy category map: tokens of the same sector (or launchpad) by pool reserve and turnover. */
export interface CategoryMap {
  key: 'sector' | 'launchpad';
  name: string;
  /** Tokens of the category with a reserve in this snapshot; the map plots up to `depthMap.peerTokens` of them. */
  n: number;
  /** 1 for the deepest main pool of the category. */
  rank: number | null;
  points: { mint: string; symbol: string; image: string | null; state: State; reserveUsd: number; volumeUsd: number; wallets: number | null; self: boolean }[];
  /** Tokens of the category by the depth band of their pool, with how many read Golden, Alive or Reviving. */
  bands: { band: ExitLevel; n: number; active: number }[];
  text: string[];
}

/** Tokens (or holdings) by the verdict of their four reads, docs/METHODOLOGY.md#four-reads. `share` of value or of tokens. */
export interface RegimeSummary {
  groups: { verdict: RegimeVerdict; count: number; share: number; mints: string[] }[];
  text: string[];
}

/** One holding whose pool has a Liquidity Flow reading, with the same position against the reserve then and now. */
export interface WalletLiquidityRow {
  mint: string; pool: string | null; symbol: string; image: string | null; valueUsd: number; share: number;
  flow: LiquidityFlow;
  /** Position value ÷ main pool reserve, against the earlier reading and now. */
  positionBefore: number | null; positionNow: number | null;
  exitBefore: ExitLevel; exitNow: ExitLevel;
  /** Worst reading first: LP removed, Exit Capacity level lost, Outflow, Inflow, Steady. */
  risk: 'lp_removed' | 'narrowed' | 'outflow' | 'inflow' | 'steady';
  /** Generated: the position against the reserve then and now. */
  text: string;
}

export interface WalletLiquidityRisk {
  hours: number;
  /** Holdings with a reading of their pool, of the checked holdings. */
  read: number; of: number;
  levels: Record<'Inflow' | 'Steady' | 'Outflow', { count: number; share: number; valueUsd: number }>;
  lpRemoved: { count: number; share: number; valueUsd: number };
  /** Holdings whose Exit Capacity level fell between the two readings. */
  narrowed: { count: number; share: number; valueUsd: number };
  rows: WalletLiquidityRow[];
  /** Generated: value in pools that lost liquidity, LP removed, levels lost, inflow, unread. */
  text: string[];
}

export interface Narrative {
  headline: string;
  highlight: string;
  body: string;
  points: string[];
  notes: { label: string; text: string }[];
}

export type PulseScope = 'trending' | 'all' | 'watch';

export interface PulseWatch {
  trending: number;
  exitCounts?: Partial<Record<ExitLevel, number>>;
  ticker?: (Pick<TokenRow, 'mint' | 'symbol' | 'image' | 'state'> & { grade: WatchGrade })[];
  grades: { grade: WatchGrade; count: number; example: WatchRow | null }[];
  coverage?: ResearchReport['watchCoverage'];
  track: { asOf: string; grades: { grade: WatchGrade; total: number; kept: number; changed: number; left: number; unread: number }[] } | null;
}

export interface Pulse {
  scope: PulseScope;
  /** What came next by state and depth band, and the tokens in view by their four reads. */
  outcomes?: OutcomeTable;
  regime?: RegimeSummary;
  /** Latest recorded classified transition in the brief window and selected token universe. */
  featuredTransition: Transition | null;
  /** Golden against other Alive tokens, on whether Alive held. */
  goldenHold?: GoldenHold | null;
  /**
   * The newest move in view that a later snapshot has read again (else the newest), with the token's State Durability,
   * for the app shell's Latest move insight.
   */
  latestMove?: { move: Transition; durability: StateDurability } | null;
  watch: PulseWatch | null;
  /** What moved in the brief window, why, and what the Zombie reserves mean for a position. */
  read: LifecycleRead | null;
  glossary: StateGlossary;
  snapshots: { id: number; asOf: string }[];
  meta: Meta;
  narrative: Narrative;
  insight: { zombies: number; total: number; share: number | null; previousShare: number | null };
  compareLabel: string | null;
  comparison: { asOf: string; tokens: number; shorter: boolean; summary: string } | null;
  /** Lifecycle moves between classified states in the 24h before the snapshot, for tokens in this view. */
  brief: { since: string; sinceVisit: boolean; moved: number; into: { state: State; count: number }[]; text: string } | null;
  /** What happened to the states recorded in this view about a day earlier, re-read in this snapshot. */
  track: {
    then: string;
    /** Snapshot id of the earlier snapshot, so a matrix cell can open its tokens in Token Screener (`/api/tokens?then=`). */
    thenSnapshot?: number;
    zombie: { n: number; kept: number; dormant: number; active: number; unread: number };
    held: number;
    classified: number;
    text: string[];
    /** State then (rows) against state now, with tokens not re-read counted apart. Stored states, as recorded. */
    matrix: TransitionMatrixRow[];
  } | null;
  /** Pre-registered deep-market controls (docs/VALIDATION_OBSERVATIONS.md#controls): the newest stored result and its reading. */
  controls: { recordedAt: string; methodology: string; passed: number; total: number;
    results: { symbol: string; mint: string; state: State; probeExit: ExitLevel; pass: boolean }[]; text: string[] } | null;
  /** Moves in the brief window checked against the next observation. See docs/METHODOLOGY.md#move-confirmation. */
  confirm: MoveConfirmation | null;
  /** The newest graded forward-test lock, with its pre-registered tests and the generated reading. */
  forward: (ForwardSummary & { text: string[]; results: (ForwardSummary & { text: string[] })[]; pendingText: string[]; pending: { lock: string; snapshotAsOf: string; due: number[]; dueAt: string[]; tokens: number; states: { state: State; count: number }[]; flows: Partial<Record<FlowLevel, number>> | null } | null }) | null;
  states: StateCount[];
  flow: {
    launched: number;
    dexPools: number;
    windowDays: number;
    states: { state: State; count: number; share: number }[];
  };
  survival: SurvivalBucket[];
  /** Generated reading of the survival buckets, one sentence per clause with enough tokens. */
  survivalNote: string[];
  /** Generated reading of the cohort flow: migration rate and why migrated pools are Unknown. */
  flowNote: string[];
  /** Generated comparison of the two largest classified segments, per tab. */
  /** Lifecycle moves by sector and launchpad in the brief window, with one generated finding per metric. */
  segments: { since: string | null; sector: SegmentMoves[]; launchpad: SegmentMoves[]; text: Record<SegmentKind, Record<SegmentMetric, string>> };
  sectors: SegmentRate[];
  launchpads: SegmentRate[];
  transitions: Transition[];
  research: ResearchSummary | null;
}

/** `/api/tokens` as sent: signal evidence stays with Token Autopsy, and each row's read already says which signals fired. */
export type ScreenerPage = Omit<ScreenerResponse, 'tokens'> & { tokens: Omit<ScreenerResponse['tokens'][number], 'signals'>[] };
/** A Token Screener row without its generated texts (`read`, `why`, `reason`) and signal evidence: what the header,
 * the memory bar, the ticker, the Feed lanes and flow badges need. About a third of the full row. */
export type TokenIndexRow = Omit<TokenRow, 'signals' | 'read' | 'why' | 'reason' | 'metrics'> & { metrics: Omit<TokenRow['metrics'], 'pricePath'> };
export interface TokenIndex { meta: Meta; snapshotId?: number; tokens: TokenIndexRow[] }
/** Fields read by the shell, Feed lanes, Autopsy picker and Survival Study filters. */
export type CompactTokenIndexRow = Pick<TokenIndexRow, 'mint' | 'pool' | 'symbol' | 'name' | 'image'
  | 'launchpad' | 'sector' | 'trendingRank' | 'state' | 'score' | 'held' | 'durability' | 'golden' | 'liquidity'> & {
  metrics: Pick<Metrics, 'reserveUsd'> & { volume: Pick<Metrics['volume'], 'h24'>; wallets: Pick<Metrics['wallets'], 'h24'> };
};
export type CompactTokenIndex = Omit<TokenIndex, 'tokens'> & { tokens: CompactTokenIndexRow[] };

export interface ScreenerResponse {
  meta: Meta;
  snapshotId?: number;
  /** What came next by state and depth band, for the four reads of each row (shared/regime.ts). */
  outcomes?: OutcomeTable;
  tokens: TokenRow[];
  context: {
    volume24h: number;
    volumeChange: number | null;
    newTokens48h: number;
    zombieToReviving48h: number;
    transitions48h: number;
    /** Generated finding for the Screener header: moves in the last 24h and how many held at the next snapshot. */
    headline: string;
    confirm: MoveConfirmation | null;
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

/** Top traders in the window, docs/METHODOLOGY.md#top-traders-in-the-window. Window totals in USD; no profit is read. */
export interface TopTraders {
  window: { from: string; to: string; trades: number; wallets: number; volumeUsd: number; complete: boolean } | null;
  rows: {
    wallet: string; boughtUsd: number; soldUsd: number; netUsd: number; buys: number; sells: number; share: number | null;
    /** Net buyer, net seller, or about even: net within `traders.evenShare` of the wallet's window volume. */
    side: 'buy' | 'sell' | 'even';
    /**
     * Observed group, the Golden inputs: `entry` bought at least `golden.entryShare` of the reserve and sold at most
     * 1 − `golden.holdConviction` of it; `twoWay` both bought and sold. Names a pattern, not a role.
     */
    group: 'entry' | 'twoWay' | null;
    /** The wallet's place among CoinGecko's ten largest holders now, when it is one of them. */
    holder: { rank: number | null; label: string | null; percentage: number | null; valueUsd: number | null } | null;
  }[];
  /** False without the top-holders read (keyless mode or an archived view): `holder` is then unknown, not absent. */
  holdersRead: boolean;
  text: string[];
  /** Kind of each line of `text`: what the window shows, or a limit of the read. */
  kinds: ('finding' | 'caveat')[];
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
  kind: 'State Transition' | 'Liquidity Remove' | 'Liquidity Add' | 'Reserve Change' | 'Large Sell' | 'Large Buy';
  detail: string;
  source: 'Token Pulse' | 'Solscan' | 'GeckoTerminal';
  url: string | null;
}

/**
 * Token Autopsy Lifecycle Story: the token over time. One point per Token Pulse snapshot that read the token,
 * the recorded moves, and the last move's metrics before it, at it and now. Text is generated on the server.
 */
export interface LifecycleStory {
  points: { t: number; state: State; reserve: number | null; volume24h: number | null; wallets24h: number | null; trades24h: number | null; score: number; positionShare: number | null }[];
  moves: { t: number; from: State; to: State }[];
  /** The position held fixed across the story: the holder estimate, else the reference position. */
  position: { usd: number; basis: 'holder' | 'reference' };
  /** The last move's metrics before it, at it and in the newest observation, formatted on the server. */
  compare: {
    label: string; before: string | null; at: string | null; now: string;
    /** The metric of the rule recorded at the move; listed first. */
    rule?: boolean;
    /** The base the rule compared with, e.g. the reserve's 24h high, and the change from it at the move. */
    base?: { label: string; value: string; change: string | null };
  }[];
  /** Snapshots and hours since the last move (or since the first observation without a move). */
  since: { at: string; state: State; snapshots: number; hours: number } | null;
  /** Generated lines: how long the state has held and what the reserve did since. */
  text: string[];
}

export type GoldenKey = 'signals' | 'exit' | 'flow' | 'twoWay' | 'entries' | 'holders';
type GoldenMark = 'pass' | 'fail' | 'missing';
interface GoldenRun {
  now: GoldenMark; since: string | null; snapshots: number; hours: number | null;
  /** Snapshots where it passed, out of those with its inputs. */
  passed: number; of: number;
  /** When the current run began after a readable opposite mark; null when the run spans the whole history. */
  changedAt: string | null;
}
/** Golden over time, docs/METHODOLOGY.md#golden-over-time: each check re-applied to every stored observation. */
export interface GoldenHistory {
  /** The last `watch.historyPoints` observations, each check's mark and all four together. */
  points: ({ t: number; all: GoldenMark } & Record<GoldenKey, GoldenMark>)[];
  checks: ({ key: GoldenKey } & GoldenRun)[];
  golden: GoldenRun;
  text: string[];
}

/** One window of the CoinGecko trade sample, docs/METHODOLOGY.md#trading-structure. */
export interface StructureWindow {
  label: 'Before move' | 'After move' | 'Sample';
  from: string; to: string; trades: number; wallets: number; volumeUsd: number;
  /** Share of window volume made by the five busiest wallets. */
  top5Share: number | null;
  /** Wallets that both bought and sold, and their share of window volume. */
  twoSidedWallets: number; twoSidedShare: number | null;
  /** Wallets with at least `structure.oneWayTrades` trades all on one side, and their share of window volume. */
  oneWayWallets: number; oneWayShare: number | null;
  /** The largest trade of the busiest, a two-sided and a one-way repeat wallet, linked on Solscan. */
  examples: { kind: 'Busiest wallet' | 'Two-sided wallet' | 'One-way repeat wallet'; tx: string; usd: number; wallet: string; side: 'buy' | 'sell' }[];
}

/** Margins to the next state, docs/METHODOLOGY.md#margins-to-the-next-state. */
export interface StateMargins {
  state: State;
  /** Each rule that would move the token: value and cutoff as printed, room as a share of the cutoff (negative: past it). */
  rows: { key: string; label: string; value: string; cutoff: string; room: number | null; nearest: boolean; /** At or past the cutoff: the rule would move the state on its own reading. */ past: boolean }[];
  text: string[];
}

/** Does Golden hold Alive? docs/METHODOLOGY.md#does-golden-hold-alive. One reading per token, `hours` later. */
export interface GoldenHold {
  hours: number;
  groups: Record<'golden' | 'other' | 'goldenHigh' | 'otherHigh', { n: number; held: number; rate: number | null }>;
  /** One-sided Fisher exact p that Golden held Alive more often: all Alive, and the Exit High pair. */
  p: number | null; pHigh: number | null;
  text: string[];
}

/** Pool Migration, docs/METHODOLOGY.md#pool-migration: did trading stop or move to another pool of the token? */
export interface PoolActivity {
  pools: {
    pool: string; dex: string; main: boolean; reserveUsd: number | null;
    /** Volume in USD over the window before and after the split; null when the window is too short. */
    before: number | null; after: number | null; shareBefore: number | null; shareAfter: number | null;
    series: { t: number; v: number }[];
  }[];
  /** `split` is the hour of the last move (`move`), else `pools.windowMaxHours` ago. */
  window: { split: string; move: boolean; hours: number | null; totalBefore: number | null; totalAfter: number | null;
    /** End of the compared windows: the last finished hour read. */ cut: string;
    /** True for a stored snapshot other than the newest: no pools were read. */ archived: boolean };
  verdict: 'moved_out' | 'moved_in' | 'faded' | 'held' | 'single' | 'too_soon' | 'none';
  /** Volume change of the main pool and of all compared pools between the windows. */
  mainChange: number | null; totalChange: number | null;
  /** The verdict in one line, without windows or pool addresses, for the first block of Token Autopsy. */
  brief: string | null;
  /** A `positionProbeUsd` position against the main pool's reserve and against every compared pool's. */
  depth: { mainReserve: number | null; allReserve: number | null; mainShare: number | null; allShare: number | null };
  text: string[];
}

/** Trading structure around the last move: pool measures Before / At move / Now, and the trade sample split at the move. */
export interface StructureRead {
  rows: { key: string; label: string; before: string | null; at: string | null; now: string; changed: boolean; since: boolean }[];
  sample: { coverage: 'split' | 'thin' | 'after' | 'sample' | 'none';
    /** Trades on each side of the move, also when too few to compare. */ sides?: { before: number; after: number }; moveAt: string | null; windows: StructureWindow[];
    /** Split, and each side holds at least `structure.compareMinTrades` trades: the two sides are compared. */ comparable: boolean };
  /** The line for the first block when trading evidence changes how to read the move; null when it does not. */
  material: string | null;
  /** Where `material` comes from: stored pool readings, or the trade sample read on open. */
  materialSource: 'snapshot' | 'trades' | null;
  /** The sentence on who traded: the trade sample's composition, or why it is missing. */
  lead: string | null;
  /** Server note on what the measures cover, e.g. no recorded move. */
  note: string | null;
  /** The busiest wallets' share in one line, without windows or dates, for the first block of Token Autopsy. */
  brief: string | null;
  /** Main pool read Before / At move / Now; `changed` when two stored readings name different pools. */
  pool?: { before: string | null; at: string | null; now: string | null; changed: boolean };
  text: string[];
}

/** State Durability, docs/METHODOLOGY.md#state-durability: how long the current state has held and how often its move type held. */
export type DurabilityLevel = 'Settled' | 'Holding' | 'New' | 'Unsettled' | 'Unknown';
export interface StateDurability {
  level: DurabilityLevel;
  state: State;
  /** Start of the current run of the state, later snapshots in it and hours since. */
  since: string | null; snapshots: number; hours: number | null;
  /** Snapshots taken over the run, read or not; `snapshots` below it means the token was missing from some. */
  taken: number | null;
  /** Moves between classified states in the last `durability.churnHours`. */
  recentMoves: number;
  /** The last move and what the next snapshot after it showed. */
  move: {
    from: State; to: State; at: string; check: 'held' | 'reverted' | 'onward' | 'pending';
    /** The next snapshot that read the token, and hours from the move to it. */
    next: { at: string; state: State; hours: number } | null;
    /** Moves recorded after this one, the newest named. */
    later: { n: number; from: State; to: State; at: string } | null;
  } | null;
  /** The same move type over the stored history, states as recorded: held at the next snapshot out of those read again. */
  base: { held: number; read: number; since: string | null } | null;
  /** Generated lines, see templates DUR_. */
  text: string[];
  /** The move's readings apart from the run: next snapshot with its time, a later move, the move type's base rate. */
  outcome: string[];
}

/** Where Token Autopsy's evidence comes from: the stored snapshot, or CoinGecko reads made when the page was opened. */
export interface AutopsySources {
  snapshotAt: string | null;
  /** When trades, hourly pool volume and holders were read; null for a stored snapshot other than the newest. */
  readAt: string | null;
  archived: boolean;
  /** A stored snapshot showing the evidence kept with its move: `readAt` is that first read, not now. */
  kept: boolean;
  /**
   * The trades read: `window` is CoinGecko `trades/range` from `windowFrom`, `complete` when every trade in it was read;
   * `sample` is the latest-trades sample or evidence kept with a move.
   */
  trades: { count: number; from: string; to: string; source: 'window' | 'sample'; complete: boolean; windowFrom: string | null } | null;
  /** Generated lines: what is stored, what was read now, and whether the two signal counts differ. */
  text: string[];
}

/** A finding pinned to the snapshot it was read at and the move it names. */
export interface AutopsyPin {
  snapshotId: number; snapshotAt: string;
  latestId: number | null; latestAt: string | null;
  /** The named move, or null when it is not in the stored history up to the pinned snapshot. */
  move: Transition | null;
  /** Moves recorded after the named one, newest first: later in the same snapshot window or in newer snapshots. */
  newer: Transition[];
  /** True when nothing was recorded after the named move. */
  current: boolean;
  text: string[];
}

/**
 * Questions to the move, docs/METHODOLOGY.md#questions-to-the-move: what changed in the token's market around the move,
 * from evidence other than the rule that recorded it. One row per question; the server writes every answer.
 */
export type MoveQuestionKey = 'activity' | 'participants' | 'reserve' | 'next';
export interface MoveQuestion {
  key: MoveQuestionKey;
  /** Rule code of the answer, e.g. ASK_ACT_OUT; COV_ codes when the question cannot be answered. */
  code: string;
  /** The answer in a few words. */
  answer: string;
  kind: 'finding' | 'caveat';
  /** Sentences that name the metric, the windows and what is not claimed. */
  text: string[];
  /** Where the readings come from, for the source tag (shared/sources.ts). */
  evidence: 'state' | 'reserve' | 'pools' | 'trades';
  /** The card below that holds the full evidence. */
  anchor: string;
  /** Transactions the answer rests on, e.g. a liquidity removal on Solscan. */
  links: { label: string; url: string }[];
}
export interface MoveQuestions {
  rows: MoveQuestion[];
  /** The most telling answer in one short line, for the share card and the X draft; null when none is a finding. */
  lead: { key: MoveQuestionKey; text: string } | null;
}

/**
 * Answer cards, docs/METHODOLOGY.md#answer-cards: the page's findings joined by fixed rules into two answers that every
 * token gets, whatever its state. `tone` says how far to rely on the reading, not whether the token is good.
 */
export type AnswerTone = 'firm' | 'neutral' | 'watch' | 'weak' | 'none';
export type HoldVerdict = 'Not readable' | 'Too early' | 'Flipping' | 'At the edge' | 'Settled' | 'Holding';
export type BasisVerdict = 'Not readable' | 'Pool emptied' | 'No trading' | 'Same wallets churn' | 'Moved or faded' | 'Few wallets' | 'Broad' | 'Mixed';
export interface AnswerProof { label: string; anchor: string }
export interface AutopsyAnswer {
  /** One sentence: the state, how it holds, what it rests on. Followed by `hold.change` on screen and in exports. */
  headline: string;
  hold: {
    verdict: HoldVerdict; code: string; tone: AnswerTone;
    /** The verdict's reading in one sentence. */
    text: string;
    /** The reading that would change the verdict: the nearest rule, the strongest signal or the missing input. */
    change: string | null;
    /** Counted frequencies for this kind of move, `k of n` with scope; never a probability. */
    often: string[];
    /** The rule nearest to a change, as Margins prints it; null when the state has no measured cutoff. */
    gauge: { label: string; value: string; cutoff: string; room: number | null; past: boolean } | null;
    run: { snapshots: number; taken: number | null; hours: number | null } | null;
    proof: AnswerProof[];
  };
  basis: {
    verdict: BasisVerdict; code: string; tone: AnswerTone;
    text: string;
    /** `$1K` reference and holder-size Exit levels, estimate by reserve. */
    position: string | null;
    /** Who made the volume in the trade sample read now. */
    volume: { trades: number; top5Share: number | null; twoSidedShare: number | null } | null;
    proof: AnswerProof[];
  };
  /** Does liquidity back the state? Joined after the trade window is read. */
  liquidity?: LiquidityAnswer;
}

/** Answer cards, third question: does liquidity back the state? docs/METHODOLOGY.md#answer-cards. */
export type LiquidityVerdict = 'Not read' | 'LP removed' | 'Draining' | 'Thin for its volume' | 'Filling' | 'Price-led' | 'Steady';
export interface LiquidityAnswer {
  verdict: LiquidityVerdict; code: string; tone: AnswerTone;
  /** The verdict's reading: the flow with its window, or the reserve against 24h volume. */
  text: string;
  /** The five busiest wallets of the trade window: net buyers against net sellers. Observed sides, not roles. */
  wallets: string | null;
  /** The `positionProbeUsd` reference position against the reserve, estimate by reserve. */
  position: string | null;
  figures: {
    reserveBefore: number | null; reserveNow: number | null; change: number | null; hours: number | null;
    price: number | null; depth: number | null; lp: 'added' | 'removed' | null; turnover: number | null; volume24h: number | null;
    buyers: number | null; sellers: number | null;
    top: { wallets: number; buyers: number; sellers: number; netUsd: number | null; share: number | null };
  };
  proof: AnswerProof[];
}

/** What came next over stored history, by first-reading state and depth band; see `stateOutcomes` in server/store.ts. */
export interface OutcomeTable {
  hours: number;
  since: string | null;
  rows: { from: State; band: ExitLevel; to: State; n: number }[];
}

/** One of the four reads of a token, docs/METHODOLOGY.md#four-reads. */
export type ReadMark = 'good' | 'neutral' | 'risk' | 'unread';
export type RegimeVerdict = 'steady' | 'watch' | 'risk' | 'unread';
export interface FourReads {
  who: ReadMark; liquidity: ReadMark; dayLater: ReadMark; hold: ReadMark;
  verdict: RegimeVerdict;
  /** The base rate behind a day later: tokens counted, and how many read Dormant or Unknown a day on; `band` when it was the depth band's own. */
  faded: { n: number; k: number; band: ExitLevel | null } | null;
}

/**
 * Decision strip, docs/METHODOLOGY.md#decision-strip. Who trades: the trade window's volume split by what each wallet did
 * in it. Groups are observed behaviour, never roles: `entry` bought at least `golden.entryShare` of the reserve and sold at
 * most 1 − `golden.holdConviction` of it; `twoWay` bought and sold; `buyOnly` and `sellOnly` traded one side.
 */
export type WhoGroup = 'entry' | 'buyOnly' | 'twoWay' | 'sellOnly';
export type WhoVerdict = 'Not read' | 'Large entries held' | 'Bought only' | 'Both sides' | 'Sold only' | 'Mixed';
export interface WhoTrades {
  verdict: WhoVerdict; code: string; tone: AnswerTone;
  /** Generated: the leading group with its share, then large entries when any held. */
  text: string[];
  groups: { key: WhoGroup; usd: number; share: number; wallets: number }[];
  window: { from: string; to: string; trades: number; wallets: number; volumeUsd: number; complete: boolean } | null;
  /** The `strip.mapWallets` busiest wallets of the window, for the wallet map. */
  points: { wallet: string; boughtUsd: number; soldUsd: number; trades: number; group: WhoGroup }[];
  /** Main-pool reserve the map sizes wallets against. */
  reserveUsd: number | null;
}

/**
 * What came next: every observed token's first stored reading in this state, by its state `strip.outcomeHours` later.
 * Counts over stored history, not a probability.
 */
export interface StateOutcome {
  state: State;
  hours: number;
  /** Earliest first reading counted; null when no token has a reading at the horizon. */
  since: string | null;
  /** Tokens counted, by their state at the later reading. */
  n: number; to: Record<State, number>;
  /** This token's own state about `hours` before this observation, when it was read then. */
  self: State | null;
  /** The same count for tokens whose first reading was in this token's depth band now; null below `confirmMin`. */
  depth: { band: ExitLevel; n: number; kept: number; faded: number } | null;
  text: string[];
}

export interface Autopsy {
  meta: Meta;
  /** Decision strip: who made the trade window's volume. */
  who: WhoTrades;
  /** Decision strip: what became of tokens in this state about a day later. */
  outcome: StateOutcome;
  /** The four reads in one verdict, as Token Screener and Wallet Check show them. */
  reads: FourReads;
  /** How deep the pools it trades in are, and positions against the main one. */
  depth: PoolDepth;
  /** Where its pool sits among tokens of the same category in this snapshot. */
  category: CategoryMap;
  /** Liquidity Flow of the main pool at this observation, docs/METHODOLOGY.md#liquidity-flow. */
  liquidityFlow: LiquidityFlow;
  /** The two answer cards at the top of the page. */
  answer: AutopsyAnswer;
  /** Set when the page was opened from a finding with `?snapshot=&move=`. */
  pin: AutopsyPin | null;
  /** The move this page explains, as recorded, with the methodology version of its snapshot (null before versions were kept). */
  event: { key: string; from: State; to: State; at: string; reason: string; version: string | null; current: string; text: string[] } | null;
  /** What changed in the token's market around the move; null without a move in focus. */
  questions: MoveQuestions | null;
  /** Newest snapshot only: when the next reading is due and the rule metric nearest to changing the state. */
  revisit: { nextAt: string | null; rule: { label: string; value: string; cutoff: string } | null; text: string[] } | null;
  sources: AutopsySources;
  /** Zombie signals recounted on the trade sample read now; null without a sample. `token.signals` are the stored ones. */
  sample: { signals: Signal[]; score: number } | null;
  /** How long the current state has held and how often its move type held. */
  durability: StateDurability;
  /** Trading structure around the last move, see StructureRead. */
  structure: StructureRead;
  /** The four Golden checks across the token's stored observations. */
  goldenHistory: GoldenHistory;
  /** The token's stage on the way to Golden at this snapshot, null when it was not read as a candidate. */
  golden: GoldenStage | null;
  /** Volume of the token's pools before and after the last move. */
  poolActivity: PoolActivity;
  /** How far the current state sits from the rules that would move it. */
  margins: StateMargins;
  /** The token over time, see LifecycleStory. */
  story: LifecycleStory;
  /** Watch grade, Golden conditions and edition ranks against the snapshot's trending tokens; null without a snapshot. */
  watch: TokenLens | null;
  /** The token's latest recorded state change with its metric pairs. */
  lastMove: Transition | null;
  read: LifecycleRead;
  glossary: StateGlossary;
  /** Token with signals and score recounted on the trade sample. */
  token: TokenRow;
  /** Score stored at the snapshot, the one that decided the state. */
  snapshotScore: number;
  info: { description: string | null; holders: number | null; top10Share: number | null; gtScore: number | null; websites: string[]; coingeckoId?: string | null };
  priceChange7d: number | null;
  marketCapChange7d: number | null;
  reserveChange: number | null;
  /** Last 24h volume against the 24h before it, from 4h candles read by timestamp. */
  volumeChange: number | null;
  /** USD volume of the 24h before the last 24h, the base of volumeChange. */
  volumePrior24h: number | null;
  /** Holder count change over 24h and 6h from CoinGecko `holders_chart`; null without an Analyst key or a reading that old. */
  holdersChange: number | null;
  holdersChange6h: number | null;
  /** Holder counts from CoinGecko `holders_chart` over `holders.days`, oldest first. Empty when not read. */
  holdersHistory: { t: number; holders: number }[];
  timeline: { state: State | 'Launch'; at: string }[];
  candles: Candle[];
  /** Stored USD reserves for the selected main pool, up to this observation. */
  reserveHistory: { t: number; reserve: number }[];
  trades: { window: string; count: number; sample: Trade[] };
  /** Wallets with the most volume in the trades read, matched to the largest holders. */
  traders: TopTraders;
  repeating: { size: number | null; count: number; share: number | null; series: { t: number; usd: number; repeat: boolean }[] };
  wallets: { top: WalletShare[]; top5Share: number | null; top5Volume: number };
  liquidity: LiquidityEvent[];
  /** Whether CoinGecko liquidity events were read for this view; otherwise `liquidity` holds reserve changes between snapshots. */
  liquiditySource: 'coingecko' | 'snapshots';
  exit: {
    level: 'High' | 'Medium' | 'Low' | 'Unknown';
    reserveUsd: number | null;
    holderValueUsd: number | null;
    positionBands: { highUsd: number; mediumUsd: number } | null;
    holderBasis: string;
    shareOfReserve: number | null;
    buffer2x: number | null;
    /** Generated verdict: the position against the level limits. */
    headline: string;
    /** Generated explanation with the estimate-by-reserve clause. */
    text: string;
    /**
     * The same position against the reserve before the last move (or at the first recorded observation) and now.
     * `basis` says whether the position is the holder estimate or the reference position. Null without an earlier reserve.
     */
    trend?: {
      at: string; basis: 'holder' | 'reference'; positionUsd: number;
      before: { reserveUsd: number; share: number; level: ExitLevel };
      now: { reserveUsd: number; share: number; level: ExitLevel };
      text: string;
    } | null;
  };
  evidence: EvidenceItem[];
}

export interface ResearchSummary {
  id: string;
  asOf: string;
  title: string;
  highlight: string;
  dek: string;
  tags: string[];
  /** Generated line on what changed since publication (Market Pulse card). */
  updateLine?: string;
}

/** What changed after a report was published, computed on request from stored snapshots. Never stored with the report. */
export interface ResearchUpdate {
  /** Latest snapshot read for the update. */
  asOf: string;
  /** Snapshots stored after the report's snapshot. */
  snapshots: number;
  zombies: { before: number; beforeN: number; after: number; afterN: number };
  entered: { mint: string; symbol: string; name?: string; image: string | null }[];
  left: { mint: string; symbol: string; name?: string; image: string | null; now: State }[];
  /** Current state of each token to watch, null when it was not read again. */
  watch: Record<string, State | null>;
  watchStability?: { kept: number; observed: number };
  /** One state change between classified observations, with evidence from the latest observation. */
  spotlight?: {
    mint: string; symbol: string; name: string; image: string | null;
    before: State; now: State;
    reason: string;
    reserveUsd: number | null;
    reference: { usd: number; share: number | null; level: ExitLevel };
  };
  /** Newer edition of the research, when there is one. */
  newer: { id: string; asOf: string } | null;
  text: string[];
}

/**
 * Where a token stands on the way to Golden (Token Screener, Token Autopsy), docs/METHODOLOGY.md#golden-setup-and-confirmation.
 * `confirmed` is the Golden state; `setup` passed all six checks and waits for the next snapshot; `lost` was a setup or
 * Golden that did not hold; `candidate` was read and misses a check.
 */
export interface GoldenStage {
  stage: 'confirmed' | 'setup' | 'lost' | 'candidate';
  /** Generated: what the stage rests on and what the next snapshot checks. */
  text: string;
  checks: WatchLens['checks'];
  met: number; of: number;
  setupAt: string | null; readAt: string | null;
  /** Large entries of the setup and how many still hold. */
  entries: { held: number; of: number; list: LargeEntry[] } | null;
  /** The confirmation read of this snapshot (Golden or lost). */
  hold: { ok: boolean; reserveChange: number | null } | null;
}

/** Grade of a token to watch: Golden meets every condition in `methodology.watch`, Revival is Reviving, Clean is Alive with few signals. */
export type WatchGrade = 'Golden' | 'Revival' | 'Clean';
export type StandoutKey = 'wallets' | 'volume' | 'reserve' | 'move' | 'fresh' | 'buyers' | 'age';

/** Why a token is on the watchlist and what stands out about it, generated on the server from one snapshot. */
export interface WatchLens {
  grade: WatchGrade;
  /** Why to watch: the rule it met, and what keeps it short of Golden. */
  reason: string;
  /** The Golden conditions with this token's values. */
  checks: { key: GoldenKey; text: string; met: boolean; missing?: boolean }[];
  /** What makes it interesting: one summary line over the standouts. */
  interest: string;
  /** Metrics where the token ranks within the top `standoutShare` of the edition, best first. */
  standouts: { key: StandoutKey; tag: string; text: string; rank: number; of: number }[];
}

/** Watch lens of any token (Token Screener, Token Autopsy). `grade` is null outside the watchlist. */
export interface TokenLens extends Omit<WatchLens, 'grade'> {
  grade: WatchGrade | null;
  /** Meets the watchlist rule: Reviving, or Alive with at most `watchScore` signals. */
  listed: boolean;
  /** In the snapshot's CoinGecko trending set, the population Daily Research grades and ranks. */
  trending: boolean;
}

export interface WatchRow {
  mint: string; symbol: string; name: string; image: string | null; state: State; change: number | null;
  /** Short line stored with editions before v0.9. */
  why: string;
  /** Stored with the edition from v0.9; earlier editions get it from their own snapshot on read. */
  lens?: WatchLens;
}

export interface ResearchReport extends ResearchSummary {
  /** Present when the source snapshot can be opened in Token Screener. */
  snapshotId?: number;
  update?: ResearchUpdate;
  readMinutes: number;
  kpis: { label: string; value: number | null; format: 'usd' | 'count' | 'pct'; change: number | null; changeFormat: 'pct' | 'pp' }[];
  series: { t: number; reserve: number; volume: number }[];
  /** Cohort table re-read from the exact publication snapshot while it is retained. */
  launchpadAges?: SurvivalStudy['launchpadAges'];
  whatHappened: string;
  whyItMatters: string;
  evidence: { label: string; text: string }[];
  watch: WatchRow[];
  /** Counts for the full candidate set, before the edition limits the displayed rows. */
  watchCoverage?: { candidates: number; exitHigh: number; golden: number; text: string };
  bottomLine: string;
  post: string;
  /** Market read stored with the edition; editions written before it have none. */
  read?: LifecycleRead;
  /** X draft lines built on the server from the stored edition; the share dialog adds the footer and link. */
  share?: string[];
  /** X thread built on the server from the stored edition, one array of lines per post; the first post is `share`. */
  thread?: string[][];
  url: string;
}

export interface LiveShareCard {
  post: string[];
  png: string;
}

/** What happened, why, and what it means for a position: the read every main screen and card leads with. */
export interface LifecycleRead {
  what: string;
  why: string[];
  /** Metric pairs before and after the move, formatted on the server. */
  pairs: { label: string; before: string; after: string }[];
  position: string | null;
  positionKind: LineKind;
  /** The state the read is about, in plain words. */
  plain: { state: State; tag: string; text: string } | null;
  /** One short generated label per step, for a reader who only scans. */
  tags: { what: string | null; why: string | null; position: string | null };
  /** Short answers for the Market Pulse rail: did the calls hold, and which state's share moved most. */
  answers?: { held: string | null; mix: string | null };
  /** Required notices for this read (Zombie heuristic, estimate by reserve, missing data), generated. */
  notices: string[];
  /** Figures the screen draws instead of reading them in a sentence. */
  visual: ReadVisual;
}


export interface ReadVisual {
  /** Token: the move into the current state. */
  move?: { from: State | null; to: State; at: string | null; token: { mint: string; symbol: string; image: string | null } };
  /** Market: tokens that moved in the window, Zombie first, and the count per target state. */
  moves?: { tokens: { mint: string; symbol: string; image: string | null; from: State; to: State }[]; into: { state: State; count: number }[] };
  /** Token: the Zombie signals of the snapshot. */
  signals?: { fired: number; total: number; needed: number; items: { key: Signal['key']; label: string; hit: boolean }[] };
  /** Market: the most common signal among Zombie tokens. */
  topSignal?: { key: Signal['key']; label: string; count: number; of: number };
  /** Token: a position against the main pool reserve, with the level limits. */
  /** `share`/`level` size the top holder (basis holder) or the reference position (basis probe); `probe` is the reference position on every screen. */
  exit?: { share: number | null; level: ExitLevel; high: number; medium: number; basis: 'holder' | 'probe'; probe: { usd: number; share: number | null; level: ExitLevel } };
  /** Market: the exit level of a reference position in every Zombie pool. */
  pools?: { probeUsd: number; levels: ExitLevel[] };
}

/** Plain-language tag and definition per lifecycle state. */
export type StateGlossary = Record<State, { tag: string; text: string }>;

/** How a generated line reads on screen: a finding, a change since an earlier read, a risk or a limit of the data. */
export type LineKind = 'finding' | 'change' | 'risk' | 'caveat';

export interface SurvivalStudy {
  meta: Meta;
  /** What came next by state and depth band, with the depth comparison line. */
  outcomes?: OutcomeTable;
  depthText?: string[];
  insight: { aliveShare: number | null; zombieShare: number | null; dormantShare: number | null; launches: number; days: number; bestSector: string | null; bestRatio: number | null };
  narrative: Narrative;
  takeaways: { text: string; kind: LineKind }[];
  /** Generated methodology and coverage limits for this study. */
  limits: string[];
  curves: { key: string; label: string; n: number; points: { day: string; share: number | null }[] }[];
  launchpads: SegmentRate[];
  /**
   * Active (Alive, Reviving or Declining, `aliveStates`) at an age: launches at least `days` old in the snapshot, and how many read active.
   * `enough` is false under `cohortAges.min`. Per launchpad for the four largest, so platforms compare at one age.
   */
  ages: { days: number; n: number; active: number; enough: boolean }[];
  launchpadAges: { name: string; ages: { days: number; n: number; active: number; enough: boolean }[] }[];
  breakdown: (SegmentRate & { launchpad: string; sector: string })[];
  /** Which markers came before fading: every classified token of the snapshot `liquidityFlow.outcomeHours` earlier, read again now. */
  markers: FlowTrack | null;
  flow: {
    launchpads: { name: string; count: number }[];
    dexes: { name: string; count: number }[];
    states: { state: State; count: number }[];
    links: { from: string; to: string; count: number; layer: 0 | 1 }[];
    total: number;
  };
  week: { headline: string; text: string; rows: { label: string; value: number | null; deltaPp: number | null }[] };
}
