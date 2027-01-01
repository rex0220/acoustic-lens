// 「強く吹く（開管）」の見どころが、仮の値を 20% 増減した全部の組み合わせで変わらない（TST-03・TST-07）。
import { expect, it } from 'vitest';
import { isSilent } from '../src/explain';
import { outcomesOf, TRAVEL_COUNT } from './outcomes-blown';

const cents = (one: number, other: number): number => 1200 * Math.log2(one / other);
const outcomes = outcomesOf('blow-open-1', 'blow-open-strong-1');

it('100 Pa では基音、500 Pa では 2 倍音で鳴る。高さは、ほぼ 1 オクターブ上。強いほうが、大きく聴こえる', () => {
  expect(outcomes).toHaveLength(1 + 2 + 256 + TRAVEL_COUNT);
  for (const [soft, hard] of outcomes) {
    expect([soft.sound?.overtone, hard.sound?.overtone], soft.label).toEqual([1, 2]);
    expect(Math.abs(cents(hard.sound!.pitch, soft.sound!.pitch) - 1200), soft.label).toBeLessThan(50); // 文に書く呼び方は、半音に丸めて選ぶ
    expect(20 * Math.log10(hard.peak / soft.peak), soft.label).toBeGreaterThan(6);
  }
});
it('500 Pa では、1・3・5 倍音が無くなり、2・4・6 倍音が残る（TST-02）。100 Pa では、1・3 倍音が鳴っている', () => {
  for (const [soft, hard] of outcomes) {
    const silent = (levels: readonly number[], numbers: readonly number[]): readonly boolean[] => numbers.map((n) => isSilent(levels[n - 1]!));
    expect(silent(hard.sound!.levels, [1, 3, 5, 2, 4, 6]), hard.label).toEqual([true, true, true, false, false, false]);
    expect(silent(soft.sound!.levels, [1, 3]), soft.label).toEqual([false, false]);
  }
});
it('届く時間を決める 2 つを増減したときは、強さを直して、同じ時間で届く', () => {
  const [[soft, hard]] = outcomes as [(typeof outcomes)[number]];
  for (const [own, strong] of outcomes.slice(-TRAVEL_COUNT)) {
    expect(own.delay / soft.delay).toBeCloseTo(1, 12);
    expect(strong.delay / hard.delay).toBeCloseTo(1, 12);
    expect(own.sound!.pitch).not.toBe(soft.sound!.pitch); // 違う計算になっている
  }
});
