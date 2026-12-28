import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { bundle, repositoryOf, unbundle } from '../scripts/store-release.ts';

const hash = (body: Buffer) => createHash('sha256').update(body).digest('hex');
const ref = (file: string, body: Buffer) => ({ file, bytes: body.length, sha256: hash(body) });
const bodies = new Map([['tokens-1.json.zst', Buffer.from('tokens')], ['info-1.json.zst', Buffer.from('info!')], ['timeline-1.json.zst', Buffer.from('line')],
  ['reports-1.json.zst', Buffer.from('r')], ['snapshots/a-1.json.zst', Buffer.from('snapshot')]]);
const manifest = (rename = (file: string) => file) => {
  const of = (file: string) => ({ ...ref(file, bodies.get(file)!), file: rename(file) });
  return Buffer.from(JSON.stringify({
    format: 2, version: 7, lastId: 1, taken: 1, snapshots: [{ id: 1, asOf: '2026-12-28T00:00:00.000Z', source: 'pro', tokens: 1, ...of('snapshots/a-1.json.zst') }],
    files: { tokens: of('tokens-1.json.zst'), info: of('info-1.json.zst'), timeline: of('timeline-1.json.zst'), reports: of('reports-1.json.zst') }, history: {}, moves: {}, evidence: {},
  }));
};
const packed = () => bundle(manifest(), (file) => bodies.get(file)!);

describe('published store file', () => {
  it('returns the manifest and every file it names byte for byte', () => {
    const { manifest: read, files } = unbundle(packed());
    expect(read.version).toBe(7);
    expect(files.get('manifest.json')).toEqual(manifest());
    for (const [file, body] of bodies) expect(files.get(file)).toEqual(body);
  });

  it('refuses a changed, cut or lengthened file', () => {
    const changed = packed();
    changed[changed.length - 1] ^= 1;
    expect(() => unbundle(changed)).toThrow('checksum');
    expect(() => unbundle(packed().subarray(0, -1))).toThrow('checksum');
    expect(() => unbundle(Buffer.concat([packed(), Buffer.from('x')]))).toThrow('length');
  });

  it('refuses a name outside the store', () => {
    expect(() => unbundle(bundle(manifest((file) => (file.startsWith('tokens') ? '../tokens' : file)), (file) => bodies.get(file === '../tokens' ? 'tokens-1.json.zst' : file)!))).toThrow('Unexpected file name');
  });

  it('reads the repository from both forms of a GitHub remote', () => {
    for (const remote of ['https://github.com/owner/my.repo.git', 'git@github.com:owner/my.repo.git', 'https://github.com/owner/my.repo']) expect(repositoryOf(remote)).toBe('owner/my.repo');
    expect(() => repositoryOf('/tmp/store')).toThrow();
  });
});
