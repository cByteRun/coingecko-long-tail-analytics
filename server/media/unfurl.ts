/**
 * Share links that unfurl: a small HTML page with Open Graph and X card tags for crawlers, which sends a reader on
 * to the screen with the evidence. The image is the same PNG card the share dialog exports, so the preview, the
 * card and the X draft read one snapshot. See docs/ARCHITECTURE.md#share-links.
 */
import { shareCoverVersion } from '../../shared/share.ts';

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
/** Card text carries invisible slot markers; previews show plain text. */
const plain = (text: string) => text.replace(/[⁠-⁤]/g, '').replace(/\s+/g, ' ').trim();

export interface UnfurlPage { title: string; description: string; image: string; target: string; origin: string }

export function unfurlHtml({ title, description, image, target, origin }: UnfurlPage): string {
  const url = new URL(target, origin).href;
  const img = new URL(image, origin);
  img.searchParams.set('v', String(shareCoverVersion));
  const t = escape(plain(title));
  const d = escape(plain(description).slice(0, 300));
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Token Pulse">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${escape(url)}">
<meta property="og:image" content="${escape(img.href)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="675">
<meta property="og:image:alt" content="${t}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${escape(img.href)}">
<meta http-equiv="refresh" content="0; url=${escape(url)}">
</head><body style="font-family:system-ui,sans-serif;background:#07110c;color:#eef5f1;padding:24px">
<p>${t}</p><p>${d}</p><p><a style="color:#2ee38b" href="${escape(url)}">Open the evidence in Token Pulse</a></p>
</body></html>`;
}

/** A rendered token card: the headline, the line under it, the state it reads, the X draft and the PNG. */
export interface TokenCard { headline: string; dek: string | null; state: string; post: string[]; png: string }

/** Last rendered cards by key, so crawlers asking for the page and its image do not render twice. */
const cache = new Map<string, { at: number; value: Promise<TokenCard> }>();
const cacheMs = 10 * 60000;

export function cachedCard(key: string, render: () => Promise<TokenCard>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < cacheMs) return hit.value;
  const value = render();
  value.catch(() => cache.delete(key));
  cache.set(key, { at: Date.now(), value });
  for (const old of [...cache.keys()].slice(0, Math.max(0, cache.size - 40))) cache.delete(old);
  return value;
}
