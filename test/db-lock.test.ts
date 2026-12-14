import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lockDirectory } from '../server/db/client.ts';

/** One process per PGlite directory: a second writer corrupts the WAL, so it must stop before opening. */
describe('lockDirectory', () => {
  const dir = () => join(mkdtempSync(join(tmpdir(), 'pglite-lock-')), 'pglite');

  it('writes the owner PID beside the directory and removes it on release', () => {
    const directory = dir();
    const release = lockDirectory(directory);
    expect(readFileSync(`${directory}.lock`, 'utf8')).toBe(String(process.pid));
    release();
    expect(existsSync(`${directory}.lock`)).toBe(false);
  });

  it('refuses a directory another live process holds', () => {
    const directory = dir();
    writeFileSync(`${directory}.lock`, String(process.ppid));
    expect(() => lockDirectory(directory)).toThrow(/is open in process/);
  });

  it('takes over a lock left by a process that is gone', () => {
    const directory = dir();
    writeFileSync(`${directory}.lock`, '2147483646');
    const release = lockDirectory(directory);
    expect(readFileSync(`${directory}.lock`, 'utf8')).toBe(String(process.pid));
    release();
  });
});
