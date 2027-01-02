import { describe, expect, it } from 'vitest';
import { harmonicsOf, type Run } from '../src/engine';
import { isSilent } from '../src/explain';
import { SAMPLES } from '../src/samples';
import { numbersText, shiftText } from '../src/text/format';
import { spacingOf, toldOf } from '../src/ui/model/other';
import { openPair } from '../src/ui/model/rebuild';
import { type Source, sourceOf } from '../src/ui/model/source';
import { isSpread, multiplesOf, outsideOf, type Placed, placedIn, shiftsOf, slotsFor, strideOf, zonesOf } from '../src/ui/model/spread';
import { blown, instrument, type Json, pipe, range, stateOf, string, wire } from './helpers';

// 倍音の、整数倍からのずれと、「基音の何倍か」の目盛り（UI-08・11・14、AD-34。設計書 8.7）

const make = (...bodies: Json[]): Source => sourceOf(instrument(bodies));
/** 範囲の端。12 倍音が、基音の 66 倍の所に来る */
const WILD = make(wire({ diameter: 1.2, length: 0.2, tension: 20 }));
const STIFF = make(wire());
const THICK = make(wire({ stiffness: null }));
const STRING = sourceOf(SAMPLES['string-1']);
const NUMBERS = range(1, 12);

/** 定義の値から、ここで計算した倍率（PHY-17）。B = π³ × ヤング率 × 太さ⁴ ÷（64 × 張力 × 長さ²） */
function wantedOf({ definition: { bodies: [body] } }: Source): number[] {
  if (body.type !== 'string' || body.diameter === undefined) throw new Error('太さを書いた弦ではありません');
  const b = (Math.PI ** 3 * (body.stiffness ?? 0) * 1e9 * (body.diameter / 1000) ** 4) / (64 * body.tension * body.length ** 2);
  return NUMBERS.map((n) => n * Math.sqrt((1 + b * n * n) / (1 + b)));
}
const centsOf = (ratio: number): number => 1200 * Math.log2(ratio);
const barsIn = (source: Source, tick = 0) => harmonicsOf(stateOf(source.run, tick)).bodies[0]!;

describe('基音の何倍か（UI-08、P72）', () => {
  it('硬い弦では、式のとおり、番号より大きい。太さも、張力も、長さも効く', () => {
    for (const source of [STIFF, WILD, make(wire({ diameter: 0.4 })), make(wire({ length: 1.3, tension: 150 }))]) {
      const wanted = wantedOf(source);
      multiplesOf(source.run).forEach((multiple, i) => expect(multiple / wanted[i]!).toBeCloseTo(1, 10));
      expect(multiplesOf(source.run)[0]).toBe(1);
    }
    expect(multiplesOf(WILD.run)[11]).toBeGreaterThan(60);
  });
  it('硬さの無い弦と管では、番号と同じ', () => {
    for (const { run } of [STRING, THICK, make(pipe()), make(pipe({ left: 'closed' })), make(blown(500)), make(string(), string({ tension: 90 }))]) expect(multiplesOf(run)).toEqual(NUMBERS);
  });
  it('どの側でも、倍音の周波数 ÷ 1 倍音の棒の周波数と同じ。2 倍音で鳴っている吹く管も、鳴っている高さで割り直さない', () => {
    const over = make(blown(500));
    const ticksOf = ({ blowEnd, end }: Run): number[] => (blowEnd === null ? [0, Math.round(end / 3)] : [0, blowEnd - 1, blowEnd, end]);
    for (const source of [STIFF, WILD, STRING, THICK, make(pipe()), over]) for (const tick of ticksOf(source.run)) {
      const state = stateOf(source.run, tick);
      const spacing = spacingOf(source, toldOf(source, state));
      harmonicsOf(state).bodies[0]!.frequencies.forEach((frequency, i) => expect(frequency / spacing).toBeCloseTo(multiplesOf(source.run)[i]!, 9));
    }
    expect(toldOf(over, stateOf(over.run, 0)).sounding!.overtone).toBe(2); // ほんとうに、2 倍音で鳴っている例
  });
});

describe('整数倍からのずれ（UI-11・UI-14、P66）', () => {
  it('硬い弦は、高い倍音ほど大きい。硬さの無い弦は、どれも 0。管は、無い', () => {
    const shifts = shiftsOf(STIFF)!;
    shifts.forEach((cents, i) => expect(cents).toBeCloseTo(centsOf(wantedOf(STIFF)[i]! / (i + 1)), 6));
    expect(shifts[7]).toBeCloseTo(147, 0); // 見どころに書いた値
    for (const source of [STRING, THICK, make(string(), string({ tension: 90 }))]) expect(shiftsOf(source)).toEqual(NUMBERS.map(() => 0));
    for (const json of [pipe(), pipe({ left: 'closed' }), blown(100), blown(40)]) expect(shiftsOf(make(json))).toBeNull();
  });
  it('10 セントより小さければ、小数 1 桁まで書く。ちょうど 0 は「0」', () => {
    expect([0, 0.19, 0.04, 7.64, 9.94, 9.96, 19.6, 146.7, 2951.2, -3.2].map(shiftText)).toEqual(['0', '+0.2', '±0.0', '+7.6', '+9.9', '+10', '+20', '+147', '+2,951', '−3.2']);
  });
});

describe('横の目盛りを替えるとき（UI-08、AD-34）', () => {
  const seen = (after: Source, before: Source | null, side: 'before' | 'after' = 'after'): boolean => isSpread({ pair: { ...openPair(after, before), side }, source: side === 'before' ? before! : after });
  it('見ている側か、比べる側が硬い弦のとき。太いだけの弦では替えない', () => {
    expect([seen(STIFF, null), seen(STIFF, THICK), seen(STIFF, THICK, 'before'), seen(make(pipe()), STIFF), seen(make(pipe()), STIFF, 'before')]).toEqual([true, true, true, true, true]);
    expect([seen(STRING, null), seen(THICK, STRING), seen(THICK, STRING, 'before'), seen(make(pipe()), THICK)]).toEqual([false, false, false, false]);
  });
  it('弦 2 本の側があれば重ねないので、見ている側だけで決める', () => {
    const pair = make(string(), string({ tension: 90 }));
    expect([seen(pair, STIFF), seen(pair, STIFF, 'before'), seen(STIFF, pair), seen(STIFF, pair, 'before')]).toEqual([false, true, true, false]);
  });
  it('幅は、12 倍と、いちばん右の倍音が入る幅の、広いほう。24 倍まで', () => {
    expect([slotsFor(STRING.run), slotsFor(STRING.run, THICK.run)]).toEqual([12, 12]);
    const last = multiplesOf(STIFF.run)[11]!;
    expect([last > 14 && last < 15, slotsFor(STIFF.run), slotsFor(STRING.run, STIFF.run), slotsFor(STIFF.run, STRING.run)]).toEqual([true, last, last, last]);
    expect([slotsFor(WILD.run), slotsFor(STIFF.run, WILD.run)]).toEqual([24, 24]);
  });
  it('幅に入らない倍音は、図に置かず、番号を返す。入るものは、全部置く', () => {
    expect([outsideOf(STIFF.run, slotsFor(STIFF.run)), outsideOf(STRING.run, 12)]).toEqual([[], []]);
    const wanted = wantedOf(WILD);
    const outside = outsideOf(WILD.run, 24);
    expect(outside).toEqual(NUMBERS.filter((n) => wanted[n - 1]! > 24));
    expect(numbersText(outside, { to: '〜', separator: '・' })).toBe('8〜12');
    const placed = placedIn(WILD, barsIn(WILD), 24);
    expect(placed.map(({ n }) => n)).toEqual(NUMBERS.filter((n) => !outside.includes(n)));
    for (const { n, multiple, frequency, level, shift } of placed) {
      expect(multiple / wanted[n - 1]!).toBeCloseTo(1, 10);
      expect([frequency, level, shift]).toEqual([barsIn(WILD).frequencies[n - 1], barsIn(WILD).levels[n - 1], shiftsOf(WILD)![n - 1]]);
    }
    expect(placedIn(make(pipe()), barsIn(make(pipe())), 12).map(({ n, shift }) => [n, shift])).toEqual(NUMBERS.map((n) => [n, null]));
  });
});

describe('重ねると説明が出る範囲（3B-03）', () => {
  const at = (source: Source, slots: number): readonly Placed[] => placedIn(source, barsIn(source), slots);
  it('塗った棒ごとに、となりの棒との真ん中まで。すき間も重なりも無く、枠線は、少しでもかかる範囲の、どれにも入る（3D-01）', () => {
    const middle = make(wire({ pluck: { at: 50, height: 3 } })); // 偶数の倍音が、ほぼ 0
    for (const [own, its] of [[STIFF, THICK], [THICK, STIFF], [WILD, STRING], [STRING, WILD], [STIFF, WILD], [THICK, middle]] as const) {
      const slots = slotsFor(own.run, its.run);
      const [bars, outlines] = [at(own, slots), at(its, slots)];
      const reach = 0.4;
      const zones = zonesOf(bars, outlines, slots, reach);
      expect(zones.map((zone) => zone.own)).toEqual(bars);
      expect([zones[0]!.from, zones.at(-1)!.to]).toEqual([0.5, slots + 0.5]);
      zones.slice(1).forEach(({ from }, i) => expect(from).toBe(zones[i]!.to));
      for (const { own: bar, from, to } of zones) expect(from < bar.multiple && bar.multiple < to).toBe(true);
      // 枠線は、少しでもかかる範囲の、どれにも入る。描いていない（ほぼ 0 の）枠線は、いちばん近い塗った棒の範囲だけ
      for (const outline of outlines) {
        const inside = zones.filter(({ others }) => others.includes(outline));
        const nearest = zones.reduce((best, zone) => (Math.abs(zone.own.multiple - outline.multiple) < Math.abs(best.own.multiple - outline.multiple) ? zone : best));
        expect(inside).toContain(nearest);
        expect(inside).toEqual(isSilent(outline.level) ? [nearest] : zones.filter(({ from, to }) => outline.multiple + reach > from && outline.multiple - reach < to));
      }
    }
  });
  it('「硬い弦」の 9 倍音の所に、硬さの無い弦の 10 倍音が来る。番号の違う 2 つが、同じ範囲に入る', () => {
    const slots = slotsFor(STIFF.run, THICK.run);
    const nine = zonesOf(at(STIFF, slots), at(THICK, slots), slots, 0.3)[8]!;
    expect([nine.own.n, nine.others.map(({ n }) => n)]).toEqual([9, [10]]);
    const ten = zonesOf(at(THICK, slots), at(STIFF, slots), slots, 0.3)[9]!;
    expect([ten.own.n, ten.others.map(({ n }) => n)]).toEqual([10, [9]]);
  });
});

describe('字の間引き（UI-08）', () => {
  it('間隔がそろわなくても、書いた字どうしが重ならない、いちばん小さいおき方を選ぶ', () => {
    const labels = (places: readonly number[], width: number) => places.map((x) => ({ x, width }));
    expect(strideOf(labels([0, 20, 40, 60], 15), 5)).toBe(1);
    expect(strideOf(labels([0, 19.9, 40, 60], 15), 5)).toBe(2);
    expect(strideOf(labels([0, 10, 21, 33, 46, 60, 75], 30), 5)).toBe(4);
    expect(strideOf(labels(range(0, 12), 100), 5)).toBe(12);
    expect(strideOf([{ x: 0, width: 10 }, { x: 18, width: 30 }], 3)).toBe(2); // 幅の違う 2 つ
  });
});
