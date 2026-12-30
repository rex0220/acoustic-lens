import { describe, expect, it } from 'vitest';
import { nextMark, pressureOf, type Run, shapeOf } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { overlapOf } from '../src/ui/model/overlap';
import { sourceOf } from '../src/ui/model/source';
import { fitting, widthOf } from '../src/ui/panels/chart';
import { peakOf, pipe, range, runOf, stateOf, string } from './helpers';

// 行きの波と帰りの波が、図の上で重なるか（UI-04、P28。設計書 6.7）。高さは、1280×720 の窓の図のもの: 弦の行きの波の頭が 77 ピクセル、管の 100 Pa が 59 ピクセル。

const STRING = 77 / 0.0015;
const PIPE = 59 / 100;
const runIn = (id: keyof typeof SAMPLES): Run => sourceOf(SAMPLES[id]).run;
const onString = (run: Run, tick: number, index = 0) => overlapOf(shapeOf(stateOf(run, tick), index), STRING);
const inPipe = (run: Run, tick: number) => overlapOf(pressureOf(stateOf(run, tick), 0)!, PIPE);
/** 鳴り始めから 1/8 の `Step` を `count` 回押し、重なった回と、形のある側を並べる */
function stepsOf(run: Run, count: number, at: (run: Run, tick: number) => ReturnType<typeof overlapOf>): readonly (readonly [number, string])[] {
  const found: [number, string][] = [];
  for (let step = 1, tick = 0; step <= count && tick < run.end; step++) {
    tick = nextMark(run, tick, 'eighth');
    const side = at(run, tick);
    if (side !== null) found.push([step, side]);
  }
  return found;
}

describe('2 つの波の重なり（UI-04）', () => {
  it('標準の弦では、鳴り始めと、8 の倍数回めの `Step` で重なる。端で裏返るので、上と下が入れ替わる', () => {
    const run = runIn('string-1');
    expect(onString(run, 0)).toBe('above');
    expect(stepsOf(run, 40, onString)).toEqual([[8, 'below'], [16, 'above'], [24, 'below'], [32, 'above'], [40, 'below']]);
  });
  it('減って、山が 4 ピクセルより低くなった後は、8 の倍数回めでも書かない', () => {
    const run = runIn('string-1');
    const halves = range(0, Math.floor((2 * run.end) / run.roundTrip)).map((k) => (k * run.roundTrip) / 2);
    const tops = halves.map((tick) => { const { forward, backward } = shapeOf(stateOf(run, tick), 0); return Math.max(peakOf(forward), peakOf(backward)) * STRING; });
    const told = halves.map((tick) => onString(run, tick) !== null);
    expect(told).toEqual(tops.map((top) => top >= 4));
    expect([told.filter(Boolean).length > 100, told.filter((each) => !each).length > 100]).toEqual([true, true]);
  });
  it('標準の閉管では、40 回めまで止まらず、834 回めで初めて書く。0.34 m・9 ℃・減らない閉管では、18 回め', () => {
    const steps = stepsOf(runIn('closed-pipe-1'), 1000, inPipe);
    expect(steps.map(([step]) => step)).toEqual(range(834, 8, 16));
    expect(new Set(steps.map(([, side]) => side))).toEqual(new Set(['above', 'below'])); // 正の波も、負の波もある
    expect(stepsOf(runOf(pipe({ length: 0.34, temperature: 9, decay: null, left: 'closed' })), 40, inPipe)).toEqual([[18, 'below'], [34, 'above']]);
  });
  it('「減らない」閉管では、波が閉じた端にいる一瞬だけ重なる。0.39 m では、いちばん近くても 1 ピクセルより離れている', () => {
    const standard = runOf(pipe({ decay: null, left: 'closed' }));
    expect(range(standard.tapEnd, 2 * standard.roundTrip).filter((tick) => inPipe(standard, tick) !== null)).toEqual([]);
    for (const length of [0.2, 0.6, 1.5]) {
      const run = runOf(pipe({ length, decay: null, left: 'closed' }));
      const ticks = range(run.tapEnd, 2 * run.roundTrip).filter((tick) => inPipe(run, tick) !== null);
      expect(ticks.length).toBeGreaterThanOrEqual(1);
      expect(ticks.length).toBeLessThan(run.roundTrip / 10);
      for (const tick of ticks) {
        const { positions, forward } = pressureOf(stateOf(run, tick), 0)!;
        expect(positions[forward.findIndex((value) => Math.abs(value) === peakOf(forward))]! / length).toBeLessThan(0.6);
      }
    }
  });
  it('たたく前の管（波が無い）と、開管では、重ならない', () => {
    for (const id of ['open-pipe-1', 'closed-pipe-1'] as const) expect(inPipe(runIn(id), 0)).toBeNull();
    for (const decay of [0.5, null]) {
      const run = runOf(pipe({ decay }));
      expect(range(0, 1600).filter((tick) => inPipe(run, tick) !== null)).toEqual([]);
    }
  });
  it('弦が 2 本なら、1 本ずつ決める。0.4 秒では、440 Hz の側だけが重なる', () => {
    const run = runIn('beats-1');
    const tick = Math.round(0.4 / run.tickSeconds);
    expect([onString(run, tick, 0) !== null, onString(run, tick, 1)]).toEqual([true, null]);
  });
  it('境目は、離れた所で 1 ピクセル、山の高さで 4 ピクセル。片方の波だけでは、重ならない', () => {
    const waves = (forward: readonly number[], backward: readonly number[]) => ({ forward: Float64Array.from(forward), backward: Float64Array.from(backward), total: Float64Array.from(forward, (value, i) => value + backward[i]!) });
    expect(overlapOf(waves([0, 10, 0], [0, 9, 0]), 1)).toBe('above');
    expect(overlapOf(waves([0, -10, 0], [0, -9, 0]), 1)).toBe('below');
    expect(overlapOf(waves([0, 10, 0], [0, 8.9, 0]), 1)).toBeNull();
    expect(overlapOf(waves([0, 4, 0], [0, 4, 0]), 1)).toBe('above');
    expect(overlapOf(waves([0, 3.9, 0], [0, 3.9, 0]), 1)).toBeNull();
    expect(overlapOf(waves([0, 10, 0], [0, 0, 0]), 1)).toBeNull();
    expect(overlapOf(waves([0, 1, 0], [0, 0.9, 0]), 10)).toBe('above'); // 値でなく、ピクセルで決める
  });
  it('どの長さと張力の弦でも、1 往復ごとに重なる', () => {
    for (const body of [string({ length: 1.5, tension: 20 }), string({ length: 0.2, tension: 150, decay: null }), string({ pluck: { at: 5, height: 3 } })]) {
      const run = runOf(body);
      expect(stepsOf(run, 24, onString).map(([step]) => step)).toEqual([8, 16, 24]);
    }
  });
});

describe('幅に入る字（6.7）', () => {
  it('長いほうが入れば長いほう、入らなければ短いほう', () => {
    const words = ['2 つの波が、重なっています', '重なっています'] as const;
    const needed = widthOf(words[0], 12);
    expect([fitting(words, 12, needed), fitting(words, 12, needed - 0.1)]).toEqual([words[0], words[1]]);
  });
});
