import { shareCoverVersion } from '../shared/share.ts';
import { describe, expect, it } from 'vitest';
import { unfurlHtml } from '../server/media/unfurl.ts';

describe('share link page', () => {
  const html = unfurlHtml({
    title: '$TWO · Alive · Token Pulse', description: 'Clean.⁣ 4 moves⁤ in 24h <script>alert(1)</script> "quoted"',
    image: '/api/share/token/abc/card.png?snapshot=7', target: '/autopsy/abc?snapshot=7', origin: 'https://pulse.example',
  });

  it('carries Open Graph and X large-image tags with absolute URLs', () => {
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain(`<meta property="og:image" content="https://pulse.example/api/share/token/abc/card.png?snapshot=7&amp;v=${shareCoverVersion}">`);
    expect(html).toContain('<meta property="og:url" content="https://pulse.example/autopsy/abc?snapshot=7">');
    expect(html).toContain('content="1200"');
  });

  it('sends readers to the evidence screen', () => {
    expect(html).toContain('http-equiv="refresh" content="0; url=https://pulse.example/autopsy/abc?snapshot=7"');
  });

  it('escapes text and drops slot markers', () => {
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&quot;quoted&quot;');
    expect(html).not.toMatch(/[⁠-⁤]/);
  });
});
