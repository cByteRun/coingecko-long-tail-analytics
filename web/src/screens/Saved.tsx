import { useState } from 'react';
import { Link } from 'react-router';
import { Empty, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { dateTime } from '@/lib/format';
import { removeDraft, useSavedDrafts } from '@/lib/saved';

export function Saved() {
  const drafts = useSavedDrafts();
  const [selected, setSelected] = useState<string>();
  const [notice, setNotice] = useState('');
  const draft = drafts.find((item) => item.id === selected) ?? drafts[0];
  const previousReport = localStorage.getItem('saved-report');
  return (
    <div className="flex flex-col gap-3">
      <PageHeader art={{ from: 'Your evidence', to: 'Ready to share' }} title="Saved drafts" description="Choose a card to download its PNG or open its post on X. Drafts are stored in this browser." />
      {previousReport && <Link to={`/research/${encodeURIComponent(previousReport)}`} className="text-sm text-primary hover:underline">Open your previously bookmarked research brief</Link>}
      {!draft ? <div id="saved-drafts"><Empty>Save a draft from Daily Research or a share card to see it here.</Empty></div> : (
        <div id="saved-drafts" className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Card className="flex flex-col gap-2 self-start p-3" aria-label="Saved cards">
            {drafts.map((item) => <Button key={item.id} variant={item.id === draft.id ? 'secondary' : 'ghost'} aria-pressed={item.id === draft.id}
              className="h-auto justify-start whitespace-normal py-2 text-left" onClick={() => { setSelected(item.id); setNotice(''); }}>
              <span>{item.title}<span className="block text-xs text-muted-foreground">Saved {dateTime(item.savedAt)} UTC</span></span>
            </Button>)}
          </Card>
          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">{draft.title}</h2>
            <img src={draft.png} alt="Saved share card" className="w-full rounded-lg border" />
            <pre className="whitespace-pre-wrap break-words rounded-lg border p-3 font-sans text-sm">{draft.text}</pre>
            <div className="flex flex-wrap gap-2">
              <Button asChild><a target="_blank" rel="noreferrer" href={`https://x.com/intent/tweet?text=${encodeURIComponent(draft.text)}`}>Open X draft</a></Button>
              <Button variant="outline" onClick={async () => {
                try { await navigator.clipboard.writeText(draft.text); setNotice('Post copied.'); } catch { setNotice('Could not copy the post.'); }
              }}>Copy post</Button>
              <Button variant="outline" asChild><a href={draft.png} download={draft.filename}>Download PNG</a></Button>
              <Button variant="outline" asChild><Link to={draft.path}>Open source</Link></Button>
              <Button variant="ghost" onClick={() => setNotice(removeDraft(draft.id) ? 'Draft removed.' : 'Could not remove the draft.')}>Remove draft</Button>
            </div>
          </Card>
        </div>
      )}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    </div>
  );
}
