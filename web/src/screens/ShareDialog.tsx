import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Copy, Download, ExternalLink } from 'lucide-react';
import { saveDraft, useSavedDrafts } from '@/lib/saved';
import type { LiveShareCard, ResearchReport } from '@shared/types';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/loading';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { get } from '@/lib/api';
import { attributedPost, researchPng, researchPost } from '@/lib/format';

const timeoutMs = 10_000;
const requestSignal = (signal: AbortSignal, timeout = timeoutMs) => AbortSignal.any([signal, AbortSignal.timeout(timeout)]);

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
  if (!error) return <LoadingPanel compact title={`Loading ${label}…`} wait={`Up to ${wait}`} />;
  return (
    <div className="rounded-lg border p-3 text-sm">
      <p role="status">Could not load {label}. {error.message}</p>
      <Button className="mt-2" size="sm" variant="outline" onClick={retry}>Retry {label}</Button>
    </div>
  );
}

type LiveCardSource = { api: string; path: string; title: string; filename: string };
type ShareDialogProps = { open: boolean; onOpenChange: (open: boolean) => void } &
  ({ reportId: string; live?: never } | { reportId?: never; live: LiveCardSource });

export function TokenShareDialog({ mint, symbol, open, onOpenChange }: { mint: string; symbol?: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  return <ShareDialog open={open} onOpenChange={onOpenChange} live={{
    api: `/api/tokens/${mint}/share`,
    path: `/autopsy/${mint}`,
    title: symbol ? `Share ${symbol.toUpperCase()}` : 'Share this token',
    filename: `token-pulse-${mint}.png`,
  }} />;
}

export function ShareDialog({ open, onOpenChange, reportId, live }: ShareDialogProps) {
  const [copied, setCopied] = useState('');
  const [saveError, setSaveError] = useState(false);
  const drafts = useSavedDrafts();
  const path = `/api/research/${reportId}`;
  const report = useQuery({
    queryKey: ['report', reportId], enabled: open && !!reportId, staleTime: Infinity, retry: false, networkMode: 'always',
    queryFn: async ({ signal }) => {
      const data = await get<ResearchReport>(path, requestSignal(signal));
      if (typeof data.post !== 'string' || !data.post.trim()) throw new Error('Post text missing');
      return data;
    },
  });
  const card = useQuery({
    queryKey: ['report-card', reportId], enabled: open && !!reportId, staleTime: Infinity, networkMode: 'always',
    retry: (count, error) => count < 1 && (!(error instanceof CardRequestError) || error.status >= 500),
    retryDelay: 500,
    queryFn: async ({ signal }) => {
      const response = await fetch(researchPng(reportId!), { signal: requestSignal(signal) });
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
  const liveCard = useQuery({
    queryKey: ['live-share-card', live?.api], enabled: open && !!live, refetchOnWindowFocus: false, retry: false, networkMode: 'always',
    queryFn: ({ signal }) => get<LiveShareCard>(live!.api, requestSignal(signal, 25_000)),
  });
  const reportPreview = usePreviewUrl(card.data);
  const previewUrl = live ? (liveCard.data ? `data:image/png;base64,${liveCard.data.png}` : undefined) : reportPreview;
  const link = new URL(live?.path ?? `/research/${reportId}`, location.origin).href;
  const text = liveCard.data ? attributedPost(liveCard.data.post, link) : report.data ? researchPost(report.data, link) : '';
  const filename = live?.filename ?? `token-pulse-${reportId}.png`;
  const pathToSource = live?.path ?? `/research/${reportId}`;
  const draftId = `${pathToSource}|${text}`;
  const saved = drafts.some((draft) => draft.id === draftId);
  const draftPng = live ? previewUrl : reportId && researchPng(reportId);
  const intent = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  const copy = async (value: string, what: string) => { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(''), 1500); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{live?.title ?? 'Share this research'}</DialogTitle>
          <DialogDescription>Open a text draft on X or download the PNG card based on the same CoinGecko data.</DialogDescription>
        </DialogHeader>
        {previewUrl
          ? <img src={previewUrl} alt="Share card" className="w-full rounded-lg border" />
          : live
            ? <ShareStatus error={liveCard.isFetching ? null : liveCard.error} label="share card and post text" wait="25 seconds" retry={() => void liveCard.refetch()} />
            : <ShareStatus error={card.isFetching ? null : card.error} label="PNG preview" wait="21 seconds" retry={() => void card.refetch()} />}
        {text
          ? <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border bg-background/60 p-3 font-sans text-[13px]">{text}</pre>
          : !live && <ShareStatus error={report.isFetching ? null : report.error} label="post text" retry={() => void report.refetch()} />}
        <div className="flex flex-wrap gap-2">
          {text && <Button asChild><a href={intent} target="_blank" rel="noreferrer"><ExternalLink /> Open X draft</a></Button>}
          <Button variant="outline" disabled={!text || !previewUrl || saved} onClick={() => {
            if (draftPng) setSaveError(!saveDraft({ id: draftId, path: pathToSource, title: report.data?.title ?? live?.title ?? 'Share card',
              text, png: draftPng, filename, savedAt: new Date().toISOString() }));
          }}><Bookmark /> {saved ? 'Draft saved' : 'Save draft'}</Button>
          <Button variant="outline" disabled={!text} onClick={() => copy(text, 'text')}><Copy /> {copied === 'text' ? 'Copied' : 'Copy text'}</Button>
          <Button variant="outline" onClick={() => copy(link, 'link')}><Copy /> {copied === 'link' ? 'Copied' : 'Copy link'}</Button>
          {previewUrl && <Button variant="outline" asChild><a href={previewUrl} download={filename}><Download /> Export PNG</a></Button>}
        </div>
        {saveError && <p role="status">Could not save this draft. Browser storage may be unavailable or full.</p>}
      </DialogContent>
    </Dialog>
  );
}
