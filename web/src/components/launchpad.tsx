import { ArrowLeftRight, Cpu, Database, Dog, FlaskConical, Gamepad2, Layers, Pill, Rocket, ShoppingBag, Smile, Sparkle, Spline, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Launchpad and sector marks, the same on Market Pulse, Survival Study and Token Screener. Generic glyphs, not brand
 * logos: each launchpad gets its own shape so a long list reads at a glance. Colour stays with the lifecycle states,
 * so the marks are neutral.
 */
const launchpadIcon: Record<string, LucideIcon> = {
  'Pump.fun': Pill, LetsBonk: Dog, LaunchLab: FlaskConical, Bags: ShoppingBag, Moonshot: Rocket, Boop: Sparkle,
  'Meteora DBC': Spline, 'Direct DEX': ArrowLeftRight,
};
const sectorIcon: Record<string, LucideIcon> = { Meme: Smile, AI: Cpu, DeFi: Layers, GameFi: Gamepad2, Social: Users, Infra: Database };

export const segmentIcon = (kind: 'sector' | 'launchpad', name: string): LucideIcon =>
  (kind === 'launchpad' ? launchpadIcon[name] : sectorIcon[name]) ?? Layers;

/** The glyph in a neutral rounded square. */
export function SegmentGlyph({ kind, name, className }: { kind: 'sector' | 'launchpad'; name: string; className?: string }) {
  const Icon = segmentIcon(kind, name);
  return (
    <span className={cn('grid size-6 shrink-0 place-items-center rounded-md border border-white/15 bg-white/[0.05] text-foreground/85', className)} aria-hidden="true">
      <Icon className="size-3.5" />
    </span>
  );
}

/**
 * Where a token launched, and the DEX of the pool observed now. Two roles, two lines: the launchpad (mint suffix or
 * bonding-curve DEX) on top, the observed pool's DEX under it, so a launch venue is never read as the pool's DEX.
 */
export function LaunchpadMark({ name, dex, className, compact }: { name: string; dex?: string; className?: string; compact?: boolean }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)} title={`Launchpad: ${name}${dex ? ` · pool observed on ${dex}` : ''}`}>
      <SegmentGlyph kind="launchpad" name={name} className={compact ? 'size-5' : undefined} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-medium">{name}</span>
        {dex && <span className="block truncate text-[11px] text-muted-foreground">pool · {dex}</span>}
      </span>
    </span>
  );
}
