import { describe, expect, it } from 'vitest';
import { breathOf, LIMITS, type Run, soundingOf, steadyOf, tickAt } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { TEXTS } from '../src/text';
import { airSpeed, joulesPerSecond } from '../src/text/format';
import { sliderText } from '../src/text/settings';
import { type Blow, breathValuesOf, jetBand, jetLine, jetScale } from '../src/ui/model/jet';
import { basisOf, toldIn, toldOf } from '../src/ui/model/other';
import { cycleAt, slowTick } from '../src/ui/model/slow';
import { sourceOf } from '../src/ui/model/source';
import { positionOf, STRENGTHS, strengthAt, strengthFor, strengthMoved } from '../src/ui/model/strength';
import { periodAt, periodsAt } from '../src/ui/model/wave';
import { blown, instrument, type Json, peakOf, range, stateOf } from './helpers';

// 吹く管の図と操作の、React を使わないところ（UI-12・UI-19・P52・P55、設計書 7.8）。

const make = (pressure: number, changes: Json = {}) => sourceOf(instrument([blown(pressure, changes)]));
const [WEAK, STRONG, CLOSED, CLOSED_STRONG] = (['blow-open-1', 'blow-open-strong-1', 'blow-closed-1', 'blow-closed-strong-1'] as const).map((id) => sourceOf(SAMPLES[id])) as [ReturnType<typeof make>, ReturnType<typeof make>, ReturnType<typeof make>, ReturnType<typeof make>];
const SILENT = make(40);
const [STRING, TAPPED, BEATS] = (['string-1', 'open-pipe-1', 'beats-1'] as const).map((id) => sourceOf(SAMPLES[id])) as [ReturnType<typeof make>, ReturnType<typeof make>, ReturnType<typeof make>];
/** 0〜1 の輪の上での、2 つの離れ方 */
const apart = (one: number, other: number): number => {
  const gap = (((one - other) % 1) + 1) % 1;
  return Math.min(gap, 1 - gap);
};

describe('吹く強さのつまみ（UI-12、P55、2B-10）', () => {
  it('選べる値は、20〜99 が 1 おき、100〜1200 が 10 おきの 191 段。端は、範囲の端', () => {
    expect([STRENGTHS.length, STRENGTHS[0], STRENGTHS[79], STRENGTHS[80], STRENGTHS[81], STRENGTHS.at(-1)]).toEqual([191, 20, 99, 100, 110, 1200]);
    expect([STRENGTHS[0], STRENGTHS.at(-1)]).toEqual([LIMITS.pipe.blow.min, LIMITS.pipe.blow.max]);
    expect(STRENGTHS.every((each, i) => i === 0 || each > STRENGTHS[i - 1]!)).toBe(true);
  });
  it('同じ割合の変わり方が、同じ幅になる。場所からは、いちばん近い選べる値に寄る', () => {
    expect(positionOf(200) - positionOf(100)).toBeCloseTo(positionOf(1000) - positionOf(500), 3);
    expect(STRENGTHS.every((each) => String(positionOf(each)).length <= 6)).toBe(true); // ブラウザーが、字を縮めない
    for (const each of STRENGTHS) expect(strengthAt(positionOf(each))).toBe(each);
    expect([57.4, 57.6, 104, 106, 1, 5000].map((each) => strengthAt(positionOf(each)))).toEqual([57, 58, 100, 110, 20, 1200]);
  });
  it('矢印は、となりの選べる値へ。書いた値が選べる値でなくても、次の 1 回で乗る。Page は 10 個ぶん、Home と End は端', () => {
    expect(['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].map((key) => strengthFor(key, 100))).toEqual([110, 110, 99, 99, 200, 90, 20, 1200]);
    expect(['ArrowRight', 'ArrowLeft'].map((key) => strengthFor(key, 57.1))).toEqual([58, 57]);
    expect(['ArrowRight', 'ArrowLeft'].map((key) => strengthFor(key, 104.5))).toEqual([110, 100]);
    expect([strengthFor('ArrowRight', 1200), strengthFor('PageUp', 1190), strengthFor('ArrowLeft', 20), strengthFor('PageDown', 21)]).toEqual([1200, 1200, 20, 20]);
    expect(['Tab', 'a', 'Enter'].map((key) => strengthFor(key, 100))).toEqual([null, null, null]);
    // 下から 1 つずつ上げると、191 段の全部を通る
    const seen = [20];
    while (seen.at(-1)! < 1200) seen.push(strengthFor('ArrowRight', seen.at(-1)!)!);
    expect(seen).toEqual(STRENGTHS);
  });
  it('押さえずに少しだけ動いたとき（読み上げの操作など）も、となりへ進む', () => {
    const at = positionOf(500);
    expect([strengthMoved(500, at + 0.001), strengthMoved(500, at - 0.001), strengthMoved(500, positionOf(800))]).toEqual([510, 490, 800]);
    // いまの値が選べる値でなくても、動いた向きへ進む。いちばん近い値が、逆の向きにあっても（2D-04）
    for (const [now, less, more] of [[57.1, 57, 58], [57.9, 57, 58], [104.5, 100, 110], [1199.9, 1190, 1200], [20.1, 20, 21]] as const) for (const slip of [0.001, 0.002]) {
      expect([strengthMoved(now, positionOf(now) - slip), strengthMoved(now, positionOf(now) + slip)], String(now)).toEqual([less, more]);
    }
    expect([strengthMoved(1200, positionOf(1200) + 0.001), strengthMoved(20, positionOf(20) - 0.001)]).toEqual([1200, 20]);
    // 動いていなければ、選べない値でも、そのまま。字を縮めた分の差も、動いたとはみなさない
    for (const each of [...STRENGTHS, 57.1, 104.5]) expect([-1e-4, 0, 1e-4].map((slip) => strengthMoved(each, Math.log(each) + slip))).toEqual([each, each, each]);
  });
  it('横の字は、書いたとおりの桁。鳴る・鳴らないが分かれる 57 Pa と 57.1 Pa を、同じにしない', () => {
    for (const text of [TEXTS.ja, TEXTS.en]) expect([57, 57.1, 1200].map((each) => sliderText('blow', each, text))).toEqual(['57 Pa', '57.1 Pa', '1200 Pa']);
  });
});

describe('1x の間の、ゆっくり動かした形（UI-06、設計書 7.8）', () => {
  const phaseAt = (run: Run, seconds: number, hertz: number, from: number): number => (slowTick(run, tickAt(run, seconds), 0) * run.tickSeconds - from) * hertz;
  it('吹いている間は、鳴っている高さで数えるので、1 秒に 1 回の形に見える。管の基音で数えると、ずれる', () => {
    for (const { run } of [WEAK, STRONG, CLOSED, CLOSED_STRONG]) {
      const { pitch, overtone } = steadyOf(run)!.sound!;
      const { hertz, from } = cycleAt(run, 1.5, 0);
      expect([hertz, from]).toEqual([pitch / overtone, 0]);
      const times = range(0, 40).map((i) => 1.1 + i * 0.02);
      const slack = 1.5 * hertz * run.tickSeconds; // 刻みの丸め
      for (const seconds of times) expect(apart(phaseAt(run, seconds, hertz, 0), seconds)).toBeLessThan(slack);
      // 管の基音は、0.5% ほど違う。1 秒に何百回もくり返すので、これで数えると、形が別の速さで動いて見える
      const { fundamental } = run.bodies[0]!;
      expect(Math.max(...times.map((seconds) => apart(Math.round(seconds / run.tickSeconds) * run.tickSeconds * fundamental, seconds * hertz)))).toBeGreaterThan(0.3);
    }
  });
  it('吹き終わりの後は、管の基音で数える。境目で、形が跳ばない', () => {
    for (const { run } of [WEAK, STRONG, CLOSED, CLOSED_STRONG]) {
      const end = run.blowEnd! * run.tickSeconds;
      const { from, hertz } = cycleAt(run, end, 0);
      expect(hertz).toBe(run.bodies[0]!.fundamental);
      expect(end - from).toBeGreaterThanOrEqual(0);
      expect(end - from).toBeLessThan(1 / cycleAt(run, 0, 0).hertz);
      for (const seconds of range(0, 20).map((i) => end + 0.02 + i * 0.02)) expect(apart(phaseAt(run, seconds, hertz, from), seconds)).toBeLessThan(1.5 * hertz * run.tickSeconds);
      const [before, after] = [-1, 1].map((ticks) => slowTick(run, run.blowEnd! + ticks, 0) * run.tickSeconds) as [number, number];
      expect(apart((after - before) * hertz, 0)).toBeLessThan(0.02);
    }
  });
  it('弦と、たたく管と、鳴らない管では、いままでどおり、初めから管や弦の基音で数える（TST-07）', () => {
    for (const { run } of [STRING, TAPPED, BEATS, SILENT]) run.bodies.forEach(({ fundamental }, index) => {
      const period = 1 / (fundamental * run.tickSeconds);
      for (const tick of range(0, 60, Math.floor(run.end / 61))) {
        expect(cycleAt(run, tick * run.tickSeconds, index)).toEqual({ from: 0, hertz: fundamental });
        const offset = Math.round(((tick * run.tickSeconds) % 1) * period);
        const chosen = Math.round(Math.floor((tick - offset) / period + 1e-9) * period + offset);
        expect(slowTick(run, tick, index)).toBe(chosen < 0 ? tick : Math.min(chosen, tick));
      }
    });
  });
});

describe('吹く管の 3 周期の波形（UI-07、2B-05）', () => {
  /** 山の数。山の途中に低い肩があるので、頭の 8 割を上へ越えた回数を数える */
  const hillsIn = (values: Float64Array): number => {
    const level = peakOf(values) * 0.8;
    return values.reduce((count, value, i) => count + (i > 0 && value >= level && values[i - 1]! < level ? 1 : 0), 0);
  };
  it('長さは、いつも管の基音の 3 周期。2 倍音へ跳ぶと、山が 2 倍になる（3 倍音なら 3 倍）', () => {
    for (const [weak, strong, times] of [[WEAK, STRONG, 2], [CLOSED, CLOSED_STRONG, 3]] as const) {
      const [one, other] = [weak, strong].map(({ run }) => periodsAt(run, 1.5)) as [ReturnType<typeof periodsAt>, ReturnType<typeof periodsAt>];
      for (const each of [one, other, periodsAt(strong.run, 0.1), periodsAt(strong.run, 2.2)]) expect(each.to - each.from).toBeCloseTo(3 / weak.run.bodies[0]!.fundamental, 9);
      expect([hillsIn(one.values), hillsIn(other.values)]).toEqual([3, 3 * times]);
    }
  });
  it('描き始めは、鳴っている高さのくり返しに合わせるので、続いている間は、どの時刻でも同じ形から始まる', () => {
    for (const { run } of [WEAK, STRONG, CLOSED, CLOSED_STRONG]) {
      const [first, ...rest] = [1.3, 1.45, 1.6, 1.75].map((seconds) => periodsAt(run, seconds).values) as [Float64Array, ...Float64Array[]];
      const top = peakOf(first);
      for (const each of rest) expect(peakOf(each.subarray(0, 100).map((value, i) => value - first[i]!)) / top).toBeLessThan(0.2); // 標本 1 個ぶんの端数だけ
    }
  });
  it('いまの時刻は、いつも描く区間の中にある。吹き終わりをまたいでも', () => {
    for (const { run } of [WEAK, CLOSED_STRONG, SILENT]) for (const seconds of [0, 0.5, 1.9, 1.999, 2, 2.0001, 2.3]) {
      const { from, to } = periodsAt(run, seconds);
      expect([from <= seconds + 1e-6, seconds <= to, periodAt(run, seconds) >= 0]).toEqual([true, true, true]);
    }
  });
});

describe('息の図の形（UI-19、2B-06）', () => {
  const { blow } = WEAK.definition.bodies[0] as unknown as { readonly blow: Blow };
  const mouth = { x: 500, top: 20, tall: 100 };
  const scale = jetScale(blow, mouth);
  it('口の 4 mm を断面の高さに合わせ、縦も横も同じ倍率。管の中は、左', () => {
    expect([scale.each, scale.half]).toEqual([25_000, 12.5]);
    expect([scale.place(0, 0), scale.place(1, 0.0004), scale.place(0.5, -0.0002)]).toEqual([[500, 20], [490, 120], [505, 70]]);
  });
  it('線の終わりの場所は、計算に使ったずれのまま。線がエッジの真上のとき、ちょうど半分が中へ入る。両方の側がある', () => {
    for (const { run } of [WEAK, STRONG, CLOSED_STRONG]) {
      const edge = scale.place(1, blow.offset / 1000)[0];
      const seen = range(0, 400).map((i) => breathOf(stateOf(run, tickAt(run, 1.5) + i * 3))!);
      const sides = seen.map(({ bend, inward }) => {
        const points = jetLine(scale, bend).slice(1).split('L').map((point) => point.split(' ').map(Number));
        expect(points).toHaveLength(bend.length);
        expect(points[0]).toEqual([500, 20]);
        const [x, y] = points.at(-1)!;
        expect(Math.abs(x! - (500 - bend.at(-1)! * 25_000))).toBeLessThanOrEqual(0.0501);
        expect(y).toBe(120);
        if (Math.abs(x! - edge) > 0.1) expect(x! < edge).toBe(inward > 0.5);
        else expect(Math.abs(inward - 0.5)).toBeLessThan(0.05);
        return inward > 0.5;
      });
      expect(new Set(sides)).toEqual(new Set([true, false]));
    }
  });
  it('帯は、線を真ん中に、息の厚さの幅。動いた範囲を渡すと、その両端まで広がる', () => {
    const points = (path: string) => path.slice(1, -1).split('L').map((point) => point.split(' ').map(Number) as [number, number]);
    const bend = Float64Array.of(0, 0.0001, 0.0004);
    expect(points(jetBand(scale, bend))).toEqual([[487.5, 20], [485, 70], [477.5, 120], [502.5, 120], [510, 70], [512.5, 20]]);
    expect(points(jetBand(scale, Float64Array.of(0, -0.0001, -0.0002), bend))).toEqual([[487.5, 20], [485, 70], [477.5, 120], [517.5, 120], [515, 70], [512.5, 20]]);
  });
});

describe('息の値と、値がいつのものか（PHY-14・UI-11・P52・UI-20）', () => {
  it('足す分は、失う 2 つの合計とほぼ同じ。届く時間と周期の比は、鳴っている高さで割る', () => {
    for (const { run } of [WEAK, STRONG, CLOSED_STRONG]) {
      const { fed, vortex, pipe, delay, share } = breathValuesOf(run)!;
      expect(Math.abs(fed - vortex - pipe) / fed).toBeLessThan(0.01);
      expect(share).toBeCloseTo(delay * steadyOf(run)!.sound!.pitch, 12);
    }
    expect(breathValuesOf(SILENT.run)).toMatchObject({ share: null });
    expect([STRING, TAPPED].map(({ run }) => breathValuesOf(run))).toEqual([null, null]);
  });
  it('1 秒に何 J かを、読める桁で書く。小さい値や、わずかな負の値を、0 とは書かない', () => {
    expect([0.0109, 7.81e-4, 9.99e-4, 1e-3, 2.5e-7, 1.9e-7, 4e-10, -1e-45, 0].map(joulesPerSecond)).toEqual(['10.9 mJ', '781 µJ', '999 µJ', '1.00 mJ', '0.250 µJ', '0.190 µJ', '< 0.001 µJ', '< 0.001 µJ', '0.000 µJ']);
  });
  it('口を通る空気の速さを、3 桁が読める単位で書く。向きは、字で書くので、大きさだけ', () => {
    expect([1.5, 0.257, -0.257, 0.0999, 7.9e-3, 1e-4, 9.5e-5, 2.5e-6].map(airSpeed)).toEqual(['1.50 m/s', '0.257 m/s', '0.257 m/s', '99.9 mm/s', '7.90 mm/s', '0.100 mm/s', '95.0 µm/s', '2.50 µm/s']);
  });
  it('吹いている間は「続いているとき」、後は「いま」、鳴らなければ、ずっと「鳴らない」。たたく管は、たたき終わりまで', () => {
    const at = (source: ReturnType<typeof make>, ticks: readonly number[]) => ticks.map((tick) => basisOf(source, stateOf(source.run, tick)));
    const { blowEnd, end } = STRONG.run;
    expect(at(STRONG, [0, blowEnd! - 1, blowEnd!, end])).toEqual(['lasting', 'lasting', 'now', 'now']);
    expect(at(SILENT, [0, SILENT.run.blowEnd!, SILENT.run.end])).toEqual(['silent', 'silent', 'silent']);
    expect([0, TAPPED.run.tapEnd - 1, TAPPED.run.tapEnd].map((tick) => toldOf(TAPPED, stateOf(TAPPED.run, tick)).basis)).toEqual(['struck', 'struck', 'now']);
    expect(at(TAPPED, [0, TAPPED.run.tapEnd - 1, TAPPED.run.tapEnd])).toEqual(['struck', 'struck', 'now']);
    expect(at(STRING, [0, 100])).toEqual(['now', 'now']);
  });
  it('替わりうる文を、先に全部挙げる。どの時刻の文も、その中にある', () => {
    for (const source of [WEAK, STRONG, CLOSED_STRONG, SILENT, TAPPED, STRING, make(1200, { left: 'closed', length: 1.2, decay: null })]) for (const share of [0, 0.3, 0.9, 1]) {
      const now = toldOf(source, stateOf(source.run, Math.round(source.run.end * share)));
      const all = toldIn(source, now);
      expect(all.filter(({ basis }) => basis === now.basis)).toHaveLength(1);
      expect(all.find(({ basis }) => basis === now.basis)!.sounding?.overtone).toBe(now.sounding?.overtone);
      expect(toldIn(source, null).map(({ basis }) => basis)).toEqual(all.map(({ basis }) => basis));
    }
    expect(toldIn(STRONG, null).map(({ basis, sounding }) => [basis, sounding?.overtone])).toEqual([['lasting', 2], ['now', 2]]);
    expect([soundingOf(stateOf(SILENT.run, 10)), toldIn(SILENT, null)]).toEqual([null, [{ basis: 'silent', sounding: null }]]);
  });
});
