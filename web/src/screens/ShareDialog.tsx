import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, BookmarkCheck, Copy, Download, ExternalLink, Share2 } from 'lucide-react';
import { Link } from 'react-router';
import { saveDraft, useSavedDrafts } from '@/lib/saved';
import type { LiveShareCard, PulseScope, ResearchReport } from '@shared/types';
import { Button } from '@/components/ui/button';
import { LoadingPanel } from '@/components/loading';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { get } from '@/lib/api';
import { marketShareTopics, researchShareTopics, tokenShareTopics, xLength, xLimit, type MarketShareTopic, type ResearchShareTopic, type TokenShareTopic } from '@shared/share';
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
type LiveCardSource = { api: string; path: string; link?: string; title: string; filename: string; body?: { snapshot: number; mints: string[] } };
type ShareDialogProps = { open: boolean; onOpenChange: (open: boolean) => void } &
  ({ reportId: string; live?: never } | { reportId?: never; live: LiveCardSource });

type TokenShareSource = { mint: string; symbol?: string; snapshotId?: number; move?: string | null; topic?: TokenShareTopic };

export function TokenShareDialog({ mint, symbol, snapshotId, move, topic, open, onOpenChange }: TokenShareSource & { open: boolean; onOpenChange: (open: boolean) => void }) {
  // The pinned snapshot, and the move the page was opened on, so the card, the X draft and the link read one finding.
  const params = new URLSearchParams();
  if (snapshotId != null) params.set('snapshot', String(snapshotId));
  if (snapshotId != null && move) params.set('move', move);
  const query = params.size ? `?${params}` : '';
  const label = topic ? tokenShareTopics[topic].title : undefined;
  const anchor = topic ? tokenShareTopics[topic].anchor : move ? 'state-hold' : '';
  const path = `/autopsy/${mint}${query}${anchor ? `#${anchor}` : ''}`;
  if (topic) params.set('topic', topic);
  const cardQuery = params.size ? `?${params}` : '';
  // These views can use supplemental pool and trade reads. Export their PNG here and link to the pinned evidence.
  const link = topic === 'wallets' || topic === 'depth' || topic === 'move-trading' ? path : `/api/share/token/${mint}${cardQuery}`;
  return <ShareDialog open={open} onOpenChange={onOpenChange} live={{
    api: `/api/tokens/${mint}/share${cardQuery}`,
    path, link,
    title: label ? `${label}${symbol ? ` · ${symbol.toUpperCase()}` : ''}` : symbol ? `Share ${symbol.toUpperCase()}` : 'Share this token',
    filename: `token-pulse-${mint}${topic ? `-${topic}` : ''}.png`,
  }} />;
}

export function TokenFindingShare({ label, compact, ...source }: TokenShareSource & { label: string; compact?: boolean }) {
  const [opened, setOpened] = useState<TokenShareSource>();
  if (source.snapshotId == null) return null;
  return <>
    <Button type="button" variant="outline" size={compact ? 'icon' : 'sm'} className={compact ? 'size-7 shrink-0' : 'shrink-0'}
      title={label} aria-label={label} onClick={() => setOpened(source)}><Share2 />{!compact && label}</Button>
    {opened && <TokenShareDialog {...opened} open onOpenChange={(open) => { if (!open) setOpened(undefined); }} />}
  </>;
}

export function MarketFindingShare({ topic, snapshotId, label, scope, since }: { topic: MarketShareTopic; snapshotId: number | null; label: string; scope?: PulseScope; since?: string }) {
  const [opened, setOpened] = useState<{ snapshot: number; query: string }>();
  if (snapshotId == null) return null;
  const { title, anchor } = marketShareTopics[topic];
  const open = () => {
    const params = new URLSearchParams({ snapshot: String(snapshotId) });
    if (scope && scope !== 'trending') params.set('scope', scope);
    if (since) params.set('since', since);
    setOpened({ snapshot: snapshotId, query: `?${params}` });
  };
  return <>
    <Button type="button" variant="outline" size="sm" onClick={open}><Share2 /> {label}</Button>
    {opened != null && <ShareDialog open onOpenChange={(open) => { if (!open) setOpened(undefined); }} live={{
      api: `/api/pulse/share/${topic}${opened.query}`,
      path: `/pulse${opened.query}#${anchor}`,
      link: `/api/share/market/${topic}${opened.query}`,
      title, filename: `token-pulse-${topic}-${opened.snapshot}.png`,
    }} />}
  </>;
}

export function DexMapShareButton({ snapshot, mints, query }: { snapshot: number; mints: string[]; query: string }) {
  const [source, setSource] = useState<LiveCardSource>();
  return <>
    <Button type="button" variant="outline" size="sm" onClick={() => {
      const params = new URLSearchParams(query);
      params.set('snapshot', String(snapshot));
      setSource({ api: '/api/tokens/dex-map/share', path: `/screener?${params}#dex-map`,
        body: { snapshot, mints }, title: 'Liquidity by DEX', filename: `token-pulse-dex-map-${snapshot}.png` });
    }}><Share2 /> Share DEX map</Button>
    {source && <ShareDialog live={source} open onOpenChange={(open) => { if (!open) setSource(undefined); }} />}
  </>;
}

export function ResearchFindingShare({ reportId, topic, label }: { reportId: string; topic: ResearchShareTopic; label: string }) {
  const [open, setOpen] = useState(false);
  const { title, anchor } = researchShareTopics[topic];
  return <>
    <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Share2 /> {label}</Button>
    {open && <ShareDialog open onOpenChange={setOpen} live={{ title,
      api: `/api/research/${reportId}/share/${topic}`, path: `/research/${reportId}#${anchor}`,
      link: `/api/share/research/${reportId}/${topic}`, filename: `token-pulse-${topic}-${reportId}.png`,
    }} />}
  </>;
}

/** Saves the edition's X draft (the server's post lines with attribution and link, plus its PNG) to Saved drafts in one click. */
export function SaveResearchDraft({ reportId, title }: { reportId: string; title: string }) {
  const drafts = useSavedDrafts();
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle');
  const path = `/research/${reportId}`;
  const saved = drafts.some((draft) => draft.path === path);
  const save = async () => {
    setStatus('saving');
    try {
      const report = await get<ResearchReport>(`/api/research/${reportId}`);
      const link = new URL(`/api/share/research/${reportId}`, location.origin).href;
      const text = researchPost(report, link);
      const ok = saveDraft({ id: `${path}|${text}`, path, title: report.title ?? title, text, png: researchPng(reportId),
        filename: `token-pulse-${reportId}.png`, savedAt: new Date().toISOString() });
      setStatus(ok ? 'idle' : 'error');
    } catch {
      setStatus('error');
    }
  };
  if (saved) {
    return (
      <Button variant="outline" asChild title="Draft saved. Open Saved drafts">
        <Link to="/saved"><BookmarkCheck /> Saved</Link>
      </Button>
    );
  }
  return (
    <Button variant="outline" disabled={status === 'saving'} onClick={() => void save()}
      title={status === 'error' ? 'Could not save the draft. Try again.' : 'Save the X draft and PNG to Saved drafts'}>
      <Bookmark /> {status === 'saving' ? 'Saving…' : status === 'error' ? 'Retry save' : 'Save X draft'}
    </Button>
  );
}

export function ShareDialog({ open, onOpenChange, reportId, live }: ShareDialogProps) {
  const [copied, setCopied] = useState('');
  const [saveError, setSaveError] = useState(false);
  const [copyError, setCopyError] = useState(false);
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
    queryKey: ['live-share-card', live?.api, live?.body], enabled: open && !!live, refetchOnWindowFocus: false, retry: false, networkMode: 'always',
    queryFn: async ({ signal }) => {
      if (!live?.body) return get<LiveShareCard>(live!.api, requestSignal(signal, 25_000));
      const response = await fetch(live.api, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(live.body), signal: requestSignal(signal, 25_000) });
      const data = await response.json();
      if (!response.ok) throw new CardRequestError(response.status, data.error ?? `HTTP ${response.status}`);
      return data as LiveShareCard;
    },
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
  const copy = async (value: string, what: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyError(false);
      setCopied(what);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      setCopyError(true);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl lg:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{live?.title ?? 'Share this research'}</DialogTitle>
          <DialogDescription>Download the PNG and attach it to your X draft. The draft includes the evidence link and CoinGecko attribution.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {text && <Button asChild><a href={intent} target="_blank" rel="noreferrer"><ExternalLink /> Open X draft</a></Button>}
          {previewUrl && <Button variant="outline" asChild><a href={previewUrl} download={filename}><Download /> Export PNG</a></Button>}
        </div>
        <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] md:items-start">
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
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!text || !previewUrl || saved} onClick={() => {
            if (draftPng) setSaveError(!saveDraft({ id: draftId, path: pathToSource, title: report.data?.title ?? live?.title ?? 'Share card',
              text, png: draftPng, filename, savedAt: new Date().toISOString() }));
          }}><Bookmark /> {saved ? 'Draft saved' : 'Save draft'}</Button>
          <Button variant="outline" disabled={!text} onClick={() => copy(text, 'text')}><Copy /> {copied === 'text' ? 'Copied' : 'Copy text'}</Button>
          <Button variant="outline" onClick={() => copy(link, 'link')}><Copy /> {copied === 'link' ? 'Copied' : 'Copy link'}</Button>
        </div>
        {saveError && <p role="status">Could not save this draft. Browser storage may be unavailable or full.</p>}
        {copyError && <p role="status">Clipboard access is unavailable. You can select and copy the draft text.</p>}
      </DialogContent>
    </Dialog>
  );
}
