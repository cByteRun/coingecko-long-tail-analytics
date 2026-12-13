import { History } from 'lucide-react';
import type { GoldenHistory, GoldenKey } from '@shared/types';
import { Findings, InfoTip } from '@/components/common';
import { count, dateTime } from '@/lib/format';

const names: Record<GoldenKey | 'all', string> = {
  all: 'All four (Golden)', signals: 'Zombie signals', exit: 'Pool depth', wallets: 'Wallet count', buyers: 'Buyer balance',
};
const tone = { pass: '#27e38a', fail: '#ff5c7a', missing: '#3a4048' } as const;

/** Golden over time: one strip per check across recent snapshots. Every sentence comes from the API. */
export function GoldenTimeline({ history }: { history: GoldenHistory }) {
  if (!history.points.length) return <Findings lines={history.text} />;
  const rows: (GoldenKey | 'all')[] = ['all', 'signals', 'exit', 'wallets', 'buyers'];
  const runOf = (key: GoldenKey | 'all') => (key === 'all' ? history.golden : history.checks.find((check) => check.key === key)!);
  const first = history.points[0].t;
  const last = history.points.at(-1)!.t;
  return (
    <div id="golden-over-time" className="grid gap-2 border-t pt-3">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold tracking-[.08em] text-muted-foreground uppercase">
        <History className="size-3.5" /> Golden over time
        <InfoTip>The current Golden rules re-applied to each stored snapshot of this token. Green passed, red failed, grey had no input. Counts are snapshots, not a forecast.</InfoTip>
      </p>
      <div className="grid gap-1">
        {rows.map((key) => {
          const run = runOf(key);
          return (
            <div key={key} className="grid grid-cols-[7.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-[11.5px]">
              <span className={key === 'all' ? 'font-semibold' : 'text-muted-foreground'}>{names[key]}</span>
              <span className="flex h-3 gap-px" role="img" aria-label={`${names[key]}: ${run.passed} of ${run.of} snapshots passed`}>
                {history.points.map((point) => <span key={point.t} className="flex-1 rounded-[1px]" style={{ background: tone[key === 'all' ? point.all : point[key]] }} title={`${dateTime(point.t)} UTC: ${key === 'all' ? point.all : point[key]}`} />)}
              </span>
              <span className="text-right num"><b>{count(run.passed)}</b> of {count(run.of)}</span>
            </div>
          );
        })}
        <div className="grid grid-cols-[7.5rem_minmax(0,1fr)_4.5rem] gap-2 text-[10.5px] text-muted-foreground"><span /><span className="flex justify-between"><span>{dateTime(first)}</span><span>{dateTime(last)} UTC</span></span><span /></div>
      </div>
      <Findings lines={history.text} />
    </div>
  );
}
