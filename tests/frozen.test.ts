import { describe, expect, it } from 'vitest';
import { createRun, renderSound } from '../src/engine';
import { blown, bodyOf, pipe, readingsOf, runOf, stateOf, string, wire } from './helpers';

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
  it.each([['弦', string()], ['硬い弦', wire()], ['太いだけの弦', wire({ stiffness: null })], ['開管', pipe()], ['閉管', pipe({ left: 'closed' })], ['吹く閉管', blown(500, { left: 'closed' })]])('%s', (_, json) => {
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

  it('自分で作った `Instrument` を渡し、後から書き換えても、作り済みの状態も、これから作る状態も変わらない', () => {
    for (const json of [string(), wire(), pipe(), blown(500)]) {
      const body = bodyOf(json);
      const loose = { ...body, start: [...body.start], tap: [...body.tap], blow: body.blow && { ...body.blow }, wire: body.wire && { ...body.wire } };
      const bodies = [loose];
      const [run, unread] = [createRun({ name: 'x', bodies }), createRun({ name: 'x', bodies })];
      const [state, kept] = [stateOf(run, 100), readingsOf(stateOf(runOf(json), 100))];
      Object.assign(loose, { stiffness: loose.stiffness * 2, length: 9, waveSpeed: 9, fundamental: 9, logGain: -1, smoothing: 9, cells: 96, tickSeconds: 9 });
      loose.start.fill(9);
      loose.tap.fill(9);
      if (loose.blow) Object.assign(loose.blow, { ticks: 9, fadeTicks: 9, speed: 9, delay: 9, density: 9, bend: 9, growth: 9, spread: 9, offset: 9, push: 9, opening: 9 });
      if (loose.wire) Object.assign(loose.wire, { bend: 9, ideal: 9, at: 9, height: 9, give: 9 });
      bodies.length = 0;
      expect(readingsOf(state)).toEqual(kept);
      expect(readingsOf(stateOf(run, 100))).toEqual(kept);
      // まだ何も読み出していない計算も、作ったときの値のまま
      for (const later of [run, unread]) expect(readingsOf(stateOf(later, 777))).toEqual(readingsOf(stateOf(runOf(json), 777)));
    }
  });

  it('項目の持ち方（受け継いだもの、並べ上げられないもの）が違う `Instrument` でも、同じ値になる', () => {
    for (const json of [string(), wire(), pipe(), blown()]) {
      const body = bodyOf(json);
      const hidden = Object.defineProperties({}, Object.fromEntries(Object.entries(body).map(([key, value]) => [key, { value, enumerable: false }]))) as typeof body;
      for (const other of [Object.create(body) as typeof body, hidden]) {
        const run = createRun({ name: 'x', bodies: [other] });
        expect(run).toEqual(runOf(json));
        expect(readingsOf(stateOf(run, 100))).toEqual(readingsOf(stateOf(runOf(json), 100)));
        expect(renderSound(run, 0, 300)).toEqual(renderSound(runOf(json), 0, 300));
      }
    }
  });

  it('状態から見えるのは、時刻だけで、書き換えられない', () => {
    const state = stateOf(runOf(string()), 5);
    expect(Object.keys(state)).toEqual(['tick', 'seconds']);
    expect(Object.isFrozen(state)).toBe(true);
  });
});
