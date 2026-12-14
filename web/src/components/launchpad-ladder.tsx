import { Link } from 'react-router';
import { Layers } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Emphasis, Empty, InfoTip, Marked } from '@/components/common';
import { LaunchpadMark } from '@/components/launchpad';
import { useSurvival } from '@/lib/api';
import { methodology } from '@shared/methodology';
import { count, dateTime, pct } from '@/lib/format';

/**
 * Daily Research: which launchpads' launches are still active at each age. Counts come from `/api/survival` at its
 * latest snapshot; the headline is the server's narrative. A cell under `cohortAges.min` launches shows no share.
 */
export function LaunchpadLadder() {
  const { data, isLoading } = useSurvival({});
  if (isLoading) return null;
  const rows = data?.launchpadAges ?? [];
  const ages = data?.ages.map((age) => age.days) ?? [];
  return (
    <Card id="launchpad-survival" className="min-w-0 scroll-mt-20 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Layers className="size-5 text-primary" /> Launchpad survival by age
          <InfoTip>Each cell counts the observed launches of that launchpad at least that many days old and how many read Active (Golden, Alive, Reviving or Declining) in the latest snapshot. The cohort starts when Token Pulse first sees a pool. A share needs {methodology.cohortAges.min} launches.</InfoTip></h2>
        {data && <span className="text-[12px] text-muted-foreground">{count(data.meta.snapshots)} snapshots · latest {data.meta.asOf ? dateTime(data.meta.asOf) : "—"} UTC · {data.meta.methodology}</span>}
      </div>
      {data?.narrative.headline && <p className="mt-1.5 text-[13.5px] leading-relaxed"><Emphasis text={data.narrative.headline} highlight={data.narrative.highlight} /> <span className="text-foreground/80"><Marked text={data.narrative.body} /></span></p>}
      {!rows.length ? <Empty className="mt-3 h-[140px]">No launch cohort yet.</Empty> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] border-separate border-spacing-y-1.5 text-[12.5px]">
            <thead><tr className="text-left text-[11px] text-muted-foreground">
              <th className="font-medium">Launchpad</th>
              {ages.map((days) => <th key={days} className="px-2 font-medium">Active at {days}+ days</th>)}
            </tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}>
                  <td className="w-[11rem] rounded-l-lg border-y border-l bg-background/40 px-2 py-1.5"><LaunchpadMark name={row.name} compact /></td>
                  {ages.map((days, index) => {
                    const cell = row.ages.find((entry) => entry.days === days);
                    const last = index === ages.length - 1;
                    return (
                      <td key={days} className={`border-y bg-background/40 px-2 py-1.5 ${last ? 'rounded-r-lg border-r' : ''}`}>
                        {cell?.enough ? (
                          <>
                            <span className="flex items-baseline justify-between gap-2"><b className="num">{pct(cell.active / cell.n)}</b><span className="text-[11px] text-muted-foreground num">{count(cell.active)} of {count(cell.n)}</span></span>
                            <span className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted"><span className="bg-alive" style={{ width: `${(cell.active / cell.n) * 100}%` }} /></span>
                          </>
                        ) : <span className="text-[11px] text-muted-foreground">n={count(cell?.n ?? 0)}, too few</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Link to="/survival" className="mt-2 inline-block text-xs font-medium text-primary hover:underline">Open Survival Study →</Link>
    </Card>
  );
}
