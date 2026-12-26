import { describe, expect, it } from 'vitest';
import { createRun, stateAt } from '../src/engine';
import type { Body } from '../src/engine/definition/compile';
import { bodyOf, pipe, readingsOf, stateOf, string } from './helpers';

const broken = (body: Body, changes: Partial<Body>) => createRun({ name: 'x', bodies: [{ ...body, ...changes }] });

describe('計算できないとき（ENG-07）', () => {
  it('有限でない値になれば、状態を作らずに理由を返す。前の状態の値は変わらない', () => {
    for (const body of [bodyOf(string()), bodyOf(pipe())]) {
      const good = createRun({ name: 'x', bodies: [body] });
      const state = stateOf(good, 100);
      const before = readingsOf(state);
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY]) {
        for (const changes of [{ logGain: value }, { smoothing: value }, { start: body.start.map(() => value), tap: body.tap.map(() => value) }]) {
          expect(stateAt(broken(body, changes), 100), `${Object.keys(changes)} ${value}`).toEqual({ ok: false, reason: 'not-finite' });
        }
      }
      expect(readingsOf(state)).toEqual(before);
      expect(readingsOf(stateOf(good, 100))).toEqual(before);
    }
  });

  it('管の時刻 0 では、まだ波が無くても、たたき終わりの波（倍音に使う）が計算できなければ、理由を返す', () => {
    const body = bodyOf(pipe());
    expect(stateAt(broken(body, {}), 0).ok).toBe(true);
    expect(stateAt(broken(body, { logGain: Number.NaN }), 0)).toEqual({ ok: false, reason: 'not-finite' });
  });

  it('弦が 2 本のとき、片方だけが計算できなくても、理由を返す', () => {
    const body = bodyOf(string());
    const run = createRun({ name: 'x', bodies: [body, { ...body, logGain: Number.NaN }] });
    expect(stateAt(run, 10)).toEqual({ ok: false, reason: 'not-finite' });
  });
});
