// 4 つの実験の見どころが、仮の値を 20% 増減した全部の組み合わせで変わらないこと（TST-03、設計書 3.8）。
import { describe, expect, it } from 'vitest';
import { createRun, harmonicsOf, renderSound, type Run, SAMPLE_RATE, shapeOf } from '../src/engine';
import { compileInstrument } from '../src/engine/definition/compile';
import type { InstrumentDefinition } from '../src/engine/definition/types';
import { type SampleId, SAMPLES } from '../src/samples';
import { type Json, peakOf, range, stateOf } from './helpers';
import { heardSizes, levelsOf, measure } from './listen';

/** 増減する仮の値。固定した値も入るので、範囲の検査を通さずに、計算に使う形にする */
const STRING_VALUES = ['tension', 'density', 'decay', 'damping', 'pluck.height'];
const PIPE_VALUES = ['decay', 'damping', 'tap.duration', 'tap.pressure'];
const EVEN = [2, 4, 6, 8, 10, 12];

/** 項目 1 つを factor 倍した写し */
function scaled(json: Json, path: string, factor: number): Json {
  const [key, inner] = path.split('.') as [string, string?];
  const value = json[key];
  if (inner !== undefined) return { ...json, [key]: scaled(value as Json, inner, factor) };
  if (typeof value !== 'number') throw new Error(`数でない項目: ${path}`);
  return { ...json, [key]: value * factor };
}
/** 書いてあるとおりの 1 通りと、仮の値を 0.8 倍か 1.2 倍にした全部の組み合わせ。弦が 2 本なら、どちらも同じ倍率にする */
function variants(id: SampleId, paths: readonly string[], change: (bodies: readonly Json[]) => readonly Json[] = (bodies) => bodies): { label: string; run: Run }[] {
  const factors = [paths.map(() => 1), ...range(0, 2 ** paths.length).map((bits) => paths.map((_, i) => ((bits >> i) & 1 ? 1.2 : 0.8)))];
  return factors.map((list) => {
    const bodies = change(SAMPLES[id].bodies as Json[]).map((json) => list.reduce((body, factor, i) => scaled(body, paths[i]!, factor), json));
    return { label: `${id} ${list.join(' ')}`, run: createRun(compileInstrument({ ...SAMPLES[id], bodies } as unknown as InstrumentDefinition)) };
  });
}

const levelsAtStart = (run: Run): readonly number[] => harmonicsOf(stateOf(run, 0)).bodies[0]!.levels;
const loudestEven = (levels: readonly number[]): number => Math.max(...EVEN.map((n) => levels[n - 1]!));
/** 聴く音から測った基音（Hz）。`compile` の値は、どのあたりを探すかにだけ使う */
const pitchOf = (run: Run): number => run.bodies[0]!.fundamental * 2 ** (measure(run, [1])[0]!.cents / 1200);
const centsBetween = (a: number, b: number): number => 1200 * Math.log2(a / b);

describe('増減の作り方', () => {
  it('弦は 32 通り、管は 16 通りと、書いてあるとおりの 1 通り。どれも違う計算になる', () => {
    for (const [id, paths, count] of [['string-1', STRING_VALUES, 33], ['closed-pipe-1', PIPE_VALUES, 17], ['beats-1', STRING_VALUES, 33]] as const) {
      const runs = variants(id, paths);
      expect(runs).toHaveLength(count);
      const marks = runs.map(({ run }) => JSON.stringify([run.end, run.tickSeconds, run.tapEnd, peakOf(renderSound(run, 0, 400)), renderSound(run, 4000, 2)[0]]));
      expect(new Set(marks).size, id).toBe(count);
    }
  });
});

describe('標準の弦（TST-03）', () => {
  const runs = variants('string-1', STRING_VALUES);
  it('1〜12 倍音が、どれも −40 dB 以上で鳴る', () => {
    for (const { label, run } of runs) expect(Math.min(...levelsAtStart(run)), label).toBeGreaterThan(-40);
    expect(Math.min(...levelsOf(heardSizes(runs[0]!.run)))).toBeGreaterThan(-40);
  });
  it('1 往復で、元の形に戻る。違いは、引っぱった高さの 5% 以下', () => {
    for (const { label, run } of runs) {
      const [before, half, after] = [0, run.roundTrip / 2, run.roundTrip].map((tick) => shapeOf(stateOf(run, tick), 0).total);
      const height = 0.003 * Number(label.split(' ').at(-1));
      expect(peakOf(before!) / height, label).toBeCloseTo(1, 1);
      const change = (other: Float64Array): number => peakOf(other.map((value, i) => value - before![i]!)) / height;
      expect(change(after!), label).toBeLessThan(0.05);
      expect(change(half!), label).toBeGreaterThan(1); // 途中では、裏返った形になっている
    }
  });
});

describe('開管と閉管（TST-03）', () => {
  const open = variants('open-pipe-1', PIPE_VALUES);
  const closed = variants('closed-pipe-1', PIPE_VALUES);
  it('同じ長さの閉管は、1200 ± 1 セント低い。開口端補正を入れると、差は 1173 ± 1 セント', () => {
    open.forEach(({ label, run }, i) => expect(Math.abs(centsBetween(pitchOf(run), pitchOf(closed[i]!.run)) - 1200), label).toBeLessThan(1));
    const corrected = (['open-pipe-1', 'closed-pipe-1'] as const).map((id) => variants(id, PIPE_VALUES, (bodies) => bodies.map((json) => ({ ...json, endCorrection: true }))));
    corrected[0]!.forEach(({ label, run }, i) => expect(Math.abs(centsBetween(pitchOf(run), pitchOf(corrected[1]![i]!.run)) - 1173), label).toBeLessThan(1));
  });
  it('閉管では偶数倍音が無く（−50 dB 以下）、3 倍音は残る（−20 dB 以上）。開管では 2 倍音が鳴る（−20 dB 以上）', () => {
    const check = (label: string, ofOpen: readonly number[], ofClosed: readonly number[]): void => {
      expect(loudestEven(ofClosed), label).toBeLessThan(-50);
      expect(ofClosed[2], label).toBeGreaterThan(-20);
      expect(ofOpen[1], label).toBeGreaterThan(-20);
    };
    open.forEach(({ label, run }, i) => check(label, levelsAtStart(run), levelsAtStart(closed[i]!.run)));
    check('聴く音', levelsOf(heardSizes(open[0]!.run)), levelsOf(heardSizes(closed[0]!.run)));
  });
});

describe('弾く位置（TST-03）', () => {
  const end = variants('pluck-end-1', STRING_VALUES);
  const middle = variants('pluck-middle-1', STRING_VALUES);
  it('中央では偶数倍音が無く（−50 dB 以下）、3 倍音は残る（−20 dB 以上）。端の近くでは 2 倍音が鳴る（−20 dB 以上）', () => {
    const check = (label: string, ofEnd: readonly number[], ofMiddle: readonly number[]): void => {
      expect(loudestEven(ofMiddle), label).toBeLessThan(-50);
      expect(ofMiddle[2], label).toBeGreaterThan(-20);
      expect(ofEnd[1], label).toBeGreaterThan(-20);
    };
    end.forEach(({ label, run }, i) => check(label, levelsAtStart(run), levelsAtStart(middle[i]!.run)));
    check('聴く音', levelsOf(heardSizes(end[0]!.run)), levelsOf(heardSizes(middle[0]!.run)));
  });
  it('端の近くのほうが明るい。重心が、中央の 1.5 倍以上。高さは変わらない', () => {
    end.forEach(({ label, run }, i) => {
      const other = middle[i]!.run;
      expect(harmonicsOf(stateOf(run, 0)).centroid / harmonicsOf(stateOf(other, 0)).centroid, label).toBeGreaterThan(1.5);
      expect(Math.abs(centsBetween(pitchOf(run), pitchOf(other))), label).toBeLessThan(1);
    });
  });
});

/** 20 ミリ秒ごとの音の大きさ（2 乗の平均）を、10 ミリ秒おきに測り、静かになる所と、大きくなる所を探す */
function beatsOf(run: Run, expected: number) {
  const [hop, width] = [SAMPLE_RATE / 100, SAMPLE_RATE / 50];
  const samples = renderSound(run, 0, Math.ceil((SAMPLE_RATE * 2.8) / expected));
  const powers = range(0, Math.floor((samples.length - width) / hop) + 1).map((i) => samples.slice(i * hop, i * hop + width).reduce((sum, value) => sum + value ** 2, 0) / width);
  const secondsAt = (i: number): number => (i * hop + width / 2) / SAMPLE_RATE;
  /** 見込みのうなりの from 回目から to 回目の間で、いちばん better な所 */
  const pick = (from: number, to: number, better: (a: number, b: number) => boolean): number =>
    powers.reduce((best, power, i) => (secondsAt(i) * expected > from && secondsAt(i) * expected < to && (best < 0 || better(power, powers[best]!)) ? i : best), -1);
  const quiet = ([[0.1, 0.9], [1.1, 1.9], [2.1, 2.7]] as const).map(([from, to]) => {
    const i = pick(from, to, (a, b) => a < b);
    const [before, lowest, after] = [powers[i - 1]!, powers[i]!, powers[i + 1]!];
    return { seconds: secondsAt(i) + ((hop / SAMPLE_RATE) * (before - after)) / (2 * (before - 2 * lowest + after)), size: Math.sqrt(lowest) };
  });
  const loud = ([[0.6, 1.4], [1.6, 2.4]] as const).map(([from, to]) => Math.sqrt(powers[pick(from, to, (a, b) => a > b)]!));
  return { perSecond: 2 / (quiet[2]!.seconds - quiet[0]!.seconds), quiet, loud };
}

describe('うなり（TST-03）', () => {
  const pair = variants('beats-1', STRING_VALUES);
  const first = variants('beats-1', STRING_VALUES, (bodies) => bodies.slice(0, 1));
  it('1 秒あたりの回数が、1 本目の高さの 3/440（±1%）。初めに静かになるのは、うなりの真ん中（0.45〜0.55）で、次の山の 0.3 倍以下まで静かになる', () => {
    pair.forEach(({ label, run }, i) => {
      const expected = (pitchOf(first[i]!.run) * 3) / 440; // 1 本目だけを鳴らして測った高さから
      const { perSecond, quiet, loud } = beatsOf(run, expected);
      expect(Math.abs(perSecond / expected - 1), label).toBeLessThan(0.01);
      expect(Math.abs(quiet[0]!.seconds * perSecond - 0.5), label).toBeLessThan(0.05);
      loud.forEach((size, k) => expect(quiet[k]!.size / size, label).toBeLessThan(0.3));
    });
  });
  it('標準の値では、1 秒に 3.00 ± 0.05 回。0.17 秒、0.5 秒、0.83 秒に静かになる', () => {
    const { perSecond, quiet } = beatsOf(pair[0]!.run, 3);
    expect(Math.abs(perSecond - 3)).toBeLessThan(0.05);
    quiet.forEach(({ seconds }, i) => expect(seconds).toBeCloseTo([1 / 6, 0.5, 5 / 6][i]!, 2));
  });
});
