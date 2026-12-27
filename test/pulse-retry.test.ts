import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { emptyManifest } from '../server/storage/format.ts';
import { useTemporaryStore } from './helpers.ts';

const directory = useTemporaryStore();

it('answers 503 on a hosted deployment without a store and recovers in the same process when it is there', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('VERCEL', '1');
  try {
    const { app } = await import('../server/app.ts');
    const path = '/api/pulse?compare=7&scope=trending&snapshot=2492';
    const unavailable = await app.request(path);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ error: 'Stored snapshots are temporarily unavailable. Try again shortly.' });

    mkdirSync(directory, { recursive: true });
    writeFileSync(`${directory}/manifest.json`, JSON.stringify(emptyManifest()));
    const recovered = await app.request(path);
    expect(recovered.status).toBe(200);
    expect(await recovered.json()).toMatchObject({ scope: 'trending', meta: { asOf: null } });
  } finally {
    log.mockRestore();
    vi.unstubAllEnvs();
  }
}, 20_000);
