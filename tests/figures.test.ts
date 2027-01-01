import { describe, expect, it } from 'vitest';
import { AIR_STIFFNESS, type PipeDefinition, pressureOf, rangeOf, type Run, shapeOf, steadyOf, swingOf } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { basePressureOf, COLUMNS, grainPath, grainsOf, grainTimesOf, pressureBand, pressureLines, pressureReach, restOf, ROWS, tintsOf } from '../src/ui/model/pipe';
import { bandOf, pathOf, reachOf, scaleAbove, timesFor } from '../src/ui/model/plot';
import { sourceOf } from '../src/ui/model/source';
import { rangesAt, rangeTick, slowState, slowTick } from '../src/ui/model/slow';
import { openPair } from '../src/ui/model/rebuild';
import { heightOf, including, linesOf, peerOf, rangeBand, stringFrame } from '../src/ui/model/string';
import { blown, combine, CORNERS, HARDEST, instrument, type Json, pipe, range, stateOf, string, wire } from './helpers';

// 弦と管の図の形（UI-03〜06。設計書 5.7）。線と粒の場所を、状態から別に求めた値と比べる。

const make = (...bodies: Json[]) => sourceOf(instrument(bodies));
const STRING = sourceOf(SAMPLES['string-1']);
const OPEN = sourceOf(SAMPLES['open-pipe-1']);
const CLOSED = sourceOf(SAMPLES['closed-pipe-1']);
const BEATS = sourceOf(SAMPLES['beats-1']);
const AREA = { left: 20, right: 580, top: 0, bottom: 400 };
const pipeOf = ({ definition }: { definition: { bodies: readonly unknown[] } }): PipeDefinition => definition.bodies[0] as PipeDefinition;
/** 折れ線の `d` を、点に戻す */
const pointsOf = (path: string): number[][] => path.replace(/Z$/, '').split(/[ML]/).filter(Boolean).map((point) => point.split(' ').map(Number));

describe('倍率（UI-03、5.7）', () => {
  it('1・1.5・2・3・4・5・6・8 × 10ⁿ の中で、上限以下のいちばん大きいもの。1 より小さくはしない', () => {
    expect([1, 1.49, 1.5, 7.99, 8, 9.99, 10, 14.9, 15, 99, 100, 599.9, 600, 992, 1500].map(timesFor)).toEqual([1, 1, 1.5, 6, 8, 8, 10, 10, 15, 80, 100, 500, 600, 800, 1500]);
    expect([0, 0.3, -1, Number.NaN, Infinity].map(timesFor)).toEqual([1, 1, 1, 1, 1]);
  });
  it('吹く管の目盛りは、同じ並びの数で、下限以上のいちばん小さいもの（7.8）', () => {
    expect([100, 100.1, 127.5, 150, 151, 205.8, 467.3, 540.8, 800, 801, 0.04, 0.041].map((least) => Number(scaleAbove(least).toPrecision(12)))).toEqual([100, 150, 150, 150, 200, 300, 500, 600, 800, 1000, 0.04, 0.05]);
  });
  it('弦は、窓と長さから決める。どの時刻の線も、段からはみ出さず、1 つ上の倍率では、はみ出す', () => {
    for (const { run } of [STRING, BEATS, make(string({ length: 1.5, tension: 20, decay: null, pluck: { at: 5, height: 3 } })), make(string({ length: 0.2, pluck: { at: 50, height: 3 } }))]) {
      const { x, lanes, times } = stringFrame(run, AREA, 4);
      expect([x(0), x(run.bodies[0]!.length)]).toEqual([20, 580]);
      const across = 560 / run.bodies[0]!.length;
      const room = 400 / lanes.length / 2 - 4;
      expect(heightOf(run) * across * times).toBeLessThanOrEqual(room);
      expect(heightOf(run) * across * times * 1.51).toBeGreaterThan(room); // となりの倍率との比は、いちばん広くて 1.5
      for (const tick of range(0, 40, Math.max(1, Math.round(run.roundTrip / 13)))) {
        lanes.forEach(({ top, bottom, middle, y }, index) => {
          const shape = shapeOf(stateOf(run, tick), index);
          for (const values of [shape.forward, shape.backward, shape.total]) for (const value of values) {
            expect(y(value)).toBeGreaterThanOrEqual(top + 3.999);
            expect(y(value)).toBeLessThanOrEqual(bottom - 3.999);
          }
          expect(y(0)).toBe(middle);
          expect(y(0.001)).toBeCloseTo(middle - 0.001 * across * times, 9); // 上が正
        });
      }
    }
  });
  it('弦が 2 本なら、上下の 2 段に、重ならずに並べる', () => {
    const { lanes } = stringFrame(BEATS.run, AREA, 4);
    expect(lanes.map(({ top, bottom, middle }) => [top, bottom, middle])).toEqual([[0, 200, 100], [200, 400, 300]]);
  });
});

describe('弦の線（UI-04）', () => {
  it('行き・帰り・足し算が、状態の値の場所を通る', () => {
    const { x, lanes, times } = stringFrame(STRING.run, AREA, 4);
    const shape = shapeOf(stateOf(STRING.run, 157), 0);
    const lines = linesOf(shape, x, lanes[0]!);
    for (const key of ['forward', 'backward', 'total'] as const) {
      const points = pointsOf(lines[key]);
      expect(points).toHaveLength(shape.total.length);
      points.forEach(([px, py], i) => {
        expect(px).toBeCloseTo(20 + (560 * i) / (points.length - 1), 0);
        expect(Math.abs(py! - (200 - shape[key][i]! * (560 / 0.65) * times))).toBeLessThanOrEqual(0.051);
      });
    }
  });
  it('範囲の帯は、上の縁を右へ、下の縁を左へたどって閉じる', () => {
    const x = (value: number): number => value * 10;
    const y = (value: number): number => -value;
    expect(bandOf(Float64Array.of(0, 1, 2), Float64Array.of(-1, -2, -3), Float64Array.of(1, 2, 3), x, y)).toBe('M0.0 -1.0L10.0 -2.0L20.0 -3.0L20.0 3.0L10.0 2.0L0.0 1.0Z');
    expect(pathOf(Float64Array.of(1, 2), Float64Array.of(3, 4), x, y)).toBe('M10.0 -3.0L20.0 -4.0');
    expect(reachOf(Float64Array.of(1, -4, 3))).toBe(4);
    // 弦の範囲は、同じ場所の、同じ倍率で塗る
    const { x: across, lanes } = stringFrame(STRING.run, AREA, 4);
    const moved = rangeOf(STRING.run, 3000, 0);
    const points = pointsOf(rangeBand(moved, 0.65, across, lanes[0]!));
    const count = moved.high.length;
    expect(points).toHaveLength(2 * count);
    for (const i of [0, 100, 216, count - 1]) {
      expect(points[i]![0]).toBeCloseTo(points[2 * count - 1 - i]![0]!, 6);
      expect(points[i]![1]).toBeCloseTo(lanes[0]!.y(moved.high[i]!), 0);
      expect(points[2 * count - 1 - i]![1]).toBeCloseTo(lanes[0]!.y(moved.low[i]!), 0);
    }
  });
});

describe('1x の間の、ゆっくり動かした形（UI-06、AD-20）', () => {
  it('直近の 1 周期の中の、決めた進み具合の刻み。1 秒で 1 周期ぶん進む', () => {
    for (const { run } of [STRING, OPEN, CLOSED]) {
      const period = run === CLOSED.run ? 2 * run.roundTrip : run.roundTrip;
      for (const tick of range(0, 700, Math.floor(run.end / 701))) {
        const chosen = slowTick(run, tick, 0);
        const wanted = Math.round(((tick * run.tickSeconds) % 1) * period);
        if (tick >= period) {
          expect(chosen).toBeLessThanOrEqual(tick);
          expect(chosen).toBeGreaterThan(tick - period);
          expect(chosen % period).toBe(wanted % period);
        } else {
          expect(chosen).toBe(tick >= wanted ? wanted : tick); // まだ、そこまで来ていなければ、いまの形
        }
      }
    }
  });
  it('弦が 2 本なら、それぞれの周期で選ぶ。進み具合は、2 本で同じ', () => {
    const { run } = BEATS;
    for (const tick of range(5000, 500, 611)) {
      const phases = run.bodies.map(({ fundamental }, index) => {
        const chosen = slowTick(run, tick, index);
        const period = 1 / (fundamental * run.tickSeconds);
        expect(chosen).toBeLessThanOrEqual(tick);
        expect(chosen).toBeGreaterThan(tick - period - 1);
        return (chosen / period) % 1;
      });
      const gap = Math.abs(phases[0]! - phases[1]!);
      expect(Math.min(gap, 1 - gap)).toBeLessThan(0.01);
      const wanted = (tick * run.tickSeconds) % 1;
      expect(Math.min(Math.abs(phases[0]! - wanted), 1 - Math.abs(phases[0]! - wanted))).toBeLessThan(0.01);
    }
  });
  it('描く形は、その時刻の実際の状態', () => {
    for (const { run } of [STRING, BEATS, CLOSED]) for (const tick of [0, 50, 4000, 20_000]) run.bodies.forEach((_, index) => {
      const state = slowState(run, stateOf(run, tick), index);
      expect(shapeOf(state, index)).toEqual(shapeOf(stateOf(run, slowTick(run, tick, index)), index));
    });
  });
  it('動いた範囲は、弦では 0.05 秒ごと、鳴り始めと管では毎回、求め直す', () => {
    const at = (run: Run, seconds: number, isString: boolean): number => rangeTick(run, Math.round(seconds / run.tickSeconds), isString) * run.tickSeconds;
    for (const seconds of [0, 0.003, 0.049]) expect(at(STRING.run, seconds, true)).toBeCloseTo(seconds, 4);
    expect([0.051, 0.0999, 0.1001, 1.234].map((seconds) => Number(at(STRING.run, seconds, true).toFixed(3)))).toEqual([0.05, 0.05, 0.1, 1.2]);
    expect(at(CLOSED.run, 0.234, false)).toBeCloseTo(0.234, 4);
    for (const { run } of [STRING, BEATS]) for (const tick of [0, 10, 9000]) expect(rangesAt(run, tick, true)).toEqual(run.bodies.map((_, index) => rangeOf(run, rangeTick(run, tick, true), index)));
    expect(rangesAt(STRING.run, 9001, true)).toBe(rangesAt(STRING.run, 9002, true)); // 同じ範囲なら、求め直さない
  });
  it('ゆっくり動かした弦は、塗った範囲からほとんど出ない', () => {
    for (const { run } of [STRING, make(string({ length: 1.5, tension: 20, decay: 1, pluck: { at: 5, height: 3 } }))]) for (const tick of range(0, 150, Math.floor(run.end / 151))) {
      const { low, high } = rangesAt(run, tick, true)[0]!;
      const { total } = shapeOf(slowState(run, stateOf(run, tick), 0), 0);
      const wide = reachOf(high) + reachOf(low);
      total.forEach((value, i) => {
        expect(value).toBeLessThanOrEqual(high[i]! + wide * 0.02);
        expect(value).toBeGreaterThanOrEqual(low[i]! - wide * 0.02);
      });
    }
  });
});

describe('太さを書いた弦の図（UI-03・UI-06、設計書 8.7）', () => {
  const STIFF = make(wire());
  const THICK = make(wire({ stiffness: null }));
  const [LONG, SHORT] = [sourceOf(SAMPLES['stiff-long-1']), sourceOf(SAMPLES['stiff-short-1'])];
  /** 範囲の端。「減らない」で、細かい波も残る */
  const ENDS = combine({ length: [0.2, 1.5], tension: [20, 150], diameter: [0.4, 1.2], stiffness: [207, null], decay: [null], pluck: [{ at: 5, height: 3 }, { at: 23, height: 3 }] }).map((changes) => make(wire(changes)));
  it('硬い弦は、離した後に、引っぱった高さを超える。どの時刻の、どの線も、段から出ない', () => {
    let most = 0;
    for (const { run } of [STIFF, THICK, LONG, SHORT, ...ENDS]) {
      const { lanes: [lane] } = stringFrame(run, AREA, 4);
      const { top, bottom, y } = lane!;
      for (const tick of range(0, 60, Math.max(1, Math.round(run.roundTrip * 0.137)))) {
        const shape = shapeOf(stateOf(run, tick), 0);
        most = Math.max(most, reachOf(shape.total) / 3e-3);
        for (const values of [shape.forward, shape.backward, shape.total]) {
          expect(y(Math.max(...values))).toBeGreaterThanOrEqual(top + 3.999);
          expect(y(Math.min(...values))).toBeLessThanOrEqual(bottom - 3.999);
        }
      }
    }
    expect(most).toBeGreaterThan(1.1); // 時刻 0 の高さで決めると、足りない弦が、ほんとうにある
    expect([heightOf(STIFF.run), heightOf(THICK.run)]).toEqual([swingOf(STIFF.run), reachOf(shapeOf(stateOf(THICK.run, 0), 0).total)]);
  });
  const seen = (after: Source, before: Source | null, side: 'before' | 'after' = 'after') => ({ pair: { ...openPair(after, before), side }, source: side === 'before' ? before! : after });
  type Source = ReturnType<typeof make>;
  it('「硬い弦」の前と後を、同じ倍率で描く。どちらを見ていても同じ', () => {
    for (const bottom of range(60, 200, 7)) {
      const area = { ...AREA, bottom };
      const alone = [STIFF, THICK].map(({ run }) => stringFrame(run, area, 4).times);
      const views = [seen(STIFF, THICK), seen(STIFF, THICK, 'before')].map((view) => stringFrame(view.source.run, area, 4, peerOf(view)).times);
      expect(views).toEqual([Math.min(...alone), Math.min(...alone)]);
    }
    // そろえないと、倍率が違う高さが、ほんとうにある
    expect(range(60, 200, 7).some((bottom) => stringFrame(STIFF.run, { ...AREA, bottom }, 4).times !== stringFrame(THICK.run, { ...AREA, bottom }, 4).times)).toBe(true);
  });
  it('そろえるのは、どちらかが硬い弦で、どちらも 1 本の弦で、長さが同じときだけ', () => {
    expect([peerOf(seen(STIFF, THICK)), peerOf(seen(STIFF, THICK, 'before')), peerOf(seen(STRING, STIFF))]).toEqual([THICK.run, STIFF.run, STIFF.run]);
    for (const view of [seen(STIFF, null), seen(THICK, STRING), seen(SHORT, LONG), seen(make(pipe({ length: 0.65 })), STIFF), seen(make(string(), string()), STIFF), seen(make(string(), string()), STIFF, 'before')]) expect(peerOf(view)).toBeNull();
  });
  it('1x で描く線は、いつも、塗った幅の中にある。幅だけでは足りない弦がある（3A-06）', () => {
    let beyond = 0;
    for (const { run } of [STIFF, THICK, LONG, SHORT, ...ENDS]) for (const tick of range(1, 40, Math.round(0.0317 / run.tickSeconds))) {
      const shape = shapeOf(slowState(run, stateOf(run, tick), 0), 0);
      const moved = rangesAt(run, tick, true)[0]!;
      const { low, high } = including(moved, shape);
      shape.total.forEach((value, i) => {
        expect(low[i]! <= value && value <= high[i]!).toBe(true);
        // 幅は、広げるだけ。近似の差より大きくは、広がらない
        beyond = Math.max(beyond, value - moved.high[i]!, moved.low[i]! - value);
      });
      expect([low.every((value, i) => value <= moved.low[i]!), high.every((value, i) => value >= moved.high[i]!)]).toEqual([true, true]);
    }
    expect(beyond).toBeGreaterThan(1e-6);
    expect(beyond).toBeLessThan(0.15e-3); // 引っぱった高さの 5%
  });
  it('硬い弦の幅は、毎回求め直す。太いだけの弦は 0.05 秒ごとで、切り下げた時刻が 1 周期より前なら、いまの時刻', () => {
    const at = (run: Run, seconds: number): number => rangeTick(run, Math.round(seconds / run.tickSeconds), true) * run.tickSeconds;
    for (const seconds of [0.01, 0.051, 0.0999, 1.234]) expect(at(STIFF.run, seconds)).toBeCloseTo(seconds, 4);
    expect([0.051, 0.0999, 0.1001, 1.234].map((seconds) => Number(at(THICK.run, seconds).toFixed(3)))).toEqual([0.05, 0.05, 0.1, 1.2]);
    const slowest = make(wire({ diameter: 1.2, length: 1.5, tension: 20, stiffness: null })); // 1 周期は 63 ミリ秒
    expect(slowest.run.bodies[0]!.fundamental).toBeLessThan(20);
    for (const seconds of [0.049, 0.051, 0.07, 0.099]) expect(at(slowest.run, seconds)).toBeCloseTo(seconds, 3);
    expect(Number(at(slowest.run, 0.14).toFixed(3))).toBe(0.1);
  });
});

describe('空気の粒（UI-03、PHY-09、P10、1A-07）', () => {
  const PIPES = [...[0.2, 0.39, 0.8, 1.5].flatMap((length) => ['open', 'closed'].flatMap((left) => [0.2, 0.5, null].map((decay) => pipe({ length, left, decay })))), pipe({ ...HARDEST }), pipe({ ...HARDEST, left: 'closed' }), pipe({ ...HARDEST, temperature: 40, decay: null })];
  it('倍率は、動きの頭が長さの 10% ほどまでで、粒の間隔が元の 3 割より狭くならない所。順番も入れ替わらない', () => {
    expect([OPEN, CLOSED].map(({ run, definition }) => grainTimesOf(run, definition.bodies[0] as PipeDefinition))).toEqual([600, 300]);
    for (const json of PIPES) {
      const source = make(json);
      const { run } = source;
      const times = grainTimesOf(run, pipeOf(source));
      const period = 1 / (run.bodies[0]!.fundamental * run.tickSeconds);
      for (const tick of range(0, 60, Math.ceil((2 * period) / 60)).filter((tick) => tick <= run.end)) {
        const shape = shapeOf(stateOf(run, tick), 0);
        expect((reachOf(shape.total) * times) / run.bodies[0]!.length).toBeLessThan(0.107);
        const grains = grainsOf(shape, times, false);
        for (let row = 0; row < ROWS; row++) for (let i = row * COLUMNS; i < (row + 1) * COLUMNS - 1; i++) expect((grains[i + 1]! - grains[i]!) * COLUMNS).toBeGreaterThan(0.3);
      }
    }
    expect(AIR_STIFFNESS).toBeCloseTo(141_855, 6);
  });
  it('4 段 × 60 個。止まっているときは、管の全体に同じ間隔で、1 段おきにずらす', () => {
    expect([restOf(0, 0), restOf(0, 1), restOf(59, 0), restOf(59, 3)].map((place) => place * 60)).toEqual([0.25, 0.75, 59.25, 59.75]);
    const still = grainsOf(shapeOf(stateOf(OPEN.run, 0), 0), 600, true);
    expect(still).toHaveLength(ROWS * COLUMNS);
    still.forEach((place, i) => expect(place).toBeCloseTo(restOf(i % COLUMNS, Math.floor(i / COLUMNS)), 12));
  });
  it('粒は、その場所の動きの分だけずれる。開管では、通り抜けた距離も足し、端から出たら反対の端に入れ直す', () => {
    for (const { run } of [OPEN, CLOSED]) for (const tick of [40, 300, 5000]) {
      const shape = shapeOf(stateOf(run, tick), 0);
      const { length } = run.bodies[0]!;
      const flow = shape.through?.distance ?? 0;
      const [moved, flowing] = [grainsOf(shape, 100, false), grainsOf(shape, 100, true)];
      moved.forEach((place, i) => {
        const rest = restOf(i % COLUMNS, Math.floor(i / COLUMNS));
        const at = rest * (shape.total.length - 1);
        const [cell, share] = [Math.floor(at), at % 1];
        const here = shape.total[cell]! * (1 - share) + shape.total[cell + 1]! * share;
        expect(place).toBeCloseTo(rest + (here * 100) / length, 12);
        const with_ = place + (flow * 100) / length;
        expect(flowing[i]).toBeCloseTo(run === OPEN.run ? with_ - Math.floor(with_) : with_, 12);
        if (run === OPEN.run) expect(flowing[i]! >= 0 && flowing[i]! < 1).toBe(true);
      });
    }
  });
  it('流れを足すと、波が着く前の粒は動かない。除くと、動いて見える（付録 D.4）', () => {
    const tick = OPEN.run.tapEnd + 20;
    const shape = shapeOf(stateOf(OPEN.run, tick), 0);
    const still = (withFlow: boolean): number => {
      const grains = grainsOf(shape, 600, withFlow);
      return Math.max(...range(0, COLUMNS).filter((column) => restOf(column, 0) > 0.75).map((column) => Math.abs(grains[column]! - restOf(column, 0))));
    };
    expect(still(true) * 0.39).toBeLessThan(0.25e-6 * 600);
    expect(still(false) * 0.39).toBeGreaterThan(5e-6 * 600);
  });
  it('閉管の粒は、右の端から出ても、そのまま描く。左の端の粒は、たたいた分だけ右へ動いたまま', () => {
    let beyond = 0;
    for (const tick of range(0, 80, 9)) beyond = Math.max(beyond, ...grainsOf(shapeOf(stateOf(CLOSED.run, tick), 0), 300, true));
    expect(beyond).toBeGreaterThan(1);
    expect(beyond).toBeLessThan(1.107);
  });
  it('1 本の線に、長さ 0 の点を並べる', () => {
    const grains = range(0, 240).map((i) => i / 240);
    const path = grainPath(grains, (share) => share * 240, (row) => row * 10);
    expect(path.split('M').slice(1)).toHaveLength(240);
    expect([path.startsWith('M0.0 0.0h0M1.0 0.0h0'), path.endsWith('M239.0 30.0h0')]).toEqual([true, true]);
  });
});

describe('音圧の色と曲線（UI-03・04）', () => {
  const edges = (cell: number): number => cell;
  it('音圧が高い所と低い所を、別の色で、大きいほど濃く塗る。0 の所は塗らない。隙間も重なりも無い', () => {
    for (const { run } of [OPEN, CLOSED]) for (const tick of [0, 60, 250, 900]) {
      const pressure = pressureOf(stateOf(run, tick), 0)!;
      const painted = Array.from(pressure.total, () => 0);
      for (const { isHigh, shade, strength, path } of tintsOf(pressure, edges, 100, 5, 9)) {
        expect(strength).toBe(shade / 20);
        for (const [, from, to] of path.matchAll(/M([\d.]+) 5H([\d.]+)V9H\1Z/g)) for (let cell = Number(from); cell < Number(to); cell++) painted[cell]! += (isHigh ? 1 : -1) * strength;
      }
      pressure.total.forEach((value, i) => expect(Math.abs(painted[i]! - Math.max(-1, Math.min(1, value / 100)))).toBeLessThanOrEqual(0.0251));
    }
  });
  it('濃さの基準は、時刻で変えない。基準を超えたら、いちばん濃い色で止める', () => {
    const pressure = { positions: new Float64Array(4), forward: new Float64Array(4), backward: new Float64Array(4), total: Float64Array.of(250, 50, -0.1, -250) };
    expect(tintsOf(pressure, edges, 100, 0, 1).map(({ isHigh, shade, path }) => [isHigh, shade, path])).toEqual([[false, 20, 'M3.0 0H4.0V1H3.0Z'], [true, 10, 'M1.0 0H2.0V1H1.0Z'], [true, 20, 'M0.0 0H1.0V1H0.0Z']]);
  });
  it('曲線の縦の幅は、たたく波の頭で、閉管はその 2 倍。どの管の、どの時刻の音圧も入る', () => {
    const reachFor = (source: ReturnType<typeof make>): number => pressureReach(source.run, pipeOf(source));
    expect([OPEN, CLOSED].map(reachFor).map((reach) => Number(reach.toFixed(1)))).toEqual([101.8, 200]);
    expect([make(pipe({ decay: null })), make(pipe({ left: 'closed', decay: null }))].map(reachFor)).toEqual([100, 200]);
    // 減る管では、たたいている間だけ、左の端の 1〜2 マスが、たたく波の頭を超える（3.4）
    expect(reachFor(make(pipe({ length: 1.5, temperature: -10, decay: 0.2 })))).toBeGreaterThan(140);
    for (const json of CORNERS.filter(({ type }) => type === 'pipe')) {
      const source = make(json);
      const reach = reachFor(source);
      // たたいている間は、頭を求めるときに全部の刻みを見ているので、飛び飛びに。その後は、2 往復ぶん
      const ticks = [...range(1, Math.ceil(source.run.tapEnd / 9), 9), ...range(source.run.tapEnd, 40, Math.ceil(source.run.roundTrip / 20))];
      for (const tick of ticks.filter((tick) => tick <= source.run.end)) {
        const { forward, backward, total } = pressureOf(stateOf(source.run, tick), 0)!;
        expect(Math.max(...[forward, backward, total].map(reachOf))).toBeLessThanOrEqual(reach);
      }
    }
  });
  it('行き・帰り・足し算と、範囲が、状態の値の場所を通る', () => {
    const pressure = pressureOf(stateOf(CLOSED.run, 200), 0)!;
    const [x, y] = [(position: number) => position * 1000, (value: number) => 200 - value];
    const lines = pressureLines(pressure, x, y);
    for (const key of ['forward', 'backward', 'total'] as const) pointsOf(lines[key]).forEach(([px, py], i) => {
      expect(px).toBeCloseTo(pressure.positions[i]! * 1000, 0);
      expect(Math.abs(py! - (200 - pressure[key][i]!))).toBeLessThanOrEqual(0.051);
    });
    const moved = rangeOf(CLOSED.run, 200, 0);
    const band = pointsOf(pressureBand(pressure, moved, x, y));
    expect(band).toHaveLength(2 * moved.high.length);
    expect(band[50]![1]).toBeCloseTo(200 - moved.high[50]!, 0);
    expect(band.at(-51)![1]).toBeCloseTo(200 - moved.low[50]!, 0);
  });
});

describe('吹く管の、色と目盛りと粒（UI-03・UI-04、設計書 7.8）', () => {
  const CASES: readonly (readonly [string, Json, number])[] = [
    ['標準の開管 100 Pa', blown(100), 300], ['開管 500 Pa', blown(500), 600], ['標準の閉管 100 Pa', blown(100, { left: 'closed' }), 150], ['閉管 500 Pa', blown(500, { left: 'closed' }), 500],
  ];
  /** 吹き始めから、吹き終わりの後まで。続いている所と、吹き終わりの前後は細かく */
  const ticksOf = ({ blowEnd, end, roundTrip }: Run): number[] => [...range(0, 60, Math.floor(end / 60)), ...range(blowEnd! - roundTrip, 60, Math.ceil((2 * roundTrip) / 60)), end].filter((tick) => tick <= end);
  it.each(CASES)('%s: 基準は、続いている波の音圧を切り上げたもの。どの時刻のどの線も、曲線の幅に入り、幅の半分より大きく振れる', (_, json, base) => {
    const source = make(json);
    const { run } = source;
    expect(basePressureOf(run, pipeOf(source))).toBe(base);
    const reach = pressureReach(run, pipeOf(source));
    expect(reach).toBe(base); // 閉じた端でも、重なった後の大きさなので、2 倍にしない
    let top = 0;
    for (const tick of ticksOf(run)) {
      const { forward, backward, total } = pressureOf(stateOf(run, tick), 0)!;
      top = Math.max(top, ...[forward, backward, total].map(reachOf));
    }
    expect(top).toBeLessThanOrEqual(reach);
    expect(top).toBeGreaterThan(reach / 2);
  });
  it.each(CASES)('%s: 粒の動きの頭は、長さの 10%% ほどまで。間隔が元の 3 割より狭くならず、順番も入れ替わらない', (_, json) => {
    const source = make(json);
    const { run } = source;
    const times = grainTimesOf(run, pipeOf(source));
    let widest = 0;
    for (const tick of ticksOf(run)) {
      const shape = shapeOf(stateOf(run, tick), 0);
      widest = Math.max(widest, (reachOf(shape.total) * times) / run.bodies[0]!.length);
      const grains = grainsOf(shape, times, false);
      for (let row = 0; row < ROWS; row++) for (let i = row * COLUMNS; i < (row + 1) * COLUMNS - 1; i++) expect((grains[i + 1]! - grains[i]!) * COLUMNS).toBeGreaterThan(0.3);
    }
    expect(widest).toBeLessThan(0.107);
    expect(widest).toBeGreaterThan(0.03); // 小さすぎて見えないことがない
  });
  it('鳴らない管の基準は、吹く強さ。色も曲線も、ほとんど出ない（UI-20）', () => {
    const source = make(blown(40));
    const { run } = source;
    expect(steadyOf(run)!.sound).toBeNull();
    expect([basePressureOf(run, pipeOf(source)), pressureReach(run, pipeOf(source))]).toEqual([40, 40]);
    for (const tick of ticksOf(run)) {
      const pressure = pressureOf(stateOf(run, tick), 0)!;
      expect(reachOf(pressure.total)).toBeLessThan(4);
    }
  });
});
