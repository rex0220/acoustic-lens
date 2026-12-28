import { describe, expect, it } from 'vitest';
import { gapOf, noteOf } from '../src/explain';
import { letterOf } from '../src/text/format';
import { runOf, string } from './helpers';

// 音名と、2 本の弦の高さの違い（UI-09、P17。設計書 5.10）

describe('音名とセントのずれ（A4 = 440 Hz の平均律）', () => {
  const written = (frequency: number): string => letterOf(noteOf(frequency));
  it('知られている高さの名前', () => {
    expect([440, 220, 261.6256, 27.5, 4186.009, 466.1638, 246.9417, 130.8128].map(written)).toEqual(['A4', 'A3', 'C4', 'A0', 'C8', 'A♯4', 'B3', 'C3']);
  });
  it('ずれは −50〜50 セント。境目の両側で、名前が替わる', () => {
    const at = (cents: number): number => 440 * 2 ** (cents / 1200);
    for (const cents of [-49.9, -30, 0, 12.5, 49.9]) expect(noteOf(at(cents)).cents).toBeCloseTo(cents, 9);
    expect([49.9, 50.1, -49.9, -50.1].map((cents) => [written(at(cents)), Math.round(noteOf(at(cents)).cents)])).toEqual([['A4', 50], ['A♯4', -50], ['A4', -50], ['G♯4', 50]]);
    // B と C の間で、オクターブの番号が替わる
    expect([written(at(249)), written(at(251))]).toEqual(['B4', 'C5']);
  });
});

describe('2 本の弦の高さの違い（P17・P20）', () => {
  it('同じ高さは、まったく同じときだけ。0.05 Hz より小さければほぼ同じ、100 セントまでならうなり、離れていれば周波数の差。どちらが高くても同じ', () => {
    const kinds = (other: number): readonly string[] => [gapOf(440, other).kind, gapOf(other, 440).kind];
    expect([440, 440 + 1e-12, 440.049, 440.051, 443, 440 * 2 ** (99.9 / 1200), 440 * 2 ** (100.1 / 1200), 219.1].map(kinds)).toEqual([['same', 'same'], ['near', 'near'], ['near', 'near'], ['beat', 'beat'], ['beat', 'beat'], ['beat', 'beat'], ['apart', 'apart'], ['apart', 'apart']]);
    expect([gapOf(440, 443).hertz, gapOf(443, 440).hertz]).toEqual([3, 3]);
  });
  it('張力の比を 2^(1/6) にした、ちょうど 100 セントは、うなりに入れる（1R-09）', () => {
    for (const tension of [20, 60, 80.65, 97.3, 130]) {
      const pair = runOf(string({ tension }), string({ tension: tension * 2 ** (1 / 6) })).bodies.map(({ fundamental }) => fundamental) as [number, number];
      expect([gapOf(...pair).kind, gapOf(pair[1], pair[0]).kind]).toEqual(['beat', 'beat']);
    }
  });
});
