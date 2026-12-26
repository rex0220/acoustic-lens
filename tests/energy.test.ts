import { describe, expect, it } from 'vitest';
import { energyOf, pressureOf, type Run, shapeOf } from '../src/engine';
import { partOf } from '../src/engine/parts';
import { snapshotOf } from '../src/engine/run';
import { HARDEST, type Json, pipe, range, runOf, stateOf, string, sumOf } from './helpers';

const totalAt = (run: Run, tick: number): number => energyOf(stateOf(run, tick), 0).total;
/** 23% を弾いた弦の、n 倍音のエネルギーの割合（理論） */
const shareOf = (n: number): number => (2 * Math.sin(n * Math.PI * 0.23) ** 2) / (n ** 2 * Math.PI ** 2 * 0.23 * 0.77);
const CASES: [string, Json][] = [['弦', string()], ['開管', pipe()], ['閉管', pipe({ left: 'closed' })], ['いちばん早く減る開管', pipe(HARDEST)], ['いちばん早く減る閉管', pipe({ ...HARDEST, left: 'closed' })]];

describe('残っているエネルギー（PHY-07、AD-09）', () => {
  it('弾いた弦の初めの値は、引っぱった形の伸びに張力を掛けたものと合う', () => {
    // ½·T·h²·(1/a + 1/b)。a と b は、弾く位置から両端まで。50% では、頂点がマスの境目に当たるので、ちょうど合う
    const theory = (at: number): number => (80.65 / 2) * 0.003 ** 2 * (1 / (at * 0.65) + 1 / ((1 - at) * 0.65));
    const at = (percent: number): number => totalAt(runOf(string({ pluck: { at: percent, height: 3 } })), 0) / theory(percent / 100);
    expect(at(50)).toBeCloseTo(1, 12);
    expect(at(23)).toBeCloseTo(1, 1);
    expect(totalAt(runOf(string()), 0) * 1000).toBeCloseTo(3.135, 3);
  });

  it('管では、たたいた波が運び込んだ分になる', () => {
    // 断面積 × ∫ p²/(ρc) dt。p は ½(1 − cos) の形なので、2 乗の平均は頭の 2 乗の 3/8
    const run = runOf(pipe({ decay: null }));
    const { waveSpeed } = run.bodies[0]!;
    const density = 141_855 / waveSpeed ** 2;
    const theory = ((Math.PI * 0.01 ** 2 * 100 ** 2) / (density * waveSpeed)) * (3 / 8) * run.tapEnd * run.tickSeconds;
    expect(totalAt(run, run.tapEnd) / theory).toBeCloseTo(1, 12);
    expect(theory * 1e6).toBeCloseTo(1.42, 2);
  });

  it('画面に出す行きと帰りの波から求めたものと、同じになる', () => {
    const strings = runOf(string());
    const pipes = runOf(pipe());
    for (const tick of [0, 100, 5000]) {
      const { forward, backward } = shapeOf(stateOf(strings, tick), 0);
      const step = 0.65 / 216;
      const slopes = [forward, backward].map((wave) => sumOf(wave.slice(1).map((value, i) => ((value - wave[i]!) / step) ** 2)));
      expect((80.65 * step * sumOf(slopes)) / totalAt(strings, tick)).toBeCloseTo(1, 9);
      if (tick === 0) continue;
      const pressure = pressureOf(stateOf(pipes, tick), 0)!;
      const squares = sumOf(pressure.forward.map((value) => value ** 2)) + sumOf(pressure.backward.map((value) => value ** 2));
      expect((((Math.PI * 0.01 ** 2) / 141_855) * (0.39 / 112) * squares) / totalAt(pipes, tick)).toBeCloseTo(1, 12);
    }
  });

  it.each(CASES)('%s: たたき終わりより後は、1 刻みごとに見ても増えない', (_, json) => {
    const run = runOf(json);
    const first = totalAt(run, run.tapEnd);
    let before = first;
    for (const tick of [...range(run.tapEnd + 1, 700), ...range(run.tapEnd + 701, 300, Math.floor((run.end - run.tapEnd - 701) / 300))]) {
      const now = totalAt(run, tick);
      expect((now - before) / first, String(tick)).toBeLessThan(1e-13); // 丸め誤差
      before = now;
    }
    expect(before / first).toBeLessThan(1e-4);
  });

  it('「減らない」では、10 秒後まで、100 万分の 1 も変わらない', () => {
    for (const json of [string({ decay: null }), pipe({ decay: null }), pipe({ left: 'closed', decay: null })]) {
      const run = runOf(json);
      expect(run.end * run.tickSeconds).toBeCloseTo(10, 4);
      for (const share of [0.1, 0.5, 1]) {
        expect(Math.abs(totalAt(run, Math.round(run.tapEnd + share * (run.end - run.tapEnd))) / totalAt(run, run.tapEnd) - 1)).toBeLessThan(1e-12);
      }
    }
  });

  it('標準の弦は、倍音ごとに、式の速さで減ったものの合計になる', () => {
    const run = runOf(string());
    const start = (80.65 / 2) * 0.003 ** 2 * (1 / (0.23 * 0.65) + 1 / (0.77 * 0.65));
    for (const trips of [10, 100]) {
      const seconds = trips * run.roundTrip * run.tickSeconds;
      // 60 dB 小さくなるまで 4 秒。n 倍音は 1 + 0.06(n² − 1) 倍の速さで減る（設計書 3.3）
      const theory = sumOf(range(1, 60).map((n) => start * shareOf(n) * Math.exp((-2 * Math.log(1000) * (1 + 0.06 * (n ** 2 - 1)) * seconds) / 4)));
      expect(totalAt(run, trips * run.roundTrip) / theory, `${trips} 往復`).toBeCloseTo(1, 3);
    }
  });
});

describe('倍音ごとの割合（PHY-10）', () => {
  it.each(CASES)('%s: 全部の成分を J で足すと、残っているエネルギーになる', (_, json) => {
    const run = runOf(json);
    for (const tick of [run.tapEnd, run.tapEnd + 77, run.tapEnd + 20 * run.roundTrip]) {
      const state = stateOf(run, tick);
      const { body, ring } = snapshotOf(state, 0);
      const { total, shares } = energyOf(state, 0);
      const step = body.length / body.cells;
      const joules = (n: number, weight: number): number => {
        const { cosine, sine } = partOf(body, ring, n);
        return weight * body.stiffness * step * ring.length * (cosine ** 2 + sine ** 2);
      };
      // 弦と開管は 0〜N（いちばん細かい N は、大きさの数え方が 4 分の 1）、閉管は奇数だけで 2N−1 まで
      const all = body.turnSign === 1 ? [joules(0, 1), ...range(1, body.cells - 1).map((n) => joules(n, 0.5)), joules(body.cells, 0.25)] : range(1, body.cells, 2).map((n) => joules(n, 0.5));
      expect(sumOf(all) / total).toBeCloseTo(1, 11);
      expect(sumOf(shares!.harmonics) + shares!.through + shares!.rest).toBeCloseTo(1, 12);
      // 「残り」は引き算で出しているので、9 倍音から上を別に足して確かめる
      const above = body.turnSign === 1 ? [...range(9, body.cells - 9).map((n) => joules(n, 0.5)), joules(body.cells, 0.25)] : range(9, body.cells - 4, 2).map((n) => joules(n, 0.5));
      expect(Math.abs(shares!.rest - sumOf(above) / total)).toBeLessThan(1e-11);
    }
  });

  it('弾いた弦の割合は、理論の 2·sin²(nπx₀) / (n²π²x₀(1 − x₀)) と 0.3 ポイント以内で合う', () => {
    const { shares } = energyOf(stateOf(runOf(string({ decay: null })), 0), 0);
    shares!.harmonics.forEach((share, i) => expect(Math.abs(share - shareOf(i + 1)), `${i + 1} 倍音`).toBeLessThan(0.003));
    expect(shares!.through).toBe(0);
  });

  it('中央で弾いた弦と閉管では、偶数倍音の割合が消え、奇数倍音は残る', () => {
    for (const json of [string({ pluck: { at: 50, height: 3 } }), pipe({ left: 'closed' })]) {
      const run = runOf(json);
      const { harmonics } = energyOf(stateOf(run, run.tapEnd), 0).shares!;
      harmonics.forEach((share, i) => (i % 2 === 0 ? expect(share, `${i + 1} 倍音`).toBeGreaterThan(0.005) : expect(share, `${i + 1} 倍音`).toBeLessThan(1e-20)));
    }
  });

  it('開管では、通り抜ける流れの分が別に出る。まだ波の無い時刻 0 では、割合は無い', () => {
    const run = runOf(pipe());
    expect(energyOf(stateOf(run, run.tapEnd), 0).shares!.through).toBeCloseTo(0.15, 2);
    expect(energyOf(stateOf(run, run.tapEnd + 20 * run.roundTrip), 0).shares!.through).toBeCloseTo(0.25, 2);
    expect(energyOf(stateOf(run, 0), 0)).toEqual({ total: 0, shares: null });
    expect(energyOf(stateOf(run, 1), 0).shares).not.toBeNull();
    expect(energyOf(stateOf(runOf(pipe({ left: 'closed' })), 300), 0).shares!.through).toBe(0);
  });
});
