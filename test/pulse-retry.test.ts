import { existsSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

it('retries a pinned Pulse read in the same API process after PGlite becomes available', async () => {
  const directory = join(mkdtempSync(join(tmpdir(), 'pulse-retry-')), 'pglite');
  const lock = `${directory}.lock`;
  const owner = String(process.ppid);
  vi.stubEnv('DATABASE_URL', '');
  vi.stubEnv('PGLITE_DIR', directory);
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  writeFileSync(lock, owner);

  try {
    const { app } = await import('../server/app.ts');
    const path = '/api/pulse?compare=7&scope=trending&snapshot=2492';
    const unavailable = await app.request(path);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ error: 'Snapshot database is temporarily unavailable. Try again shortly.' });
    expect(readFileSync(lock, 'utf8')).toBe(owner);
    unlinkSync(lock);

    const recovered = await app.request(path);
    expect(recovered.status).toBe(200);
    expect(await recovered.json()).toMatchObject({ scope: 'trending', meta: { asOf: null } });
  } finally {
    if (existsSync(lock) && readFileSync(lock, 'utf8') === owner) unlinkSync(lock);
    log.mockRestore();
    vi.unstubAllEnvs();
  }
}, 20_000);
