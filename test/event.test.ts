import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';
import { eventRecord, revisitRead } from '../server/views/autopsy.ts';
import type { State, Transition } from '../shared/types.ts';

// Synthetic move, illustrative only.
const move = (from: State, to: State, at: string): Transition => ({
  mint: 'm', symbol: 'TEST', name: 'Test', image: null, from, to, at, reason: 'r', detail: '', marketCapUsd: null, volume24h: null, poolCreatedAt: null,
});
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const at = '2026-12-13T22:30:00.000Z';
const margins = { rows: [
  { label: 'Pool reserve, 6h change', value: '$4.1K', cutoff: '$5K', nearest: true },
  { label: '24h wallets', value: '3', cutoff: '10', nearest: false },
] };

describe('event record', () => {
  it('keys the event by mint and move time and names its version', () => {
    const event = eventRecord('m', move('Alive', 'Zombie', at), methodology.version, 's');
    expect(event.key).toBe(`m|${at}`);
    expect(plain(event.text)).toContain(`methodology ${methodology.version}, the rules in use now`);
  });

  it('says when the rules changed since the move was recorded', () => {
    const event = eventRecord('m', move('Alive', 'Zombie', at), 'v0.1', 's');
    expect(plain(event.text)).toContain(`methodology v0.1; the rules now are ${methodology.version}`);
  });

  it('says a move predates recorded versions', () => {
    const event = eventRecord('m', move('Alive', 'Zombie', at), null, 's');
    expect(event.version).toBeNull();
    expect(plain(event.text)).toContain('before snapshots kept their methodology version');
  });
});

describe('next reading', () => {
  it('names when the next snapshot is due and the nearest rule metric', () => {
    const read = revisitRead({ state: 'Declining', latest: true, asOf: at, check: 'pending', margins, seed: 's' })!;
    expect(read.nextAt).not.toBeNull();
    expect(Date.parse(read.nextAt!) - Date.parse(at)).toBe(Number(process.env.SNAPSHOT_INTERVAL_MINUTES ?? methodology.collection.everyMinutes) * 60000);
    expect(plain(read.text)).toContain('gives this move its first reading');
    expect(plain(read.text)).toContain('To leave Declining, Pool reserve has to cross $5K; it reads $4.1K now.');
    expect(plain(read.text)).not.toMatch(/likely|probab|will (rise|fall)/i);
  });

  it('shows the actual next observation on an archived view, without a live cutoff', () => {
    const nextAt = '2026-12-13T23:10:00.000Z';
    const read = revisitRead({ state: 'Zombie', latest: false, asOf: at, archivedNextAt: nextAt, check: 'held', margins, seed: 's' });
    expect(read).toMatchObject({ nextAt, rule: null });
    expect(plain(read.text)).toContain('The next stored observation for this token is at 2026-12-13 23:10 UTC.');
  });

  it('keeps the block visible when there is no later observation or schedule', () => {
    const read = revisitRead({ state: 'Zombie', latest: false, asOf: at, check: null, margins, seed: 's' });
    expect(read.nextAt).toBeNull();
    expect(plain(read.text)).toContain('No later observation for this token is stored yet.');
    const live = revisitRead({ state: 'Unknown', latest: true, asOf: null, check: null, margins: { rows: [] }, seed: 's' });
    expect(live.nextAt).toBeNull();
    expect(plain(live.text)).toContain('No next snapshot time is available.');
  });
});
