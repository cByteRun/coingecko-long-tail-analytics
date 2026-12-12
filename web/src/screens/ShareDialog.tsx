import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Download, ExternalLink } from 'lucide-react';
import type { ResearchReport } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function ShareDialog({ open, onOpenChange, reportId }: { open: boolean; onOpenChange: (open: boolean) => void; reportId: string }) {
  const [copied, setCopied] = useState('');
  const report = useQuery({
    queryKey: ['report', reportId], enabled: open,
    queryFn: async () => (await fetch(`/api/research/${reportId}`)).json() as Promise<ResearchReport>,
  });
  const link = `${location.origin}/research/${reportId}`;
  const text = report.data ? `${report.data.post}\n${link}` : '';
  const copy = async (value: string, what: string) => { await navigator.clipboard.writeText(value); setCopied(what); setTimeout(() => setCopied(''), 1500); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Share this research</DialogTitle>
          <DialogDescription>PNG card and post text for X, generated from the immutable report with CoinGecko attribution.</DialogDescription>
        </DialogHeader>
        <img src={`/api/research/${reportId}/card.png`} alt="Share card" className="w-full rounded-lg border" />
        <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border bg-background/60 p-3 font-sans text-[13px]">{text || 'Loading…'}</pre>
        <div className="flex flex-wrap gap-2">
          <Button asChild><a href={`https://x.com/intent/post?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><ExternalLink /> Post on X</a></Button>
          <Button variant="outline" onClick={() => copy(text, 'text')}><Copy /> {copied === 'text' ? 'Copied' : 'Copy text'}</Button>
          <Button variant="outline" onClick={() => copy(link, 'link')}><Copy /> {copied === 'link' ? 'Copied' : 'Copy link'}</Button>
          <Button variant="outline" asChild><a href={`/api/research/${reportId}/card.png`} download={`token-pulse-${reportId}.png`}><Download /> Export PNG</a></Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
