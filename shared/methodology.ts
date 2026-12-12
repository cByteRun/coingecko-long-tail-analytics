/** Methodology v0. Thresholds are heuristics and need calibration on validation/labels.csv. */
export const methodology = {
  version: 'v0',
  /** Fewer trades than this in 24h and the pool is Unknown, not classified. */
  minTrades24h: 10,
  /** Zombie when at least this many of five signals fire. */
  zombieScore: 3,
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
  /** Declining when the hourly volume rate of the last 6h is at most this share of the 24h rate. */
  declineRate: 0.5,
  /** Declining when reserve fell by this share between snapshots. */
  reserveDrop: 0.3,
  /** Reviving when the hourly rate of the last 6h exceeds the rate of the earlier 18h by this factor. */
  revivalRate: 2,
  /** Exit capacity: share of the pool reserve a holder position may take. */
  exit: { high: 0.1, medium: 0.35 },
} as const;

export const states = ['Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'] as const;

/** Alive rate counts tokens still trading organically. */
export const aliveStates = new Set(['Alive', 'Reviving', 'Declining']);

export const researchReference = {
  url: 'https://www.coingecko.com/research/publications/average-lifespan-of-pumpfun-tokens',
  title: 'The Average Lifespan of Pump.fun Memecoins Is Less Than a Day',
};
