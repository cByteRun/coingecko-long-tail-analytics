import { describe, expect, it } from 'vitest';
import { check } from '../server/copy/render.ts';
import { readCases, replay } from '../scripts/cases.ts';

const cases = readCases();

describe('frozen real cases', () => {
  it('has cases to replay', () => expect(cases.length).toBeGreaterThan(0));

  for (const c of cases) {
    describe(`${c.id} ${c.token.symbol} (${c.group})`, () => {
      const result = replay(c);

      it('matches the expected state, reason, Autopsy score and Exit Capacity', () => {
        expect(result).toEqual(c.expected);
      });

      it('writes text that passes the faithfulness checks', () => {
        for (const text of [c.expected.why, c.expected.exit.headline, c.expected.exit.text]) {
          expect(check(text, []).filter((problem) => problem !== 'number not traced to a slot')).toEqual([]);
        }
        if (c.expected.state === 'Zombie') expect(c.expected.why).toMatch(/Manipulation not proven/);
        if (c.expected.exit.level !== 'Unknown') expect(c.expected.exit.text).toMatch(/estimate by reserve/i);
      });

      if (c.transition) {
        it('stores the same reason on the transition', () => expect(c.transition!.reason).toBe(c.stored.why));
      }

      if (c.group === 'control') {
        it('raises no Zombie alarm on a liquid control', () => expect(c.expected.state).not.toBe('Zombie'));
      }
    });
  }
});
