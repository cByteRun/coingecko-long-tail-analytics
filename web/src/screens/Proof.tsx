import { useState } from 'react';
import { useLocation, Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Download, FlaskConical, Lock, Network } from 'lucide-react';
import type { Pulse } from '@shared/types';
import bundle from '../../../validation/evidence.json';
import bundleUrl from '../../../validation/evidence.json?url';
import { ForwardTest } from '@/components/forward-test';
import { PageHeader } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { get } from '@/lib/api';
import { count, dateTime } from '@/lib/format';

const repo = 'https://github.com/cByteRun/coingecko-long-tail-analytics/blob/main/';
const forwardApi = '/api/proof/forward';
type Seal = {
  id: string; snapshotAsOf: string; lockedAt: string; methodology: string; rules: string;
  tokens: number; sha256: string; hashMatches: boolean; timestampReceipt: boolean;
};


function LockedEvidence() {
  const query = useQuery({
    queryKey: ['proof-forward'],
    queryFn: ({ signal }) => get<{ forward: Pulse['forward']; seals: Seal[] }>(forwardApi, signal),
    refetchInterval: 60_000,
  });
  const [selected, setSelected] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const seal = query.data?.seals.find(({ id }) => id === selected) ?? query.data?.seals[0];
  return (
    <section id="forward-test" className="scroll-mt-24 space-y-3">
      <Card className="border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold"><Lock className="size-4 text-primary" /> Locked forward test</h2>
            <p className="mt-1 text-sm text-muted-foreground">Solana pool states were frozen before the registered 24h and 48h re-reads.</p>
          </div>
          {seal && <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline"><a href={`${forwardApi}.csv`}><Download /> Lock ledger (.csv)</a></Button>
            <Button asChild size="sm" variant="outline"><a href="/api/proof/outcomes.csv"><Download /> Forward test results (.csv)</a></Button>
            <Button asChild size="sm" variant="outline"><a href={`${forwardApi}/${seal.id}/json`}><Download /> Raw snapshot proof (.json)</a></Button>
          </div>}
        </div>
        {query.isPending && <p role="status" className="mt-3 text-sm">Loading the published forward artifacts…</p>}
        {query.isError && <Button className="mt-3" size="sm" variant="outline" onClick={() => void query.refetch()}>Retry forward artifacts</Button>}
        {seal && <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex flex-wrap items-center gap-2">Snapshot sealed
            <select className="rounded border bg-background px-2 py-1" value={seal.id} onChange={(event) => { setSelected(event.target.value); setCopyStatus(''); }}>
              {query.data?.seals.map((item) => <option key={item.id} value={item.id}>{dateTime(item.snapshotAsOf)} UTC · {count(item.tokens)} states · {item.rules}</option>)}
            </select>
          </label>
          <span>Lock written {dateTime(seal.lockedAt)} UTC</span>
          <span className={seal.hashMatches ? 'text-primary' : 'text-outflow'}>{seal.hashMatches ? 'SHA-256 matches ledger' : 'SHA-256 mismatch'}</span>
          <button type="button" title={seal.sha256} className="rounded border px-2 py-1 font-mono" onClick={async () => {
            try { await navigator.clipboard.writeText(seal.sha256); setCopyStatus('Hash copied'); }
            catch { setCopyStatus(seal.sha256); }
          }}>{seal.sha256.slice(0, 12)}… Copy SHA-256</button>
          <span aria-live="polite" className="break-all">{copyStatus}</span>
          {seal.timestampReceipt && <a className="text-primary underline" href={`${forwardApi}/${seal.id}/ots`}>OpenTimestamps receipt (.ots) · verify independently</a>}
        </div>}
      </Card>
      {query.data && <ForwardTest forward={query.data.forward} />}
    </section>
  );
}

function SpecMap() {
  const { hash } = useLocation();
  const [filter, setFilter] = useState('All');
  const groups = [...new Set(bundle.calculations.map(({ id }) => id.split('-')[0]))];
  const active = bundle.calculations.find(({ id }) => `#${id.toLowerCase()}` === hash) ?? bundle.calculations[0];
  const visible = bundle.calculations.filter(({ id }) => filter === 'All' || id.startsWith(`${filter}-`));
  const sources = (items: { label: string; path: string }[]) => items.map(({ label, path }, index) =>
    <a className="rounded border px-2 py-1 text-xs text-primary hover:underline" key={`${path}-${index}`} href={repo + path}>{label}</a>);
  return (
    <section id="spec-map" className="scroll-mt-24 space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Network className="size-5 text-primary" /> Interactive spec map</h2>
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <Card className="p-4">
          <div className="flex flex-wrap gap-1.5" aria-label="Filter calculations">
            {['All', ...groups].map((group) => <Button key={group} size="sm" variant={group === filter ? 'default' : 'outline'} aria-pressed={group === filter} onClick={() => setFilter(group)}>{group}</Button>)}
          </div>
          {[...new Set(visible.map(({ group }) => group))].map((group) => <div className="mt-4" key={group}>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">{group}</h3>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {visible.filter((row) => row.group === group).map(({ id, title }) =>
                <Link key={id} to={`/proof#${id.toLowerCase()}`} aria-current={id === active.id ? 'true' : undefined}
                  className="scroll-mt-24 rounded-md border px-2 py-1.5 text-xs hover:border-primary/50 aria-[current=true]:border-primary aria-[current=true]:bg-primary/10">
                  <b className="block text-primary">{id}</b>{title}
                </Link>)}
            </div>
          </div>)}
        </Card>
        <Card id={active.id.toLowerCase()} className="scroll-mt-28 space-y-3 p-4">
          <h3 className="font-semibold"><span className="mr-2 font-mono text-primary">{active.id}</span>{active.title}</h3>
          <p className="text-sm">{active.question}</p>
          <dl className="grid gap-3 text-sm">
            {[
              ['CoinGecko input', active.source], ['Calculation', active.formula], ['Interpretation', active.interpretation],
              ['Where to read it', active.destination], ['Business invariant', active.invariant], ['Automated coverage', active.coverage],
            ].map(([title, content]) => <div key={title}><dt className="text-xs font-semibold text-muted-foreground">{title}</dt><dd className="mt-0.5">{content}</dd></div>)}
          </dl>
          <div className="flex flex-wrap gap-1.5">{sources(active.implementation)}</div>
          <details className="rounded border p-2 text-sm">
            <summary className="cursor-pointer">{active.priority} · {active.checks.length} documented checks</summary>
            <div className="mt-2 flex flex-wrap gap-1.5">{sources(active.checks)}</div>
          </details>
          <details className="rounded border p-2 text-sm">
            <summary className="cursor-pointer">Vitest results in linked files</summary>
            {active.testFiles.map((file) => <div key={file} className="mt-2">
              <a className="text-primary underline" href={repo + file}>{file}</a>
              <ul className="mt-1 space-y-1 pl-3 text-xs">{bundle.resultsByFile[file as keyof typeof bundle.resultsByFile]?.map((test) =>
                <li key={test.name}><span className="mr-2 text-primary">{test.status}</span>{test.name}</li>)}</ul>
            </div>)}
          </details>
          <div className="flex flex-wrap gap-3 text-xs text-primary">
            <a className="underline" href={`${repo}docs/MATH_SPEC.md#${active.id.toLowerCase()}`}>MATH_SPEC row</a>
            <a className="underline" href={`${repo}docs/MATH_SPEC_VALIDATION.md#four-or-five-business-invariants-per-calculation`}>MATH_SPEC_VALIDATION</a>
          </div>
        </Card>
      </div>
    </section>
  );
}

export function Proof() {
  const documented = bundle.calculations.reduce((sum, row) => sum + row.checks.length, 0);
  return <div className="mx-auto flex max-w-[1280px] flex-col gap-6">
    <PageHeader title="Proof & Trust" description="Inspect what was frozen before the outcome, trace a reading back to CoinGecko, and replay the cases that test the rules." />
    <LockedEvidence />
    <SpecMap />
    <section id="business-invariants" className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><FlaskConical className="size-5 text-primary" /> Business invariants</h2>
          <p className="text-sm text-muted-foreground">{bundle.calculations.length} calculation IDs · {documented} documented checks · {bundle.suite.passed} of {bundle.suite.total} Vitest cases passed</p>
        </div>
        <Button asChild size="sm" variant="outline"><a href={bundleUrl} download="token-pulse-validation.json"><Download /> Export validation suite (.json)</a></Button>
      </div>
      <div className="grid items-start gap-3 md:grid-cols-2">
        {bundle.fixtures.map(({ id, trap, test, explanation, input, expected }) => <Card key={id} className="space-y-2 p-4">
          <Link className="text-xs font-semibold text-primary hover:underline" to={`/proof#${id.toLowerCase()}`}>{id} · P0 · Synthetic fixture</Link>
          <h3 className="font-semibold">{trap}</h3>
          <p className="text-sm text-muted-foreground">{explanation}</p>
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">Inspect fixture JSON</summary>
            <pre className="mt-2 overflow-auto rounded border bg-background px-3 py-2 text-xs">{JSON.stringify({ input, expected }, null, 2)}</pre>
            <a href={`${repo}test/math-spec-evidence.test.tsx`} className="mt-2 inline-block text-xs text-primary underline">{test}</a>
          </details>
        </Card>)}
      </div>
    </section>
  </div>;
}
