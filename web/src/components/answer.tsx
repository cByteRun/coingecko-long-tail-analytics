import type { AnswerTone } from '@shared/types';

/** Tone of a verdict: how far to rely on the reading, never whether the token is good. Set by the server. */
export const toneColor: Record<AnswerTone, string> = { firm: '#27e38a', neutral: '#4fb8ff', watch: '#f5c84c', weak: '#ff5c7a', none: '#8b93a7' };

/** Verdict pill of the Token Autopsy decision strip, docs/METHODOLOGY.md#decision-strip. */
export function Pill({ tone, children }: { tone: AnswerTone; children: string }) {
  return (
    <span className="inline-flex items-center rounded-md px-2.5 py-1 text-[15px] font-bold leading-none"
      style={{ color: toneColor[tone], background: `color-mix(in srgb, ${toneColor[tone]} 14%, transparent)` }}>{children}</span>
  );
}
