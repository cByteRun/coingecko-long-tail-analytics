import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const bars = ['h-2 [animation-delay:-600ms]', 'h-4 [animation-delay:-450ms]', 'h-6 [animation-delay:-300ms]', 'h-4 [animation-delay:-150ms]', 'h-2'];

export function LoadingPanel({ title, detail, wait, compact, className }: {
  title: string;
  detail?: string;
  wait?: string;
  compact?: boolean;
  className?: string;
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className={cn('grid place-items-center rounded-xl border border-border/80 bg-gradient-to-br from-primary/8 via-card to-card px-4 text-center',
      compact ? 'min-h-28 py-4' : 'min-h-60 py-8', className)}>
      <div className="flex max-w-md flex-col items-center gap-2.5">
        <div aria-hidden="true" className="mb-1 flex h-10 items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-3">
          {bars.map((bar) => <span key={bar} className={cn('w-1 rounded-full bg-primary motion-safe:animate-pulse', bar)} />)}
        </div>
        <div role="status" aria-busy="true">
          <p className="text-sm font-medium text-foreground">{title}</p>
          {detail && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>}
        </div>
        <p aria-hidden="true" className="text-xs tabular-nums text-muted-foreground">{seconds}s elapsed{wait && ` · ${wait}`}</p>
      </div>
    </div>
  );
}
