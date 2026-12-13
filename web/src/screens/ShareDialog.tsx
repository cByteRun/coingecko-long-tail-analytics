import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Copy, Download, ExternalLink } from 'lucide-react';
import { saveDraft, useSavedDrafts } from '@/lib/saved';
import type { LiveShareCard, ResearchReport } from '@shared/types';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/loading';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { get } from '@/lib/api';
import { xLength, xLimit } from '@shared/share';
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

/** `link` is the public share URL that unfurls; `path` is the screen it opens. */
type LiveCardSource = { api: string; path: string; link?: string; title: string; filename: string };
type ShareDialogProps = { open: boolean; onOpenChange: (open: boolean) => void } &
  ({ reportId: string; live?: never } | { reportId?: never; live: LiveCardSource });

export function TokenShareDialog({ mint, symbol, snapshotId, move, open, onOpenChange }: { mint: string; symbol?: string; snapshotId?: number; move?: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  // The pinned snapshot, and the move the page was opened on, so the card, the X draft and the link read one finding.
  const params = new URLSearchParams();
  if (snapshotId != null) params.set('snapshot', String(snapshotId));
  if (snapshotId != null && move) params.set('move', move);
  const query = params.size ? `?${params}` : '';
  return <ShareDialog open={open} onOpenChange={onOpenChange} live={{
    api: `/api/tokens/${mint}/share${query}`,
    path: `/autopsy/${mint}${query}`,
    link: `/api/share/token/${mint}${query}`,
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
  // The share URL unfurls on X and in chat apps as the card below, then opens the evidence.
  const link = new URL(live ? live.link ?? live.path : `/api/share/research/${reportId}`, location.origin).href;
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
          <DialogDescription>The card and the post lead with the finding, then why and what it means for a position. Both read the same CoinGecko snapshot, and the link opens the evidence behind them.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {text && <Button asChild><a href={intent} target="_blank" rel="noreferrer"><ExternalLink /> Open X draft</a></Button>}
          {previewUrl && <Button variant="outline" asChild><a href={previewUrl} download={filename}><Download /> Export PNG</a></Button>}
        </div>
        {previewUrl
          ? <img src={previewUrl} alt="Share card" className="w-full rounded-lg border" />
          : live
            ? <ShareStatus error={liveCard.isFetching ? null : liveCard.error} label="share card and post text" wait="25 seconds" retry={() => void liveCard.refetch()} />
            : <ShareStatus error={card.isFetching ? null : card.error} label="PNG preview" wait="21 seconds" retry={() => void card.refetch()} />}
        {text
          ? (
            <div className="rounded-lg border bg-background/60 p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold tracking-[.12em] text-muted-foreground uppercase">
                <span>Post draft</span><span className="num normal-case tracking-normal">{xLength(text)} / {xLimit}</span>
              </div>
              <div className="flex flex-col gap-1 text-[13.5px] leading-snug [overflow-wrap:anywhere]">
                {text.split('\n').map((line, index) => <p key={index} className={index === 0 ? 'font-semibold text-foreground' : /^https?:/.test(line) ? 'text-ring' : 'text-foreground/80'}>{line}</p>)}
              </div>
            </div>
          )
          : !live && <ShareStatus error={report.isFetching ? null : report.error} label="post text" retry={() => void report.refetch()} />}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!text || !previewUrl || saved} onClick={() => {
            if (draftPng) setSaveError(!saveDraft({ id: draftId, path: pathToSource, title: report.data?.title ?? live?.title ?? 'Share card',
              text, png: draftPng, filename, savedAt: new Date().toISOString() }));
          }}><Bookmark /> {saved ? 'Draft saved' : 'Save draft'}</Button>
          <Button variant="outline" disabled={!text} onClick={() => copy(text, 'text')}><Copy /> {copied === 'text' ? 'Copied' : 'Copy text'}</Button>
          <Button variant="outline" onClick={() => copy(link, 'link')}><Copy /> {copied === 'link' ? 'Copied' : 'Copy link'}</Button>
        </div>
        {saveError && <p role="status">Could not save this draft. Browser storage may be unavailable or full.</p>}
      </DialogContent>
    </Dialog>
  );
}
