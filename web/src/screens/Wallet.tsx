import { EvidencePath } from '@/components/path';
import { LoadingPanel } from '@/components/loading';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Info, Loader2, Lock, ShieldCheck, Sparkles, Star, Wallet as WalletIcon } from 'lucide-react';
import type { ExitLevel, WalletCheck, WalletHolding } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FlowCell, flowDefinition } from '@/components/liquidity';
import { GradedAvatar } from '@/components/watch';
import { screenQuestion, Attribution, Delta, Emphasis, Empty, InfoTip, PageHeader, StateBadge, stateColor, Marked } from '@/components/common';
import { checkWallet, useTokens } from '@/lib/api';
import { useWatchlist } from '@/lib/saved';
import { ago, pct, shortAddress, signedPct, usd } from '@/lib/format';

const goldenStageLabel = { confirmed: 'Golden', setup: 'Golden setup', lost: 'Golden lost', candidate: 'Golden candidate' } as const;
import { connectAddress, useWallets, type StandardWallet } from '@/lib/wallet';
import { cn } from '@/lib/utils';
import { DurabilityChip } from '@/components/durability';
import { methodology } from '@shared/methodology';

/**
 * A public organization wallet, so the check can be tried without sharing a personal address: the Pump.fun Squads
 * multisig as labeled on the PUMP buybacks dashboard (dune.com/asxn_research/pump-buybacks). It holds many launchpad tokens.
 */
const sampleWallet = 'G8CcfRffqZWHSAQJXLDfwbAkGE95SddUqVXnTrL4kqjm';

/** The base58 part of a pasted address or explorer link, for the summary label only. */
const addressLabel = (input: string) => shortAddress(input.split(/[^1-9A-HJ-NP-Za-km-z]+/).find((part) => part.length >= 32 && part.length <= 44) ?? input);

const exitTone: Record<ExitLevel, string> = {
  High: 'text-alive bg-alive/12 border-alive/35',
  Medium: 'text-declining bg-declining/12 border-declining/40',
  Low: 'text-zombie bg-zombie/12 border-zombie/40',
  Unknown: 'text-unknown bg-unknown/12 border-unknown/40',
};
const exitColor: Record<ExitLevel, string> = { High: 'var(--alive)', Medium: 'var(--declining)', Low: 'var(--zombie)', Unknown: 'var(--unknown)' };

function ConnectButtons({ onAddress, disabled }: { onAddress: (address: string) => void; disabled: boolean }) {
  const wallets = useWallets();
  const [error, setError] = useState<string | null>(null);
  const connect = async (wallet: StandardWallet) => {
    setError(null);
    try { onAddress(await connectAddress(wallet)); } catch (reason) { setError(reason instanceof Error ? reason.message : 'The wallet did not share an address.'); }
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {wallets.map((wallet) => (
          <Button key={wallet.name} variant="outline" disabled={disabled} onClick={() => connect(wallet)}>
            <img src={wallet.icon} alt="" className="size-4 rounded" /> Connect {wallet.name}
          </Button>
        ))}
        {!wallets.length && (
          <Button variant="outline" asChild>
            <a href="https://phantom.com/download" target="_blank" rel="noreferrer"><WalletIcon /> No Solana wallet found in this browser</a>
          </Button>
        )}
      </div>
      {error && <p className="text-[12px] text-zombie">{error}</p>}
    </div>
  );
}

function AddressForm({ onAddress, pending }: { onAddress: (address: string) => void; pending: boolean }) {
  const [text, setText] = useState('');
  const submit = (event: FormEvent) => { event.preventDefault(); if (text.trim()) onAddress(text.trim()); };
  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-2 sm:flex-row">
      <Input value={text} onChange={(event) => setText(event.target.value)} placeholder="Wallet address or explorer link" aria-label="Solana wallet address or explorer link"
        className="h-10 min-w-0 flex-1 font-mono text-[13px]" autoComplete="off" spellCheck={false} />
      <Button type="submit" size="lg" disabled={pending || !text.trim()}>{pending ? <Loader2 className="motion-safe:animate-spin" /> : <ShieldCheck />} {pending ? 'Checking wallet…' : 'Check wallet'}</Button>
    </form>
  );
}

function Start({ onAddress, pending, error }: { onAddress: (address: string) => void; pending: boolean; error: string | null }) {
  return (
    <section className="panel-glow grid gap-6 px-4 py-6 sm:px-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-primary"><WalletIcon className="size-4" /> Check a Solana wallet</p>
        <h2 className="mt-1.5 text-[26px] leading-[1.15] font-bold tracking-tight">Which of your tokens are still trading, and how large is each position against its pool?</h2>
        <p className="mt-2 max-w-[720px] text-[14px] leading-snug text-foreground/80">
          Paste an address or connect a wallet. Token Pulse reads the holdings from CoinGecko, gives each token its lifecycle state and compares each position with its main pool reserve.
        </p>
        <div className="mt-5 flex flex-col gap-3">
          <AddressForm onAddress={onAddress} pending={pending} />
          <ConnectButtons onAddress={onAddress} disabled={pending} />
          {error && <p className="text-[13px] text-zombie">{error}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t pt-4 text-[13px] text-foreground/85 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
        <p className="flex items-center gap-2 font-semibold"><Lock className="size-4" /> Read-only</p>
        <ul className="space-y-1.5">
          {['Only the public address is read.', 'No transaction and no signature are requested.', 'The address is not stored, logged or put in the page URL.'].map((text) => (
            <li key={text} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />{text}</li>
          ))}
        </ul>
        <button type="button" disabled={pending} onClick={() => onAddress(sampleWallet)} className="mt-1 text-left text-[12.5px] underline underline-offset-2 hover:text-primary cursor-pointer">
          Try the public Pump.fun multisig ({shortAddress(sampleWallet)})
        </button>
      </div>
    </section>
  );
}

function Summary({ data, address, onReset }: { data: WalletCheck; address: string; onReset: () => void }) {
  const { headline, highlight, body, points } = data.narrative;
  return (
    <section className="panel-glow grid gap-5 px-4 py-5 sm:px-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-primary">
          <Sparkles className="size-4" /> Wallet {addressLabel(address)}
          <button type="button" onClick={onReset} className="text-[12px] font-normal text-foreground/70 underline underline-offset-2 hover:text-primary cursor-pointer">Check another</button>
        </p>
        {headline && <h2 className="mt-1.5 text-[28px] leading-[1.15] font-bold tracking-tight"><Emphasis text={headline} highlight={highlight} /></h2>}
        <p className="mt-2 max-w-[760px] text-[14px] leading-snug text-foreground/85"><Marked text={body} /></p>
      </div>
      <ul className="space-y-1.5 self-center border-t pt-4 text-[13px] text-foreground/90 2xl:border-t-0 2xl:border-l 2xl:pt-0 2xl:pl-6">
        {points.map((text, index) => <li key={index} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /><Marked text={text} /></li>)}
      </ul>
    </section>
  );
}

function Kpis({ data }: { data: WalletCheck }) {
  const { totals } = data;
  const items: [string, string, string][] = [
    ['Wallet value', usd(totals.valueUsd), `${totals.holdings.toLocaleString('en-US')} holdings on Solana`],
    ['Checked', usd(totals.checkedUsd), `${totals.checked} largest tokens`],
    ['SOL and stablecoins', usd(totals.baseUsd), 'Counted, no lifecycle state'],
    ['Not checked', usd(totals.beyondUsd + totals.thinUsd), `${totals.beyond} beyond the limit · ${totals.thin} with thin pools`],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map(([label, value, note]) => (
        <div key={label} className="panel px-4 py-3">
          <p className="text-[12px] text-foreground/75">{label}</p>
          <p className="mt-0.5 text-[22px] leading-tight font-bold num">{value}</p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">{note}</p>
        </div>
      ))}
    </div>
  );
}

function ShareBar({ parts }: { parts: { key: string; share: number; color: string; label: string }[] }) {
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-muted">
        {parts.map((part) => <div key={part.key} style={{ width: `${part.share * 100}%`, background: part.color }} title={`${part.label}: ${pct(part.share)}`} />)}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: part.color }} />{part.label}<span className="ml-auto num text-foreground/80">{pct(part.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** How much of the checked value has a lifecycle history: only snapshot reads can show a move. */
function Coverage({ data }: { data: WalletCheck }) {
  const sum = (source: WalletHolding['source']) => data.holdings.filter((holding) => holding.source === source).reduce((total, holding) => total + holding.share, 0);
  const parts = [
    { key: 'snapshot', share: sum('snapshot'), color: '#4fb8ff', label: 'Snapshot, with history' },
    { key: 'live', share: sum('live'), color: '#a78bfa', label: 'Live read, no history' },
    { key: 'none', share: sum('none'), color: '#3a4048', label: 'No pool' },
  ];
  return (
    <div className="mt-1 border-t pt-2">
      <p className="mb-1.5 text-[11px] font-semibold tracking-[.06em] text-muted-foreground uppercase">Coverage of the checked value</p>
      <div className="flex h-2 overflow-hidden rounded-full bg-muted">{parts.map((part) => <div key={part.key} style={{ width: `${part.share * 100}%`, background: part.color }} title={`${part.label}: ${pct(part.share)}`} />)}</div>
      <ul className="mt-1.5 grid gap-0.5 text-[11px] text-muted-foreground">
        {parts.map((part) => <li key={part.key} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: part.color }} />{part.label}<span className="ml-auto num">{pct(part.share)}</span></li>)}
      </ul>
    </div>
  );
}

function Mixes({ data }: { data: WalletCheck }) {
  const moved = data.holdings.filter((holding) => holding.move && data.meta.asOf
    && Date.parse(data.meta.asOf) - Date.parse(holding.move.at) <= methodology.wallet.movedHours * 3600000);
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Card className={cn(moved.length > 0 && 'border-[#f5c84c]/45')}>
        <CardHeader className="flex-col items-start gap-0">
          <CardTitle>Changed State <InfoTip>Holdings whose token moved between lifecycle states in the {methodology.wallet.movedHours}h before the snapshot, with the share of the checked value they hold. Live reads have no history and never count.</InfoTip></CardTitle>
          <CardDescription>In the last {methodology.wallet.movedHours}h, share of the checked value</CardDescription>
        </CardHeader>
        <CardContent className="mt-3 grid gap-2">
          <p className="flex items-baseline gap-2"><span className="text-[28px] font-bold leading-none num">{pct(data.totals.movedShare)}</span><span className="text-[12.5px] text-muted-foreground">{data.totals.moved} of {data.totals.checked} tokens</span></p>
          {moved.length ? (
            <ul className="grid gap-1.5 text-[12.5px]">
              {moved.map((holding) => (
                <li key={holding.mint} className="grid gap-0.5">
                  <Link to={`/autopsy/${holding.mint}#state-durability`} className="flex items-center gap-1.5 hover:text-primary">
                    <span className="font-semibold">{holding.symbol}</span>
                    <span className="size-2 rounded-full" style={{ background: stateColor[holding.move!.from] }} />{holding.move!.from}
                    <span className="text-muted-foreground">→</span>
                    <span className="size-2 rounded-full" style={{ background: stateColor[holding.move!.to] }} />{holding.move!.to}
                    <span className="ml-auto num text-muted-foreground">{pct(holding.share)}</span>
                  </Link>
                  {/* The evidence path: the move and its durability, the trades around it, then the token on Solscan. */}
                  <span className="flex flex-wrap gap-x-2 pl-0.5 text-[11px] text-muted-foreground">
                    {holding.durability && <DurabilityChip level={holding.durability} />}
                    <EvidencePath mint={holding.mint} />
                    <a href={`https://solscan.io/token/${holding.mint}`} target="_blank" rel="noreferrer" className="inline-flex items-center hover:text-primary">Solscan<ArrowUpRight className="size-3" /></a>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[12.5px] text-muted-foreground">No checked holding changed state in this window.</p>}
          <Coverage data={data} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-col items-start gap-0">
          <CardTitle>Lifecycle Mix <InfoTip>Share of the checked value by each token's lifecycle state, from the latest snapshot or a live read of its main pool.</InfoTip></CardTitle>
          <CardDescription>Share of the checked value</CardDescription>
        </CardHeader>
        <CardContent className="mt-3">
          <ShareBar parts={data.mix.map((entry) => ({ key: entry.state, share: entry.share, color: stateColor[entry.state], label: `${entry.state} · ${entry.count}` }))} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-col items-start gap-0">
          <CardTitle>Exit Capacity <InfoTip>Position value ÷ main pool reserve. An estimate by reserve, not an execution simulation.</InfoTip></CardTitle>
          <CardDescription>Share of the checked value</CardDescription>
        </CardHeader>
        <CardContent className="mt-3">
          <ShareBar parts={data.exits.map((entry) => ({ key: entry.level, share: entry.share, color: exitColor[entry.level], label: `${entry.level} · ${entry.count}` }))} />
        </CardContent>
      </Card>
    </div>
  );
}

/** A holding that needs a look: past its active phase, a Low exit, or liquidity leaving its pool. Same states as the risk share. */
const holdingFlagged = (holding: WalletHolding) => (holding.state != null && flaggedStates.has(holding.state)) || holding.exit === 'Low'
  || holding.liquidity?.level === 'Outflow' || holding.liquidity?.lp === 'removed';

/**
 * Each holding as a lifecycle row: the token with its Golden mark, value and weight, its state and how it got there,
 * where liquidity moved in its pool, and the position against the reserve. Every sentence is the server's.
 */
function Holdings({ data }: { data: WalletCheck }) {
  const max = Math.max(...data.holdings.map((holding) => holding.share), 0.0001);
  return (
    <Card className="overflow-hidden p-0">
      <CardHeader className="flex-col items-start gap-0 px-4 pt-4">
        <CardTitle>Checked Holdings <InfoTip>Snapshot: state, Liquidity Flow and Golden stage from the latest Token Pulse snapshot. Live: read now from the main pool, without a previous observation, so it has no Liquidity Flow. {flowDefinition}</InfoTip></CardTitle>
        <CardDescription>Largest first. Flagged rows: Zombie, Declining or Dormant, Low Exit Capacity, liquidity Outflow or LP removed. Open a token for its full Autopsy.</CardDescription>
      </CardHeader>
      <div className="mt-3 overflow-x-auto">
        <Table className="text-[12px]">
          <TableHeader>
            <TableRow>
              {([['Token', 'pl-4'], ['Value · weight'], ['24h', 'text-right'], ['Lifecycle state'], [`Liquidity flow\n(${methodology.liquidityFlow.hours}h)`], ['Exit Capacity\n(your position)'], ['Why this state'], ['Source', 'pr-4']] as [string, string?][])
                .map(([label, extra]) => <TableHead key={label} className={cn('h-10 text-[11px] leading-tight whitespace-pre-line', extra)}>{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.holdings.map((holding) => {
              const flagged = holdingFlagged(holding);
              return (
                <TableRow key={holding.mint} className={cn(flagged && 'bg-zombie/[0.045]', holding.state === 'Golden' && 'bg-golden/[0.05]')}>
                  <TableCell className="pl-4">
                    <Link to={`/autopsy/${holding.mint}`} className="flex items-center gap-2.5 hover:text-primary">
                      <GradedAvatar image={holding.image} mint={holding.mint} symbol={holding.symbol} grade={holding.state === 'Golden' ? 'Golden' : null} size={32} />
                      <span className="min-w-0"><span className="flex items-center gap-1 font-semibold">{flagged ? <AlertTriangle className="size-3.5 text-zombie" aria-label="Flagged" /> : holding.state && <CheckCircle2 className="size-3.5 text-alive" aria-label="Not flagged" />}${holding.symbol.toUpperCase()}</span><span className="block max-w-[140px] truncate text-[11.5px] text-muted-foreground">{holding.name}</span></span>
                    </Link>
                    <a href={`https://solscan.io/token/${holding.mint}`} target="_blank" rel="noreferrer" className="mt-0.5 ml-[42px] inline-flex items-center text-[11px] text-muted-foreground hover:text-primary">Solscan<ArrowUpRight className="size-3" /></a>
                  </TableCell>
                  <TableCell className="min-w-[120px]">
                    <span className="block font-semibold num">{usd(holding.valueUsd)}</span>
                    <span className="mt-1 flex items-center gap-1.5"><span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.07]"><span className="block h-full rounded-full bg-primary" style={{ width: `${(holding.share / max) * 100}%` }} /></span><span className="text-[11px] text-muted-foreground num">{pct(holding.share)}</span></span>
                  </TableCell>
                  <TableCell className="text-right"><Delta value={holding.priceChange24h == null ? null : holding.priceChange24h / 100} suffix={(value) => signedPct(value)} /></TableCell>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-1">{holding.state ? <StateBadge state={holding.state} icon /> : <span className="text-muted-foreground">—</span>}
                      {holding.golden && holding.golden !== 'confirmed' && <span className="rounded-md border border-golden/40 bg-golden/10 px-1.5 py-[1px] text-[10.5px] font-semibold text-golden">{goldenStageLabel[holding.golden]}</span>}</span>
                    {holding.move && <p className="mt-1 text-[11px] text-muted-foreground">from {holding.move.from} · {ago(holding.move.at)}</p>}
                    <span className="mt-1 flex flex-wrap items-center gap-1">{holding.durability && holding.durability !== 'Unknown' && <DurabilityChip level={holding.durability} />}
                      {holding.score != null && <span className={cn('rounded-md border px-1.5 py-[1px] text-[10.5px] num', holding.score >= methodology.zombieScore ? 'border-zombie/45 text-zombie' : 'text-muted-foreground')}>{holding.score}/{methodology.signalCount} signals</span>}</span>
                  </TableCell>
                  <TableCell>{holding.liquidity ? <FlowCell flow={holding.liquidity} /> : <span className="text-[11px] text-muted-foreground">{holding.source === 'live' ? 'Live read: no earlier reading' : '—'}</span>}</TableCell>
                  <TableCell className="min-w-[200px] max-w-[280px] whitespace-normal">
                    <span className="flex items-center gap-2"><span className={cn('inline-flex rounded-md border px-2 py-[2px] text-[11.5px] font-semibold', exitTone[holding.exit])}>{holding.exit}</span>
                      {holding.positionShare != null && <span className="text-[11px] text-muted-foreground num">{pct(holding.positionShare)} of reserve</span>}</span>
                    {holding.positionShare != null && <span className="mt-1 block h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-white/[0.07]" aria-hidden><span className={cn('block h-full rounded-full', holding.exit === 'High' ? 'bg-alive' : holding.exit === 'Medium' ? 'bg-declining' : 'bg-zombie')} style={{ width: `${Math.min(100, (holding.positionShare / methodology.exit.medium) * 100)}%` }} /></span>}
                    <p className="mt-1 text-[11.5px] leading-snug text-foreground/80"><Marked text={holding.exitText} /></p>
                  </TableCell>
                  <TableCell className="max-w-[260px] whitespace-normal text-[12px] leading-snug text-foreground/85"><Marked text={holding.reason} /></TableCell>
                  <TableCell className="pr-4 text-[12px] text-muted-foreground capitalize">{holding.source === 'none' ? 'No pool' : holding.source}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {!data.holdings.length && <Empty className="m-4">No token in this wallet has a pool deep enough to check.</Empty>}
      </div>
    </Card>
  );
}

function Notes({ data }: { data: WalletCheck }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-[16px]"><Info className="size-4 text-primary" /> How to read this</CardTitle></CardHeader>
      <CardContent className="mt-2 grid gap-3 md:grid-cols-3">
        {data.narrative.notes.map(({ label, text }) => <p key={label} className="text-[13px] leading-snug"><b>{label}</b> <Marked text={text} /></p>)}
      </CardContent>
    </Card>
  );
}

/** States that the check flags: the token is past its active phase or losing it. Same set as the wallet risk share. */
const flaggedStates = new Set(['Zombie', 'Declining', 'Dormant']);

/**
 * Watchlist check: the tokens saved in this browser, read from the snapshot every screen uses. Needs no address and
 * sends none: the watchlist never leaves the browser. Each reason is the stored server text for the token's state.
 */
function WatchlistCheck() {
  const watch = useWatchlist();
  const tokens = useTokens(undefined, undefined, undefined, watch.length > 0);
  if (!watch.length) {
    return (
      <Card><CardHeader className="flex-col items-start gap-0"><CardTitle className="flex items-center gap-2"><Star className="size-4 text-primary" /> Your watchlist</CardTitle>
        <CardDescription>Star tokens in Token Screener or Token Autopsy and this check reads them from every new snapshot: state, last move and a {usd(methodology.positionProbeUsd)} position against the pool.</CardDescription></CardHeader>
        <CardContent className="mt-2"><Link to="/screener" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Open Token Screener <ArrowUpRight className="size-3.5" /></Link></CardContent>
      </Card>
    );
  }
  const rows = (tokens.data?.tokens ?? []).filter((row) => watch.includes(row.mint));
  const flagged = rows.filter((row) => flaggedStates.has(row.state) || row.probe?.level === 'Low' || row.liquidity?.level === 'Outflow' || row.liquidity?.lp === 'removed');
  const missing = watch.length - rows.length;
  return (
    <Card id="watchlist-check" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle className="flex items-center gap-2"><Star className="size-4 text-primary" /> Your watchlist
          <InfoTip>Tokens saved in this browser, read from the latest snapshot. Flagged: Zombie, Declining or Dormant, liquidity Outflow or LP removed, or a {usd(methodology.positionProbeUsd)} position at Low Exit Capacity (above {pct(methodology.exit.medium, 0)} of the main pool reserve). The list never leaves this browser.</InfoTip></CardTitle>
        <CardDescription>{tokens.isLoading ? 'Reading the snapshot…' : `${rows.length} of ${watch.length} watched tokens in the snapshot · ${flagged.length} flagged for Zombie, Declining, Dormant, Outflow or Low Exit`}</CardDescription>
      </CardHeader>
      <CardContent className="mt-2">
        {rows.length > 0 && (
          <Table>
            <TableHeader><TableRow><TableHead>Token</TableHead><TableHead>State</TableHead><TableHead>Last move</TableHead><TableHead>Liquidity flow ({methodology.liquidityFlow.hours}h)</TableHead><TableHead>{usd(methodology.positionProbeUsd)} Exit</TableHead><TableHead className="min-w-[260px]">Why this state</TableHead></TableRow></TableHeader>
            <TableBody>
              {[...rows].sort((a, b) => Number(flagged.includes(b)) - Number(flagged.includes(a))).map((row) => (
                <TableRow key={row.mint} className={cn(flagged.includes(row) && 'bg-zombie/[0.05]')}>
                  <TableCell><Link to={`/autopsy/${row.mint}`} className="flex items-center gap-2 font-semibold hover:text-primary">
                    {flagged.includes(row) ? <AlertTriangle className="size-3.5 shrink-0 text-zombie" aria-label="Flagged" /> : <CheckCircle2 className="size-3.5 shrink-0 text-alive" aria-label="Not flagged" />}
                    <GradedAvatar image={row.image} symbol={row.symbol} mint={row.mint} grade={row.lens?.grade ?? (row.state === 'Golden' ? 'Golden' : null)} size={26} />${row.symbol.toUpperCase()}</Link></TableCell>
                  <TableCell><span className="flex flex-wrap items-center gap-1"><StateBadge state={row.state} icon />{row.golden && row.golden.stage !== 'confirmed' && <span className="rounded-md border border-golden/40 bg-golden/10 px-1.5 py-[1px] text-[10.5px] font-semibold text-golden">{goldenStageLabel[row.golden.stage]}</span>}</span></TableCell>
                  <TableCell className="text-[12.5px] text-muted-foreground">{row.previousState && row.changedAt ? <>{row.previousState} → {row.state} · {ago(row.changedAt)}</> : 'No recorded move'}</TableCell>
                  <TableCell><FlowCell flow={row.liquidity} /></TableCell>
                  <TableCell>{row.probe ? <span className={cn('rounded-full border px-2 py-0.5 text-[12px] font-semibold', exitTone[row.probe.level])}>{row.probe.level}</span> : '—'}</TableCell>
                  <TableCell className="whitespace-normal text-[12.5px] leading-snug"><Marked text={row.reason} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {missing > 0 && !tokens.isLoading && <p className="mt-2 text-[12px] text-muted-foreground">{missing} watched {missing === 1 ? 'token is' : 'tokens are'} not in the latest snapshot.</p>}
      </CardContent>
    </Card>
  );
}

export function Wallet() {
  const location = useLocation();
  const navigate = useNavigate();
  const [address, setAddress] = useState<string | null>(null);
  const check = useMutation({ mutationFn: checkWallet });
  const run = (input: string) => { setAddress(input); check.mutate(input); };

  // An address handed over by the header's Connect button arrives in router state, never in the URL.
  const handed = (location.state as { address?: string } | null)?.address;
  useEffect(() => {
    if (!handed) return;
    run(handed);
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handed]);

  const reset = () => { setAddress(null); check.reset(); };
  const data = check.data;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader question={screenQuestion.wallet} art={{ from: 'Holdings', to: 'Exit capacity' }} title="Wallet Check" description="Check the tokens a Solana wallet holds, and the tokens on your watchlist, for Zombie, Declining and Low Exit Capacity. Read-only: the address only, never a signature." />
      {!data && <Start onAddress={run} pending={check.isPending} error={check.error?.message ?? null} />}
      {!data && !check.isPending && <WatchlistCheck />}
      {check.isPending && <LoadingPanel title="Checking wallet holdings…" detail="Reading holdings and pool reserves from CoinGecko. Tokens outside the snapshot are checked live." />}
      {data && address && (
        <>
          <Summary data={data} address={check.variables ?? address} onReset={reset} />
          <Kpis data={data} />
          <Mixes data={data} />
          <Holdings data={data} />
          <WatchlistCheck />
          <Notes data={data} />
          <Attribution asOf={data.meta.asOf} />
        </>
      )}
    </div>
  );
}
