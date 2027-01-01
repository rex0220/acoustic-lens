// 硬い弦の 2 つの実験の見どころが、仮の値を 20% 増減した全部の組み合わせで変わらない（TST-08、要件 8.4、設計書 8.10）。
import { describe, expect, it } from 'vitest';
import { createRun, harmonicsOf, peakOf as headOf, type Run, shapeOf } from '../src/engine';
import { compileInstrument } from '../src/engine/definition/compile';
import type { InstrumentDefinition, WireDefinition } from '../src/engine/definition/types';
import { type SampleId, SAMPLES } from '../src/samples';
import { peakOf, range, stateOf } from './helpers';

/** 増減する仮の値 */
const VALUES = ['stiffness', 'density', 'diameter', 'tension', 'decay', 'damping', 'height'] as const;
type Factors = Readonly<Record<(typeof VALUES)[number], number>>;
/** 書いてあるとおりの 1 通りと、0.8 倍か 1.2 倍にした全部の組み合わせ */
const LISTS: readonly Factors[] = [VALUES.map(() => 1), ...range(0, 2 ** VALUES.length).map((bits) => VALUES.map((_, i) => ((bits >> i) & 1 ? 1.2 : 0.8)))].map((list) => Object.fromEntries(VALUES.map((name, i) => [name, list[i]!])) as unknown as Factors);

/**
 * 増減した弦。範囲の外の値も入るので、検査を通さずに、計算に使う形にする。
 * 線密度は、太さから決まるので、定義には書けない。線密度を k 倍にした弦の動きは、張力とヤング率を 1/k 倍にした弦と同じで、力だけが k 倍になる。「前」と「後」を比べるので、力の倍率は消える
 */
function runOf(id: SampleId, factors: Factors): Run {
  const sample = SAMPLES[id] as unknown as InstrumentDefinition;
  const { stiffness, pluck, ...wire } = sample.bodies[0] as WireDefinition;
  const body: WireDefinition = {
    ...wire, diameter: wire.diameter * factors.diameter, tension: (wire.tension * factors.tension) / factors.density, decay: wire.decay! * factors.decay, damping: wire.damping * factors.damping,
    stiffness: stiffness === null ? null : (stiffness * factors.stiffness) / factors.density, pluck: { ...pluck, height: pluck.height * factors.height },
  };
  return createRun(compileInstrument({ ...sample, bodies: [body] }));
}
interface Outcome {
  readonly label: string;
  readonly pitch: number;
  /** 8・12 倍音の、整数倍からのずれ（セント）。`stretchOf` でなく、倍音の図の周波数から */
  readonly shifts: readonly number[];
  readonly levels: readonly number[];
  /** 1 往復した形の、初めの形との違い。引っぱった高さとの比 */
  readonly change: number;
  readonly head: number;
}
function outcomeOf(id: SampleId, factors: Factors): Outcome {
  const run = runOf(id, factors);
  const { levels, frequencies } = harmonicsOf(stateOf(run, 0)).bodies[0]!;
  const [first, last] = [0, run.roundTrip].map((tick) => shapeOf(stateOf(run, tick), 0).total) as [Float64Array, Float64Array];
  return {
    label: `${id} ${Object.values(factors).join(' ')}`, pitch: run.bodies[0]!.fundamental, levels, head: headOf(run),
    shifts: frequencies.map((hertz, i) => 1200 * Math.log2(hertz / (i + 1) / frequencies[0]!)),
    change: peakOf(first.map((value, i) => value - last[i]!)) / (0.003 * factors.height),
  };
}
const outcomesOf = (before: SampleId, after: SampleId) => LISTS.map((factors) => [outcomeOf(before, factors), outcomeOf(after, factors)] as const);
const centsBetween = (one: Outcome, other: Outcome): number => 1200 * Math.log2(other.pitch / one.pitch);
const louder = (before: Outcome, after: Outcome): number => 20 * Math.log10(after.head / before.head);
/** どの組み合わせでも、1〜12 倍音が、どれも残っている（TST-02） */
const expectSounding = ({ label, levels }: Outcome): void => expect(Math.min(...levels), label).toBeGreaterThan(-40);

it('増減は、128 とおりと、書いてあるとおりの 1 とおり。どれも違う計算になる', () => {
  expect(LISTS).toHaveLength(129);
  expect(new Set(LISTS.map((factors) => { const run = runOf('stiff-string-1', factors); return JSON.stringify([run.end, run.tickSeconds, headOf(run) * factors.density, peakOf(shapeOf(stateOf(run, 0), 0).total)]); })).size).toBe(129);
  // 線密度の増減を、張力とヤング率で置き換えられること: 高さが 1/√k 倍で、ずれは同じ
  const [usual, heavy] = [1, 1.2].map((density) => outcomeOf('stiff-string-1', { ...LISTS[0]!, density })) as [Outcome, Outcome];
  expect(heavy.pitch / usual.pitch).toBeCloseTo(1 / Math.sqrt(1.2), 12);
  heavy.shifts.forEach((cents, i) => expect(cents).toBeCloseTo(usual.shifts[i]!, 9));
});

describe('硬い弦（TST-08）', () => {
  const outcomes = outcomesOf('thick-string-1', 'stiff-string-1');
  it('1 往復しても、形は、ちょうどは戻らない。硬さの無い弦の、減った分の違いより、ずっと大きく違う', () => {
    for (const [before, after] of outcomes) {
      expect(after.change, after.label).toBeGreaterThan(0.05);
      expect(after.change / before.change, after.label).toBeGreaterThan(1.4);
    }
  });
  it('高い倍音ほど、整数倍より高くなる。硬さの無い弦では、ちょうど整数倍。1〜12 倍音は、どちらも残っている', () => {
    for (const [before, after] of outcomes) {
      for (const cents of before.shifts) expect(Math.abs(cents), before.label).toBeLessThan(1e-6);
      after.shifts.slice(1).forEach((cents, i) => expect(cents, `${after.label} ${i + 2} 倍音`).toBeGreaterThan(after.shifts[i]!));
      expect(after.shifts[7]!, after.label).toBeGreaterThan(30);
      for (const each of [before, after]) expectSounding(each);
    }
    expect([outcomes[0]![1].shifts[7]!, outcomes[0]![1].shifts[11]!].map(Math.round)).toEqual([147, 303]);
  });
  it('音の高さは、ほぼ同じ（10 セント以内）。後のほうが、音の頭が 2〜4.5 dB 大きい', () => {
    for (const [before, after] of outcomes) {
      expect(Math.abs(centsBetween(before, after)), after.label).toBeLessThan(10);
      expect(Math.abs(louder(before, after) - 3.25), after.label).toBeLessThan(1.25);
    }
    expect(louder(...outcomes[0]!)).toBeCloseTo(3.2, 1);
  });
});

describe('長い弦と短い弦（TST-08）', () => {
  const outcomes = outcomesOf('stiff-long-1', 'stiff-short-1');
  it('8 倍音のずれは、短い弦のほうが 5 倍より大きい。1〜12 倍音は、どちらも残っている', () => {
    for (const [long, short] of outcomes) {
      expect(long.shifts[7]!, long.label).toBeGreaterThan(3);
      expect(short.shifts[7]! / long.shifts[7]!, short.label).toBeGreaterThan(5);
      for (const each of [long, short]) expectSounding(each);
    }
    expect(outcomes[0]!.map(({ shifts }) => Math.round(shifts[7]!))).toEqual([21, 289]);
  });
  it('音の高さは、ほぼ同じ（20 セント以内）。後の音は、4〜6 dB 小さい', () => {
    for (const [long, short] of outcomes) {
      expect(Math.abs(centsBetween(long, short)), short.label).toBeLessThan(20);
      expect(Math.abs(louder(long, short) + 5), short.label).toBeLessThan(1);
    }
    expect(outcomes[0]!.map(({ pitch }) => Math.round(pitch))).toEqual([60, 60]);
  });
});
