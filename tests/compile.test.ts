import { describe, expect, it } from 'vitest';
import { parseInstrument } from '../src/engine';
import type { Body } from '../src/engine/definition/compile';
import { smoothingWeights } from '../src/engine/loss';
import { bodyOf, CORNERS, HARDEST, instrument, type Json, pipe, string, uncheckedBodyOf } from './helpers';

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
const roundTripOf = (body: Body): number => 2 * body.cells * body.tickSeconds;
/** 周波数 hz の成分が減る速さ（1/s） */
const rateAt = (body: Body, hz: number): number => (body.smoothing * (1 - Math.cos(2 * Math.PI * hz * body.tickSeconds)) - body.logGain) / roundTripOf(body);
const isDeepFrozen = (value: unknown): boolean => typeof value !== 'object' || value === null || (Object.isFrozen(value) && Object.values(value).every(isDeepFrozen));

describe('定義を、鳴らせる形にする（DEF-01〜05）', () => {
  it('検査に通れば共鳴体の数だけ作り、通らなければ知らせをそのまま返す', () => {
    const good = parseInstrument(instrument([string(), string({ tension: 90 })]));
    expect(good.ok && [good.instrument.name, good.instrument.bodies.map(({ type }) => type)]).toEqual(['標準の弦', ['string', 'string']]);
    const bad = parseInstrument(instrument([string({ length: 9 })]));
    expect(!bad.ok && bad.diagnostics.map(({ kind, where }) => [kind, where])).toEqual([['range', 'bodies[0].length']]);
  });

  it('中の値は、どれも書き換えられない', () => {
    for (const json of [string(), pipe()]) {
      const result = parseInstrument(instrument([json]));
      expect(result.ok && isDeepFrozen(result.instrument)).toBe(true);
    }
  });
});

describe('波の速さ、高さ、刻み（PHY-03・PHY-11、AD-02）', () => {
  it('標準の弦は 220 Hz。波の速さは、張力と線密度から決まる', () => {
    const body = bodyOf(string());
    expect(body.waveSpeed).toBeCloseTo(286, 1);
    expect(body.fundamental).toBeCloseTo(220, 2);
    expect([body.type, body.length, body.cells, body.turnSign]).toEqual(['string', 0.65, 216, 1]);
    expect(bodyOf(string({ tension: 40.325 })).waveSpeed / body.waveSpeed).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it('標準の開管は 440 Hz、閉管はその半分', () => {
    const [open, closed] = [bodyOf(pipe()), bodyOf(pipe({ left: 'closed' }))];
    expect(open.fundamental).toBeCloseTo(343.2338 / 0.78, 3);
    expect(closed.fundamental).toBe(open.fundamental / 2);
    expect([open.turnSign, closed.turnSign, open.cells, closed.cells]).toEqual([1, -1, 112, 112]);
  });

  it('開口端補正は、開いた端 1 つにつき、半径の 0.6127 倍', () => {
    const extra = (changes: Json): number => bodyOf(pipe({ endCorrection: true, ...changes })).length - 0.39;
    expect(extra({})).toBeCloseTo(2 * 0.006127, 12);
    expect(extra({ radius: 20 })).toBeCloseTo(4 * 0.006127, 12);
    expect(extra({ left: 'closed' })).toBeCloseTo(0.006127, 12);
  });

  it('範囲の端のどこでも、1 刻みで、波がちょうど 1 マス進む。N は 96〜512 の、8 の倍数', () => {
    const cells = CORNERS.map((json) => {
      const body = bodyOf(json);
      expect(Math.abs((body.waveSpeed * body.tickSeconds * body.cells) / body.length - 1)).toBeLessThan(1e-15);
      expect(Math.abs(body.fundamental * roundTripOf(body) - (body.turnSign === 1 ? 1 : 0.5))).toBeLessThan(1e-15);
      expect(body.cells % 8).toBe(0);
      return body.cells;
    });
    expect(CORNERS).toHaveLength(120);
    expect([Math.min(...cells), Math.max(...cells)]).toEqual([96, 512]);
  });
});

describe('損失の係数（PHY-06、AD-07）', () => {
  it('範囲の端のどこでも、基音は指定した秒数で 60 dB 小さくなり、12 倍音までの減る速さが式と 1.2% 以内で合う', () => {
    let worst = 0;
    for (const json of CORNERS.filter(({ decay }) => decay !== null)) {
      const body = bodyOf(json);
      expect(Math.abs(Math.exp(-rateAt(body, body.fundamental) * (json.decay as number)) / 1e-3 - 1)).toBeLessThan(1e-9);
      const base = Math.log(1000) / (json.decay as number);
      for (let n = 1; n <= 12; n++) {
        const wanted = base * (1 + (json.damping as number) * ((n * body.fundamental) ** 2 - body.fundamental ** 2) * roundTripOf(body) ** 2);
        worst = Math.max(worst, Math.abs(rateAt(body, n * body.fundamental) / wanted - 1));
      }
    }
    expect(worst).toBeLessThan(0.0125); // 測った値は 1.203%。管 0.2 m・40 ℃ の 12 倍音
    expect(worst).toBeGreaterThan(0.005); // 近似のずれ（設計書 3.3）が、測れている
  });

  it('「減らない」では、係数がちょうど 0', () => {
    for (const body of [bodyOf(string({ decay: null })), bodyOf(pipe({ decay: null, left: 'closed' }))]) expect([body.smoothing, body.logGain]).toEqual([0, 0]);
  });

  it('範囲の端での余裕は、設計書 付録 A.4 のとおり', () => {
    const bodies = CORNERS.map(bodyOf);
    expect(Math.max(...bodies.map(({ smoothing, cells }) => (smoothingWeights(smoothing).length - 1) / (2 * cells)))).toBeCloseTo(0.28, 2);
    expect(Math.max(...bodies.map(({ tap, cells }) => tap.length / cells))).toBeCloseTo(0.89, 2);
    expect(Math.max(...bodies.map(({ smoothing }) => smoothing))).toBeCloseTo(bodyOf(pipe(HARDEST)).smoothing, 9);
  });

  it('輪の計算が成り立たない係数は、例外にする', () => {
    expect(() => uncheckedBodyOf(string({ damping: 0.99 }))).not.toThrow();
    expect(() => uncheckedBodyOf(string({ damping: 1.01 }))).toThrow('大きくなる');
    expect(() => uncheckedBodyOf(string({ decay: Number.NaN }))).toThrow('大きくなる');
    expect(() => uncheckedBodyOf(pipe({ decay: 0.01, length: 1.5 }))).toThrow('輪の長さ');
    expect(() => uncheckedBodyOf(pipe({ tap: { duration: 1.2, pressure: 100 } }))).toThrow('端から端まで');
  });
});

describe('鳴り始め（PHY-04・PHY-05）', () => {
  /** マスの境目ごとの、弦の変位（m） */
  const shape = (body: Body): number[] => {
    const heights = [0];
    for (let i = 0; i < body.cells; i++) heights.push(heights[i]! + (body.start[i]! + body.start[2 * body.cells - 1 - i]!) * (body.length / body.cells));
    return heights;
  };

  it('弦は、弾く位置を頂点とする三角形。両端は 0 で、行きと帰りに半分ずつ分かれる', () => {
    for (const at of [5, 23, 50]) {
      const body = bodyOf(string({ pluck: { at, height: 3 } }));
      const heights = shape(body);
      expect(heights).toHaveLength(body.cells + 1);
      heights.forEach((height, i) => {
        const x = i / body.cells;
        expect(Math.abs(height - 0.003 * Math.min(x / (at / 100), (1 - x) / (1 - at / 100))), `${at}% の ${i}`).toBeLessThan(1e-15);
      });
      expect(body.start).toEqual([...body.start].reverse());
      expect(body.tap).toEqual([]);
    }
  });

  it('管は、波の無い所から、左の端に短い波を入れる。開管と閉管で同じ波', () => {
    const [open, closed] = [bodyOf(pipe()), bodyOf(pipe({ left: 'closed' }))];
    expect(open.start).toEqual(Array.from({ length: 2 * open.cells }, () => 0));
    expect(closed.tap).toEqual(open.tap);
    expect(open.tap).toHaveLength(Math.round(0.0005 / open.tickSeconds));
    // ½(1 − cos) の形: 前後が対称で、頭は 100 Pa、合計は「頭の高さ × 長さの半分」
    const pressures = open.tap.map((value) => value * 1.4 * 101_325);
    pressures.forEach((value, i) => expect(Math.abs(value - pressures[pressures.length - 1 - i]!)).toBeLessThan(1e-12));
    expect(Math.max(...pressures)).toBeCloseTo(100, 9); // P は 49 で奇数なので、真ん中が頭に当たる
    expect(sum(pressures)).toBeCloseTo((100 * open.tap.length) / 2, 9);
  });
});
