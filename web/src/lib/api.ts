import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Autopsy, Candle, Pulse, ResearchReport, ResearchSummary, ScreenerResponse, SurvivalStudy } from '@shared/types';

export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { headers: { accept: 'application/json' }, signal });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

export async function post<T>(path: string): Promise<T> {
  const response = await fetch(path, { method: 'POST' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

const live = { refetchInterval: 60000, placeholderData: keepPreviousData };

export const usePulse = (compare: string) => useQuery({ queryKey: ['pulse', compare], queryFn: () => get<Pulse>(`/api/pulse?compare=${compare}`), ...live });
export const useTokens = () => useQuery({ queryKey: ['tokens'], queryFn: () => get<ScreenerResponse>('/api/tokens'), ...live });
export const useAutopsy = (mint: string | undefined) => useQuery({
  queryKey: ['autopsy', mint], queryFn: () => get<Autopsy>(`/api/tokens/${mint}`), enabled: !!mint, refetchInterval: 120000, retry: 1,
});
export const survivalQuery = (params: Record<string, string>) =>
  new URLSearchParams(Object.entries(params).filter(([, value]) => value && value !== 'all')).toString();
export const useSurvival = (params: Record<string, string>) => {
  const query = survivalQuery(params);
  return useQuery({ queryKey: ['survival', query], queryFn: () => get<SurvivalStudy>(`/api/survival?${query}`), ...live });
};
export const useResearch = (id?: string) => useQuery({
  queryKey: ['research', id ?? 'latest'],
  queryFn: async () => {
    const latest = await get<{ report: ResearchReport | null; library: ResearchSummary[] }>('/api/research');
    return id ? { ...latest, report: await get<ResearchReport>(`/api/research/${id}`) } : latest;
  },
  ...live,
});

export const useTokenChart = (mint: string | undefined, pool: string | undefined) => useQuery({
  queryKey: ['chart', mint], enabled: !!mint && !!pool, refetchInterval: 120000,
  queryFn: () => get<{ candles: Candle[]; reserveHistory: { t: number; reserve: number }[] }>(`/api/tokens/${mint}/chart?pool=${pool}`),
});
