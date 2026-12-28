import type { MiddlewareHandler } from 'hono';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';

const compress = promisify(brotliCompress);
const smallest = 1024;
const text = /^(application\/json|text\/)/;
/** Whether an Accept-Encoding header names Brotli and does not refuse it with `q=0`. */
const accepted = (header = '') => header.toLowerCase().split(',').some((part) => {
  const [name, ...rest] = part.split(';').map((item) => item.trim());
  return name === 'br' && !rest.some((item) => /^q=0(\.0*)?$/.test(item));
});

/** Below the 4.5 MB that Vercel allows a response sent in one piece. A streamed response has no such limit. */
const largest = 4_000_000;
const streamed = (body: Uint8Array) => new ReadableStream<Uint8Array>({
  start(controller) {
    for (let at = 0; at < body.length; at += 65_536) controller.enqueue(body.subarray(at, at + 65_536));
    controller.close();
  },
});

/**
 * Brotli for JSON and text, where the client reads it. The function compresses by itself, because Vercel's limit counts
 * what the function sends, before the CDN. Quality 5 is smaller than gzip at a similar cost. A large body for a client
 * without Brotli is streamed.
 */
export const brotli: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.res.status !== 200 || c.res.headers.has('content-encoding') || !text.test(c.res.headers.get('content-type') ?? '')) return;
  const body = new Uint8Array(await c.res.arrayBuffer());
  const encoded = accepted(c.req.header('accept-encoding')) && body.length >= smallest;
  const sent = encoded
    ? new Uint8Array(await compress(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }))
    : body.length > largest ? streamed(body) : body;
  c.res = new Response(sent, c.res);
  c.res.headers.delete('content-length');
  if (!encoded) return;
  c.header('content-encoding', 'br');
  c.header('vary', 'Accept-Encoding');
};
