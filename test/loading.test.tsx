import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LoadingPanel } from '../web/src/components/loading';

describe('LoadingPanel', () => {
  it('announces what is loading and shows a known time budget when supplied', () => {
    const html = renderToStaticMarkup(<LoadingPanel title="Loading Token Autopsy…" detail="Reading pool trades." wait="Up to 15s" />);

    expect(html).toContain('role="status"');
    expect(html).toContain('Loading Token Autopsy…');
    expect(html).toContain('Reading pool trades.');
    expect(html).toMatch(/aria-hidden="true"[^>]*>0s elapsed · Up to 15s/);
  });

  it('uses reduced-motion-safe animation and omits an unknown time budget', () => {
    const html = renderToStaticMarkup(<LoadingPanel compact title="Loading pool candles…" />);

    expect(html).toContain('motion-safe:animate-pulse');
    expect(html).toContain('0s elapsed');
    expect(html).not.toContain('Up to');
    expect(html).not.toContain('role="progressbar"');
  });
});
