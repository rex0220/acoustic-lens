import { describe, expect, it } from 'vitest';
import { harmonicsOf, renderSound, SAMPLE_RATE } from '../src/engine';
import { partOf } from '../src/engine/parts';
import { snapshotOf } from '../src/engine/run';
import { CORNERS, HARDEST, type Json, pipe, range, runOf, stateOf, string } from './helpers';
import { heardSizes, levelsOf, measure } from './listen';

/** 損失 0 の弦の、左の端にかかる力の n 倍音の大きさ（N） */
const force = (length: number, tension: number, at: number, n: number): number => (2 * tension * 0.003 * Math.abs(Math.sin(n * Math.PI * at))) / (n * Math.PI * length * at * (1 - at));
/** 波の速さの式から求めた基音（Hz） */
const pitchOf = (json: Json): number => {
  if (json.type === 'string') return Math.sqrt((json.tension as number) / 0.000986) / (2 * (json.length as number));
  const ends = json.left === 'open' ? 2 : 1;
  const length = (json.length as number) + (json.endCorrection ? 0.6127 * ends * (json.radius as number) / 1000 : 0);
  return Math.sqrt(1.4 * 287.053 * ((json.temperature as number) + 273.15)) / ((json.left === 'open' ? 2 : 4) * length);
};

describe('聴く音から測った大きさ（ENG-05、PHY-04・08、TST-02）', () => {
  it.each([[1.5, 20], [1.5, 150], [0.65, 80.65], [0.325, 80.65], [0.2, 20], [0.2, 150]])('損失 0 の弦 %d m・%d N の 1〜12 倍音が、理論 sin(nπx₀)/n と 0.02 以内で合う', (length, tension) => {
    for (const at of [5, 10, 20, 23, 100 / 3, 50]) {
      const run = runOf(string({ length, tension, decay: null, pluck: { at, height: 3 } }));
      const theory = range(1, 12).map((n) => force(length, tension, at / 100, n));
      const top = Math.max(...theory);
      const heard = heardSizes(run);
      heard.forEach((size, i) => {
        expect(Math.abs(size - theory[i]!) / top, `${at}% の ${i + 1} 倍音`).toBeLessThan(0.005);
        if (theory[i]! / top < 1e-9) expect(20 * Math.log10(size / top), `${at}% で消える ${i + 1} 倍音`).toBeLessThan(-75);
      });
      // 輪から求めた倍音（画面に出す値）も、同じ音のもの
      const shown = harmonicsOf(stateOf(run, 0)).bodies[0]!.levels;
      levelsOf(heard).forEach((level, i) => { if (level > -60) expect(Math.abs(shown[i]! - level)).toBeLessThan(1e-9); });
    }
  });

  it('「減らない」管でも、輪から求めた倍音と、聴く音から測った倍音が合う', () => {
    for (const left of ['open', 'closed']) {
      const run = runOf(pipe({ left, decay: null }));
      const heard = levelsOf(heardSizes(run, (run.tapEnd + run.roundTrip) * run.tickSeconds));
      const shown = harmonicsOf(stateOf(run, run.tapEnd)).bodies[0]!.levels;
      heard.forEach((level, i) => { if (level > -60) expect(Math.abs(shown[i]! - level)).toBeLessThan(1e-9); });
    }
  });
});

describe('聴く音から測った高さと減り方（ENG-05、PHY-03・06・11）', () => {
  it.each([['弦', CORNERS.slice(0, 24)], ['開管', CORNERS.filter(({ left }) => left === 'open')], ['閉管', CORNERS.filter(({ left }) => left === 'closed')]])('範囲の端の%sの全部で、基音は 1 セント以内、減り方は指定の 100 分の 1 以内', (_, corners) => {
    let worst = 0;
    for (const json of corners) {
      const run = runOf(json);
      const [{ cents, rate }] = measure(run, [1]) as [{ cents: number; rate: number }];
      const error = cents + 1200 * Math.log2(run.bodies[0]!.fundamental / pitchOf(json));
      worst = Math.max(worst, Math.abs(error));
      const wanted = json.decay === null ? 0 : Math.log(1000) / (json.decay as number);
      if (wanted === 0) expect(Math.abs(rate)).toBeLessThan(1e-6);
      else expect(Math.abs(rate / wanted - 1), JSON.stringify(json)).toBeLessThan(0.01);
    }
    expect(worst).toBeLessThan(0.03); // 約束は 1 セント。測った最大は 0.020（設計書 付録 A.4）
  });

  it('基音は、指定した秒数で 60 dB 小さくなる', () => {
    for (const json of [string({ decay: 1 }), string(), pipe(), pipe({ left: 'closed', decay: 2 })]) {
      const run = runOf(json);
      const decay = json.decay as number;
      const start = (run.tapEnd + run.roundTrip) * run.tickSeconds;
      const span = 0.6 * decay;
      const later = Math.round(span / (2 * run.roundTrip * run.tickSeconds)) * 2 * run.roundTrip * run.tickSeconds;
      const drop = 20 * Math.log10(heardSizes(run, start + later)[0]! / heardSizes(run, start)[0]!);
      expect(drop / ((-60 * later) / decay)).toBeCloseTo(1, 3);
    }
  });

  it('標準の弦と管では、高い倍音も、式の速さと 1% 以内で減る', () => {
    for (const [json, harmonics] of [[string(), [1, 2, 3, 5, 7, 9, 11, 12]], [pipe(), [1, 2, 3, 5, 7, 9, 11, 12]], [pipe({ left: 'closed' }), [1, 3, 5, 7, 9, 11]]] as const) {
      const run = runOf(json);
      const trip = run.roundTrip * run.tickSeconds;
      measure(run, harmonics).forEach(({ cents, rate }, i) => {
        const relative = ((harmonics[i]! ** 2 - 1) * (run.bodies[0]!.fundamental * trip) ** 2) * (json.damping as number);
        expect(Math.abs(rate / ((Math.log(1000) / (json.decay as number)) * (1 + relative)) - 1), `${harmonics[i]} 倍音`).toBeLessThan(0.01);
        expect(Math.abs(cents)).toBeLessThan(0.01);
      });
    }
  });

  it('範囲の端の全部で、2〜12 倍音の高さは、輪の位相の進みから測って、整数倍から 3 セント以内', () => {
    const STEP = 13; // 位相の進みを見る刻みの数
    let worst = 0;
    for (const json of CORNERS) {
      const run = runOf(json);
      const [before, after] = [run.tapEnd + 5, run.tapEnd + 5 + STEP].map((tick) => snapshotOf(stateOf(run, tick), 0));
      for (const n of range(1, 12)) {
        const skipped = (json.left === 'closed' && n % 2 === 0) || ((json.pluck as { at: number } | undefined)?.at === 50 && n % 2 === 0);
        if (skipped) continue; // 無い倍音に、高さは無い
        const [first, second] = [before!, after!].map(({ body, ring }) => { const { sine, cosine } = partOf(body, ring, n); return Math.atan2(sine, cosine); });
        const wanted = 2 * Math.PI * n * run.bodies[0]!.fundamental * STEP * run.tickSeconds;
        const turned = second! - first!;
        const actual = turned + 2 * Math.PI * Math.round((wanted - turned) / (2 * Math.PI));
        worst = Math.max(worst, Math.abs(1200 * Math.log2(actual / wanted)));
      }
    }
    expect(worst).toBeLessThan(1e-8);
  });

  it('48 kHz の音から測っても、基音は 1 セント以内（PHY-08）', () => {
    for (const json of [string(), string({ length: 1.5, tension: 20 }), pipe(), pipe({ ...HARDEST, decay: 1, left: 'closed' })]) {
      const run = runOf(json);
      const samples = renderSound(run, 4800, 28_800);
      const pitch = pitchOf(json);
      const phaseFrom = (first: number, count: number): number => {
        let re = 0;
        let im = 0;
        for (let i = 0; i < count; i++) {
          const angle = (2 * Math.PI * pitch * (first + i)) / SAMPLE_RATE;
          const value = samples[first + i]! * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / count));
          re += value * Math.cos(angle);
          im -= value * Math.sin(angle);
        }
        return Math.atan2(im, re);
      };
      // 0.2 秒ずらした、長さ 0.4 秒の 2 つの窓の、位相の差
      const extra = phaseFrom(9600, 19_200) - phaseFrom(0, 19_200);
      const turns = (extra - 2 * Math.PI * Math.round(extra / (2 * Math.PI))) / (2 * Math.PI);
      expect(Math.abs(1200 * Math.log2(1 + turns / (pitch * 0.2)))).toBeLessThan(0.05);
    }
  });
});
