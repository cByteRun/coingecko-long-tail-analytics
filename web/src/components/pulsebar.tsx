import { useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, Crown, History, Skull, Unplug } from 'lucide-react';
import { methodology } from '@shared/methodology';
import { useLiquidity, usePulse, useTokenIndex } from '@/lib/api';
import { count, dateTime, pct } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * The bar under the header: the product's memory in one line. What moved and whether earlier moves held, where
 * liquidity went in the last `liquidityFlow.hours`, Golden tokens, the trending Zombie share. Every figure is a count from the API and links to the screen that explains it.
 */
export function PulseBar() {
  const pulse = usePulse('7');
  const liquidity = useLiquidity();
  const tokens = useTokenIndex();
  const nav = useRef<HTMLElement>(null);
  const navId = useId();
  const [atEnd, setAtEnd] = useState(false);
  const data = pulse.data;
  if (!data?.meta.asOf) return null;
  const confirm = data.confirm;
  const read = confirm ? confirm.held + confirm.reverted + confirm.onward : 0;
  const flows = liquidity.data?.counts;
  const removed = liquidity.data?.removed.length ?? 0;
  const rows = tokens.data?.tokens ?? [];
  const golden = rows.filter((row) => row.state === 'Golden').length;
  const setups = rows.filter((row) => row.golden?.stage === 'setup').length;
  const moves = data.brief?.moved ?? data.transitions?.length ?? 0;

  return (
    <div className="pulse-bar sticky top-[var(--header-h)] z-30 -mx-3 -mt-4 mb-4 flex border-b sm:-mx-5">
    <nav id={navId} ref={nav} aria-label="Snapshot memory" onScroll={(event) => {
      const { scrollLeft, clientWidth, scrollWidth } = event.currentTarget;
      setAtEnd(scrollLeft + clientWidth >= scrollWidth - 1);
    }} className="flex h-[49px] min-w-0 flex-1 items-stretch gap-2 overflow-x-auto overscroll-x-contain px-3 py-1 [scrollbar-width:none] sm:h-10 sm:gap-1.5 sm:px-5 sm:py-1.5">
      <Chip to="/feed" icon={<History className="size-3.5" />} tone="text-primary" label="Moved 24h" title="Trending tokens that moved between classified states in the 24h before the snapshot">
        <b className="num">{count(moves)}</b>
      </Chip>
      {read > 0 && (
        <Chip to="/pulse#outcomes" icon={<CheckCircle2 className="size-3.5" />} tone="text-primary" label="Held" title={`Moves since ${dateTime(confirm!.since)} UTC read again at the next snapshot`}>
          <b className="num">{count(confirm!.held)}</b><span className="text-muted-foreground"> of {count(read)}</span>
          <span className="ml-1 hidden h-1.5 w-10 overflow-hidden rounded-full bg-muted align-middle sm:inline-block"><span className="block h-full bg-primary" style={{ width: `${(confirm!.held / read) * 100}%` }} /></span>
        </Chip>
      )}
      {flows && (
        <Chip to="/screener?flow=Inflow&sort=flow" icon={<ArrowUpRight className="size-3.5" />} tone="text-inflow" label={`Inflow ${methodology.liquidityFlow.hours}h`}>
          <b className="num">{count(flows.Inflow)}</b>
        </Chip>
      )}
      {flows && (
        <Chip to="/screener?flow=Outflow&sort=outflow" icon={<ArrowDownRight className="size-3.5" />} tone="text-outflow" label={`Outflow ${methodology.liquidityFlow.hours}h`}>
          <b className="num">{count(flows.Outflow)}</b>
        </Chip>
      )}
      {flows && removed > 0 && (
        <Chip to="/screener?lp=removed&sort=outflow" icon={<Unplug className="size-3.5" />} tone="text-zombie" label="LP removed">
          <b className="num">{count(removed)}</b>
        </Chip>
      )}
      {rows.length > 0 && (
        <Chip to="/screener?state=Golden&sort=golden" icon={<Crown className="size-3.5" />} tone="text-golden" label="Golden">
          <b className="num">{count(golden)}</b>{setups > 0 && <span className="text-muted-foreground"> · {count(setups)} setups</span>}
        </Chip>
      )}
      {data.insight.total > 0 && (
        <Chip to="/screener?trending=1&state=Zombie&sort=score" icon={<Skull className="size-3.5" />} tone="text-zombie" label="Zombie">
          <b className="num">{pct(data.insight.share, 1)}</b>
        </Chip>
      )}
    </nav>
    <button type="button" aria-controls={navId} aria-label={atEnd ? 'Back to first snapshot metrics' : 'Show more snapshot metrics'}
      className="grid w-10 shrink-0 cursor-pointer place-items-center border-l text-primary sm:hidden"
      onClick={() => {
        const strip = nav.current;
        if (strip) strip.scrollTo({ left: atEnd ? 0 : strip.scrollLeft + strip.clientWidth - 40 });
      }}>
      {atEnd ? <ChevronLeft aria-hidden="true" className="size-5" /> : <ChevronRight aria-hidden="true" className="size-5" />}
    </button>
    </div>
  );
}

function Chip({ to, icon, tone, label, title, children }: { to: string; icon: ReactNode; tone: string; label: string; title?: string; children: ReactNode }) {
  return (
    <Link to={to} title={title} className="group flex shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-[12px] whitespace-nowrap hover:border-border hover:bg-card">
      <span className={cn('flex items-center gap-1 font-medium', tone)}>{icon}<span className="text-foreground/75 group-hover:text-foreground">{label}</span></span>
      <span>{children}</span>
    </Link>
  );
}
