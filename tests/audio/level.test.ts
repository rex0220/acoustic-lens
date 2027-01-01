// 音の倍率と音量（AUD-01〜03、P9・P53、設計書 5.4・7.7）。
import { describe, expect, it } from 'vitest';
import { gainOf, type Loudness, VOLUME, volumeOf } from '../../src/audio/level';
import { peakOf, renderSound, steadyOf } from '../../src/engine';
import { SAMPLES } from '../../src/samples';
import { blown, CORNERS, type Json, peakOf as topOf, pipe, runOf, string } from '../helpers';

const loudnessOf = (...bodies: Json[]): Loudness => {
  const run = runOf(...bodies);
  return { type: bodies[0]!['type'] as 'string' | 'pipe', isBlown: run.blowEnd !== null, peak: peakOf(run) };
};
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
    expect(gainOf({ type: 'pipe', isBlown: false, peak: 0 })).toBe(0);
  });
});

describe('吹く管の倍率（AUD-03、P53）', () => {
  const decibels = (ratio: number): number => 20 * Math.log10(ratio);
  /** いちばん小さい音でも、ほかの音と同じ大きさで聴こえるはずの、頭の下限（Pa） */
  const FAINTEST = 0.01;
  const ordinary = loudnessOf(blown());
  it('ふつうに鳴る管は、たたく管と同じ決まり。1 つだけなら 0.5、「前」と「後」なら、2 つに同じ倍率', () => {
    const strong = loudnessOf(blown(500));
    const tapped = loudnessOf(pipe());
    expect([ordinary, strong].map((each) => each.peak * gainOf(each))).toEqual([0.5, 0.5]);
    for (const [one, other] of [[ordinary, strong], [ordinary, tapped]] as const) {
      expect(gainOf(one, other)).toBe(gainOf(other, one));
      expect(Math.max(one.peak, other.peak) * gainOf(one, other)).toBeCloseTo(0.5, 12);
    }
    expect(ordinary.peak).toBeGreaterThan(FAINTEST);
  });
  it('頭が 0.01 Pa に届かないものは、0.01 Pa とみなす。たたく管には、使わない', () => {
    for (const peak of [0, 1e-9, 0.0099]) {
      expect(gainOf({ type: 'pipe', isBlown: true, peak })).toBe(0.5 / FAINTEST);
      expect(gainOf({ type: 'pipe', isBlown: false, peak })).toBe(peak === 0 ? 0 : 0.5 / peak);
    }
    // 2 つとも小さいときも、片方だけのときも
    const faint = (peak: number): Loudness => ({ type: 'pipe', isBlown: true, peak });
    expect(gainOf(faint(0.001), faint(0.002))).toBe(0.5 / FAINTEST);
    expect(gainOf(faint(0.001), ordinary)).toBe(gainOf(ordinary));
    expect(gainOf(faint(0.001), { type: 'pipe', isBlown: false, peak: 0.004 })).toBe(0.5 / FAINTEST);
  });
  it('揺れが育たない管の音は、ふつうの音の大きさまで引き上げられない。25 dB 以上小さい', () => {
    for (const json of [blown(20), blown(50), blown(54.4, { radius: 20 }), blown(172.5, { length: 0.2, radius: 20, temperature: 40, decay: null })]) {
      const loudness = loudnessOf(json);
      expect(steadyOf(runOf(json))).toMatchObject({ sound: null, isGaining: false });
      expect(loudness.peak).toBeGreaterThan(0); // 息の出始めの、かすかな音はある
      expect(decibels(loudness.peak * gainOf(loudness) / 0.5)).toBeLessThan(-25);
    }
  });
  it('育つのが遅くて鳴らない管では、育ってきた音を、計算のとおりに出す。境目のすぐ下でも、ふつうの音より大きくはない（P61、付録 F.8）', () => {
    const late: readonly [Json, number][] = [[blown(57, { radius: 20 }), -7.7], [blown(71, { length: 0.3, radius: 20, decay: 2, endCorrection: true }), -5.4], [blown(173.555, { length: 0.2, radius: 20, decay: 10, temperature: -10 }), -0.1]];
    for (const [json, wanted] of late) {
      const loudness = loudnessOf(json);
      expect(steadyOf(runOf(json))).toMatchObject({ sound: null, isGaining: true });
      const level = decibels(loudness.peak * gainOf(loudness) / 0.5);
      expect(level).toBeCloseTo(wanted, 0);
      expect(level).toBeLessThan(0);
    }
  });
});

it('音量は −40〜0 dB。初めは −12 dB。消音は 0（AUD-01）', () => {
  expect(VOLUME).toEqual({ min: -40, max: 0, initial: -12 });
  expect([volumeOf(0, false), volumeOf(-20, false), volumeOf(0, true)]).toEqual([1, 0.1, 0]);
  expect(0.5 * volumeOf(VOLUME.initial, false)).toBeCloseTo(1 / 8, 2);
});
