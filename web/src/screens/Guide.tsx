import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowRight, BookOpen, Flame, LineChart, Microscope, Send, ShieldAlert, Wallet } from 'lucide-react';
import type { State } from '@shared/types';
import { methodology } from '@shared/methodology';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHeader, StateBadge } from '@/components/common';
import { dateTime, pct, usd } from '@/lib/format';
import bundle from '../../../validation/evidence.json';

/**
 * How to use Token Pulse: interface copy only. It explains where each reading sits and what it is for; every finding,
 * count and verdict on the screens it links to comes from the API. Cutoffs are read from shared/methodology.ts.
 */

const flow = methodology.liquidityFlow;
const probe = usd(methodology.positionProbeUsd);

interface Step { n: number; icon: typeof Flame; minutes: string; title: string; question: string; to: string; cta: string; look: ReactNode[] }

const routine: Step[] = [
  {
    n: 1, icon: Flame, minutes: '1 min', title: 'Market Pulse: where is liquidity moving?', question: 'Where is trading heating up on pools whose reserve holds, and what changed since my last visit?',
    to: '/pulse#hot', cta: 'Open Hot by liquidity',
    look: [
      <><b>Hot by liquidity</b> counts heat signals only on backed pools, so a spike on an empty pool does not rank.</>,
      <><b>Liquidity leaders</b> in the left rail: the largest USD added to and lost from a main pool over {flow.hours}h.</>,
      <>The two lead counts: tokens that changed state in 24h, and states that held when read again a day later.</>,
    ],
  },
  {
    n: 2, icon: LineChart, minutes: '1 min', title: 'Lifecycle Feed: what moved, and did it hold?', question: 'Which tokens changed state since my last read, and on whose trading?',
    to: '/feed', cta: 'Open Lifecycle Feed',
    look: [
      <><b>Where large entries hold</b>: Golden setups whose large entries were still held at the next snapshot.</>,
      <><b>Active tokens losing liquidity</b>: states that still read active while the reserve leaves the pool.</>,
      <>Every move carries the rule that fired and what the next snapshot showed.</>,
    ],
  },
  {
    n: 3, icon: Microscope, minutes: '1–2 min', title: 'Token Autopsy: is this token worth a closer look?', question: 'Why did it move, does liquidity back the state, and who traded around it?',
    to: '/screener?trending=1&sort=score', cta: 'Pick a token in Token Screener',
    look: [
      <>The decision strip: who trades it, whether the reserve is entering or leaving hour by hour, and what became of tokens in this state a day later (<code>k of n</code>).</>,
      <><b>Wallet map</b> and the trade window: a two-way swarm of the same wallets reads differently from one-way buyers.</>,
      <><b>Rule audit</b>: each signal against its cutoff, with Before, At move and Now. Add the token to your watchlist from here.</>,
    ],
  },
  {
    n: 4, icon: Wallet, minutes: '30 sec', title: 'Wallet Check: is my position exposed?', question: 'Which tokens I hold or watch are fading, losing liquidity or hard to exit?',
    to: '/wallet', cta: 'Open Wallet Check',
    look: [
      <>Connect Phantom, Solflare or Backpack read-only, or paste an address. No signature, nothing stored.</>,
      <>The <b>Risk board</b> grades holdings Risk, Watch or Ok by state, recent move, Liquidity Flow and Exit Capacity.</>,
      <><Link to="/watchlist" className="font-semibold text-primary hover:underline">My Watchlist</Link> checks saved tokens against the newest snapshot.</>,
    ],
  },
  {
    n: 5, icon: Send, minutes: '30 sec', title: 'Share what you found', question: 'Which finding is worth sending, with its evidence attached?',
    to: '/research', cta: 'Open Daily Research',
    look: [
      <>Every <b>Share</b> button builds a PNG card and an X draft from the same server reading, with the snapshot time and CoinGecko attribution.</>,
      <><b>Save X draft</b> keeps a draft in this browser under Saved drafts; Daily Research exports an X thread or a Markdown brief.</>,
    ],
  },
];

const states: { state: State; reads: string }[] = [
  { state: 'Golden', reads: 'Alive, and large entries in the trade window still held at the next snapshot on a reserve that held.' },
  { state: 'Alive', reads: 'Trading and reserve look like a live market; no Zombie pattern.' },
  { state: 'Declining', reads: 'Still trading, but the reserve fell from its own recent high or recent volume slowed against the day.' },
  { state: 'Zombie', reads: 'Activity from a small circle of wallets rather than a broad market: repeating trades, the same wallets buying and selling, turnover far above the reserve.' },
  { state: 'Dormant', reads: 'Almost no trading left.' },
  { state: 'Reviving', reads: 'Activity came back after Zombie or Dormant.' },
  { state: 'Unknown', reads: 'Not enough data to classify. Shown, never guessed.' },
];

const screenerReads: { filter: string; to: string; what: string }[] = [
  { filter: 'State: Golden or Alive, sorted by liquidity', to: '/screener?trending=1&state=Golden,Alive&sort=liquidity', what: 'Active tokens on the deepest pools: where to start reading.' },
  { filter: `Liquidity Flow: Inflow`, to: '/screener?flow=Inflow&sort=flow', what: `Reserve up at least ${pct(flow.move, 0)} against the same pool ${flow.hours}h earlier. Open Autopsy to see whether trading backs it.` },
  { filter: `Liquidity Flow: Outflow`, to: '/screener?flow=Outflow&sort=outflow', what: `Reserve down at least ${pct(flow.move, 0)} over ${flow.hours}h. Check it against anything you hold.` },
  { filter: 'LP removed', to: '/screener?lp=removed&sort=outflow', what: 'Pool depth fell beyond what the price move explains.' },
  { filter: 'Exit Capacity: Low', to: '/screener?trending=1&exit=Low&sort=liquidity', what: `A ${probe} position is a large share of the pool reserve. An estimate by reserve.` },
  { filter: 'State: Zombie, sorted by score', to: '/screener?trending=1&state=Zombie&sort=score', what: 'Which of the five Zombie signals fired, counted per token.' },
];

function Section({ title, icon: Icon, children, id }: { title: string; icon: typeof Flame; children: ReactNode; id?: string }) {
  return (
    <Card id={id} className="scroll-mt-24 space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-[18px] font-bold"><Icon className="size-5 text-primary" /> {title}</h2>
      {children}
    </Card>
  );
}

function TokenTimeline() {
  const [active, setActive] = useState(0);
  const example = bundle.guide;
  const position = example.illustrativePosition;
  const move = example.move;
  const readings = [
    { label: 'Find the pool', title: `Start with the reserve behind ${example.token}`, ids: ['POOL-01', 'LIQ-03'],
      body: `${example.token} ranked #${example.snapshot.trendingRank} in the frozen CoinGecko trending read, with ${usd(example.volume)} in 24h trading volume. Its earlier pool observation showed ${usd(move.before.reserve)} in reserve against ${usd(move.before.volume24h)} traded over 24h. Open Hot by liquidity to compare activity with the reserve behind it.` },
    { label: 'Read the state', title: 'Read who traded and which checks fired', ids: ['TRADE-01', 'TRADE-02', 'STATE-01', 'STATE-02'],
      body: `ELON first moved from ${move.from} to ${move.to} at ${dateTime(move.at)} UTC under ${move.version}. At that observation, ${pct(move.walletsBothShare, 0)} of wallets traded on both sides in 24h and ${move.recorded.score} of 5 Zombie checks fired. At the frozen follow-up ELON still read ${example.state}. Open Wallet map and Rule audit to compare the trade sample with the stored checks.` },
    { label: 'Size the exposure', title: 'Check the same position against both reserves', ids: ['LIQ-01', 'LIQ-02', 'EXIT-01', 'WALLET-01'],
      body: `The same pool went from ${usd(example.before)} to ${usd(example.after)} (${pct(example.change, 0)}) over the six-hour comparison. Estimated depth changed ${pct(example.depth, 1)}. An illustrative ${usd(position.usd)} holding went from ${position.before.level} (${pct(position.before.share, 1)} of reserve) to ${position.after.level} (${pct(position.after.share, 1)}). In Wallet Check, read the equivalent comparison at your own holding size.` },
    { label: 'Compare Golden', title: 'Check the same entries at the next snapshot', ids: ['TRADE-03', 'HIST-01'],
      body: 'In the synthetic Golden test, two large entries buy $4,000 and $3,500. They sell $0 and $300 in the follow-up read, holders grow 5%, and the reserve stays flat. The setup becomes Golden after the follow-up confirmation. Look for Held at next snapshot in Lifecycle Feed and open the trade evidence.' },
  ];
  const step = readings[active];
  return <Section title="Follow one token over time" icon={LineChart} id="worked-example">
    <p className="text-sm text-muted-foreground">Frozen CoinGecko case · {example.token} · {dateTime(example.snapshot.asOf)} UTC</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Investigation steps">
      {readings.map(({ label }, index) => <Button key={label} variant={active === index ? 'default' : 'outline'}
        size="sm" aria-pressed={active === index} onClick={() => setActive(index)}>{label}</Button>)}
    </div>
    <div className="space-y-3 rounded-lg border bg-background/50 p-4" aria-live="polite">
      <h3 className="font-semibold">{step.title}</h3>
      <p className="text-sm leading-relaxed">{step.body}</p>
      {active === 1 && <div className="space-y-1 text-xs">
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pct(move.walletsBothShare, 0)} of 24-hour wallets both bought and sold at the move`}>
          <span className="block h-full bg-primary" style={{ width: `${move.walletsBothShare * 100}%` }} />
        </div>
        <p>{pct(move.walletsBothShare, 0)} traded both sides at the move · {move.recorded.wallets24h.toLocaleString('en-US')} distinct 24h wallets</p>
        <a className="text-primary underline" href={example.transaction.tx}>Sample transaction at the follow-up · {example.transaction.kind} {usd(example.transaction.usd)}</a>
      </div>}
      {active === 2 && <div className="grid gap-2 text-xs" aria-label="Reported reserve at each observation">
        {[{ timestamp: example.beforeAt, reserve: example.before }, { timestamp: example.snapshot.asOf, reserve: example.after }].map(({ timestamp, reserve }) =>
          <div key={timestamp} className="grid grid-cols-[10rem_1fr_4rem] items-center gap-2">
            <span>{dateTime(timestamp)} UTC</span><span className="h-2 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${reserve / example.before * 100}%` }} /></span><span>{usd(reserve)}</span>
          </div>)}
      </div>}
      <div className="flex flex-wrap gap-2">{step.ids.map((id) => <Link key={id} className="rounded border px-2 py-1 font-mono text-xs text-primary hover:underline" to={`/proof#${id.toLowerCase()}`}>{id}</Link>)}</div>
    </div>
    <div className="flex flex-wrap gap-3 text-xs font-medium text-primary">
      <Link className="hover:underline" to={`/autopsy/${example.mint}?snapshot=${example.snapshot.id}`}>Open the pinned Autopsy</Link>
      <Link className="hover:underline" to={`/autopsy/${example.mint}?snapshot=${example.snapshot.id}&move=${encodeURIComponent(move.at)}`}>Inspect the recorded move</Link>
      <a className="hover:underline" href={example.poolUrl}>CoinGecko pool evidence</a>
      <a className="hover:underline" href="https://github.com/cByteRun/coingecko-long-tail-analytics/blob/main/validation/cases/10-elon.json">Frozen case JSON</a>
      <Link className="hover:underline" to="/proof">Why trust Token Pulse?</Link>
    </div>
  </Section>;
}

export function Guide() {
  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-4">
      <PageHeader art={{ from: 'Five minutes', to: 'Every day' }} title="How to use Token Pulse"
        description="A daily routine for token hunters and onchain analysts: see where liquidity moves, which tokens changed lifecycle state and on whose trading, whether your own wallet is exposed, and whether yesterday's signals held." />

      <Card className="border-primary/40 bg-primary/5 p-4 text-[14px] leading-relaxed">
        <p className="flex items-start gap-2"><ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" />
          <span><b>Signals, not advice.</b> Token Pulse counts observed signals in CoinGecko onchain data and reads them again later. It gives no price forecast, no probability and no trading advice, and it does not tell you to buy, sell or hold. An Inflow or a hot pool is a reason to read the evidence, not a reason to enter.</span></p>
      </Card>

      <TokenTimeline />

      <Section title="The daily routine" icon={BookOpen} id="routine">
        <ol className="grid gap-3">
          {routine.map(({ n, icon: Icon, minutes, title, question, to, cta, look }) => (
            <li key={n} className="grid gap-3 rounded-lg border bg-background/50 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
              <div className="min-w-0 space-y-1.5">
                <p className="flex flex-wrap items-center gap-2 text-[16px] font-semibold">
                  <span className="grid size-6 place-items-center rounded-full bg-primary text-[12px] font-bold text-primary-foreground">{n}</span>
                  <Icon className="size-4 text-primary" /> {title}
                  <span className="rounded-full border px-2 py-0.5 text-[11px] font-normal text-muted-foreground">{minutes}</span>
                </p>
                <p className="text-[13.5px] text-muted-foreground italic">{question}</p>
                <ul className="list-disc space-y-1 pl-5 text-[13.5px] leading-snug">{look.map((item, index) => <li key={index}>{item}</li>)}</ul>
              </div>
              <Button asChild variant={n === 1 ? 'default' : 'outline'} size="sm"><Link to={to}>{cta} <ArrowRight /></Link></Button>
            </li>
          ))}
        </ol>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="If you hold or trade a token" icon={Wallet} id="positions">
          <p className="text-[13.5px] leading-relaxed">Use Token Pulse to <b>notice early</b> when something changes under a position: the state moves, liquidity leaves the pool, or the position becomes large against the reserve. Add the tokens you hold to your watchlist, then check My Watchlist and your wallet holdings each visit.</p>
          <p className="text-[13px] font-semibold">What to filter in Token Screener</p>
          <ul className="space-y-2 text-[13.5px] leading-snug">
            {screenerReads.map(({ filter, to, what }) => (
              <li key={filter}><Link to={to} className="font-medium text-primary hover:underline">{filter}</Link><span className="text-muted-foreground"> — {what}</span></li>
            ))}
          </ul>
          <p className="text-[12.5px] text-muted-foreground">Read a token as a sequence: its state, the move that led there, the reserve behind it and whether earlier reads held. One reading on its own is not a verdict.</p>
        </Section>

        <Section title="If you research or write" icon={Send} id="writers">
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-snug">
            <li><Link to="/research" className="text-primary hover:underline">Daily Research</Link> writes a dated edition from the snapshot: Zombie share of trending tokens, tokens to watch and launchpad survival by age, with its sample.</li>
            <li><Link to="/survival" className="text-primary hover:underline">Survival Study</Link> compares launch cohorts by launchpad and DEX venue on the classified sample.</li>
            <li><Link to="/pulse#outcomes" className="text-primary hover:underline">Did the signals hold</Link> shows Move Confirmation and controls. <Link to="/proof" className="text-primary hover:underline">Proof &amp; Trust</Link> publishes the registered forward test and calculation checks.</li>
            <li>Each Share card carries the window, the denominator, the snapshot time in UTC and CoinGecko attribution, so a reader can check it.</li>
          </ul>
        </Section>
      </div>

      <Section title="The seven lifecycle states" icon={LineChart} id="states">
        <div className="grid gap-2 sm:grid-cols-2">
          {states.map(({ state, reads }) => (
            <div key={state} className="flex items-start gap-2 rounded-md border bg-background/40 p-2.5 text-[13px] leading-snug">
              <StateBadge state={state} /><span>{reads}</span>
            </div>
          ))}
        </div>
        <p className="text-[12.5px] text-muted-foreground">Exact rules, cutoffs and their calibration status are in the methodology on GitHub. Liquidity Flow compares a pool's reserve with its own reading {flow.hours}h earlier; Exit Capacity is an estimate by reserve for a {probe} position.</p>
      </Section>
    </div>
  );
}
