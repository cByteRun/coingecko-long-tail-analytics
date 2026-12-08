export const sum = (values) => {
  const available = values.filter(Number.isFinite);
  return available.length ? available.reduce((total, value) => total + value, 0) : null;
};
export const pct = (value, total) => Number.isFinite(value) && total > 0 ? value / total * 100 : null;
export const spread = (price, reference) =>
  Number.isFinite(price) && price > 0 && reference > 0 ? (price / reference - 1) * 100 : null;

export function aggregates(pools) {
  return {
    volume: sum(pools.map((pool) => pool.volumeUsd.h24)),
    liquidity: sum(pools.map((pool) => pool.reserveUsd)),
    trades: sum(pools.map((pool) => {
      const { buys, sells } = pool.trades24h;
      return Number.isFinite(buys) && Number.isFinite(sells) ? buys + sells : null;
    })),
    count: pools.length,
  };
}
