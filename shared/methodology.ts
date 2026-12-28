/** Methodology v0. Thresholds are heuristics and need calibration on validation/labels.csv. See docs/CONCEPT.md#parameters. */
export const methodology = {
  version: 'v0.14',
  /** Below this reserve, rolling trades cannot establish the current state of an active pool. */
  minLifecycleReserve: 1000,
  /** Fewer trades than this in 24h and the pool is Unknown, not classified. */
  minTrades24h: 10,
  /** Zombie when at least this many of five signals fire. */
  zombieScore: 3,
  /** Number of Zombie Detector signals. */
  signalCount: 5,
  signals: {
    /** Trades per unique wallet in 24h. */
    repetition: 6,
    /** Share of wallets that both bought and sold in 24h. */
    cycling: 0.5,
    /** Share of 24h volume taken by the five largest wallets (trade-level evidence). */
    concentration: 0.7,
    /** 24h volume divided by pool reserve. */
    turnover: 10,
    /** Wallets of the last 6h divided by wallets of 24h while volume holds: no new participants. */
    noExpansion: 0.7,
  },
  /** No-expansion applies only with at least this many 24h wallets and this share of 24h volume in the last 6h. */
  expansionWallets: 5,
  /** ...and only on pools at least this old: a younger pool has every wallet inside its last 6h. */
  expansionAgeHours: 24,
  expansionVolume: 0.25,
  /**
   * Declining when the hourly volume rate of the last 6h is at most this share of the 24h rate,
   * in this observation and in the token's previous one (or the token was already Declining).
   */
  declineRate: 0.5,
  /** A Declining token stays Declining while its 6h rate is at most this share of the 24h rate, so a dip near the cutoff does not flicker. */
  declineHoldRate: 0.75,
  /** The volume-rate Declining rule applies to pools at least this many hours old. */
  declineAgeHours: 12,
  /** Declining when the reserve is this share or more below its highest stored reading of the last `reserveWindowHours`. */
  reserveDrop: 0.3,
  /** Window for the reserve high: a drop stays Declining while the reserve stays down, and ends on recovery or once the window holds only the lower level. */
  reserveWindowHours: 24,
  /** Reviving when the hourly rate of the last 6h exceeds the rate of the earlier 18h by this factor. */
  revivalRate: 2,
  /** Reviving also needs this share of 24h wallets active in the last 6h and a pool at least this old. */
  revivalWallets: 0.4,
  revivalAgeHours: 24,
  /** Exit capacity: share of the pool reserve a holder position may take. */
  exit: { high: 0.1, medium: 0.35 },
  /**
   * Accumulation pattern, docs/CONCEPT.md#who-traded: an active token whose 24h main-pool wallets are mostly
   * bought-only. Needs at least `wallets` wallets, a bought-only share of at least `buyOnly`, and at least `ratio` bought-only
   * wallets per sold-only wallet. A Screener filter and a count of observed sides: no state rule reads it. Uncalibrated.
   */
  accumulation: { buyOnly: 0.5, ratio: 2, wallets: 100 },
  /** Reference position for market-level Exit Capacity: how large a fixed-size position is against each Zombie reserve. */
  positionProbeUsd: 1000,
  /** Top-holder labels that mark a liquidity account (the pool's own reserve), skipped when picking the largest position. */
  poolAccountLabel: /\b(lp|pool|liquidity|amm|bonding curve|vault)\b/i,
  /** Repeating trade size: the most common rounded size needs this many trades; trades within this band repeat it. */
  repeatMin: 3,
  repeatBand: 0.05,
  /** Keyless liquidity events: reserve changes of at least this share between snapshots. */
  liquidityEvent: 0.1,
  /**
   * Liquidity Flow, docs/CONCEPT.md#liquidity: the main-pool reserve against the same pool's reading `hours`
   * earlier (the stored snapshot nearest that time, at most `toleranceHours` off). Inflow at a change of at least `move`,
   * Outflow at −`move` or below, Steady between. On a constant-product pool (`liquidityPools`) the change is split into the
   * part the price move explains and the depth part; depth beyond ±`lpMove` reads as liquidity added or removed.
   * Market Pulse lists at most `rows` tokens each way. Its track record reads the flows of `outcomeHours` ago against the
   * state now. A read for the reader: no state rule reads it. Uncalibrated.
   */
  liquidityFlow: { hours: 6, toleranceHours: 1, move: 0.1, lpMove: 0.05, outcomeHours: 12, rows: 6 },
  /**
   * Hot by liquidity, docs/CONCEPT.md#liquidity: five heat signals counted on the snapshot row of a classified
   * token whose pool is backed (flow read, not Outflow, no LP removal, reserve at least `minReserve`). Price: 24h change
   * of at least `price`. Pace: last-hour volume × 24 at least `pace` times the 24h volume. Buyers: 24h buyers at least
   * `buyers` times sellers. Wallets: at least `wallets` unique wallets in 24h. Inflow: Liquidity Flow Inflow or LP added.
   * Hot at `minSignals` or more; Market Pulse shows at most `rows`. A read for the reader: no state rule reads it. Uncalibrated.
   */
  heat: { signals: 5, price: 0.5, pace: 1, buyers: 1.2, wallets: 300, minReserve: 20000, minSignals: 3, rows: 6 },
  /** CoinGecko DEX ids of constant-product pools, where the reserve splits into a price part and a depth part. */
  liquidityPools: ['pumpswap', 'raydium', 'raydium-cp'],
  /** Smallest sample for a survival point, D1 survival and a sector rate. */
  curveMin: 3,
  /** Survival Study by age: launches at least each age old, and the least launches per cell before a share is shown. */
  cohortAges: { days: [1, 7, 30], min: 10 },
  d1Min: 3,
  sectorMin: { report: 5, study: 3 },
  /** Lifecycle moves by segment on Market Pulse: tokens a segment needs to be compared, and moves read again to compare how often they held. */
  segments: { minTokens: 5, minRead: 5 },
  /** Report framing switches when at least this share of trending tokens is Zombie. */
  zombieShareHigh: 0.25,
  /** "Yesterday" needs a snapshot at least this many hours old, "week over week" one at least this many days old. */
  compareDayHours: 20,
  compareWeekDays: 6,
  /**
   * Market Pulse Daily Brief: the previous visit opens the window when it is at least `minHours` and at most `maxDays`
   * before the snapshot. Otherwise the window is the last 24h.
   */
  briefVisit: { minHours: 1, maxDays: 7 },
  /** Market Pulse track record: compares with the snapshot nearest to 24h earlier that is at least this many hours old. */
  trackMinHours: 6,
  /**
   * Forward test, validation/README.md#forward-test. Written before the first lock and read only by the grader, so it moves no state.
   * A lock is graded at each horizon (hours) on the first run at least that long after its snapshot and within `graceHours` of it.
   * A token has faded by the grade when its main pool shows no trade in 24h, or its reserve fell by at least `fadeReserveDrop`
   * of the locked reserve, or below `minLifecycleReserve`. A hypothesis is supported at a one-sided Fisher exact p below `alpha`.
   */
  forward: { horizons: [24, 48], graceHours: 12, fadeReserveDrop: 0.5, alpha: 0.05 },
  /** Move confirmation: the least stable move is named only with at least this many moves read again. */
  confirmMin: 10,
  /**
   * State Durability, docs/CONCEPT.md#did-it-hold. Unsettled: at least `churnMoves` moves between classified states
   * in the last `churnHours`. Settled: the state held through at least `settledSnapshots` later snapshots and `settledHours`.
   */
  durability: { settledSnapshots: 6, settledHours: 12, churnMoves: 3, churnHours: 24 },
  /**
   * Answer cards, docs/CONCEPT.md#token-autopsy. A state is At the edge when the rule nearest to changing it has less
   * than `edgeRoom` of its cutoff left. Text only: the classifier does not read it.
   */
  answer: { edgeRoom: 0.25 },
  /**
   * Token Autopsy decision strip, docs/CONCEPT.md#token-autopsy. Who trades: a wallet group leads when it made at
   * least `leadShare` of the trade window's volume; the wallet map draws the `mapWallets` busiest wallets. What came next:
   * each token's first reading in a state against its reading `outcomeHours` later, within `outcomeToleranceHours`. The
   * durability strip draws the last `snapshots` observations. Text and charts only: the classifier does not read them.
   */
  strip: { leadShare: 0.5, mapWallets: 150, outcomeHours: 24, outcomeToleranceHours: 1, snapshots: 24 },
  /**
   * Four reads of a token, docs/CONCEPT.md#did-it-hold: who trades it, liquidity, a day later and does it hold, each
   * good, neutral or risk. A day later reads risk when at least `fadeHigh` of tokens in the same state and depth band read
   * Dormant or Unknown a day on, good at or below `fadeLow`. A token is at risk with `riskMarks` risk reads, steady with
   * no risk read and `steadyMarks` good ones; fewer than `minReads` reads is not read. No state rule reads it.
   */
  /**
   * Token Autopsy depth and category maps, docs/CONCEPT.md#liquidity: positions drawn against the main pool
   * reserve, and how many tokens of the same category the map plots. Text and charts only; no state reads them.
   */
  depthMap: { ladderUsd: [100, 1000, 10000, 100000], peerTokens: 300 },
  regime: { fadeHigh: 0.6, fadeLow: 0.35, riskMarks: 2, steadyMarks: 2, minReads: 3 },
  /**
   * Trading structure, docs/CONCEPT.md#who-traded. A pool measure changed when it moved by at least `changeMin`
   * of its earlier value. The trade sample is split at the move when each side holds `windowMinTrades` trades. A one-way
   * repeat wallet made at least `oneWayTrades` trades, all buys or all sells.
   */
  structure: { changeMin: 0.25, windowMinTrades: 20, compareMinTrades: 100, oneWayTrades: 5 },
  /**
   * Trade window read by Token Autopsy from CoinGecko `trades/range`, docs/CONCEPT.md#who-traded: the last `hours`,
   * reaching back to `beforeMoveHours` before a move inside `maxHours`, at most `pages` pages of 100 trades, newest first.
   * When the range cannot be read, the latest-trades sample (up to 300) is used and named as a sample.
   */
  tradeWindow: { hours: 24, beforeMoveHours: 6, maxHours: 48, pages: 10 },
  /**
   * Top traders in the window, docs/CONCEPT.md#who-traded: wallets listed, by window volume. A wallet whose
   * net (bought − sold) is within `evenShare` of its own window volume bought and sold about the same.
   */
  traders: { rows: 8, evenShare: 0.05 },
  /**
   * Questions to the move, docs/CONCEPT.md#token-autopsy. Traders are compared over two stored windows of
   * `windowHours` that do not overlap; a reading may sit up to `toleranceMinutes` off the window. Read only by Token Autopsy.
   */
  questions: { windowHours: 6, toleranceMinutes: 10 },
  /** Holders over time in Token Autopsy: days of CoinGecko `holders_chart` read and its cache. Evidence only, no state reads it. */
  holders: { days: 7, cacheMinutes: 60 },
  /** Pool Migration: pools compared, window bounds in hours, share gain that counts as a move, total drop that counts as fading. */
  /** Does Golden hold Alive: horizon and tolerance in hours, least tokens per group, and the test level. */
  goldenHold: { hours: 12, toleranceHours: 1, minGroup: 10, alpha: 0.05 },
  pools: { compare: 3, windowMaxHours: 24, windowMinHours: 2, shiftMin: 0.2, fadeMin: 0.5, depthMin: 1.25 },
  /**
   * Lifecycle Feed: moves in the last `hours` before the snapshot, newest first, at most `limit` after
   * the scope filter, read from at most `scan` recorded moves.
   */
  feed: { hours: 24, limit: 60, scan: 5000 },
  /** Daily Research: a new immutable edition is written when the latest one is at least this many hours older than the snapshot. */
  reportEditionHours: 6,
  /**
   * Snapshots stored in full, docs/CONCEPT.md#parameters: every one for `hotHours`, then the newest of each `slotHours`
   * of the UTC day for `slotDays`, so an older snapshot keeps one about 6h and 24h before it, then the newest of each day.
   * State and reserve of every snapshot stay in the timeline for `days`.
   */
  history: { days: 35, hotHours: 72, slotHours: 6, slotDays: 14 },
  /**
   * What one snapshot may read, by access, docs/ARCHITECTURE.md#budget: pages of the newest pools, known tokens read again,
   * pools in one request and tokens whose info is asked for. The hosted job starts at most one snapshot in `everyMinutes`.
   */
  collection: {
    everyMinutes: 300, trendingPages: 5, samplePages: 8,
    analyst: { newPages: 10, known: 900, batch: 50, info: 80 },
    demo: { newPages: 5, known: 600, batch: 30, info: 10 },
    keyless: { newPages: 5, known: 120, batch: 30, info: 0 },
  },
  /** Snapshots may use this share of the monthly CoinGecko credits, spread evenly over the month. The rest is for live reads. */
  quota: { collectShare: 0.9 },
  /** Daily Research, the read of the newest snapshot: at most this many moves are listed as its evidence. */
  researchNow: { evidence: 3 },
  /** Watchlist: Alive tokens with at most this many signals. */
  watchScore: 1,
  /** Tokens to watch: a metric stands out when the token ranks within the top `standoutShare` of the edition's trending tokens. */
  watch: { rows: 4, standoutShare: 0.25, standoutsMax: 3, historyPoints: 48 },
  /**
   * Golden (v0.14), docs/CONCEPT.md#golden. Two steps, so one burst of trades cannot make a token Golden.
   * Golden Setup: a token that would read Alive passes all six checks on the trades of the last `flowHours` read from
   * CoinGecko `trades/range` (every page, at most `pages`) and the holder count from `holders_chart`:
   *   signals  — at most `maxSignals` Zombie signals;
   *   exit     — reserve at least `minReserve`, so a `positionProbeUsd` position is a small share of it;
   *   flow     — clean net flow: wallets that only bought or only sold (two-way wallets left out) bought at least
   *              `flowEdge` more USD than they sold, in the last 1h and the last 6h;
   *   twoWay   — wallets that both bought and sold in 6h are less than `maxTwoWay` of the 6h wallets;
   *   entries  — at least `minEntries` wallets each bought at least `entryShare` of the reserve in 6h and kept at least
   *              `holdConviction` of it (sold at most 1 − `holdConviction` of what they bought);
   *   holders  — the holder count grew at least `holderGrowth` over `holderHours`.
   * Golden (confirmed): at the next snapshot the large entries of the setup still hold (`holdConviction`, counted on the
   * trades since the setup) and the reserve is no more than `reserveDrop` below the previous reading. Each later snapshot
   * repeats that check; the first failure returns the token to Alive.
   * Reads: Analyst key only. Holders first: trades are read only for a token whose holders grew enough, at most `pagesTotal`
   * pages a snapshot. At most `candidates` tokens a snapshot, a token's setup read at most every `setupEveryMinutes`.
   * Uncalibrated: values set from the product brief, to be checked on validation/labels.csv.
   */
  golden: {
    maxSignals: 0, minReserve: 30000, flowHours: 6, flowEdge: 0.2, maxTwoWay: 0.3, entryShare: 0.015, minEntries: 2,
    holdConviction: 0.85, holderGrowth: 0.03, holderHours: 6, reserveDrop: 0.05, pages: 20, pagesTotal: 120, candidates: 40, setupEveryMinutes: 60,
  },
  /** An active pool stands for the token only with at least this share of the token's largest pool reserve. */
  mainPoolActiveShare: 0.05,
  /**
   * Wallet Check: holdings read from CoinGecko, largest tokens given a lifecycle state, and the total pool reserve
   * below which a holding's price is not trusted, so its value is left out of the shares.
   */
  wallet: { holdingsRead: 100, tokensMax: 20, minReserve: 1000, movedHours: 24 },
  /** Base assets a Wallet Check counts but gives no lifecycle state: native SOL, wrapped SOL, USDC, USDT. */
  walletBase: [
    '11111111111111111111111111111111', 'So11111111111111111111111111111111111111112',
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  ],
} as const;

export const states = ['Golden', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'] as const;

/** Alive rate counts these observed lifecycle states: Golden is a stronger Alive. */
export const aliveStates = new Set(['Golden', 'Alive', 'Reviving', 'Declining']);

export const researchReference = {
  url: 'https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens',
  title: 'The Average Lifespan of Pump.fun Memecoins Is Less Than a Day',
};
