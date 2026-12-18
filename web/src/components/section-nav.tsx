import { useEffect, useRef, useState } from 'react';
import { Footprints, ListTree } from 'lucide-react';
import { Link, useLocation } from 'react-router';

type Section = { id: string; label: string };
type Index = { sections: Section[]; current: string };

const overview = { id: 'screen-overview', label: 'Overview' };
const sectionLabels: Record<string, Record<string, string>> = {
  pulse: {
    'daily-brief': 'Daily brief', hot: 'Hot by liquidity', 'liquidity-map': 'Liquidity Flow',
    'the-read': 'The read', 'day-later': 'A day later', outcomes: 'Did calls hold?',
    'lifecycle-mix': 'Lifecycle mix', 'segment-moves': 'Moves by segment', transitions: 'Recent moves', 'transition-matrix': 'State Transition Matrix',
    'more-snapshot': 'More from this snapshot', 'watch-snapshot': 'Tokens to watch', 'golden-hold': 'Golden retention', 'why-it-matters': 'Why it matters',
  },
  feed: {
    'feed-pool-context': 'Market context', 'feed-lanes': 'Snapshot lanes', 'lifecycle-feed': 'Lifecycle moves',
    'feed-since-read': 'Since your last read', 'feed-all-moves': 'All moves in scope',
  },
  screener: {
    'screener-segment': 'Segment overview', 'screener-presets': 'Research presets', 'token-filters': 'Filters', 'exit-bubble-map': 'Exit Capacity bubble map',
    'screener-segment-moves': 'This segment’s moves', 'screener-state-distribution': 'State Distribution',
    'dex-map': 'Liquidity by DEX', 'screener-results': 'Tokens',
  },
  autopsy: {
    'who-trades': 'Who trades it', 'liquidity-pulse': 'Liquidity', 'state-outcome': 'Historical state outcomes', 'state-hold': 'Does the state hold?',
    'wallet-map': 'Wallet map', 'status-timeline': 'Lifecycle story', 'pool-depth': 'Pool depth', 'category-map': 'Category map',
    evidence: 'Evidence', 'top-traders': 'Trade window', 'token-evidence': 'Rule audit', 'watch-grade': 'Watch grade',
    'move-evidence': 'Move and market', 'trading-evidence': 'Trading structure and pools', 'exit-capacity': 'Exit Capacity', 'evidence-log': 'Evidence log',
  },
  wallet: {
    'wallet-start': 'Check an address', holdings: 'Holdings risk', 'wallet-summary': 'Wallet summary',
    'wallet-liquidity': 'Liquidity risk', 'wallet-reads': 'Holding evidence', 'wallet-regime': 'State durability',
    'wallet-mix': 'Lifecycle and exit mix', 'wallet-notes': 'How to read this',
  },
  survival: {
    'active-at-age': 'Active at age', markers: 'Signals before fading', 'day-later': 'A day later',
    'liquidity-pools': 'Liquidity between pools', 'survival-filters': 'Cohort filters', launchpads: 'Launchpads',
    'survival-curve': 'Survival Curve', 'study-insight': 'Study finding', 'cohort-flow': 'Cohort flow', 'cohort-breakdown': 'Launchpad × Sector', 'survival-methodology': 'Methodology',
  },
  research: {
    'current-read': 'Now', 'edition-evidence': 'Edition evidence', 'tokens-to-watch': 'Tokens to watch',
    'edition-trend': 'Liquidity trend', 'launchpad-survival': 'Launchpad survival', 'live-update': 'Since publication', library: 'Research Library',
  },
  guide: { routine: 'Daily routine', positions: 'Positions', writers: 'Research and writing', states: 'Lifecycle states', 'worked-example': 'Worked example' },
  proof: { 'forward-test': 'Forward test', 'spec-map': 'Specification map', 'business-invariants': 'Product checks' },
  watchlist: { 'watchlist-check': 'Your watchlist' },
  saved: { 'saved-drafts': 'Saved drafts' },
};

export function useSectionIndex(content: React.RefObject<HTMLDivElement | null>) {
  const { pathname, search, hash, key } = useLocation();
  const route = pathname + search;
  const [index, setIndex] = useState<Index & { route: string }>({ route, sections: [overview], current: overview.id });

  useEffect(() => {
    const root = content.current;
    if (!root) return;
    const labels = sectionLabels[pathname.split('/')[1]] ?? {};
    let frame = 0;
    let followHash = !!hash;
    let targets: { section: Section; element: HTMLElement }[] = [];

    const update = () => {
      const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const threshold = inset + 12;
      const positions = targets.filter(({ element }) => element.getClientRects().length > 0)
        .map(({ section, element }) => ({ section, top: element.getBoundingClientRect().top }));
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      // Keep the chosen section active during the anchor jump and any subsequent layout settling.
      const linked = followHash && positions.find(({ section }) => '#' + section.id === hash);
      // On a multi-column row, keep its first section until the reader reaches another row or follows a link.
      const read = positions.reduce((active, position) =>
        position.top <= threshold && (!active || position.top > active.top + 1) ? position : active,
      undefined as (typeof positions)[number] | undefined);
      const current = (linked || (bottom && window.scrollY > 0 && positions.findLast(({ top }) => top < window.innerHeight && top >= threshold)) || read)?.section.id ?? overview.id;
      const sections = [overview, ...positions.map(({ section }) => section)];
      setIndex((previous) => previous.route === route && previous.current === current &&
        previous.sections.length === sections.length && previous.sections.every(({ id }, i) => id === sections[i].id)
        ? previous : { route, sections, current });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const collect = () => {
      const elements = [...root.querySelectorAll<HTMLElement>('[id], [data-section-target]')];
      const rendered = new Set(elements.map(({ id }) => id));
      targets = elements.flatMap((element) => {
        const proxy = element.dataset.sectionTarget;
        const id = proxy && !rendered.has(proxy) ? proxy : element.id;
        return Object.hasOwn(labels, id) ? [{ section: { id, label: labels[id] }, element }] : [];
      });
      schedule();
    };
    const byReader = () => {
      followHash = false;
      schedule();
    };
    const mutations = new MutationObserver(collect);
    mutations.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['id', 'open'] });
    const resize = new ResizeObserver(schedule);
    resize.observe(root);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const gestures = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    gestures.forEach((event) => window.addEventListener(event, byReader, { passive: true }));
    collect();
    return () => {
      mutations.disconnect();
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      gestures.forEach((event) => window.removeEventListener(event, byReader));
      cancelAnimationFrame(frame);
    };
  }, [content, hash, key, pathname, route]);

  return index.route === route ? index : { sections: [overview], current: overview.id };
}

export function SectionNav({ index, mobile = false }: { index: Index; mobile?: boolean }) {
  const { pathname, search, hash } = useLocation();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = nav.current;
    const active = bar?.querySelector('[aria-current="location"]');
    if (!bar || !active) return;
    const reveal = () => {
      if (!bar.clientWidth) return;
      const bounds = bar.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (mobile && (item.left < bounds.left || item.right > bounds.right)) {
        bar.scrollLeft += item.left - bounds.left - 12;
      } else if (!mobile && (item.top < bounds.top || item.bottom > bounds.bottom)) {
        bar.scrollTop += item.top < bounds.top ? item.top - bounds.top : item.bottom - bounds.bottom;
      }
    };
    const resize = new ResizeObserver(reveal);
    resize.observe(bar);
    reveal();
    return () => resize.disconnect();
  }, [index, mobile]);

  const links = index.sections.map(({ id, label }) => (
    <Link key={id} to={pathname + search + (id === overview.id ? '' : '#' + id)}
      onClick={id === overview.id && !hash ? (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.scrollTo({ top: 0 });
      } : undefined}
      aria-current={id === index.current ? 'location' : undefined}
      className={mobile
        ? 'flex min-h-10 shrink-0 items-center rounded-full border px-3 text-xs whitespace-nowrap text-muted-foreground aria-[current=location]:border-primary/60 aria-[current=location]:bg-primary/10 aria-[current=location]:text-primary'
        : 'rail-item flex items-start gap-2 px-3 py-1.5 text-[13px] leading-5 aria-[current=location]:bg-primary/10 aria-[current=location]:text-primary'}>
      {!mobile && <Footprints aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
      {label}
    </Link>
  ));
  return mobile ? (
    <nav ref={nav} aria-label="On this screen" data-section-nav="mobile"
      className="token-section-nav sticky z-20 -mx-3 mb-3 flex gap-2 overflow-x-auto border-b bg-background px-3 py-1 [scrollbar-width:none] sm:-mx-5 sm:px-5 lg:hidden">
      {links}
    </nav>
  ) : (
    <div className="shrink-0 border-b pb-2">
      <p className="flex items-center gap-1.5 px-3 pb-1 text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
        <ListTree aria-hidden="true" className="size-3" /> On this screen
      </p>
      <nav ref={nav} aria-label="On this screen" data-section-nav="desktop"
        className="max-h-[min(12rem,35vh)] overflow-y-auto scrollbar-thin">
        {links}
      </nav>
    </div>
  );
}
