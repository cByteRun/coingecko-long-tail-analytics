import { methodology } from '@shared/methodology';
import { unpack, type Packed } from '@shared/pack';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Autopsy, Candle, CompactTokenIndex, LifecycleFeed, LifecycleRead, LiquidityMap, PoolFlowMap, Pulse, PulseScope, ResearchNow, ResearchReport, ResearchSummary, ScreenerPage, SurvivalStudy, TokenDepth, WalletCheck } from '@shared/types';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { headers: { accept: 'application/json' }, signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.error ?? `Request failed (HTTP ${response.status}).`, response.status);
  }
  return await response.json() as T;
}

/** A token list in its packed form, a third smaller on the network. docs/ARCHITECTURE.md#api. */
const getPacked = async <T>(path: string, signal?: AbortSignal): Promise<T> => unpack<T>(await get<Packed>(path, signal));

export async function post<T>(path: string): Promise<T> {
  const response = await fetch(path, { method: 'POST' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

/** Wallet Check: the address goes in the request body, never in the URL. */
export async function checkWallet(address: string): Promise<WalletCheck> {
  const response = await fetch('/api/wallet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as WalletCheck;
}

const snapshotRefreshMs = 5 * 60_000;
const live = { meta: { refreshOnSnapshot: true }, staleTime: snapshotRefreshMs, gcTime: 30 * 60_000, refetchInterval: snapshotRefreshMs, placeholderData: keepPreviousData };
const pinned = { meta: { refreshOnSnapshot: false }, staleTime: 20 * 60_000, gcTime: 30 * 60_000, refetchInterval: false } as const;
const retrySnapshot = (failureCount: number, error: Error | null) =>
  failureCount < 2 && (!(error instanceof ApiError) || error.status >= 500 || error.status === 429);
const retrySnapshotDelay = (attempt: number) => 1000 * 2 ** attempt;

/** `since` is the reader's previous visit (ISO time); the server decides whether it opens the Daily Brief window. */
export const usePulse = (compare: string, scope: PulseScope = 'trending', snapshot?: string, since?: string, enabled = true) => useQuery({
  ...live,
  ...(snapshot ? pinned : {}),
  ...(since ? { staleTime: Infinity } : {}),
  enabled,
  queryKey: ['pulse', compare, scope, snapshot, since],
  queryFn: ({ signal }) => get<Pulse>(`/api/pulse?compare=${compare}&scope=${scope}${snapshot ? `&snapshot=${encodeURIComponent(snapshot)}` : ''}${since ? `&since=${encodeURIComponent(since)}` : ''}`,
    AbortSignal.any([signal, AbortSignal.timeout(30_000)])),
  retry: retrySnapshot,
  retryDelay: retrySnapshotDelay,
  refetchInterval: (query) => query.state.status === 'error' && retrySnapshot(0, query.state.error) ? 15000 : snapshot || since ? false : live.refetchInterval,
  // Keep the previous snapshot on screen while the next one loads, so marked values can show what changed.
  placeholderData: (previous) => (!since && previous?.scope === scope ? previous : undefined),
});
export function useMarketPulse(compare: string, scope: PulseScope, snapshot?: string, since?: string) {
  const shared = usePulse(compare, scope, snapshot);
  const version = snapshot ?? shared.data?.meta.snapshotId?.toString();
  const gap = Date.parse(shared.data?.meta.asOf ?? '') - Date.parse(since ?? '');
  const { minHours, maxDays } = methodology.briefVisit;
  const inWindow = gap >= minHours * 3_600_000 && gap <= maxDays * 86_400_000;
  const personal = usePulse(compare, scope, version, since, !!since && !!version && inWindow && !shared.isPlaceholderData);
  return inWindow && personal.data && personal.data.meta.snapshotId === shared.data?.meta.snapshotId ? personal : shared;
}

export const tokenLoadTimeoutSeconds = 30;

/** Optional before/after details for a move already shown in the selected snapshot. */
/** Pool depth and category map of one token for the Token Screener side panel. docs/CONCEPT.md#liquidity. */
export const useTokenDepth = (mint: string, snapshotId: number | undefined) => useQuery({
  queryKey: ['token-depth', mint, snapshotId], retry: false, staleTime: 5 * 60_000,
  queryFn: ({ signal }) => get<TokenDepth>(`/api/tokens/${mint}/depth${snapshotId != null ? `?snapshot=${snapshotId}` : ''}`, signal),
});

export const useTokenMove = (mint: string, snapshotId: number | undefined) => useQuery({
  queryKey: ['token-move', mint, snapshotId], enabled: snapshotId != null, retry: false,
  queryFn: ({ signal }) => get<{ read: LifecycleRead }>(`/api/tokens/${mint}/read?snapshot=${snapshotId}`, signal),
});

export const useTokens = (snapshot?: string, movedSince?: string, then?: string, enabled = true) => useQuery<ScreenerPage>({
  queryKey: ['tokens', snapshot, movedSince, then], ...live, ...(snapshot ? pinned : {}), placeholderData: undefined, retry: retrySnapshot, retryDelay: retrySnapshotDelay, networkMode: 'always',
  enabled,
  refetchInterval: (query) => query.state.status === 'error' && retrySnapshot(0, query.state.error)
    ? 15000 : snapshot || movedSince ? false : live.refetchInterval,
  queryFn: async ({ signal }) => {
    const timeout = AbortSignal.timeout(tokenLoadTimeoutSeconds * 1000);
    try {
      const params = new URLSearchParams({ format: 'packed' });
      if (snapshot) params.set('snapshot', snapshot);
      if (movedSince) params.set('movedSince', movedSince);
      if (then) for (const [key, value] of new URLSearchParams(then)) params.set(key, value);
      const data = await getPacked<ScreenerPage>(`/api/tokens?${params}`, AbortSignal.any([signal, timeout]));
      if (!Array.isArray(data?.tokens) || !data.meta || !data.context) {
        throw new Error('The server returned an invalid token snapshot.');
      }
      return data;
    } catch (error) {
      if (timeout.aborted) throw new Error(`The server did not finish sending the token list within ${tokenLoadTimeoutSeconds} seconds.`);
      if (error instanceof SyntaxError) throw new Error('The server returned an unreadable token snapshot.');
      if (error instanceof TypeError) throw new Error('The token API could not be reached. Check the connection and try again.');
      throw error;
    }
  },
});
/** Shared token projection for the shell, Feed lanes, filters and token picker. */
export const useTokenIndex = (enabled = true) => useQuery({
  queryKey: ['tokens-index'], ...live, placeholderData: undefined, retry: 1, networkMode: 'always', enabled,
  queryFn: ({ signal }) => getPacked<CompactTokenIndex>('/api/tokens?view=compact&format=packed', signal),
});
export const useAutopsy = (mint: string | undefined, snapshot?: string, move?: string) => useQuery({
  queryKey: ['autopsy', mint, snapshot, move], enabled: !!mint, ...(snapshot ? pinned : { ...live, staleTime: 120000, placeholderData: undefined }),
  queryFn: ({ signal }) => {
    const query = new URLSearchParams();
    if (snapshot) query.set('snapshot', snapshot);
    if (snapshot && move) query.set('move', move);
    return get<Autopsy>(`/api/tokens/${mint}${query.size ? `?${query}` : ''}`, signal);
  },
  retry: (failureCount, error) => failureCount < 2 && (!(error instanceof ApiError) || error.status >= 500 || error.status === 429),
});
export const survivalQuery = (params: Record<string, string>) =>
  new URLSearchParams(Object.entries(params).filter(([, value]) => value && value !== 'all').sort(([a], [b]) => a.localeCompare(b))).toString();
export const useSurvival = (params: Record<string, string>) => {
  const query = survivalQuery(params);
  return useQuery({
    queryKey: ['survival', query], ...(params.snapshot ? pinned : live),
    queryFn: ({ signal }) => get<SurvivalStudy>(`/api/survival?${query}`, signal),
  });
};
export const useFeed = (scope: 'trending' | 'all', mints?: string[], read?: string) => useQuery({
  queryKey: ['feed', scope, mints?.join(','), read], ...live, ...(read ? pinned : mints ? { refetchInterval: false } : {}), enabled: !mints || mints.length > 0,
  queryFn: ({ signal }) => get<LifecycleFeed>(`/api/feed?scope=${scope}${mints ? `&mints=${mints.join(',')}` : ''}${read ? `&read=${encodeURIComponent(read)}` : ''}`, signal),
});

export const useResearch = (id?: string) => useQuery({
  queryKey: ['research', id ?? 'latest'],
  queryFn: async ({ signal }) => {
    const latest = get<{ report: ResearchReport | null; library: ResearchSummary[]; now: ResearchNow | null }>('/api/research', signal);
    if (!id) return latest;
    const [current, report] = await Promise.all([latest, get<ResearchReport>(`/api/research/${id}`, signal)]);
    return { ...current, report };
  },
  ...live,
});

export const useTokenChart = (mint: string | undefined, pool: string | undefined) => useQuery({
  queryKey: ['chart', mint, pool], enabled: !!mint && !!pool, staleTime: 120000, refetchInterval: 300000,
  queryFn: ({ signal }) => get<{ candles: Candle[]; reserveHistory: { t: number; reserve: number }[] }>(`/api/tokens/${mint}/chart?pool=${pool}`, signal),
});

/** Liquidity between pools of the newest or pinned Survival Study snapshot. */
export const usePoolFlows = (snapshot?: string) => useQuery({
  queryKey: ['liquidity-pools', snapshot], ...(snapshot ? pinned : live),
  queryFn: ({ signal }) => get<PoolFlowMap>(`/api/liquidity/pools${snapshot ? `?snapshot=${encodeURIComponent(snapshot)}` : ''}`, signal),
});

/** Liquidity map of the newest snapshot, or of a pinned one. docs/CONCEPT.md#liquidity. */
export const useLiquidity = (snapshot?: string | number, fallback = false) => useQuery({
  queryKey: snapshot == null && fallback ? ['liquidity', 'fallback'] : ['liquidity', snapshot == null ? undefined : String(snapshot)], ...(snapshot == null ? live : pinned),
  placeholderData: undefined,
  queryFn: ({ signal }) => get<LiquidityMap>(`/api/liquidity${snapshot != null ? `?snapshot=${snapshot}` : fallback ? '?fallback=1' : ''}`, signal),
});
