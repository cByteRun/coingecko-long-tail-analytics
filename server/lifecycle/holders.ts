/**
 * Holder count over time from CoinGecko `tokens/{mint}/holders_chart` (Analyst key), docs/METHODOLOGY.md#holders-over-time.
 * The change over 6h and 24h compares the newest reading with the newest one at least that old. The Golden holder check reads the same series at a snapshot.
 */
export function holdersSeries(response: any): { points: { t: number; holders: number }[]; change6h: number | null; change24h: number | null } {
  const list: unknown[] = response?.data?.attributes?.token_holders_list ?? [];
  const points = list.map((entry) => Array.isArray(entry) ? { t: Date.parse(String(entry[0])), holders: Number(entry[1]) } : null)
    .filter((point): point is { t: number; holders: number } => !!point && Number.isFinite(point.t) && Number.isFinite(point.holders) && point.holders > 0)
    .sort((a, b) => a.t - b.t);
  const last = points.at(-1);
  const change = (hours: number) => {
    if (!last) return null;
    const base = points.filter((point) => point.t <= last.t - hours * 3600000).at(-1);
    return base ? last.holders / base.holders - 1 : null;
  };
  return { points, change6h: change(6), change24h: change(24) };
}
