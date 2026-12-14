import { History } from 'lucide-react';
import type { GoldenHistory, GoldenHold, GoldenKey } from '@shared/types';
import { Findings, InfoTip } from '@/components/common';
import { count, dateTime } from '@/lib/format';

const names: Record<GoldenKey | 'all', string> = {
  all: 'Golden state', signals: 'Zombie signals', exit: 'Pool depth', flow: 'Clean net flow', twoWay: 'Two-way wallets', entries: 'Large entries held', holders: 'Holder growth',
};
const tone = { pass: '#27e38a', fail: '#ff5c7a', missing: '#3a4048' } as const;

/** Golden over time: one strip per check across recent snapshots. Every sentence comes from the API. */
export function GoldenTimeline({ history }: { history: GoldenHistory }) {
  if (!history.points.length) return <Findings lines={history.text} />;
  const rows: (GoldenKey | 'all')[] = ['all', 'signals', 'exit', 'flow', 'twoWay', 'entries', 'holders'];
  const runOf = (key: GoldenKey | 'all') => (key === 'all' ? history.golden : history.checks.find((check) => check.key === key)!);
  const first = history.points[0].t;
  const last = history.points.at(-1)!.t;
  return (
    <div id="golden-over-time" className="grid gap-2 border-t pt-3">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold tracking-[.08em] text-muted-foreground uppercase">
        <History className="size-3.5" /> Golden over time
        <InfoTip>The Golden state as stored at each snapshot, then each of the six checks applied to it. Green passed, red failed, grey had no input: the trade checks are read only for candidates, and older snapshots have none. Counts are snapshots, not a forecast.</InfoTip>
      </p>
      <div className="grid gap-1">
        {rows.map((key) => {
          const run = runOf(key);
          return (
            <div key={key} className="grid grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-[11.5px]">
              <span className={key === 'all' ? 'font-semibold' : 'text-muted-foreground'}>{names[key]}</span>
              <span className="flex h-3 gap-px" role="img" aria-label={`${names[key]}: ${run.passed} of ${run.of} snapshots passed`}>
                {history.points.map((point) => <span key={point.t} className="flex-1 rounded-[1px]" style={{ background: tone[key === 'all' ? point.all : point[key]] }} title={`${dateTime(point.t)} UTC: ${key === 'all' ? point.all : point[key]}`} />)}
              </span>
              <span className="text-right num"><b>{count(run.passed)}</b> of {count(run.of)}</span>
            </div>
          );
        })}
        <div className="grid grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] gap-2 text-[10.5px] text-muted-foreground"><span /><span className="flex justify-between"><span>{dateTime(first)}</span><span>{dateTime(last)} UTC</span></span><span /></div>
      </div>
      <Findings lines={history.text} />
    </div>
  );
}

/** Market Pulse: Golden against other Alive tokens on whether Alive held. Every sentence comes from the API. */
export function GoldenHoldCard({ hold }: { hold: GoldenHold }) {
  const pairs: [string, GoldenHold['groups'][keyof GoldenHold['groups']], GoldenHold['groups'][keyof GoldenHold['groups']]][] = [
    ['All Alive', hold.groups.golden, hold.groups.other],
    ['Exit High only', hold.groups.goldenHigh, hold.groups.otherHigh],
  ];
  const bar = (rate: number | null, tone: string) => (
    <span className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"><span style={{ width: `${(rate ?? 0) * 100}%`, background: tone }} /></span>
  );
  return (
    <div id="golden-hold" className="panel grid scroll-mt-20 gap-3 px-4 py-3 min-[1024px]:col-span-2 min-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[14px] font-semibold"><History className="size-4 text-[#f5c84c]" /> Does Golden hold Alive?
          <InfoTip>One reading per token: its first Golden reading, else its first Alive reading, read again {hold.hours}h later. Golden is the state stored at that reading, under the rule of its version. Exploratory, on stored history; a registered comparison belongs to the forward test.</InfoTip></p>
        <div className="mt-2"><Findings lines={hold.text} /></div>
      </div>
      <div className="grid content-start gap-2">
        {pairs.map(([label, golden, other]) => (
          <div key={label} className="grid gap-1 text-[11.5px]">
            <span className="font-semibold text-muted-foreground">{label}, still Alive after {hold.hours}h</span>
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-center gap-2"><span>Golden</span>{bar(golden.rate, '#f5c84c')}<span className="text-right num"><b>{count(golden.held)}</b> of {count(golden.n)}</span></div>
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-center gap-2"><span>Other Alive</span>{bar(other.rate, '#27e38a')}<span className="text-right num"><b>{count(other.held)}</b> of {count(other.n)}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}
