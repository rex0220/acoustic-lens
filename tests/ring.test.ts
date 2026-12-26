import { describe, expect, it } from 'vitest';
import type { Body } from '../src/engine/definition/compile';
import { smoothingWeights } from '../src/engine/loss';
import { createRing } from '../src/engine/ring';
import { bodyOf, HARDEST, type Json, pipe, string, uncheckedBodyOf } from './helpers';
import { naiveRing } from './naive';

const sizeOf = (body: Body): number => 2 * body.cells;
/** 違う所の番号。`Object.is` で比べるので、0 の符号も見る */
const differences = (a: Float64Array, b: Float64Array): number[] => [...a.keys()].filter((i) => !Object.is(a[i], b[i]));
const range = (from: number, count: number, step = 1): number[] => Array.from({ length: count }, (_, i) => from + i * step);
const peakOf = (values: Float64Array): number => Math.max(...values.map(Math.abs));
/** 範囲の外の、とても広い重みで許す差。重みが広いほど、切った裾の合計も増える */
const WIDE = 1e-10;
/**
 * 素朴な計算と合うことを確かめる。差の出どころは、重みの裾を、合計の 1 兆分の 1 で切った分（設計書 3.3）。
 * 裾を切る値を 1,000 分の 1 にすると、差も約 1,000 分の 1 になる（設計書 付録 C.2）。
 */
function expectNaive(body: Body, ticks: readonly number[], limit = 1e-11): void {
  const ring = createRing(body);
  const first = peakOf(ring.valuesAt(body.tap.length));
  for (const tick of ticks) {
    const expected = naiveRing(body, tick);
    const error = peakOf(ring.valuesAt(tick).map((value, i) => value - expected[i]!));
    expect(error / first, `刻み ${tick}、初めの頭に対して`).toBeLessThan(limit);
    expect(error / peakOf(expected), `刻み ${tick}、その時刻の振れに対して`).toBeLessThan(1e-8);
  }
}

describe('時刻 t の輪（AD-03・AD-05、ENG-04）', () => {
  it.each<[string, Json]>([
    ['標準の弦', string()],
    ['短くて早く減る弦', string({ length: 0.2, tension: 150, decay: 1, pluck: { at: 5, height: 3 } })],
    ['標準の開管', pipe()],
    ['標準の閉管', pipe({ left: 'closed' })],
    ['減らない閉管', pipe({ left: 'closed', decay: null })],
  ])('%s: 1 往復の全部の刻みと、つなぎ目の前後で、素朴な計算と合う', (_, json) => {
    const body = bodyOf(json);
    expectNaive(body, [...range(1, body.tap.length + sizeOf(body) + 2), ...range(body.tap.length + 7 * sizeOf(body) - 2, 5)]);
  });

  it.each<[string, Json]>([['開管', pipe(HARDEST)], ['閉管', pipe({ ...HARDEST, left: 'closed' })]])('いちばん早く減る%sでも、素朴な計算と合う', (_, json) => {
    const body = bodyOf(json);
    expectNaive(body, [...range(1, 12, 37), ...range(body.tap.length - 1, 3), ...range(body.tap.length + sizeOf(body) - 1, 3), ...range(500, 12, 1601)]);
  });

  it.each(['open', 'closed'])('重みが輪を何周もする、遅い時刻でも合う（left: %s）', (left) => {
    const body = uncheckedBodyOf(pipe({ left, damping: 1 }));
    expect(smoothingWeights(400 * body.smoothing).length / sizeOf(body)).toBeGreaterThan(4); // 4 周より広い
    expectNaive(body, [40, 150, 400].flatMap((trips) => [0, 1, sizeOf(body) - 1].map((shift) => body.tap.length + trips * sizeOf(body) + shift)), WIDE);
  });

  it.each(['open', 'closed'])('ならし方が輪の長さぎりぎりまで広くても合う。範囲の外で、compile が通す上限の近く（left: %s）', (left) => {
    const body = uncheckedBodyOf(pipe({ left, length: 0.2, decay: 0.0022 }));
    expect((smoothingWeights(body.smoothing).length - 1) / sizeOf(body)).toBeGreaterThan(0.9); // 1 を超えると、compile が断る
    expectNaive(body, range(1, body.tap.length + sizeOf(body) + 2), WIDE);
  });

  it('時刻 0 は、弦では引っぱった形、管では全部 0', () => {
    const plucked = bodyOf(string());
    expect([...createRing(plucked).valuesAt(0)]).toEqual(plucked.start);
    expect(differences(createRing(bodyOf(pipe())).valuesAt(0), new Float64Array(224))).toEqual([]);
  });
});

describe('「減らない」輪は、ビットまで元に戻る（PHY-03・PHY-07）', () => {
  it.each<[string, Json, number]>([['弦', string(), 1], ['開管', pipe(), 1], ['閉管', pipe({ left: 'closed' }), 2]])('%s は %d 往復', (_, json, turns) => {
    const body = bodyOf({ ...json, decay: null });
    const ring = createRing(body);
    const from = body.tap.length;
    for (const tick of range(from, sizeOf(body))) {
      const values = ring.valuesAt(tick);
      expect(differences(ring.valuesAt(tick + turns * sizeOf(body)), values), String(tick)).toEqual([]);
      expect(differences(ring.valuesAt(tick + 1000 * turns * sizeOf(body)), values), String(tick)).toEqual([]);
    }
  });

  it('閉管は、1 往復では正負が逆になり、元に戻らない', () => {
    const body = bodyOf(pipe({ left: 'closed', decay: null }));
    const ring = createRing(body);
    const values = ring.valuesAt(body.tap.length);
    expect(differences(ring.valuesAt(body.tap.length + sizeOf(body)), values.map((value) => -value + 0))).toEqual([]);
    expect(values.some((value) => value > 0)).toBe(true);
  });

  it('1 刻みで 1 マスずつ進む。右の端も左の端も、つなぎ目を越えるだけ。たたく波は、左の端で加わる（PHY-02・PHY-05）', () => {
    for (const json of [string(), pipe(), pipe({ left: 'closed' })]) {
      const body = bodyOf({ ...json, decay: null });
      const ring = createRing(body);
      for (const tick of range(0, body.tap.length + 2 * sizeOf(body))) {
        const before = ring.valuesAt(tick);
        const expected = before.map((_, place) => (place === 0 ? body.turnSign * before[sizeOf(body) - 1]! + (body.tap[tick] ?? 0) : before[place - 1]!) + 0);
        expect(differences(ring.valuesAt(tick + 1), expected), String(tick)).toEqual([]);
      }
    }
  });
});

describe('値は時刻だけで決まる（ENG-02・ENG-08、STP-03、AD-16）', () => {
  it.each<[string, Json]>([['弦', string()], ['開管', pipe()], ['閉管', pipe({ left: 'closed' })]])('%s: どの順で時刻を移っても、控えが追い出された後でも、ビットまで同じ', (_, json) => {
    const body = bodyOf(json);
    const size = sizeOf(body);
    const shared = createRing(body);
    const ticks = [0, 5, 3 * size + 11, body.tap.length, 9 * size, 1, 3 * size + 12, 20 * size + 3, 5, 30 * size, 40 * size, 50 * size, 60 * size, 3 * size + 11, 0, size - 1, body.tap.length + size];
    for (const tick of ticks) {
      const alone = createRing(body).valuesAt(tick);
      expect(differences(shared.valuesAt(tick), alone), String(tick)).toEqual([]);
      for (const place of [0, 1, body.cells - 1, body.cells, size - 1]) expect(Object.is(shared.valueAt(tick, place), alone[place]), `${tick} の ${place}`).toBe(true);
    }
  });

  it('返した配列を書き換えても、次に返す値は変わらない', () => {
    for (const json of [string(), pipe()]) {
      const ring = createRing(bodyOf(json));
      for (const tick of [0, 30, 700]) {
        const values = ring.valuesAt(tick);
        const kept = values.slice();
        values.fill(9);
        expect(differences(ring.valuesAt(tick), kept)).toEqual([]);
      }
    }
  });
});
