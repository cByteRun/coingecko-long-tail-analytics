import { EvidencePath } from '@/components/path';
import { LoadingPanel } from '@/components/loading';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, CircleDashed, Eye, Info, Loader2, Lock, Share2, ShieldAlert, ShieldCheck, Sparkles, Star, TrendingDown, TrendingUp, Wallet as WalletIcon, X } from 'lucide-react';
import type { ExitLevel, WalletCheck, WalletGrade, WalletHolding, WalletLiquidityRow } from '@shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FlowBadge, FlowCell, FlowDetail, LpChip, flowDefinition } from '@/components/liquidity';
import { ExternalButtons, ExternalIcons, SolscanText } from '@/components/external';
import { solscanToken } from '@shared/links';
import { TokenShareDialog } from '@/screens/ShareDialog';
import { GradedAvatar } from '@/components/watch';
import { screenQuestion, Attribution, Emphasis, Empty, InfoTip, PageHeader, StateBadge, stateColor, Marked } from '@/components/common';
import { checkWallet, useTokens } from '@/lib/api';
import { useWatchlist } from '@/lib/saved';
import { ago, count, pct, shortAddress, signedPct, usd } from '@/lib/format';

const goldenStageLabel = { confirmed: 'Golden', setup: 'Golden setup', lost: 'Golden lost', candidate: 'Golden candidate' } as const;
import { connectAddress, useWallets, type StandardWallet } from '@/lib/wallet';
import { cn } from '@/lib/utils';
import { DurabilityChip } from '@/components/durability';
import { methodology } from '@shared/methodology';
import { ReadDots, ReadsPanel, RegimeBar, RegimeChip, RegimeMap, RegimeText, verdictInfo } from '@/components/reads';
import type { RegimeVerdict } from '@shared/types';

/**
 * A public trader wallet, so the check can be tried without sharing a personal address: one of the busiest wallets of
 * the ORDILINK trade window read from CoinGecko on 2026-12-14. It holds Alive, Declining and Zombie tokens, several in Outflow.
 */
const sampleWallet = 'kEFiAX3jo5NmemysQov342TZ9mGh6yp92GDRjhA8XDf';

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

/** Interface names and colors of the wallet grades; what each grade means comes from the server (`grades[].text`). */
const gradeMeta: Record<WalletGrade, { label: string; color: string; tone: string; icon: typeof ShieldAlert }> = {
  risk: { label: 'At risk', color: 'var(--zombie)', tone: 'text-zombie border-zombie/45 bg-zombie/10', icon: ShieldAlert },
  watch: { label: 'Watch', color: 'var(--declining)', tone: 'text-declining border-declining/45 bg-declining/10', icon: Eye },
  ok: { label: 'Holding up', color: 'var(--alive)', tone: 'text-alive border-alive/45 bg-alive/10', icon: ShieldCheck },
  unread: { label: 'Not graded', color: 'var(--unknown)', tone: 'text-unknown border-unknown/45 bg-unknown/10', icon: CircleDashed },
};

export function GradeBadge({ grade, className }: { grade: WalletGrade; className?: string }) {
  const meta = gradeMeta[grade];
  const Icon = meta.icon;
  return <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[11px] font-semibold whitespace-nowrap', meta.tone, className)}><Icon className="size-3" />{meta.label}</span>;
}

function TrendMark({ trend }: { trend: WalletHolding['trend'] }) {
  if (!trend) return null;
  return trend === 'gaining'
    ? <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-alive" title="Gaining: moved into an active state or Golden"><TrendingUp className="size-3" />gaining</span>
    : <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-outflow" title="Slowing: moved into a faded state or lost liquidity"><TrendingDown className="size-3" />slowing</span>;
}

/** A row of token avatars for a group; clicking one opens its preview. */
function AvatarStack({ holdings, onSelect, max = 7 }: { holdings: WalletHolding[]; onSelect: (mint: string) => void; max?: number }) {
  return (
    <span className="flex items-center">
      {holdings.slice(0, max).map((holding, index) => (
        <button key={holding.mint} type="button" onClick={() => onSelect(holding.mint)} title={`$${holding.symbol.toUpperCase()}`} aria-label={`Preview $${holding.symbol.toUpperCase()}`}
          className={cn('cursor-pointer rounded-full ring-2 ring-card transition hover:z-10 hover:-translate-y-0.5', index > 0 && '-ml-2')}>
          <GradedAvatar image={holding.image} mint={holding.mint} symbol={holding.symbol} grade={holding.state === 'Golden' ? 'Golden' : null} size={26} />
        </button>
      ))}
      {holdings.length > max && <span className="ml-1.5 text-[11px] text-muted-foreground num">+{holdings.length - max}</span>}
    </span>
  );
}

function Summary({ data, address, onReset, onSelect, onFilter }: { data: WalletCheck; address: string; onReset: () => void; onSelect: (mint: string) => void; onFilter: (grade: WalletGrade) => void }) {
  const { headline, highlight, body } = data.narrative;
  const byMint = new Map(data.holdings.map((holding) => [holding.mint, holding]));
  const pick = (mints: string[]) => mints.map((mint) => byMint.get(mint)!).filter(Boolean);
  return (
    <section className="panel-glow grid gap-5 px-4 py-5 sm:px-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-primary">
          <Sparkles className="size-4" /> Wallet {addressLabel(address)}
          <button type="button" onClick={onReset} className="text-[12px] font-normal text-foreground/70 underline underline-offset-2 hover:text-primary cursor-pointer">Check another</button>
        </p>
        {headline && <h2 className="mt-1.5 text-[26px] leading-[1.18] font-bold tracking-tight"><Emphasis text={headline} highlight={highlight} /></h2>}
        <p className="mt-2 max-w-[760px] text-[13.5px] leading-snug text-foreground/80"><Marked text={body} /></p>
        {/* Gaining against slowing: where the holdings' lifecycle or pool moved, with the tokens behind each. */}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {data.trends.map((group) => (
            <div key={group.trend} className={cn('rounded-xl border px-3 py-2.5', group.trend === 'gaining' ? 'border-alive/30 bg-alive/[0.04]' : 'border-outflow/35 bg-outflow/[0.05]')}>
              <p className="flex items-center gap-2 text-[12.5px] font-semibold">
                {group.trend === 'gaining' ? <TrendingUp className="size-4 text-alive" /> : <TrendingDown className="size-4 text-outflow" />}
                {group.trend === 'gaining' ? 'Gaining' : 'Slowing'}
                <span className="ml-auto text-[18px] font-bold num">{group.count}</span>
                <span className="text-[11.5px] font-normal text-muted-foreground num">{pct(group.share)}</span>
              </p>
              {group.count > 0 ? <>
                <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground"><Marked text={group.text} /></p>
                <div className="mt-1.5"><AvatarStack holdings={pick(group.mints)} onSelect={onSelect} /></div>
              </> : <p className="mt-1 text-[11.5px] text-muted-foreground">None in this check.</p>}
            </div>
          ))}
        </div>
      </div>
      {/* Risk board: every checked holding falls in one grade. Bars are shares of the checked value. */}
      <div className="grid content-start gap-2 border-t pt-4 2xl:border-t-0 2xl:border-l 2xl:pt-0 2xl:pl-6">
        <p className="flex items-center justify-between text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase">
          Risk board <span className="font-normal normal-case tracking-normal">share of the checked value</span>
        </p>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={data.grades.map((g) => `${gradeMeta[g.grade].label} ${pct(g.share)}`).join(', ')}>
          {data.grades.map((group) => <span key={group.grade} style={{ width: `${group.share * 100}%`, background: gradeMeta[group.grade].color }} />)}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {data.grades.map((group) => {
            const meta = gradeMeta[group.grade];
            const Icon = meta.icon;
            return (
              <div key={group.grade} className={cn('flex min-w-0 flex-col gap-1.5 rounded-xl border bg-background/50 px-3 py-2.5', !group.count && 'opacity-55')} style={{ borderColor: group.count ? `color-mix(in oklab, ${meta.color} 38%, transparent)` : undefined }}>
                <button type="button" disabled={!group.count} onClick={() => onFilter(group.grade)} className="flex cursor-pointer items-center gap-2 text-left disabled:cursor-default">
                  <Icon className="size-4 shrink-0" style={{ color: meta.color }} />
                  <span className="text-[13px] font-semibold">{meta.label}</span>
                  <span className="ml-auto text-[20px] leading-none font-bold num" style={{ color: group.count ? meta.color : undefined }}>{group.count}</span>
                </button>
                <span className="h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${group.share * 100}%`, background: meta.color }} /></span>
                {group.count > 0 && <p className="text-[11px] leading-snug text-muted-foreground"><Marked text={group.text} /></p>}
                {group.count > 0 && <AvatarStack holdings={pick(group.mints)} onSelect={onSelect} max={6} />}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** The summary points: the server's sentences, folded so the board leads. */
function ReadDetails({ data }: { data: WalletCheck }) {
  const [open, setOpen] = useState(false);
  const points = data.narrative.points;
  if (!points.length) return null;
  return (
    <section className="panel px-4 py-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-2 text-left text-[13px] font-semibold">
        <Info className="size-4 text-primary" /> What the check read <span className="text-[12px] font-normal text-muted-foreground">{points.length} findings · moves, state mix, largest position and what was left out</span>
        <ChevronDown className={cn('ml-auto size-4 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-3 grid gap-x-6 gap-y-2 text-[12.5px] leading-snug text-foreground/85 lg:grid-cols-2">
          {points.map((text, index) => <li key={index} className="flex gap-2 border-l-2 border-primary/30 pl-2.5"><Marked text={text} /></li>)}
        </ul>
      )}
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
                  <Link to={`/autopsy/${holding.mint}#state-hold`} className="flex items-center gap-1.5 hover:text-primary">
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
                    <SolscanText href={solscanToken(holding.mint)} className="inline-flex items-center hover:text-primary">Solscan<ArrowUpRight className="size-3" /></SolscanText>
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


const riskTone: Record<WalletLiquidityRow['risk'], string> = {
  lp_removed: 'border-zombie/45', narrowed: 'border-outflow/45', outflow: 'border-outflow/35', inflow: 'border-inflow/35', steady: '',
};
const riskLabel: Record<WalletLiquidityRow['risk'], string> = {
  lp_removed: 'LP removed', narrowed: 'Exit level fell', outflow: 'Outflow', inflow: 'Inflow', steady: 'Steady',
};
const exitText: Record<ExitLevel, string> = { High: 'text-alive', Medium: 'text-declining', Low: 'text-zombie', Unknown: 'text-muted-foreground' };

/**
 * Liquidity risk to the wallet's own holdings (`liquidity` of the check): each holding's Liquidity Flow read as what it
 * did to this position, the same value against the pool reserve then and now and the Exit Capacity level each gives.
 * Worst first. The market-wide Liquidity map is Market Pulse's; this block shows the wallet's pools only.
 */
function WalletLiquidity({ data, onSelect }: { data: WalletCheck; onSelect: (mint: string) => void }) {
  const risk = data.liquidity;
  const shown = risk.rows.filter((row) => row.risk !== 'steady').slice(0, 9);
  const value = (['Inflow', 'Steady', 'Outflow'] as const);
  return (
    <section aria-labelledby="wallet-liquidity" className="panel px-4 py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="wallet-liquidity" className="flex items-center gap-2 text-[15px] font-semibold"><ShieldAlert className="size-4 text-outflow" />Liquidity risk to your holdings · last {risk.hours}h
          <InfoTip>{flowDefinition} Here each flow is set against your position: the same value as a share of the pool reserve then and now, and the Exit Capacity level each share gives (High up to {pct(methodology.exit.high, 0)}, Medium up to {pct(methodology.exit.medium, 0)}, Low above). Estimate by reserve.</InfoTip></h2>
        <p className="text-[12px] text-muted-foreground">{risk.read} of {risk.of} holdings have a reading {risk.hours}h earlier</p>
      </div>
      {risk.read > 0 && (
        <div className="mt-2.5 grid gap-2 sm:grid-cols-4">
          {[
            { label: 'Value in Outflow pools', share: risk.levels.Outflow.share, count: risk.levels.Outflow.count, tone: 'text-outflow' },
            { label: 'Value with LP removed', share: risk.lpRemoved.share, count: risk.lpRemoved.count, tone: 'text-zombie' },
            { label: 'Value whose Exit level fell', share: risk.narrowed.share, count: risk.narrowed.count, tone: 'text-outflow' },
            { label: 'Value in Inflow pools', share: risk.levels.Inflow.share, count: risk.levels.Inflow.count, tone: 'text-inflow' },
          ].map((tile) => (
            <div key={tile.label} className="rounded-lg border bg-background/40 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">{tile.label}</p>
              <p className={cn('text-[18px] font-semibold num', tile.count ? tile.tone : 'text-foreground/60')}>{pct(tile.share)}</p>
              <p className="text-[10.5px] text-muted-foreground num">{tile.count} holdings</p>
            </div>
          ))}
        </div>
      )}
      {risk.read > 0 && (
        <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label="Share of the checked value by Liquidity Flow">
          {value.map((level) => <span key={level} style={{ width: `${risk.levels[level].share * 100}%`, background: level === 'Inflow' ? 'var(--inflow)' : level === 'Outflow' ? 'var(--outflow)' : '#7c7f92' }} title={`${level}: ${pct(risk.levels[level].share)} of the checked value`} />)}
        </div>
      )}
      <ul className="mt-2.5 space-y-1 text-[12.5px] leading-relaxed">{risk.text.map((line) => <li key={line}><Marked text={line} /></li>)}</ul>
      {shown.length > 0 && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
          {shown.map((row) => (
            <li key={row.mint}>
              <button type="button" onClick={() => onSelect(row.mint)} className={cn('flex w-full cursor-pointer items-center gap-2.5 rounded-lg border bg-background/50 px-2.5 py-2 text-left hover:border-primary/50', riskTone[row.risk])}>
                <GradedAvatar image={row.image} mint={row.mint} symbol={row.symbol} grade={null} size={30} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="flex items-center gap-1.5"><b className="truncate text-[13px]">${row.symbol.toUpperCase()}</b><span className="text-[10.5px] font-semibold text-muted-foreground">{riskLabel[row.risk]}</span></span>
                  <span className="block truncate text-[11px] text-muted-foreground num">{usd(row.valueUsd)} · {pct(row.share)} of value · pool {usd(row.flow.reserveBefore)} → {usd(row.flow.reserveNow)}</span>
                  <span className="block truncate text-[11px] num" title={row.text}>
                    <span className="text-muted-foreground">Exit </span><b className={exitText[row.exitBefore]}>{row.exitBefore}</b><span className="text-muted-foreground"> → </span><b className={exitText[row.exitNow]}>{row.exitNow}</b>
                    <span className="text-muted-foreground"> · {pct(row.positionBefore)} → {pct(row.positionNow)} of pool</span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5"><FlowBadge flow={row.flow} /><LpChip lp={row.flow.lp} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const gradeOrder: Record<WalletGrade, number> = { risk: 0, watch: 1, ok: 2, unread: 3 };
const flagTone = { risk: 'text-zombie', watch: 'text-declining', good: 'text-alive', info: 'text-muted-foreground' } as const;
const flagIcon = { risk: AlertTriangle, watch: Eye, good: CheckCircle2, info: Info } as const;

/** The position against its reserve as a short bar, scaled to the Low cutoff. */
function ExitMeter({ holding, compact }: { holding: WalletHolding; compact?: boolean }) {
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5"><span className={cn('inline-flex rounded-md border px-1.5 py-[1px] text-[11px] font-semibold', exitTone[holding.exit])}>{holding.exit}</span>
        {holding.positionShare != null && <span className="text-[11px] text-muted-foreground num">{pct(holding.positionShare)}{compact ? '' : ' of reserve'}</span>}</span>
      {holding.positionShare != null && <span className={cn('block h-1.5 overflow-hidden rounded-full bg-white/[0.07]', compact ? 'w-[72px]' : 'w-[120px]')} aria-hidden><span className="block h-full rounded-full" style={{ background: exitColor[holding.exit], width: `${Math.max(3, Math.min(100, (holding.positionShare / methodology.exit.medium) * 100))}%` }} /></span>}
    </span>
  );
}

/** How far the reading can be trusted: a snapshot row with its State Durability, or a live read without history. */
function ReadTrust({ holding }: { holding: WalletHolding }) {
  if (holding.source === 'live') return <span className="inline-flex items-center gap-1 rounded border border-dashed px-1 text-[10.5px] text-muted-foreground" title="Read live from the main pool: no previous observation, no move and no Liquidity Flow">Live read</span>;
  if (holding.source === 'none') return <span className="text-[10.5px] text-muted-foreground">No pool</span>;
  return holding.durability && holding.durability !== 'Unknown' ? <DurabilityChip level={holding.durability} /> : <span className="text-[10.5px] text-muted-foreground">Snapshot</span>;
}

/**
 * Each holding as a graded row, laid out like Token Screener: the grade and trend first, then value, state with its
 * trust, liquidity, exit and the first reason. Every sentence is the server's. A click opens the preview.
 */
/**
 * Which holdings hold steady and which read at risk of a state change, by the four reads of the Token Autopsy decision
 * strip. Left: value by verdict and the holdings in each. Right: the regime map, liquidity move against the base rate of
 * the holding's state and pool depth. docs/METHODOLOGY.md#four-reads.
 */
function WalletRegime({ data, onSelect }: { data: WalletCheck; onSelect: (mint: string) => void }) {
  const held = data.holdings.filter((holding) => holding.reads);
  if (!held.length) return null;
  const order: RegimeVerdict[] = ['risk', 'watch', 'steady', 'unread'];
  return (
    <Card id="wallet-regime" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle>Holds steady or at risk of a state change <InfoTip>{`Each holding gets the four reads of the Token Autopsy decision strip: who trades it (24h wallet sides), liquidity (Liquidity Flow, LP removal), a day later (how often tokens of its state and pool depth read Dormant or Unknown ${methodology.strip.outcomeHours}h on) and does it hold (State Durability). At risk: ${methodology.regime.riskMarks} or more risk reads. Holds steady: no risk read and ${methodology.regime.steadyMarks} or more good. Counts of readings, not a probability or advice.`}</InfoTip></CardTitle>
        <CardDescription>The four Autopsy reads for every holding: who trades it, liquidity, a day later, does it hold.</CardDescription>
      </CardHeader>
      <CardContent className="mt-3 grid gap-4 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          <RegimeBar regime={data.regime} unit="value" />
          <RegimeText lines={data.regime.text} />
          <div className="grid gap-2">
            {order.map((verdict) => {
              const list = held.filter((holding) => holding.reads!.verdict === verdict).sort((a, b) => b.valueUsd - a.valueUsd);
              if (!list.length) return null;
              return (
                <div key={verdict} className="rounded-lg border p-2" style={{ borderColor: `color-mix(in srgb, ${verdictInfo[verdict].color} 35%, transparent)` }}>
                  <p className="mb-1 flex items-center gap-2 text-[12px]"><RegimeChip verdict={verdict} /><span className="text-muted-foreground num">{count(list.length)} · {usd(list.reduce((sum, h) => sum + h.valueUsd, 0))}</span></p>
                  <ul className="grid gap-1">
                    {list.slice(0, 5).map((holding) => (
                      <li key={holding.mint}>
                        <button type="button" onClick={() => onSelect(holding.mint)} className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-md px-1 py-0.5 text-left text-[12px] hover:bg-white/5">
                          <span className="flex min-w-0 items-center gap-1.5 truncate font-semibold">{holding.state && <span className="size-2 shrink-0 rounded-full" style={{ background: stateColor[holding.state] }} />}${holding.symbol.toUpperCase()}</span>
                          <ReadDots reads={holding.reads!} verdict={false} />
                          <span className="w-16 text-right num">{usd(holding.valueUsd)}</span>
                        </button>
                      </li>
                    ))}
                    {list.length > 5 && <li className="px-1 text-[11px] text-muted-foreground">+{list.length - 5} more in Checked Holdings</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
        <RegimeMap onSelect={onSelect} points={held.map((holding) => ({
          mint: holding.mint, symbol: holding.symbol, weight: holding.valueUsd, reads: holding.reads!,
          flow: holding.liquidity && holding.liquidity.level !== 'Unknown' ? holding.liquidity.change : null,
          faded: holding.reads!.faded ? holding.reads!.faded.k / holding.reads!.faded.n : null,
        }))} />
      </CardContent>
    </Card>
  );
}

function TradingEvidence({ mint, score, signals, entries }: {
  mint: string;
  score: number | null;
  signals: { label: string; hit: boolean }[];
  entries?: WalletHolding['largeEntries'];
}) {
  const hits = signals.filter((signal) => signal.hit);
  return (
    <div className="grid gap-1 text-[11.5px] leading-snug">
      <Link to={`/autopsy/${mint}#trading-structure`} onClick={(event) => event.stopPropagation()} className="w-fit font-semibold hover:text-primary hover:underline">
        {score == null ? 'Zombie signals unavailable' : `${score}/${methodology.signalCount} Zombie signals`}
      </Link>
      {hits.length > 0 && <span className="text-muted-foreground">{hits.map(({ label }) => label).join(' · ')}</span>}
      <span className="text-muted-foreground" title={entries ? `Trade read ${new Date(entries.at).toISOString()} · large entry threshold: ${pct(methodology.golden.entryShare)} of pool reserve` : undefined}>
        {entries?.read === 'hold' && entries.of > 0
          ? `${entries.held} of ${entries.of} large entries held`
          : entries ? `${entries.of} large entries in setup window` : 'Large entries unread'}
      </span>
    </div>
  );
}

function Holdings({ data, selected, onSelect, filter, setFilter }: {
  data: WalletCheck; selected?: string; onSelect: (mint: string) => void; filter: WalletGrade | 'all'; setFilter: (grade: WalletGrade | 'all') => void;
}) {
  const [sort, setSort] = useState<'grade' | 'value'>('grade');
  const liquidityByMint = new Map(data.liquidity.rows.map((row) => [row.mint, row]));
  const rows = useMemo(() => data.holdings.filter((holding) => filter === 'all' || holding.grade === filter)
    .sort((a, b) => sort === 'value' ? b.valueUsd - a.valueUsd : gradeOrder[a.grade] - gradeOrder[b.grade] || b.valueUsd - a.valueUsd), [data.holdings, filter, sort]);
  return (
    <Card className="overflow-hidden p-0">
      <CardHeader className="flex-col items-start gap-2 px-4 pt-4">
        <div className="flex w-full flex-wrap items-center gap-2">
          <CardTitle className="mr-auto">Holdings risk <InfoTip>{flowDefinition} Exit Capacity is an estimate by reserve. Zombie signals count heuristics. Large entries measure observed buying and selling in a complete Golden trade window.</InfoTip></CardTitle>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter by grade">
            {(['all', 'risk', 'watch', 'ok', 'unread'] as const).map((key) => {
              const n = key === 'all' ? data.holdings.length : data.holdings.filter((holding) => holding.grade === key).length;
              return (
                <button key={key} type="button" role="tab" aria-selected={filter === key} disabled={!n} onClick={() => setFilter(key)}
                  className={cn('cursor-pointer rounded-full border px-2.5 py-1 text-[11.5px] font-medium disabled:cursor-default disabled:opacity-40', filter === key ? 'border-primary bg-primary/15 text-primary' : 'hover:border-primary/40')}>
                  {key === 'all' ? 'All' : gradeMeta[key].label} <span className="num text-muted-foreground">{n}</span>
                </button>
              );
            })}
            <button type="button" onClick={() => setSort(sort === 'grade' ? 'value' : 'grade')} className="ml-1 cursor-pointer rounded-full border px-2.5 py-1 text-[11.5px] hover:border-primary/40">Sort: {sort === 'grade' ? 'grade' : 'value'}</button>
          </div>
        </div>
        <CardDescription>Open a holding for its grade reasons and pool evidence.</CardDescription>
      </CardHeader>
      <div className="mt-2 overflow-x-auto">
        <Table className="text-[12px]">
          <TableHeader>
            <TableRow>
              {([['Token', 'pl-4'], ['Grade · observed risks'], ['Lifecycle · last move'], [`Liquidity (~${methodology.liquidityFlow.hours}h)`], ['Exit · estimate by reserve'], ['Trading evidence'], ['Value · weight', 'pr-4']] as [string, string?][])
                .map(([label, extra]) => <TableHead key={label} className={cn('h-9 text-[11px] leading-tight', extra)}>{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((holding) => {
              const gradeFlags = holding.flags.filter((flag) => flag.kind === 'risk' || flag.kind === 'watch');
              const reasons = gradeFlags.length ? gradeFlags : holding.flags.slice(0, 1);
              const liquidity = liquidityByMint.get(holding.mint);
              return (
                <TableRow key={holding.mint} onClick={() => onSelect(holding.mint)} data-state={selected === holding.mint ? 'selected' : undefined}
                  className={cn('cursor-pointer', holding.state === 'Golden' && 'bg-golden/[0.05]')}
                  style={{ boxShadow: `inset 3px 0 0 ${gradeMeta[holding.grade].color}` }}>
                  <TableCell className="pl-4">
                    <span className="flex items-center gap-2.5">
                      <GradedAvatar image={holding.image} mint={holding.mint} symbol={holding.symbol} grade={holding.state === 'Golden' ? 'Golden' : null} size={28} />
                      <span className="min-w-0"><span className="block max-w-[110px] truncate font-semibold" title={`$${holding.symbol.toUpperCase()}`}>${holding.symbol.toUpperCase()}</span><span className="block max-w-[110px] truncate text-[11px] text-muted-foreground">{holding.name}</span><ExternalIcons mint={holding.mint} pool={holding.pool} className="mt-1" /></span>
                    </span>
                  </TableCell>
                  <TableCell className="min-w-[200px] max-w-[300px] whitespace-normal">
                    <GradeBadge grade={holding.grade} />
                    <ul className="mt-1 grid gap-1 text-[11.5px] leading-snug text-foreground/80">
                      {reasons.map((flag) => <li key={flag.key}><Marked text={flag.key === 'WFLAG_DECLINING' ? holding.reason : flag.text} /></li>)}
                    </ul>
                  </TableCell>
                  <TableCell>
                    {holding.state && <StateBadge state={holding.state} icon />}
                    {holding.move && <span className="mt-1 block text-[11px] text-muted-foreground">{holding.move.from} → {holding.move.to} · {ago(holding.move.at)}</span>}
                    <span className="mt-1 block"><ReadTrust holding={holding} /></span>
                  </TableCell>
                  <TableCell><FlowCell flow={holding.liquidity} showEntries={false} /></TableCell>
                  <TableCell>
                    <ExitMeter holding={holding} compact />
                    {liquidity?.positionBefore != null && liquidity.positionNow != null && (
                      <span className="mt-1 block text-[11px] text-muted-foreground num" title="Current position value divided by the earlier and current pool reserves">
                        {pct(liquidity.positionBefore)} → {pct(liquidity.positionNow)} of reserve
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="min-w-[150px] whitespace-normal">
                    <TradingEvidence mint={holding.mint} score={holding.score} signals={holding.signals ?? []} entries={holding.largeEntries} />
                  </TableCell>
                  <TableCell className="pr-4">
                    <span className="block font-semibold num">{usd(holding.valueUsd)}</span>
                    <span className="text-[11px] text-muted-foreground num">{pct(holding.share)} of checked</span>
                  </TableCell>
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

/** Wallet preview: one holding read for the wallet's owner — the grade and its reasons first, then position, liquidity and state. */
function HoldingPreview({ holding, snapshotId, onClose }: { holding: WalletHolding; snapshotId?: number; onClose: () => void }) {
  const [share, setShare] = useState(false);
  const meta = gradeMeta[holding.grade];
  return (
    <aside className="panel flex min-w-0 flex-col xl:max-h-[calc(100dvh-var(--chrome-h)-0.5rem-var(--ticker-h)-0.75rem)]" aria-label={`Preview of $${holding.symbol.toUpperCase()}`}>
      <header className="shrink-0 space-y-3 border-b p-3.5" style={{ background: `linear-gradient(180deg, color-mix(in oklab, ${meta.color} 10%, transparent), transparent)` }}>
        <div className="flex items-start gap-3">
          <GradedAvatar image={holding.image} mint={holding.mint} symbol={holding.symbol} grade={holding.state === 'Golden' ? 'Golden' : null} size={40} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2"><span className="max-w-full truncate text-[17px] leading-tight font-bold" title={holding.name}>{holding.name || holding.symbol}</span><span className="text-[12px] text-muted-foreground">${holding.symbol.toUpperCase()}</span></p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5"><GradeBadge grade={holding.grade} /><TrendMark trend={holding.trend} />{holding.state && <StateBadge state={holding.state} icon />}<ReadTrust holding={holding} /></p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 cursor-pointer"><X className="size-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button asChild className="h-9 text-[13px]"><Link to={`/autopsy/${holding.mint}`}>Open Autopsy <ArrowRight /></Link></Button>
          {holding.source === 'snapshot'
            ? <Button variant="outline" className="h-9 text-[13px]" onClick={() => setShare(true)}><Share2 /> Share Token Card</Button>
            : solscanToken(holding.mint) ? <Button variant="outline" asChild className="h-9 text-[13px]"><a href={solscanToken(holding.mint)!} target="_blank" rel="noreferrer">Solscan <ArrowUpRight /></a></Button>
              : <Button variant="outline" disabled className="h-9 text-[13px]" title="Not a valid Solana address. Check the external link by hand.">Solscan not available</Button>}
        </div>
        <ExternalButtons mint={holding.mint} pool={holding.pool} />
      </header>
      <div className="flex min-h-0 flex-col gap-3 p-3.5 xl:overflow-y-auto">
        {holding.reads && <ReadsPanel reads={holding.reads} state={holding.state} mint={holding.mint} liquidity={holding.liquidity} durability={holding.durability}
          metrics={{ wallets: { h1: null, h6: null, h24: holding.wallets24h ?? null }, buyers24h: holding.buyers24h ?? null, sellers24h: holding.sellers24h ?? null, reserveUsd: holding.reserveUsd }} />}
        <section aria-label="Why this grade">
          <p className="mb-1.5 text-[11px] font-semibold tracking-[.08em] text-muted-foreground uppercase">Why {meta.label.toLowerCase()}</p>
          <ul className="grid gap-1.5">
            {holding.flags.map((flag) => {
              const Icon = flagIcon[flag.kind];
              return <li key={flag.key} className="flex gap-2 rounded-lg border bg-background/40 px-2.5 py-1.5 text-[12.5px] leading-snug"><Icon className={cn('mt-0.5 size-4 shrink-0', flagTone[flag.kind])} /><Marked text={flag.text} /></li>;
            })}
            {!holding.flags.length && <li className="text-[12px] text-muted-foreground">No flag fired.</li>}
          </ul>
        </section>
        <section aria-label="Trading evidence" className="rounded-lg border p-3">
          <TradingEvidence mint={holding.mint} score={holding.score} signals={holding.signals ?? []} entries={holding.largeEntries} />
          <ul className="mt-2 grid gap-1 text-[11.5px] leading-snug text-muted-foreground">
            {holding.signals?.filter((signal) => signal.hit && signal.evidence).map((signal) => <li key={signal.key}><Marked text={signal.evidence} /></li>)}
          </ul>
        </section>
        <section aria-label="Your position" className="grid grid-cols-3 gap-1.5 text-center">
          {([['Value', usd(holding.valueUsd)], ['Of checked', pct(holding.share)], ['24h', holding.priceChange24h == null ? '—' : signedPct(holding.priceChange24h / 100)]] as const).map(([label, value]) => (
            <div key={label} className="rounded-lg border bg-background/50 px-1.5 py-1.5"><p className="text-[10.5px] text-muted-foreground">{label}</p><p className="text-[14px] font-semibold num">{value}</p></div>
          ))}
        </section>
        <section aria-label="Exit Capacity" className="rounded-lg border p-3">
          <p className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold">Exit Capacity <span className="text-[11px] font-normal text-muted-foreground">your position, estimate by reserve</span></p>
          <ExitMeter holding={holding} />
          <p className="mt-1.5 text-[12px] leading-snug text-foreground/80"><Marked text={holding.exitText} /></p>
        </section>
        {holding.liquidity ? <FlowDetail flow={holding.liquidity} /> : (
          <p className="rounded-lg border border-dashed px-3 py-2 text-[12px] text-muted-foreground">Liquidity Flow needs a stored reading of the same pool about {methodology.liquidityFlow.hours}h earlier; Token Pulse has none for this token.</p>
        )}
        {(holding.wallets24h != null || holding.volume24h != null) && (
          <section aria-label="Trading" className="grid grid-cols-2 gap-1.5 text-center">
            <div className="rounded-lg border bg-background/50 px-1.5 py-1.5"><p className="text-[10.5px] text-muted-foreground">Wallets trading, 24h</p><p className="text-[14px] font-semibold num">{count(holding.wallets24h)}</p></div>
            <div className="rounded-lg border bg-background/50 px-1.5 py-1.5"><p className="text-[10.5px] text-muted-foreground">Volume, 24h</p><p className="text-[14px] font-semibold num">{usd(holding.volume24h)}</p></div>
          </section>
        )}
        <section aria-label="Lifecycle state" className="rounded-lg border p-3">
          <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">Lifecycle state {holding.state && <StateBadge state={holding.state} icon />}
            {holding.golden && holding.golden !== 'confirmed' && <span className="rounded-md border border-golden/40 bg-golden/10 px-1.5 py-[1px] text-[10.5px] font-semibold text-golden">{goldenStageLabel[holding.golden]}</span>}</p>
          {holding.move && <p className="mt-1 text-[12px] text-muted-foreground">from {holding.move.from} · {ago(holding.move.at)}</p>}
          <p className="mt-1.5 text-[12.5px] leading-snug text-foreground/85"><Marked text={holding.reason} /></p>
          {holding.liquidity && <p className="mt-2 flex items-center gap-1.5"><FlowBadge flow={holding.liquidity} /><LpChip lp={holding.liquidity.lp} /></p>}
        </section>
        <p className="flex flex-wrap gap-x-3 text-[11.5px] text-muted-foreground">
          <EvidencePath mint={holding.mint} />
          <SolscanText href={solscanToken(holding.mint)} className="inline-flex items-center hover:text-primary">Solscan<ArrowUpRight className="size-3" /></SolscanText>
        </p>
      </div>
      {holding.source === 'snapshot' && <TokenShareDialog mint={holding.mint} symbol={holding.symbol} snapshotId={snapshotId} move={holding.move?.at} open={share} onOpenChange={setShare} />}
    </aside>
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
        <CardDescription>{tokens.isLoading ? 'Reading the snapshot…' : `${rows.length} of ${watch.length} watched tokens in the snapshot · ${flagged.length} flagged`}</CardDescription>
      </CardHeader>
      <CardContent className="mt-2">
        {rows.length > 0 && (
          <Table>
            <TableHeader><TableRow><TableHead>Token</TableHead><TableHead>State</TableHead><TableHead>Trading evidence</TableHead><TableHead>Last move</TableHead><TableHead>Liquidity flow ({methodology.liquidityFlow.hours}h)</TableHead><TableHead>{usd(methodology.positionProbeUsd)} Exit · estimate by reserve</TableHead><TableHead className="min-w-[260px]">Why this state</TableHead></TableRow></TableHeader>
            <TableBody>
              {[...rows].sort((a, b) => Number(flagged.includes(b)) - Number(flagged.includes(a))).map((row) => (
                <TableRow key={row.mint} className={cn(flagged.includes(row) && 'bg-zombie/[0.05]')}>
                  <TableCell><Link to={`/autopsy/${row.mint}`} className="flex items-center gap-2 font-semibold hover:text-primary">
                    {flagged.includes(row) ? <AlertTriangle className="size-3.5 shrink-0 text-zombie" aria-label="Flagged" /> : <span className="size-3.5 shrink-0" />}
                    <GradedAvatar image={row.image} symbol={row.symbol} mint={row.mint} grade={row.lens?.grade ?? (row.state === 'Golden' ? 'Golden' : null)} size={26} />${row.symbol.toUpperCase()}</Link><ExternalIcons mint={row.mint} pool={row.pool} className="mt-1 ml-[22px]" /></TableCell>
                  <TableCell><span className="flex flex-wrap items-center gap-1"><StateBadge state={row.state} icon />{row.golden && row.golden.stage !== 'confirmed' && <span className="rounded-md border border-golden/40 bg-golden/10 px-1.5 py-[1px] text-[10.5px] font-semibold text-golden">{goldenStageLabel[row.golden.stage]}</span>}</span></TableCell>
                  <TableCell><TradingEvidence mint={row.mint} score={row.score} signals={row.read?.visual.signals?.items ?? []}
                    entries={row.metrics.golden?.complete && row.golden?.entries ? {
                      of: row.golden.entries.of, held: row.golden.entries.held, read: row.metrics.golden.read, at: row.metrics.golden.readAt,
                    } : undefined} /></TableCell>
                  <TableCell className="text-[12.5px] text-muted-foreground">{row.previousState && row.changedAt ? <>{row.previousState} → {row.state} · {ago(row.changedAt)}</> : 'No recorded move'}</TableCell>
                  <TableCell><FlowCell flow={row.liquidity} showEntries={false} /></TableCell>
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

  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<WalletGrade | 'all'>('all');
  const reset = () => { setAddress(null); setSelected(null); setFilter('all'); check.reset(); };
  const data = check.data;
  const active = data?.holdings.find((holding) => holding.mint === selected);
  const inspect = (mint: string) => setSelected(mint);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader question={screenQuestion.wallet} art={{ from: 'Holdings', to: 'Exit capacity' }} title="Wallet Check" description="Check the tokens a Solana wallet holds, and the tokens on your watchlist, for Zombie, Declining and Low Exit Capacity. Read-only: the address only, never a signature." />
      {!data && <Start onAddress={run} pending={check.isPending} error={check.error?.message ?? null} />}
      {!data && !check.isPending && <WatchlistCheck />}
      {check.isPending && <LoadingPanel title="Checking wallet holdings…" detail="Reading holdings and pool reserves from CoinGecko. Tokens outside the snapshot are checked live." />}
      {data && address && (
        <>
          <div id="holdings" className={cn('grid scroll-mt-20 items-start gap-3', active && 'xl:grid-cols-[minmax(0,1fr)_380px]')}>
            <Holdings data={data} selected={active?.mint} onSelect={inspect} filter={filter} setFilter={setFilter} />
            {active && <div className="min-w-0 self-start xl:sticky xl:top-[calc(var(--chrome-h)+0.5rem)]"><HoldingPreview key={active.mint} holding={active} snapshotId={undefined} onClose={() => setSelected(null)} /></div>}
          </div>
          <WatchlistCheck />
          <Summary data={data} address={check.variables ?? address} onReset={reset} onSelect={inspect} onFilter={(grade) => { setFilter(grade); document.getElementById('holdings')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
          <WalletLiquidity data={data} onSelect={inspect} />
          <Kpis data={data} />
          <ReadDetails data={data} />
          <WalletRegime data={data} onSelect={(mint) => { inspect(mint); document.getElementById('holdings')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
          <Mixes data={data} />
          <Notes data={data} />
          <Attribution asOf={data.meta.asOf} />
        </>
      )}
    </div>
  );
}
