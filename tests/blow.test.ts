// 右の開いた端に、息を当て続けた管の計算（PHY-13・PHY-14、設計書 7.3、AD-26〜AD-28）。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, breathOf, energyOf, nextMark, peakOf as headOf, pressureOf, previousMark, rangeOf, renderSound, SAMPLE_RATE, shapeOf, type StepUnit } from '../src/engine';
import { AIR_STIFFNESS } from '../src/engine/constants';
import { type Voice, voicesIn } from '../src/engine/run';
import { heardAt, pipeGain } from '../src/engine/sound';
import { blown, bodyOf, type Json, peakOf, pipe, range, readingsOf, runOf, stateOf, sumOf } from './helpers';
import { naiveBlown, spreadOf } from './naive';

const voiceOf = (json: Json): Voice => voicesIn(runOf(json))[0]!;
const CLOSED: Json = { left: 'closed' };
describe('吹く管の、刻みと鳴り終わり（AD-28、DEF-07）', () => {
  it('1 秒に 7.2 万回を目安にした、8 の倍数。64〜256 に収める。弦とたたく管の刻みは変わらない', () => {
    expect([0.2, 0.39, 0.65, 1, 1.5].map((length) => bodyOf(blown(100, { length })).cells)).toEqual([64, 80, 136, 208, 256]);
    expect(bodyOf(blown(100, { length: 1.5, temperature: -10, radius: 20, endCorrection: true })).cells).toBe(256);
    expect(1 / bodyOf(blown(100, { length: 1.5, temperature: -10, radius: 20, endCorrection: true })).tickSeconds).toBeGreaterThan(54_000);
    expect(bodyOf(pipe()).cells).toBe(112);
  });

  it.each([[0.2, 2.2], [0.5, 2.5], [10, 12], [null, 10]])('減り方 %s 秒: 吹き終わりは 2 秒、鳴り終わりは %d 秒。どの区間の長さの Step と Step Back も、吹き終わりに止まる（STP-01〜05）', (decay, seconds) => {
    const run = runOf(blown(100, { decay }));
    const { blowEnd, end, tickSeconds, roundTrip, tapEnd } = run;
    expect([blowEnd, end, tapEnd]).toEqual([Math.round(2 / tickSeconds), Math.round(seconds / tickSeconds), 0]);
    expect(blowEnd! % (roundTrip / 16)).not.toBe(0); // ふつうの目盛りには乗っていない
    for (const unit of ['eighth', 'round-trip', 'tenth'] satisfies StepUnit[]) {
      const [before, after] = [previousMark(run, blowEnd!, unit), nextMark(run, blowEnd!, unit)];
      expect(before < blowEnd! && after > blowEnd!, unit).toBe(true);
      // 0.1 秒の目盛りは、時刻 0 から数える。吹き終わりは、20 番めと重なる
      if (unit === 'tenth') expect([before, after]).toEqual([1.9, 2.1].map((time) => Math.round(time / tickSeconds)));
      else expect(after - before, unit).toBe(unit === 'eighth' ? roundTrip / 16 : roundTrip);
      expect([nextMark(run, before, unit), previousMark(run, after, unit)], unit).toEqual([blowEnd, blowEnd]);
    }
  });

  it('弦とたたく管には、吹き終わりが無い', () => {
    expect(runOf(pipe()).blowEnd).toBeNull();
  });
});

describe('息の揺れの広がり方（PHY-13、AD-27）', () => {
  it.each([7.3, 24.6, 93.2])('届く時間 %d 刻みの重みは、合計が 1、真ん中が T、0〜2T の外は 0、T を中心に前後が同じ', (delay) => {
    const weights = spreadOf(delay);
    expect(sumOf(weights)).toBeCloseTo(1, 9);
    // j 刻み後に応える重みの真ん中。刻みで計算するので、半刻みほど遅れる
    const center = weights.reduce((sum, weight, i) => sum + weight * (i + 1), 0);
    expect(center - delay).toBeGreaterThan(0.4);
    expect(center - delay).toBeLessThan(1.6);
    // 刻みの間をまっすぐ補うので、端で、頭の 0.3% まで負になる
    expect(Math.min(...weights) / Math.max(...weights)).toBeGreaterThan(-0.003);
    expect(peakOf(weights.slice(Math.ceil(2 * delay) + 2))).toBeLessThan(1e-9);
    if (delay > 90) {
      const top = weights.indexOf(Math.max(...weights));
      for (const step of range(1, 80)) expect(Math.abs(weights[top + step]! - weights[top - step]!)).toBeLessThan(0.03 * weights[top]!);
    }
  });
});

describe('波の向きと正負（PHY-13、設計書 7.3 の読み替えの表）', () => {
  // 減らない管では、波の形が変わらない。1 往復めの、まだ波が戻っていない間は、管の中の波は、息が足したものだけ
  const json = blown(100, { decay: null });
  const run = runOf(json);
  const { flow, added } = voicesIn(run)[0]!.blown!.breathing();
  const { cells, waveSpeed } = bodyOf(json);

  it('右の端で足した波は、音圧がそのままの正負で、左へ進む。空気は、口の流れと同じ向きに動く', () => {
    const state = stateOf(run, 60);
    const { forward, backward } = pressureOf(state, 0)!;
    expect(peakOf(added.subarray(0, 60))).toBeGreaterThan(0);
    for (const k of range(0, 60)) expect(backward[cells - 1 - k]).toBeCloseTo(AIR_STIFFNESS * added[59 - k]!, 12);
    expect(peakOf(forward)).toBe(0);
    // 口から入る空気の速さは c·q。左へ動いた距離だけ、変位は左（負）になる
    for (const t of [10, 30, 59]) expect(flow[t]).toBeCloseTo(waveSpeed * added[t]!, 12);
    const inward = sumOf(flow.subarray(0, 60)) * run.tickSeconds;
    const { through, total } = shapeOf(state, 0);
    // 開管では、通り抜ける流れと動きに分けて出す。合わせると、右の端の空気が、入った分だけ左へ動いている
    const moved = (tick: number): number => shapeOf(stateOf(run, tick), 0).total.at(-1)! + shapeOf(stateOf(run, tick), 0).through!.distance;
    expect(Math.sign(through!.speed)).toBe(-Math.sign(sumOf(added.subarray(0, 60))));
    expect(total).toHaveLength(cells + 1);
    expect((moved(60) - moved(0)) / -inward).toBeCloseTo(1, 1);
  });

  it('聴く音は、着いた波と返る波から求めた、外へ出る流れの変わり方。たたく管と同じ正負（PHY-08）', () => {
    const voice = voicesIn(run)[0]!;
    const gain = pipeGain(voice.body);
    /** 外へ出る流れ（÷ 2c）を、図に使う音圧だけから求める。返る波は、1 刻み後の輪にある */
    const outflow = (tick: number): number => (pressureOf(stateOf(run, tick), 0)!.forward.at(-1)! - pressureOf(stateOf(run, tick + 1), 0)!.backward.at(-1)!) / (2 * AIR_STIFFNESS);
    for (const tick of [40, 5000, 90_000, run.blowEnd! - 1, run.blowEnd!, run.blowEnd! + 1, run.blowEnd! + 5000]) expect(heardAt(voice, tick) / (gain * (outflow(tick) - outflow(tick - 1)))).toBeCloseTo(1, 6);
    // 減らない管の、吹き終わりの後では、たたく管の式（輪の N−1 番）と同じになる
    const { ring } = voice;
    for (const tick of [run.blowEnd! + 2, run.blowEnd! + 777]) expect(heardAt(voice, tick)).toBeCloseTo(gain * (ring.valueAt(tick, cells - 1) - ring.valueAt(tick - 1, cells - 1)), 9);
  });

  it('減る管の聴く音は、吹き終わりの前も後も同じ式（1 刻み後に右の端を出た波と、足した分の半分）で、1 刻みぶんの減りの段が無い', () => {
    const lossy = runOf(blown(1200, { decay: 0.2 }));
    const voice = voicesIn(lossy)[0]!;
    const outflow = (tick: number): number => {
      const made = breathOf(stateOf(lossy, tick))?.added ?? 0;
      return (made / 2 - pressureOf(stateOf(lossy, tick + 1), 0)!.backward.at(-1)!) / AIR_STIFFNESS;
    };
    const ticks = range(lossy.blowEnd! - 20, 40);
    const [heard, expected] = [ticks.map((tick) => heardAt(voice, tick)), ticks.map((tick) => pipeGain(voice.body) * (outflow(tick) - outflow(tick - 1)))];
    expect(peakOf(heard.map((value, i) => value - expected[i]!)) / peakOf(heard)).toBeLessThan(1e-8);
  });

  it('右の端に着いた波は、正負が逆になり、息が足した分を加えて返る（UI-10）', () => {
    const strong = runOf(blown(500));
    const { added: made } = voicesIn(strong)[0]!.blown!.breathing();
    const [from, to] = [90_000, 90_000 + 2 * strong.roundTrip];
    const found = arrivalsOf(strong, from, to).filter(({ end }) => end === 'right');
    expect(found.length).toBeGreaterThan(2);
    for (const { tick, incoming, outgoing } of found) {
      expect(outgoing).toBe(-incoming + AIR_STIFFNESS * made[tick]!);
      expect(incoming).toBe(pressureOf(stateOf(strong, tick), 0)!.forward.at(-1));
      // 減りとならしの 1 刻みぶんだけ違う
      expect(Math.abs(outgoing - pressureOf(stateOf(strong, tick + 1), 0)!.backward.at(-1)!)).toBeLessThan(0.01 * Math.abs(incoming));
    }
    for (const { incoming, outgoing } of arrivalsOf(strong, from, to).filter(({ end }) => end === 'left')) expect(outgoing).toBe(-incoming);
    const later = arrivalsOf(strong, strong.blowEnd!, strong.blowEnd! + strong.roundTrip).filter(({ end }) => end === 'right');
    expect(later.length).toBeGreaterThan(0);
    for (const { incoming, outgoing } of later) expect(outgoing).toBe(-incoming);
  });
});

describe('控えから求めた値（ENG-04・ENG-05・ENG-08、STP-03、AD-26）', () => {
  it.each<[string, Json]>([['開管 500 Pa', blown(500)], ['短く早く減る閉管 1200 Pa', blown(1200, { length: 0.3, left: 'closed', decay: 0.2 })]])('%s: 1 刻みずつ進めた素朴な計算と合う。吹き終わりの後も', (_, json) => {
    const { body, ring, blown: own } = voiceOf(json);
    const { ticks, delay } = body.blow!;
    const until = ticks + 3 * 2 * body.cells;
    const naive = naiveBlown(body, spreadOf(delay), until);
    const { flow, added } = own!.breathing();
    const top = peakOf(flow);
    expect(top).toBeGreaterThan(0.5);
    let [offFlow, offAdded] = [0, 0];
    for (let t = 0; t < ticks; t++) {
      offFlow = Math.max(offFlow, Math.abs(flow[t]! - naive.flow[t]!));
      offAdded = Math.max(offAdded, Math.abs(added[t]! - naive.added[t]!));
    }
    expect(offFlow / top).toBeLessThan(1e-8);
    expect(offAdded / peakOf(added)).toBeLessThan(1e-8);
    for (const tick of [0, 1, 50, 2 * body.cells, 2 * body.cells + 1, 30_011, 100_000, ticks - 1, ticks, ticks + 1, until]) {
      const [found, exact] = [ring.valuesAt(tick), naive.rings(tick)];
      expect(peakOf(found.map((value, i) => value - exact[i]!)), String(tick)).toBeLessThan(1e-8 * (top / body.waveSpeed));
    }
  });

  it('どの順で時刻を移っても、別に作った計算でも、ビットまで同じ', () => {
    for (const json of [blown(500), blown(100, CLOSED)]) {
      const [one, other] = [runOf(json), runOf(json)];
      const stop = one.blowEnd!;
      const ticks = [0, 1, 159, 160, 161, 70_000, stop - 1, stop, stop + 1, stop + 160, one.end];
      const kept = ticks.map((tick) => readingsOf(stateOf(one, tick)));
      [...ticks].reverse().forEach((tick, i) => expect(readingsOf(stateOf(other, tick))).toEqual(kept[ticks.length - 1 - i]));
      const { ring } = voicesIn(other)[0]!;
      for (const tick of [70_003, stop, stop + 1]) expect(Array.from(ring.valuesAt(tick), (_, place) => ring.valueAt(tick, place))).toEqual([...ring.valuesAt(tick)]);
    }
  });

  it('吹き終わりが、往復のちょうど境目でも、途中でも、輪と音がつながる', () => {
    const lengths = range(0, 400).map((i) => 0.39 + i * 1e-5);
    const offsetOf = (length: number): number => {
      const run = runOf(blown(500, { length }));
      return run.blowEnd! % run.roundTrip;
    };
    const exact = lengths.find((length) => offsetOf(length) === 0);
    expect(exact).toBeDefined();
    for (const length of [exact!, 0.39]) {
      const run = runOf(blown(500, { length }));
      const voice = voicesIn(run)[0]!;
      const stop = run.blowEnd!;
      const topIn = (from: number, to: number): number => peakOf(range(Math.round(from / run.tickSeconds), Math.round((to - from) / run.tickSeconds)).map((tick) => heardAt(voice, tick)));
      expect(topIn(1.9997, 2.0003) / topIn(1.99, 1.9995)).toBeLessThan(1.02);
      expect(Math.abs(energyOf(stateOf(run, stop + 1), 0).total / energyOf(stateOf(run, stop), 0).total - 1)).toBeLessThan(0.001);
    }
  });

  it('開管を通り抜けた距離は、速さを 1 刻みずつ足したものと合う（AD-14）', () => {
    for (const decay of [0.5, null]) {
      const run = runOf(blown(1200, { decay }));
      const at = (tick: number) => shapeOf(stateOf(run, tick), 0).through!;
      for (const from of [0, 5000, run.blowEnd! - 200]) {
        // 速さは、1 刻みの間に、まっすぐ変わるとみなす
        let sum = 0;
        for (let tick = from; tick < from + 400; tick++) sum += ((at(tick).speed + at(tick + 1).speed) / 2) * run.tickSeconds;
        const top = Math.max(...range(from, 40, 10).map((tick) => Math.abs(at(tick).speed)));
        expect(Math.abs(at(from + 400).distance - at(from).distance - sum), `${decay} ${from}`).toBeLessThan(1e-3 * top * 400 * run.tickSeconds);
      }
    }
    expect(shapeOf(stateOf(runOf(blown(100, CLOSED)), 5000), 0).through).toBeNull();
  });

  it('閉じた左の端は動かず、送り込んで押された分も無い', () => {
    const run = runOf(blown(500, CLOSED));
    for (const tick of [300, 90_000, run.blowEnd! + 100]) {
      const { total } = shapeOf(stateOf(run, tick), 0);
      expect(Math.abs(total[0]!)).toBeLessThan(1e-12 * peakOf(total) + 1e-18);
    }
  });
});

describe('音（PHY-08、ENG-03・ENG-04）', () => {
  it('吹き終わりをまたいで、128 個ずつ作っても、まとめて作っても、ビットまで同じ', () => {
    const [run, other] = [runOf(blown(500)), runOf(blown(500))];
    const first = 2 * SAMPLE_RATE - 640;
    const whole = renderSound(run, first, 1280);
    expect(peakOf(whole)).toBeGreaterThan(0.1);
    for (const i of range(0, 10).reverse()) expect(renderSound(other, first + 128 * i, 128)).toEqual(whole.slice(128 * i, 128 * (i + 1)));
  });

  it('頭は、鳴り始めから吹き終わりまでの、刻みごとの値の頭。後は超えない（AUD-03）', () => {
    for (const json of [blown(100), blown(1200, CLOSED)]) {
      const run = runOf(json);
      const voice = voicesIn(run)[0]!;
      const during = peakOf(range(0, run.blowEnd! + 1).map((tick) => heardAt(voice, tick)));
      expect(headOf(run)).toBe(during);
      expect(peakOf(range(run.blowEnd! + 1, 3 * run.roundTrip).map((tick) => heardAt(voice, tick)))).toBeLessThan(during);
    }
  });

  it('1 秒の波形で、たたいた音は消え、吹いた音は続く（UI-07）', () => {
    const sizeAt = (json: Json, seconds: number): number => peakOf(renderSound(runOf(json), seconds * SAMPLE_RATE, 480));
    expect(sizeAt(pipe(), 0.9) / sizeAt(pipe(), 0)).toBeLessThan(1e-4);
    expect(sizeAt(blown(), 0.9) / sizeAt(blown(), 0.5)).toBeGreaterThan(0.95);
  });
});

describe('直近の 1 周期で動いた範囲（UI-06）', () => {
  const CASES: [string, Json, number][] = [
    ['標準の開管 100 Pa', blown(), 0.015], ['開管 1200 Pa', blown(1200), 0.01], ['閉管 500 Pa', blown(500, CLOSED), 0.01],
    ['いちばん早く減る閉管', blown(1200, { ...CLOSED, length: 1.5, temperature: -10, radius: 20, endCorrection: true, decay: 0.2 }), 0.1],
  ];
  it.each(CASES)('%s: 鳴り始め・途中・吹き終わりをまたぐ所で、すべての刻みで求めた範囲と合う', (_, json, allowed) => {
    const run = runOf(json);
    const stop = run.blowEnd!;
    const period = Math.round(1 / run.bodies[0]!.fundamental / run.tickSeconds);
    for (const tick of [Math.round(0.4 * period), Math.round(0.03 * stop), Math.round(0.7 * stop), stop, stop + Math.round(0.3 * period), stop + 3 * period]) {
      const totals = range(Math.max(0, tick - period + 1), Math.min(period, tick + 1)).map((time) => pressureOf(stateOf(run, time), 0)!.total);
      const { low, high } = rangeOf(run, tick, 0);
      const exact = { low: low.map((_value, i) => Math.min(...totals.map((total) => total[i]!))), high: high.map((_value, i) => Math.max(...totals.map((total) => total[i]!))) };
      const width = Math.max(...exact.high.map((value, i) => value - exact.low[i]!));
      const miss = Math.max(peakOf(exact.low.map((value, i) => value - low[i]!)), peakOf(exact.high.map((value, i) => value - high[i]!)));
      expect(miss / width, String(tick)).toBeLessThan(allowed);
      // いまの形は、いつも範囲の中にある
      expect(totals.at(-1)!.every((value, i) => value >= low[i]! && value <= high[i]!)).toBe(true);
    }
  });
});
