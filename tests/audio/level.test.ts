// 音の倍率と音量（AUD-01〜03、P9、設計書 5.4）。
import { describe, expect, it } from 'vitest';
import { gainOf, type Loudness, VOLUME, volumeOf } from '../../src/audio/level';
import { peakOf, renderSound } from '../../src/engine';
import { SAMPLES } from '../../src/samples';
import { CORNERS, type Json, peakOf as topOf, runOf, string } from '../helpers';

const loudnessOf = (...bodies: Json[]): Loudness => ({ type: bodies[0]!['type'] as 'string' | 'pipe', peak: peakOf(runOf(...bodies)) });
const bodiesOf = ({ bodies }: { bodies: unknown }): Json[] => bodies as Json[];
/** 初めの 0.3 秒の頭 */
const heardTop = (...bodies: Json[]): number => topOf(renderSound(runOf(...bodies), 0, 14_400));

describe('倍率（AUD-03）', () => {
  it('範囲の端どうしの、どの組み合わせでも、出口の頭が 0.54 を超えない', () => {
    const corners = CORNERS.map((json) => ({ loudness: loudnessOf(json), top: heardTop(json) }));
    const heard = corners.flatMap((own) => corners.map((other) => own.top * gainOf(own.loudness, other.loudness)));
    expect(heard).toHaveLength(120 ** 2);
    expect(Math.max(...heard)).toBeLessThanOrEqual(0.54);
    expect(Math.min(...corners.map(({ loudness, top }) => top * gainOf(loudness)))).toBeGreaterThan(0.499); // 1 つだけなら、いつも 0.5
  });

  it('弦 2 本を足しても、超えない', () => {
    for (const bodies of [bodiesOf(SAMPLES['beats-1']), [string({ length: 0.2, tension: 150 }), string({ length: 0.2, tension: 20 })]]) {
      expect(heardTop(...bodies) * gainOf(loudnessOf(...bodies))).toBeLessThanOrEqual(0.54);
    }
  });

  it('「前」と「後」が同じ種類なら、2 つに同じ倍率を使い、大きさの違いが残る', () => {
    const [before, after] = [loudnessOf(...bodiesOf(SAMPLES['pluck-end-1'])), loudnessOf(...bodiesOf(SAMPLES['pluck-middle-1']))];
    expect(gainOf(before, after)).toBe(gainOf(after, before));
    expect(20 * Math.log10(after.peak / before.peak)).toBeCloseTo(-14, 0); // 付録 D.1
  });

  it('弦と管は、単位が違うので、別々に決める', () => {
    const [stringLoudness, pipeLoudness] = [loudnessOf(...bodiesOf(SAMPLES['string-1'])), loudnessOf(...bodiesOf(SAMPLES['open-pipe-1']))];
    expect(gainOf(stringLoudness, pipeLoudness)).toBe(gainOf(stringLoudness));
    expect(gainOf(pipeLoudness, stringLoudness)).toBe(gainOf(pipeLoudness));
  });

  it('音が無いときは、無限大にしない', () => {
    expect(gainOf({ type: 'pipe', peak: 0 })).toBe(0);
  });
});

it('音量は −40〜0 dB。初めは −12 dB。消音は 0（AUD-01）', () => {
  expect(VOLUME).toEqual({ min: -40, max: 0, initial: -12 });
  expect([volumeOf(0, false), volumeOf(-20, false), volumeOf(0, true)]).toEqual([1, 0.1, 0]);
  expect(0.5 * volumeOf(VOLUME.initial, false)).toBeCloseTo(1 / 8, 2);
});
