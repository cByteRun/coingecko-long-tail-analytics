import { ArrowUpRight, Network } from 'lucide-react';
import type { StructureRead, StructureWindow } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Findings, InfoTip } from '@/components/common';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { count, dateTime, pct, shortAddress, usd } from '@/lib/format';
import { cn } from '@/lib/utils';

function Share({ value, tone }: { value: number | null; tone: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-2 w-16 overflow-hidden rounded-full bg-muted"><span style={{ width: `${(value ?? 0) * 100}%`, background: tone }} /></span>
      <span className="num">{value == null ? '—' : pct(value)}</span>
    </div>
  );
}

function Window({ window: w }: { window: StructureWindow }) {
  return (
    <div className="grid gap-2 rounded-lg border bg-background/50 p-3 text-[12.5px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold">{w.label}</span>
        <span className="text-[11px] text-muted-foreground num">{count(w.trades)} trades · {count(w.wallets)} wallets · {dateTime(w.from)} – {dateTime(w.to)} UTC</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
        <span className="text-muted-foreground">Five busiest wallets, share of volume</span><Share value={w.top5Share} tone="#4fb8ff" />
        <span className="text-muted-foreground">Two-sided wallets ({count(w.twoSidedWallets)}), share of volume</span><Share value={w.twoSidedShare} tone="#a78bfa" />
        <span className="text-muted-foreground">One-way repeat wallets ({count(w.oneWayWallets)}), share of volume</span><Share value={w.oneWayShare} tone="#f5c84c" />
      </div>
      {w.examples.length > 0 && (
        <ul className="grid gap-1 border-t pt-2 text-[11.5px]">
          {w.examples.map((example) => (
            <li key={`${example.kind}-${example.tx}`}>
              <a href={`https://solscan.io/tx/${example.tx}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-primary">
                <span className="text-muted-foreground">{example.kind}</span>
                <span className="font-mono">{shortAddress(example.wallet)}</span>
                <span className={cn('num', example.side === 'buy' ? 'text-alive' : 'text-zombie')}>{example.side} {usd(example.usd)}</span>
                <span className="ml-auto inline-flex items-center gap-0.5 text-muted-foreground">Solscan <ArrowUpRight className="size-3" /></span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Token Autopsy: who traded before and after the last move. Every sentence comes from the API. */
export function TradingStructure({ structure }: { structure: StructureRead }) {
  const hasMove = structure.rows.some((row) => row.at != null);
  return (
    <Card id="trading-structure" className="scroll-mt-16">
      <CardHeader className="flex-col items-start gap-0">
        <CardTitle><Network className="size-5 text-primary" /> Trading Structure <InfoTip>Pool measures from the CoinGecko snapshots before the last move, at it and now, and the CoinGecko trade sample split at the move when it reaches back far enough ({methodology.structure.windowMinTrades} trades each side). It describes observed trading: two-sided and repeated one-way trades have several possible causes, and no role is named. A change of {pct(methodology.structure.changeMin, 0)} or more is highlighted.</InfoTip></CardTitle>
        <CardDescription>What changed in who traded at the move, and since?</CardDescription>
      </CardHeader>
      <CardContent className="mt-2 grid gap-3">
        <Findings lines={structure.text} />
        <div className="overflow-x-auto">
          <Table className="text-[12.5px]">
            <TableHeader><TableRow><TableHead>Pool measure</TableHead><TableHead className="text-right">Before</TableHead><TableHead className="text-right">At move</TableHead><TableHead className="text-right">Now</TableHead></TableRow></TableHeader>
            <TableBody>
              {structure.rows.map((row) => (
                <TableRow key={row.key}>
                  <TableCell>{row.label}</TableCell>
                  <TableCell className="text-right num text-muted-foreground">{row.before ?? '—'}</TableCell>
                  <TableCell className={cn('text-right num', row.changed && 'font-semibold text-[#f5c84c]')}>{row.at ?? '—'}</TableCell>
                  <TableCell className={cn('text-right num', row.since && 'font-semibold text-[#4fb8ff]')}>{row.now}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!hasMove && <p className="mt-1 text-[11.5px] text-muted-foreground">No recorded move into the current state, so only Now is shown.</p>}
          {structure.pool?.changed && <p className="mt-1 text-[11.5px] text-[#f5c84c]">Main pool differs between readings: {[structure.pool.before, structure.pool.at, structure.pool.now].map((pool) => (pool ? shortAddress(pool) : '—')).join(' → ')}</p>}
        </div>
        {structure.sample.windows.length > 0 && <div className={cn('grid gap-3', structure.sample.windows.length > 1 && 'lg:grid-cols-2')}>{structure.sample.windows.map((w) => <Window key={w.label} window={w} />)}</div>}
      </CardContent>
    </Card>
  );
}
