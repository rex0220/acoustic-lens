import { describe, expect, it } from 'vitest';
import { smoothingWeights } from '../src/engine/loss';

const VALUES = [0, 1e-20, 2.1e-12, 1e-6, 0.0004, 0.08, 0.999, 1, 1.001, 4.5, 37, 1317, 40_000];
const at = (weights: Float64Array, k: number): number => weights[Math.abs(k)] ?? 0;
/** 1 マスあたりの位相が w の成分が、何倍になるか */
const response = (weights: Float64Array, w: number): number => weights.reduce((sum, weight, k) => sum + (k === 0 ? 1 : 2) * weight * Math.cos(k * w), 0);

describe('損失の重み（PHY-06、AD-06）', () => {
  it.each(VALUES)('v = %d: 合計が 1、どれも正で、外ほど小さく、有限', (v) => {
    const weights = smoothingWeights(v);
    expect(Math.abs(response(weights, 0) - 1)).toBeLessThan(1e-14);
    expect(weights.every((weight, k) => weight > 0 && Number.isFinite(weight) && (k === 0 || weight < weights[k - 1]!))).toBe(true);
  });

  it('v = 0 は、ならさない', () => {
    expect([...smoothingWeights(0)]).toEqual([1]);
  });

  it('有限でない v では、NaN を返す（ENG-07）', () => {
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) expect([...smoothingWeights(v)]).toEqual([Number.NaN]);
  });

  it('とても小さい v でも、桁あふれしない。隣の重みは約 v/2 で、切る裾より小さければ無くなる', () => {
    expect([...smoothingWeights(1e-20)]).toEqual([1]);
    expect(smoothingWeights(2.1e-12)).toHaveLength(2);
    expect(smoothingWeights(2.1e-12)[1]! / 1.05e-12).toBeCloseTo(1, 9);
  });

  it.each(VALUES)('v = %d: 周波数ごとの残り方が exp(−v(1 − cos w)) と合う', (v) => {
    const weights = smoothingWeights(v);
    for (let i = 0; i <= 64; i++) {
      const w = (Math.PI * i) / 64;
      expect(Math.abs(response(weights, w) - Math.exp(-v * (1 - Math.cos(w)))), `w = ${w}`).toBeLessThan(1e-10);
    }
  });

  it('変形ベッセル関数の知られた値と合う', () => {
    // e^−1·I₀(1)、e^−1·I₁(1)。級数 Σ (v/2)^(2i+k) / (i!(i+k)!) からも確かめる
    const series = (v: number, k: number): number => {
      let term = Array.from({ length: k }, (_, i) => v / 2 / (i + 1)).reduce((product, factor) => product * factor, 1);
      let sum = 0;
      for (let i = 1; i < 60; i++) {
        sum += term;
        term *= (v / 2) ** 2 / (i * (i + k));
      }
      return Math.exp(-v) * sum;
    };
    expect(smoothingWeights(1)[0]).toBeCloseTo(0.4657596, 7);
    expect(smoothingWeights(1)[1]).toBeCloseTo(0.2079104, 7);
    for (const v of [0.08, 1, 4.5]) for (let k = 0; k < 8; k++) expect(Math.abs(at(smoothingWeights(v), k) - series(v, k))).toBeLessThan(1e-11);
  });

  it('v₁ と v₂ で 2 回ならしたものと、v₁ + v₂ で 1 回ならしたものが合う（AD-03）', () => {
    for (const [first, second] of [[0.3, 0.9], [4.5, 11], [100, 1217]] as const) {
      const [a, b, both] = [smoothingWeights(first), smoothingWeights(second), smoothingWeights(first + second)];
      for (let k = 0; k < both.length + 5; k++) {
        let twice = 0;
        for (let i = 1 - a.length; i < a.length; i++) twice += at(a, i) * at(b, k - i);
        expect(Math.abs(twice - at(both, k)), `${first} + ${second}, k = ${k}`).toBeLessThan(1e-11);
      }
    }
  });
});
