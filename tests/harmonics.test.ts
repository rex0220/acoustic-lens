import { describe, expect, it } from 'vitest';
import { type Harmonics, harmonicsOf } from '../src/engine';
import { HARDEST, type Json, pipe, range, runOf, stateOf, string } from './helpers';
import { heardSizes, levelsOf } from './listen';

const harmonicsAt = (tick: number, ...bodies: readonly Json[]): Harmonics => harmonicsOf(stateOf(runOf(...bodies), tick));
const centroidOf = (sizes: readonly number[], fundamental: number): number =>
  sizes.reduce((sum, size, i) => sum + size ** 2 * (i + 1) * fundamental, 0) / sizes.reduce((sum, size) => sum + size ** 2, 0);

describe('倍音の大きさ（PHY-10、AD-11、R3）', () => {
  it('弾いた弦の鳴り始めは、理論の sin(nπx₀)/n と合う。周波数は基音の整数倍', () => {
    for (const at of [10, 23, 50]) {
      const { tick, bodies, centroid } = harmonicsAt(0, string({ pluck: { at, height: 3 } }));
      const theory = range(1, 12).map((n) => Math.abs(Math.sin((n * Math.PI * at) / 100)) / n);
      expect([tick, bodies.length]).toEqual([0, 1]);
      levelsOf(theory).forEach((level, i) => (level > -60 ? expect(Math.abs(bodies[0]!.levels[i]! - level), `${at}% の ${i + 1} 倍音`).toBeLessThan(0.05) : expect(bodies[0]!.levels[i]).toBeLessThan(-90)));
      bodies[0]!.frequencies.forEach((hertz, i) => expect(hertz / 220).toBeCloseTo(i + 1, 3));
      expect(centroid! / centroidOf(theory, 220)).toBeCloseTo(1, 2);
    }
  });

  it('管は、たたいた波の形から決まる理論 |sin(πfT) / (1 − (fT)²)| と合う（T はたたく波の長さ）', () => {
    for (const left of ['open', 'closed']) {
      const run = runOf(pipe({ left, decay: null }));
      const { levels, frequencies } = harmonicsOf(stateOf(run, run.tapEnd)).bodies[0]!;
      const theory = frequencies.map((hertz, i) => {
        const turns = hertz * run.tapEnd * run.tickSeconds;
        return left === 'closed' && i % 2 === 1 ? 0 : Math.abs(Math.sin(Math.PI * turns) / (1 - turns ** 2));
      });
      levelsOf(theory).forEach((level, i) => (level > -60 ? expect(Math.abs(levels[i]! - level), `${left} の ${i + 1} 倍音`).toBeLessThan(0.1) : expect(levels[i]).toBe(-180)));
    }
  });

  it('いちばん大きい倍音が 0 dB。下は −180 dB で止める', () => {
    for (const json of [string({ pluck: { at: 50, height: 3 } }), pipe({ left: 'closed' }), pipe()]) {
      const { levels } = harmonicsAt(400, json).bodies[0]!;
      expect([levels.length, Math.max(...levels)]).toEqual([12, 0]);
      expect(Math.min(...levels)).toBeGreaterThanOrEqual(-180);
    }
  });

  it('管のたたき終わりより前では、たたき終わりの値を出し、その刻みを知らせる', () => {
    const run = runOf(pipe());
    const end = harmonicsOf(stateOf(run, run.tapEnd));
    for (const tick of [0, 1, run.tapEnd - 1]) expect(harmonicsOf(stateOf(run, tick))).toEqual(end);
    expect(end.tick).toBe(run.tapEnd);
    expect(harmonicsOf(stateOf(run, run.tapEnd + 1)).tick).toBe(run.tapEnd + 1);
    expect(harmonicsOf(stateOf(run, run.tapEnd + 1)).bodies).not.toEqual(end.bodies);
  });

  it('「減らない」波では、1 往復（閉管は 2 往復）で、ビットまで元に戻る', () => {
    for (const json of [string(), pipe(), pipe({ left: 'closed' })]) {
      const run = runOf({ ...json, decay: null });
      const [first, later] = [0, 2 * run.roundTrip].map((trips) => harmonicsOf(stateOf(run, run.tapEnd + 7 + trips)));
      expect({ ...later, tick: 0 }).toEqual({ ...first, tick: 0 });
    }
  });

  it('いちばん早く減る開管では、画面に出す値（この先の減りを含まない）と、聴く音から測った値が大きく違う（UI-08、設計書 付録 A.2）', () => {
    const run = runOf(pipe(HARDEST));
    const { bodies, centroid } = harmonicsOf(stateOf(run, run.tapEnd));
    const heard = heardSizes(run);
    const pick = (levels: readonly number[]): number[] => [1, 2, 4, 6, 8, 10, 12].map((n) => Math.round(levels[n - 1]!));
    expect(pick(bodies[0]!.levels)).toEqual([-18, -12, -6, -3, -2, -1, 0]);
    expect(pick(levelsOf(heard))).toEqual([-2, 0, -7, -18, -28, -35, -42]);
    expect([Math.round(centroid!), Math.round(centroidOf(heard, run.bodies[0]!.fundamental))]).toEqual([939, 233]);
  });
});

describe('弦が 2 本のとき（PHY-10・12、R4）', () => {
  const low = string();
  const high = string({ length: 0.325 });

  it('倍音は足し合わせず、それぞれの周波数で 1 本ずつ出す。0 dB は、2 本の中でいちばん大きい倍音', () => {
    const { bodies, centroid } = harmonicsAt(0, low, high);
    expect(bodies.map(({ frequencies }) => Math.round(frequencies[1]!))).toEqual([440, 880]);
    expect(bodies.map(({ levels }) => levels.slice(0, 4).map(Math.round))).toEqual([[-6, -9, -14, -27], [0, -2, -8, -21]]);
    expect(Math.round(centroid!)).toBe(811);
    // 1 本だけのときと、大きさの比は同じ
    const alone = harmonicsAt(0, low).bodies[0]!.levels;
    bodies[0]!.levels.forEach((level, i) => expect(level - bodies[0]!.levels[0]!).toBeCloseTo(alone[i]! - alone[0]!, 9));
  });

  it('張力の違う 2 本の大きさの比は、端にかかる力の理論の比になる', () => {
    // 力の n 倍音は、張力 × sin(nπx₀) / (n × 長さ) に比例する
    const { bodies } = harmonicsAt(0, low, string({ length: 0.5, tension: 140 }));
    expect(bodies[1]!.levels[0]! - bodies[0]!.levels[0]!).toBeCloseTo(20 * Math.log10(140 / 0.5 / (80.65 / 0.65)), 2);
  });

  it('順を入れ替えると、並びだけが入れ替わる', () => {
    const [a, b] = [harmonicsAt(0, low, high), harmonicsAt(0, high, low)];
    expect([...b.bodies].reverse()).toEqual(a.bodies);
    expect(b.centroid).toBeCloseTo(a.centroid!, 9);
  });

  it('先に消えた弦の倍音も、有限の値のまま小さくなる', () => {
    const run = runOf(string({ decay: 1 }), string({ decay: 10, tension: 90 }));
    const { bodies, centroid } = harmonicsOf(stateOf(run, run.end));
    expect(bodies[0]!.levels).toEqual(range(1, 12).map(() => -180));
    expect(Math.max(...bodies[1]!.levels)).toBe(0);
    expect(Number.isFinite(centroid)).toBe(true);
  });
});
