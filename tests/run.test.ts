import { describe, expect, it } from 'vitest';
import { energyOf, harmonicShapeOf, pressureOf, shapeOf, stateAt } from '../src/engine';
import { snapshotOf } from '../src/engine/run';
import { bodyOf, type Json, pipe, range, runOf, stateOf, string } from './helpers';

describe('Run と State（設計書 3.6・3.7、STP-05・STP-08）', () => {
  it('鳴り終わり・1 往復・たたき終わりは、1 本目の刻みで数える', () => {
    const run = runOf(pipe());
    expect([run.roundTrip, run.tapEnd, run.end]).toEqual([224, 49, Math.round(0.5 / run.tickSeconds)]);
    expect(run.roundTrip * run.tickSeconds * run.bodies[0]!.fundamental).toBeCloseTo(1, 12);
    expect(run.bodies[0]!.waveSpeed).toBeCloseTo(343.23, 2);
    expect(runOf(string()).tapEnd).toBe(0);
    expect(Object.isFrozen(run) && Object.isFrozen(run.bodies) && Object.isFrozen(run.bodies[0])).toBe(true);
  });

  it('「減らない」の鳴り終わりは 10 秒。弦が 2 本なら、長いほうの減り方で決まる', () => {
    const seconds = (...bodies: readonly Json[]): number => {
      const run = runOf(...bodies);
      return run.end * run.tickSeconds;
    };
    expect(seconds(string({ decay: null }))).toBeCloseTo(10, 4);
    for (const [first, second, expected] of [[1, 6, 6], [6, 1, 6], [1, null, 10], [null, 1, 10]] as const) {
      expect(seconds(string({ decay: first }), string({ decay: second, length: 0.3 }))).toBeCloseTo(expected, 4);
    }
  });

  it('2 本目の弦は、その時刻にいちばん近い、自分の刻みの状態を使う（AD-12・PHY-12）', () => {
    const second = string({ length: 0.31, tension: 60 });
    const [pair, alone] = [runOf(string(), second), runOf(second)];
    for (const tick of [0, 1, 777, 40_000]) {
      const state = stateOf(pair, tick);
      const own = snapshotOf(state, 1).tick;
      expect(Math.abs(own * alone.tickSeconds - state.seconds)).toBeLessThanOrEqual(alone.tickSeconds / 2);
      // 1 本目があっても、2 本目だけを鳴らしたときと、ビットまで同じ
      expect(shapeOf(state, 1)).toEqual(shapeOf(stateOf(alone, own), 0));
      expect(shapeOf(state, 0)).toEqual(shapeOf(stateOf(runOf(string()), tick), 0));
    }
    expect(bodyOf(second).cells).not.toBe(bodyOf(string()).cells);
  });

  it('範囲の外の時刻、共鳴体、倍音の番号は、例外にする', () => {
    const run = runOf(string());
    for (const tick of [-1, 0.5, run.end + 1, Number.NaN]) expect(() => stateAt(run, tick), String(tick)).toThrow(RangeError);
    for (const tick of [0, run.end]) expect(stateAt(run, tick).ok).toBe(true);
    const state = stateOf(run, 3);
    expect([state.tick, state.seconds]).toEqual([3, 3 * run.tickSeconds]);
    expect([stateOf(run, -0).tick, stateOf(run, -0).seconds]).toEqual([0, 0]); // −0 も、0 と同じ値になる（ENG-02）
    for (const index of [-1, 1, 0.5]) for (const read of [shapeOf, pressureOf, energyOf]) expect(() => read(state, index)).toThrow(RangeError);
    for (const n of [0, 1.5, -1, 216]) expect(() => harmonicShapeOf(state, 0, n)).toThrow(RangeError);
    for (const n of range(1, 12)) expect(harmonicShapeOf(state, 0, n)).not.toBeNull();
  });
});
