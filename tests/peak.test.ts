// 聴く音の頭（peakOf。AUD-03、設計書 5.3）。
import { describe, expect, it } from 'vitest';
import { peakOf, renderSound, type Run } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { CORNERS, peakOf as topOf, runOf, string } from './helpers';

/** 鳴り始めから、多くても seconds 秒の、標本の頭 */
const heardTop = (run: Run, seconds: number): number => topOf(renderSound(run, 0, Math.floor(48_000 * Math.min(seconds, run.end * run.tickSeconds)) + 1));

describe('聴く音の頭（AUD-03）', () => {
  it('実験の音の、鳴り終わりまでの頭と合う。1 本なら 6% の中、2 本では、それぞれの頭の和', () => {
    for (const [name, { bodies }] of Object.entries(SAMPLES)) {
      const run = runOf(...(bodies as never[]));
      const share = heardTop(run, 10) / peakOf(run);
      expect(share, name).toBeLessThanOrEqual(1.07);
      expect(share, name).toBeGreaterThan(bodies.length === 1 ? 0.999 : 0.9);
    }
  });

  it.each(CORNERS.map((json) => [JSON.stringify(json), json] as const))('範囲の端でも、頭が、求めた値を大きく超えない: %s', (_, json) => {
    const run = runOf(json);
    const share = heardTop(run, 0.3) / peakOf(run);
    expect(share).toBeGreaterThan(0.999);
    expect(share).toBeLessThanOrEqual(1.07);
  });

  it('2 本の弦では、1 本ずつの頭の和になる', () => {
    const [a, b] = [string({ tension: 80 }), string({ tension: 20 })];
    expect(peakOf(runOf(a, b))).toBe(peakOf(runOf(a)) + peakOf(runOf(b)));
  });
});
