// 吹く管の、続いている音の値と、鳴らないとき（PHY-10・PHY-14〜16、設計書 7.5、AD-29、P56〜P58）。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, breathOf, breathRangeOf, harmonicsOf, peakOf as headOf, rangeOf, renderSound, type Run, soundingOf, steadyOf } from '../src/engine';
import { BREATH_FADE } from '../src/engine/constants';
import { partOf } from '../src/engine/parts';
import { voicesIn } from '../src/engine/run';
import { heardAt } from '../src/engine/sound';
import { strongestOf } from '../src/engine/steady';
import { blown, type Json, peakOf, pipe, range, readingsOf, runOf, stateOf, string } from './helpers';
import { listen } from './listen';
import { naiveBlown, spreadOf } from './naive';

const CLOSED: Json = { left: 'closed' };
const steadyIn = (json: Json) => steadyOf(runOf(json))!;
const cents = (ratio: number): number => 1200 * Math.log2(ratio);
const toDecibels = (sizes: readonly number[]): number[] => sizes.map((size) => 20 * Math.log10(size / Math.max(...sizes)));
/** 聴く音から、いちばん強く聴こえる周波数を、見込みの近くで細かく探す。エンジンの測り方（位相の進み）とは別の道 */
function pitchHeard(run: Run, near: number, from: number, seconds: number): number {
  let [center, step] = [near, near * 0.002];
  for (let i = 0; i < 12; i++) {
    const sizes = listen(run, [center - step, center, center + step], from, seconds).map(({ size }) => size) as [number, number, number];
    const shift = (sizes[0] - sizes[2]) / (2 * (sizes[0] - 2 * sizes[1] + sizes[2]));
    center += Math.max(-1, Math.min(1, shift)) * step;
    step /= 2;
  }
  return center;
}

describe('続いている音（PHY-14・PHY-15）', () => {
  /** 設計の試作で測った値（設計書 付録 F.2・F.7）。強さ、管の倍音、高さ、足す分・口の渦・管の中（µW） */
  const TABLE: [string, Json, number, number, number, number, number][] = [
    ['標準の開管 100 Pa', blown(100), 1, 435.2, 780.9, 561.1, 219.7],
    ['開管 500 Pa', blown(500), 2, 873.6, 10914, 9041, 1874],
    ['開管 1200 Pa', blown(1200), 3, 1310.7, 40176, 33765, 6409],
    ['標準の閉管 100 Pa', blown(100, CLOSED), 1, 222.8, 230.8, 143.0, 87.7],
    ['閉管 500 Pa', blown(500, CLOSED), 3, 661.0, 8015, 6656, 1359],
    ['閉管 1200 Pa', blown(1200, CLOSED), 5, 1098.6, 34826, 29859, 4965],
  ];
  it.each(TABLE)('%s: 鳴る倍音・高さ・エネルギーの出入り', (_, json, overtone, pitch, fed, vortex, inside) => {
    const { sound, trend, lost, ...steady } = steadyIn(json);
    expect([sound!.overtone, trend]).toEqual([overtone, 'steady']);
    expect(sound!.pitch).toBeCloseTo(pitch, 0);
    for (const [found, known] of [[steady.fed, fed], [lost.vortex, vortex], [lost.pipe, inside]] as const) expect((found * 1e6) / known).toBeCloseTo(1, 2);
  });

  it.each(TABLE)('%s: 高さと倍音の大きさは、聴く音から別に測ったものと合う', (_, json, overtone) => {
    const run = runOf(json);
    const { pitch, levels, frequencies } = steadyOf(run)!.sound!;
    const base = pitch / overtone;
    expect(Math.abs(cents(pitchHeard(run, pitch, 1.5, 0.48) / pitch))).toBeLessThan(0.1);
    frequencies.forEach((hertz, i) => expect(hertz).toBeCloseTo((i + 1) * base, 9));
    const heard = toDecibels(listen(run, frequencies, 1.98 - 16 / base, 16 / base).map(({ size }) => size));
    // −80 dB より小さいものは、窓の取り方で変わる
    levels.forEach((level, i) => (level > -80 ? expect(heard[i], `${i + 1} 倍音`).toBeCloseTo(level, 1) : expect(heard[i]).toBeLessThan(-80)));
  });

  it.each([['開管', 100, {}], ['開管', 500, {}], ['閉管', 100, CLOSED], ['閉管', 500, CLOSED]] as const)('%s %d Pa: 息が足す分と、失われる分が、1%% の中で釣り合う。管の中の分は、倍音ごとのエネルギーと減る速さから、別に求める', (_, pressure, changes) => {
    const run = runOf(blown(pressure, changes));
    const { body, ring } = voicesIn(run)[0]!;
    const { fed, lost, sound } = steadyOf(run)!;
    const { cells, turnSign, stiffness, length, smoothing, logGain, tickSeconds } = body;
    const size = 2 * cells;
    const end = Math.round(1.98 / tickSeconds);
    const trip = size * tickSeconds;
    /** 1 秒に失われるエネルギー。1 周期の 8 か所の平均 */
    let inside = 0;
    for (const k of range(0, 8)) {
      const values = ring.valuesAt(end - Math.round((k * sound!.overtone) / 8 / sound!.pitch / tickSeconds));
      for (const n of range(0, size)) {
        const phase = (Math.PI * (2 * n + (turnSign === 1 ? 0 : 1))) / size;
        let [re, im] = [0, 0];
        values.forEach((value, i) => {
          re += value * Math.cos(phase * i);
          im += value * Math.sin(phase * i);
        });
        const rate = (2 * (smoothing * (1 - Math.cos(phase)) - logGain)) / trip;
        inside += (rate * ((re ** 2 + im ** 2) / size) * stiffness * (length / cells)) / 8;
      }
    }
    expect((lost.vortex + inside) / fed).toBeGreaterThan(0.99);
    expect((lost.vortex + inside) / fed).toBeLessThan(1.01);
    expect(lost.pipe / inside).toBeCloseTo(1, 1);
  });

  it('続いている間は、聴く音の大きさも高さも変わらない。標準の開管は 0.3 秒ほどで育つ', () => {
    const run = runOf(blown());
    const { sound, grownTick } = steadyOf(run)!;
    const sizeAt = (from: number): number => listen(run, [sound!.pitch], from, 0.2)[0]!.size;
    expect(sizeAt(1.0) / sizeAt(1.7)).toBeCloseTo(1, 3);
    expect(grownTick! * run.tickSeconds).toBeGreaterThan(0.2);
    expect(grownTick! * run.tickSeconds).toBeLessThan(0.4);
    // 育った所の前は 9 割に足りず、後は足りる
    const own = (from: number): number => listen(run, [sound!.pitch], from, 0.02)[0]!.size / sizeAt(1.7);
    expect(own(grownTick! * run.tickSeconds - 0.03)).toBeLessThan(0.9);
    expect(own(grownTick! * run.tickSeconds + 0.01)).toBeGreaterThan(0.9);
  });

  it('管の中の音圧の頭は、続いている 1 周期の、どの場所の音圧も超えない（付録 F.4: 100 Pa で約 210 Pa、500 Pa で約 540 Pa）', () => {
    expect([100, 500].map((pressure) => Math.round(steadyIn(blown(pressure)).pressure / 10) * 10)).toEqual([210, 540]);
  });

  it('測る所の終わりは、息が弱まり始める直前。続いている音の大きさは、その前後で変わらず、その後に弱まる', () => {
    for (const json of [blown(), blown(500, CLOSED), blown(300, { length: 1.1 })]) {
      const run = runOf(json);
      const { tick } = steadyOf(run)!;
      expect(Number.isInteger(tick)).toBe(true);
      expect(Math.abs((run.blowEnd! - tick) * run.tickSeconds - BREATH_FADE)).toBeLessThan(1.001 * run.tickSeconds);
      // 息が足す音圧の頭。測る所の終わりまでは変わらず、吹き終わりの直前には、ほとんど無い
      const pushOver = (from: number, count: number): number => Math.max(...range(from, count).map((at) => Math.abs(breathOf(stateOf(run, at))!.added)));
      const trip = Math.round(run.roundTrip);
      expect(pushOver(tick - trip, trip) / pushOver(tick - 9 * trip, trip)).toBeCloseTo(1, 2);
      expect(pushOver(run.blowEnd! - 5, 5) / pushOver(tick - trip, trip)).toBeLessThan(0.05);
    }
  });

  it('何度呼んでも同じもので、書き換えられない。弦とたたく管では null（ENG-08）', () => {
    const run = runOf(blown());
    const steady = steadyOf(run)!;
    expect(steadyOf(run)).toBe(steady);
    expect([steady, steady.lost, steady.sound, steady.sound!.levels, steady.sound!.frequencies].every(Object.isFrozen)).toBe(true);
    expect(steadyOf(runOf(blown()))).toEqual(steady);
    for (const json of [string(), pipe()]) {
      expect(steadyOf(runOf(json))).toBeNull();
      expect(soundingOf(stateOf(runOf(json), 1000))).toBeNull();
    }
  });
});

describe('倍音（PHY-10、TST-02）', () => {
  const quietest = (levels: readonly number[], numbers: readonly number[]): number => Math.min(...numbers.map((n) => levels[n - 1]!));
  const loudest = (levels: readonly number[], numbers: readonly number[]): number => Math.max(...numbers.map((n) => levels[n - 1]!));
  const without = (numbers: readonly number[]): number[] => range(1, 12).filter((n) => !numbers.includes(n));

  it.each<[string, Json, number[], number[]]>([
    ['開管 500 Pa（2 倍音で鳴る）', blown(500), [2, 4, 6], [2, 4, 6, 8, 10, 12]],
    ['閉管 500 Pa（3 倍音で鳴る）', blown(500, CLOSED), [3, 9], [3, 6, 9, 12]],
  ])('%s: 鳴っている倍音の整数倍だけが残り、ほかは、吹いている間は −100 dB 以下、後は −70 dB 以下', (_, json, loud, multiples) => {
    const run = runOf(json);
    const [during, after] = [run.blowEnd! - 1, run.blowEnd!].map((tick) => harmonicsOf(stateOf(run, tick)).bodies[0]!.levels) as [readonly number[], readonly number[]];
    for (const levels of [during, after]) expect(quietest(levels, loud)).toBeGreaterThan(-25);
    expect(loudest(during, without(multiples))).toBeLessThan(-100);
    expect(loudest(after, without(multiples))).toBeLessThan(-70);
    expect(loudest(during, [loud[0]!])).toBe(0);
  });

  it('閉管では、吹いても偶数倍音が出ない。奇数倍音は残る', () => {
    const { levels } = steadyIn(blown(100, CLOSED)).sound!;
    // 息の分かれ方が左右で同じでないので、ごくわずかに出る（−60 dB ほど）
    expect(loudest(levels, [2, 4, 6, 8, 10, 12])).toBeLessThan(-55);
    expect(quietest(levels, [1, 3, 5, 7])).toBeGreaterThan(-40);
  });

  it('吹いている間は、いつも同じ値で、吹き終わりの値だと知らせる。後は、その時刻の輪から測る', () => {
    const run = runOf(blown(500));
    const { sound } = steadyOf(run)!;
    for (const tick of [0, 100, 90_000, run.blowEnd! - 1]) {
      const state = stateOf(run, tick);
      expect(harmonicsOf(state)).toEqual({ tick: run.blowEnd, bodies: [{ levels: sound!.levels, frequencies: sound!.frequencies }], centroid: sound!.centroid });
      expect(soundingOf(state)).toEqual({ pitch: sound!.pitch, overtone: 2 });
    }
    const [stop, later] = [stateOf(run, run.blowEnd!), stateOf(run, run.blowEnd! + 20_000)];
    const { fundamental } = run.bodies[0]!;
    expect(harmonicsOf(stop)).toMatchObject({ tick: run.blowEnd, bodies: [{ frequencies: range(1, 12).map((n) => n * fundamental) }] });
    expect(harmonicsOf(later).tick).toBe(run.blowEnd! + 20_000);
    expect(soundingOf(stop)).toEqual({ pitch: 2 * fundamental, overtone: 2 });
    // 息が弱まる 20 ミリ秒の間に、高い倍音から減り始める（2 倍音に対して、4 倍音で 1.2 dB、6 倍音で 3.3 dB）。それより大きな段は無い
    const changes = [2, 4, 6].map((n) => harmonicsOf(stop).bodies[0]!.levels[n - 1]! - sound!.levels[n - 1]!);
    expect(changes.map((change) => Math.round(change * 10) / 10)).toEqual([0, -1.2, -3.3]);
  });

  it('13 倍音以上で鳴るときは、それを 0 dB とする。1〜12 倍音は、どれも 0 dB にならない（P56）', () => {
    const run = runOf(blown(1200, { ...CLOSED, length: 1.2, decay: null }));
    const { sound } = steadyOf(run)!;
    expect(sound!.overtone).toBe(17);
    const base = sound!.pitch / 17;
    const heard = toDecibels(listen(run, range(1, 40).map((n) => n * base), 1.98 - 16 / base, 16 / base).map(({ size }) => size));
    expect(heard[16]).toBe(0);
    expect(peakOf(sound!.levels.map((level, i) => (level > -80 ? level - heard[i]! : 0)))).toBeLessThan(0.5);
    for (const tick of [100, run.blowEnd!, run.end]) {
      const { bodies, centroid } = harmonicsOf(stateOf(run, tick));
      expect(bodies[0]!.levels).toHaveLength(12);
      expect(Math.max(...bodies[0]!.levels)).toBeLessThan(-40);
      expect(cents(centroid! / sound!.pitch)).toBeCloseTo(0, -2);
      expect(soundingOf(stateOf(run, tick))!.overtone).toBe(17);
    }
  });

  it('いちばん強い倍音は、口の流れの大きさで選ぶ。6 倍音のほうが強く聴こえる輪でも、流れの大きい 2 倍音とする', () => {
    for (const [changes, turns] of [[{}, 1], [CLOSED, 2]] as const) {
      const { body } = voicesIn(runOf(blown(500, changes)))[0]!;
      const [low, high] = turns === 1 ? [2, 6] : [3, 9];
      const size = 2 * body.cells;
      const ring = Float64Array.from({ length: size }, (_, i) => Math.cos((2 * Math.PI * low * i) / (turns * size) + 1) + 0.6 * Math.cos((2 * Math.PI * high * i) / (turns * size)));
      const flowOf = (n: number): number => Math.hypot(partOf(body, ring, n).cosine, partOf(body, ring, n).sine);
      expect(high * flowOf(high)).toBeGreaterThan(1.5 * low * flowOf(low)); // 聴く音の大きさは、番号を掛けたもの
      expect(strongestOf(body, ring)).toBe(low);
    }
  });
});

describe('吹き終わりの後（PHY-14）', () => {
  it.each<[string, Json, number]>([['開管 100 Pa', blown(100), 1], ['開管 500 Pa', blown(500), 2], ['閉管 500 Pa', blown(500, CLOSED), 3]])('%s: 減り方の秒数で小さくなり、高さは、管の倍音に 1 セントまで合う', (_, json, overtone) => {
    const run = runOf(json);
    const { body, ring } = voicesIn(run)[0]!;
    const { fundamental } = run.bodies[0]!;
    const from = run.blowEnd! * run.tickSeconds + 0.002;
    expect(Math.abs(cents(pitchHeard(run, overtone * fundamental, from, 0.2) / (overtone * fundamental)))).toBeLessThan(1);
    // 吹いている間の高さは、管の倍音とは違う（閉管 500 Pa で、いちばん近くて 2.4 セント）
    expect(Math.abs(cents(steadyOf(run)!.sound!.pitch / (overtone * fundamental)))).toBeGreaterThan(2);
    const sizeAt = (tick: number): number => Math.hypot(partOf(body, ring.valuesAt(tick), overtone).cosine, partOf(body, ring.valuesAt(tick), overtone).sine);
    const rate = (body.smoothing * (1 - Math.cos((Math.PI * overtone * (body.turnSign === 1 ? 2 : 1)) / (2 * body.cells))) - body.logGain) / (run.roundTrip * run.tickSeconds);
    const seconds = (run.end - run.blowEnd!) * run.tickSeconds;
    expect(Math.log(sizeAt(run.end) / sizeAt(run.blowEnd!)) / (-rate * seconds)).toBeCloseTo(1, 6);
    if (overtone === 1) expect(20 * Math.log10(sizeAt(run.end) / sizeAt(run.blowEnd!))).toBeCloseTo(-60, 1);
  });
});

describe('鳴らないとき（PHY-16・UI-20、P53・P58）', () => {
  const quiet: [string, Json][] = [
    ['標準の開管 40 Pa', blown(40)], ['標準の開管 57 Pa', blown(57)],
    ...[20, 100, 500, 1200].map((pressure): [string, Json] => [`1.5 m の開管 ${pressure} Pa`, blown(pressure, { length: 1.5 })]),
  ];
  it.each(quiet)('%s: 鳴り終わりまで、高さも倍音も重心も無い', (_, json) => {
    const run = runOf(json);
    const steady = steadyOf(run)!;
    expect(steady.sound).toBeNull();
    expect(steady.speed).toBeLessThan(0.01);
    expect(steady.grownTick).toBeNull();
    for (const tick of [0, 50_000, run.blowEnd!, run.end]) {
      const state = stateOf(run, tick);
      expect(soundingOf(state)).toBeNull();
      expect(harmonicsOf(state)).toEqual({
        tick: Math.max(tick, run.blowEnd!), centroid: null,
        bodies: [{ levels: range(0, 12).map(() => -180), frequencies: range(1, 12).map((n) => n * run.bodies[0]!.fundamental) }],
      });
    }
  });

  it('強くするか、短くすると鳴る', () => {
    for (const json of [blown(60), blown(100, { length: 0.65 }), blown(1200, { length: 1.5, decay: 2 })]) expect(steadyIn(json).sound).not.toBeNull();
  });

  it('57 Pa は、育っているが 2 秒では足りない。40 Pa は、育たない。音は、ふつうの音よりずっと小さい', () => {
    expect([57, 40].map((pressure) => steadyIn(blown(pressure))).map(({ trend, isGaining }) => [trend, isGaining])).toEqual([['growing', true], ['fading', false]]);
    const run = runOf(blown(40));
    expect(peakOf(range(0, 5000, 20).map((tick) => heardAt(voicesIn(run)[0]!, tick)))).toBeLessThan(0.0041);
  });

  it('消えた揺れの丸めの誤差を、育っているとは言わない（2C-01）。1 刻みずつの計算では、減り続けている', () => {
    const sizeOf = (flow: Float64Array, to: number, width: number): number => Math.sqrt(flow.slice(to - width, to).reduce((sum, value) => sum + value * value, 0) / width);
    const json = blown(40, { decay: 0.2 });
    const run = runOf(json);
    const { body, blown: own } = voicesIn(run)[0]!;
    const { tick, speed, trend, isGaining } = steadyOf(run)!;
    const [width, back] = [2 * 8 * body.cells, Math.round(0.2 / run.tickSeconds)];
    const { flow } = own!.breathing();
    const naive = naiveBlown(body, spreadOf(body.blow!.delay), tick).flow;
    expect([sizeOf(flow, tick, width) > 1000 * sizeOf(flow, tick - back, width), trend]).toEqual([true, 'growing']); // 製品の計算では、終わりに、丸めの誤差が残る
    expect(sizeOf(naive, tick, width)).toBeLessThan(0.1 * sizeOf(naive, tick - back, width));
    expect([speed < 1e-12, isGaining]).toEqual([true, false]);
    for (const each of [blown(100, { length: 0.2, decay: 0.2 }), blown(980, { length: 1, decay: 0.2, radius: 20, temperature: -10, endCorrection: true }), blown(140, { length: 0.2, radius: 20, endCorrection: true })]) {
      const { sound, speed: left, isGaining: gains } = steadyIn(each);
      expect([sound, left < 1e-9, gains], JSON.stringify(each)).toEqual([null, true, false]);
    }
  });

  it('育つか育たないかは、足す分と失われる分の大小のとおり。ゆっくり育つものも（2D-01）', () => {
    for (const [pressure, wanted] of [[54.4, false], [54.45, true], [54.5, true]] as const) {
      const { isGaining, fed, lost, trend } = steadyIn(blown(pressure));
      expect([isGaining, fed > lost.vortex + lost.pipe, trend]).toEqual([wanted, wanted, 'steady']);
    }
    // 初めの揺れが消えながら、別の倍音が育つ所。0.2 秒前より小さいが、足す分のほうが多い
    const { isGaining, trend } = steadyIn(blown(172.5, { length: 0.2, decay: 10, radius: 20 }));
    expect([isGaining, trend]).toEqual([true, 'fading']);
  });

  it('1 m・80 Pa の開管は、鳴るが、2 秒の終わりでも育っている', () => {
    const { sound, trend, grownTick, fed, lost } = steadyIn(blown(80, { length: 1 }));
    expect([sound !== null, trend, grownTick]).toEqual([true, 'growing', null]);
    expect(fed / (lost.vortex + lost.pipe)).toBeGreaterThan(1.05); // 釣り合っていない
  });
});

/** 中の数の全部 */
function numbersIn(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  if (value instanceof Float64Array) return [...value];
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(numbersIn) : [];
}
describe('範囲の端どうしの組み合わせ（DEF-07、32 通り）', () => {
  const airs: Json[] = [{ temperature: -10, radius: 20, endCorrection: true }, { temperature: 40, radius: 5, endCorrection: false }];
  const ends = [0.2, 1.5].flatMap((length) => ['open', 'closed'].flatMap((left) => [0.2, null].flatMap((decay) => airs.map((air): Json => ({ length, left, decay, ...air })))));
  it.each([20, 1200])('%d Pa: どの読み出しも、音も、有限の値になる（ENG-07）', (pressure) => {
    expect(ends).toHaveLength(16);
    for (const changes of ends) {
      const run = runOf(blown(pressure, changes));
      const stop = run.blowEnd!;
      const found = [steadyOf(run), headOf(run), renderSound(run, 96_000 - 64, 128), arrivalsOf(run, stop - run.roundTrip, stop + run.roundTrip)];
      const moments = [0, 1, Math.round(stop / 2), stop - 1, stop, run.end].map((tick) => {
        const state = stateOf(run, tick);
        return [readingsOf(state), soundingOf(state), breathOf(state), breathRangeOf(run, tick), rangeOf(run, tick, 0)];
      });
      const numbers = numbersIn([found, moments]);
      expect(numbers.length).toBeGreaterThan(5000);
      expect(numbers.every(Number.isFinite), JSON.stringify(changes)).toBe(true);
      expect(headOf(run)).toBeGreaterThan(0);
    }
  });
});
