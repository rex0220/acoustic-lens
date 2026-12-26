import { describe, expect, it } from 'vitest';
import { pipe, readingsOf, runOf, stateOf, string } from './helpers';

/** 中の数を、見つけたものから全部書き換える。凍結したものは書き換えられず、例外になるので飛ばす */
function overwrite(value: unknown): number {
  if (value instanceof Float64Array) {
    value.fill(9);
    return value.length;
  }
  if (typeof value !== 'object' || value === null) return 0;
  let count = 0;
  for (const key of Object.keys(value)) {
    const inner = (value as Record<string, unknown>)[key];
    if (typeof inner === 'number' && !Object.isFrozen(value)) {
      (value as Record<string, unknown>)[key] = 9;
      count++;
    } else count += overwrite(inner);
  }
  return count;
}

describe('返した値を書き換えても、次の読み出しは変わらない（ENG-08）', () => {
  it.each([['弦', string()], ['開管', pipe()], ['閉管', pipe({ left: 'closed' })]])('%s', (_, json) => {
    const run = runOf(json);
    for (const tick of [0, 30, 700]) {
      const state = stateOf(run, tick);
      const [first, kept] = [readingsOf(state), readingsOf(state)];
      expect(overwrite(first)).toBeGreaterThan(1000);
      expect(first).not.toEqual(kept);
      expect(readingsOf(state)).toEqual(kept);
      expect(readingsOf(stateOf(run, tick))).toEqual(kept);
    }
  });

  it('状態から見えるのは、時刻だけで、書き換えられない', () => {
    const state = stateOf(runOf(string()), 5);
    expect(Object.keys(state)).toEqual(['tick', 'seconds']);
    expect(Object.isFrozen(state)).toBe(true);
  });
});
