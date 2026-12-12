import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Download, ExternalLink } from 'lucide-react';
import type { ResearchReport } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { get } from '@/lib/api';
import { researchPng, researchPost } from '@/lib/format';

const timeoutMs = 10_000;
const requestSignal = (signal: AbortSignal) => AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);

class CardRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function usePreviewUrl(blob: Blob | undefined) {
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreview({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return preview?.blob === blob ? preview?.url : undefined;
}

function ShareStatus({ error, label, retry, wait = '10 seconds' }: { error: Error | null; label: string; retry: () => void; wait?: string }) {
  return (
    <div className="rounded-lg border p-3 text-sm">
      <p role="status">{error ? `Could not load ${label}. ${error.message}` : `Loading ${label}… Allow up to ${wait}.`}</p>
      {error && <Button className="mt-2" size="sm" variant="outline" onClick={retry}>Retry {label}</Button>}
    </div>
  );
}

export function ShareDialog({ open, onOpenChange, reportId }: { open: boolean; onOpenChange: (open: boolean) => void; reportId: string }) {
  const [copied, setCopied] = useState('');
  const path = `/api/research/${reportId}`;
  const report = useQuery({
    queryKey: ['report', reportId], enabled: open, staleTime: Infinity, retry: false, networkMode: 'always',
    queryFn: async ({ signal }) => {
      const data = await get<ResearchReport>(path, requestSignal(signal));
      if (typeof data.post !== 'string' || !data.post.trim()) throw new Error('Post text missing');
      return data;
    },
  });
  const card = useQuery({
    queryKey: ['report-card', reportId], enabled: open, staleTime: Infinity, networkMode: 'always',
    retry: (count, error) => count < 1 && (!(error instanceof CardRequestError) || error.status >= 500),
    retryDelay: 500,
    queryFn: async ({ signal }) => {
      const response = await fetch(researchPng(reportId), { signal: requestSignal(signal) });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new CardRequestError(response.status, body?.error ?? `The server returned HTTP ${response.status}.`);
      }
      if (!response.headers.get('content-type')?.startsWith('image/png')) {
        throw new CardRequestError(response.status, 'The server returned a response other than PNG.');
      }
      return response.blob();
    },
  });
  const previewUrl = usePreviewUrl(card.data);
  const link = `${location.origin}/research/${reportId}`;
  const text = report.data ? researchPost(report.data, link) : '';
  const filename = `token-pulse-${reportId}.png`;
  const intent = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  const copy = async (value: string, what: string) => { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(''), 1500); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Share this research</DialogTitle>
          <DialogDescription>Open a text draft on X or download the PNG card from the same CoinGecko snapshot.</DialogDescription>
        </DialogHeader>
        {previewUrl
          ? <img src={previewUrl} alt="Share card" className="w-full rounded-lg border" />
          : <ShareStatus error={card.isFetching ? null : card.error} label="PNG preview" wait="21 seconds" retry={() => void card.refetch()} />}
        {text
          ? <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border bg-background/60 p-3 font-sans text-[13px]">{text}</pre>
          : <ShareStatus error={report.isFetching ? null : report.error} label="post text" retry={() => void report.refetch()} />}
        <div className="flex flex-wrap gap-2">
          {text && <Button asChild><a href={intent} target="_blank" rel="noreferrer"><ExternalLink /> Post on X</a></Button>}
          <Button variant="outline" disabled={!text} onClick={() => copy(text, 'text')}><Copy /> {copied === 'text' ? 'Copied' : 'Copy text'}</Button>
          <Button variant="outline" onClick={() => copy(link, 'link')}><Copy /> {copied === 'link' ? 'Copied' : 'Copy link'}</Button>
          {previewUrl && <Button variant="outline" asChild><a href={previewUrl} download={filename}><Download /> Export PNG</a></Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
