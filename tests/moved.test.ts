// 直近の 1 周期で動いた範囲（rangeOf。UI-06、設計書 5.3）。すべての刻みの状態から求めた範囲と比べる。
import { describe, expect, it } from 'vitest';
import { pressureOf, type Range, rangeOf, type Run, shapeOf } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { HARDEST, type Json, pipe, range, runOf, stateOf, string } from './helpers';

/** 共鳴体 1 つを鳴らし、公開している読み出しだけで、範囲を求める */
function exactlyIn(run: Run): (tick: number) => Range {
  const totals = new Map<number, Float64Array>();
  const totalAt = (tick: number): Float64Array => {
    const kept = totals.get(tick);
    if (kept) return kept;
    const state = stateOf(run, tick);
    const total = (pressureOf(state, 0) ?? shapeOf(state, 0)).total;
    totals.set(tick, total);
    return total;
  };
  const period = periodOf(run);
  return (tick) => {
    const low = totalAt(tick).slice();
    const high = low.slice();
    for (let time = Math.max(0, tick - period + 1); time < tick; time++) {
      const total = totalAt(time);
      for (let i = 0; i < total.length; i++) {
        low[i] = Math.min(low[i]!, total[i]!);
        high[i] = Math.max(high[i]!, total[i]!);
      }
    }
    return { low, high };
  };
}
const periodOf = (run: Run): number => Math.round(1 / run.bodies[0]!.fundamental / run.tickSeconds);
const widthOf = ({ low, high }: Range): number => low.reduce((width, value, i) => Math.max(width, high[i]! - value), 0);
/** 差の最大 ÷ いまの範囲の、いちばん広い所の幅 */
const missOf = (found: Range, exact: Range): number =>
  exact.low.reduce((miss, value, i) => Math.max(miss, Math.abs(value - found.low[i]!), Math.abs(exact.high[i]! - found.high[i]!)), 0) / widthOf(exact);

/** 名前、定義、許す差 */
const CASES: [string, Json, number][] = [
  ['標準の弦', string(), 0.01],
  ['うなりの 1 本目', SAMPLES['beats-1'].bodies[0] as unknown as Json, 0.01],
  ['弦の弾く位置 5%', string({ pluck: { at: 5, height: 3 } }), 0.01],
  ['いちばん長くゆるい、早く減る弦', string({ length: 1.5, tension: 20, decay: 1, pluck: { at: 5, height: 3 } }), 0.02],
  ['いちばん短く張った弦', string({ length: 0.2, tension: 150, decay: 1, pluck: { at: 50, height: 3 } }), 0.02],
  ['標準の開管', pipe(), 0.01],
  ['標準の閉管', pipe({ left: 'closed' }), 0.01],
  ['いちばん早く減る開管', pipe(HARDEST), 0.1],
  ['いちばん早く減る閉管', pipe({ ...HARDEST, left: 'closed' }), 0.1],
];

describe('動いた範囲（UI-06）', () => {
  it.each(CASES)('%s は、すべての刻みで求めた範囲と合う', (_, json, allowed) => {
    const run = runOf(json);
    const exactly = exactlyIn(run);
    const period = periodOf(run);
    const times = [...range(1, 60), ...range(61, 24, Math.floor((1.3 * period - 61) / 24)), Math.round(2.3 * period)];
    const misses = times.map((tick) => ({ tick, miss: missOf(rangeOf(run, tick, 0), exactly(tick)) }));
    expect(misses.filter(({ miss }) => !(miss <= allowed))).toEqual([]);
  });

  it('減らない管では、すべての刻みで求めたものと同じになる', () => {
    for (const left of ['open', 'closed']) {
      const run = runOf(pipe({ left, decay: null }));
      const exactly = exactlyIn(run);
      for (const tick of [1, 7, 48, 49, 50, 300, 1000]) expect(missOf(rangeOf(run, tick, 0), exactly(tick)), `${left} ${tick}`).toBeLessThan(1e-12);
    }
  });

  it('まだ波の無い管では、どこも動いていない', () => {
    const { low, high } = rangeOf(runOf(pipe()), 0, 0);
    expect([widthOf({ low, high }), Math.max(...high)]).toEqual([0, 0]);
  });

  it('弦の両端は動かず、いまの形は、いつも範囲の中にある', () => {
    const run = runOf(string());
    for (const tick of [0, 1, 100, 431, 5000]) {
      const { low, high } = rangeOf(run, tick, 0);
      expect([low[0], high[0], low.at(-1), high.at(-1)].map((value) => Math.abs(value!) < 1e-15)).toEqual([true, true, true, true]);
      shapeOf(stateOf(run, tick), 0).total.forEach((value, i) => {
        expect(value).toBeGreaterThanOrEqual(low[i]! - 1e-15);
        expect(value).toBeLessThanOrEqual(high[i]! + 1e-15);
      });
    }
  });

  it('弦が 2 本のとき、2 本目は、自分の周期と刻みで調べる（1A-06）', () => {
    const both = [string({ length: 1.5, tension: 80 }), string({ length: 1.5, tension: 20 })] as const;
    const run = runOf(...both);
    const second = runOf(both[1]);
    for (const tick of [0, 40, 700, 5000]) {
      const own = Math.round((tick * run.tickSeconds) / second.tickSeconds);
      expect(rangeOf(run, tick, 1)).toEqual(rangeOf(second, own, 0));
      expect(rangeOf(run, tick, 0)).toEqual(rangeOf(runOf(both[0]), tick, 0));
    }
  });

  it('範囲の外の時刻と番号は例外にし、読み出すたびに新しい配列を返す（ENG-08）', () => {
    const run = runOf(string());
    expect(() => rangeOf(run, run.end + 1, 0)).toThrow(RangeError);
    expect(() => rangeOf(run, 1.5, 0)).toThrow(RangeError);
    expect(() => rangeOf(run, 0, 1)).toThrow(RangeError);
    const first = rangeOf(run, 500, 0);
    const kept = first.high.slice();
    first.high.fill(9);
    expect(rangeOf(run, 500, 0).high).toEqual(kept);
  });
});
