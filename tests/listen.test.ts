// 測る道具（listen.ts）そのものの確かめ。中身の分かっている音を渡す。
import { describe, expect, it } from 'vitest';
import { SAMPLE_RATE } from '../src/engine';
import { runOf, string } from './helpers';
import { measure, type Source, turnsOf } from './listen';

const run = runOf(string());
const { fundamental } = run.bodies[0]!;
const tone = (wave: (seconds: number) => number): Source[] => [{ tickSeconds: run.tickSeconds, offset: 0.5, valueAt: (tick) => wave((tick + 0.5) * run.tickSeconds) }];
const sine = (ratio: number, seconds: number): number => Math.sin(2 * Math.PI * ratio * fundamental * seconds);

describe('高さと減り方の測り方（TST-02・03、ENG-05）', () => {
  it('ずれた音のずれと、減る速さを、そのまま答える', () => {
    for (const cents of [-100, -3, 0, 3, 100]) {
      const [found] = measure(run, [1], tone((seconds) => Math.exp(-2 * seconds) * sine(2 ** (cents / 1200), seconds)));
      expect(found!.cents).toBeCloseTo(cents, 1);
      expect(found!.rate).toBeCloseTo(2, 1);
    }
  });

  it('基音が鳴っていない音では、見込みの高さを答えず、例外にする', () => {
    for (const wave of [() => 0, (seconds: number) => sine(2, seconds), (seconds: number) => sine(2, seconds) + sine(3, seconds)]) {
      expect(() => measure(run, [1], tone(wave))).toThrow('鳴っていない');
    }
    expect(measure(run, [2], tone((seconds) => sine(2, seconds)))[0]!.cents).toBeCloseTo(0, 6);
  });

  it('見込みの高さの両側に音が 2 つあるだけのときも、間に 1 つの音があるとは答えず、例外にする', () => {
    // 周波数が 1 ± spread 倍の 2 つの音。初めの 2 つの窓だけなら、どれもずれ 0・減らない、に見える（窓の真ん中が 9.5 周期め）
    for (const spread of [1 / 16, 3 / 32, 1 / 32, 1 / 64, 1 / 200]) {
      for (const center of [9.5, 9, 12]) expect(() => measure(run, [1], tone((seconds) => sine(1, seconds) * Math.cos(2 * Math.PI * spread * (fundamental * seconds - center)))), `${spread} ${center}`).toThrow('高さを測れません');
    }
  });
});

describe('うなりの測り方（TST-03、PHY-12）', () => {
  /** 440 Hz の音の大きさを、envelope のとおりに変えた 0.93 秒 */
  const swelling = (envelope: (seconds: number) => number): Float64Array =>
    Float64Array.from({ length: 44_800 }, (_, i) => Math.sin((880 * Math.PI * i) / SAMPLE_RATE) * envelope(i / SAMPLE_RATE));

  it('1 秒に 3 回のうなりでは、静かになる所が 3 つ', () => {
    const { quiet, loud } = turnsOf(swelling((seconds) => Math.exp(-seconds) * Math.abs(Math.cos(3 * Math.PI * seconds))));
    expect(quiet).toHaveLength(3);
    quiet.forEach(({ seconds }, i) => expect(seconds).toBeCloseTo((i + 0.5) / 3, 2));
    expect(loud).toHaveLength(2);
  });

  it('同じ所で静かになっても、余計な山と谷があれば、数が合わない', () => {
    const { quiet } = turnsOf(swelling((seconds) => 1 + 0.48 * Math.cos(6 * Math.PI * seconds) + 0.51 * Math.cos(18 * Math.PI * seconds)));
    expect(quiet.length).toBeGreaterThan(3);
  });

  it('無音が続く所は、その真ん中を答える。音の初めの無音も、静かな所に数える', () => {
    /** 決まった大きさの音を、秒数ずつつなぐ */
    const steps = (list: readonly (readonly [size: number, seconds: number])[]): Float64Array => Float64Array.from(list.flatMap(([size, seconds]) => Array<number>(seconds * SAMPLE_RATE).fill(size)));
    const middle = turnsOf(steps([[1, 0.1], [0, 0.1], [1, 0.1]]));
    expect(middle).toEqual({ quiet: [{ seconds: expect.closeTo(0.15, 6), size: 0 }], loud: [] });
    expect(turnsOf(steps([[0, 0.05], [1, 0.05]]))).toEqual({ quiet: [{ seconds: expect.closeTo(0.025, 6), size: 0 }], loud: [] });
    expect(turnsOf(steps([[1, 0.1], [0.6, 0.1], [1, 0.1]])).quiet).toHaveLength(1);
    expect(turnsOf(steps([[1, 0.1], [0.7, 0.1], [1, 0.1]])).quiet).toHaveLength(0); // 1.43 倍は数えない
    expect(turnsOf(new Float64Array(4800))).toEqual({ quiet: [], loud: [] });
    // 初めから大きくなり続ける音では、初めの 20 ミリ秒の真ん中
    const growing = turnsOf(swelling((seconds) => 0.1 + seconds));
    expect(growing).toEqual({ quiet: [{ seconds: expect.closeTo(0.01, 6), size: expect.any(Number) }], loud: [] });
  });

  it('大きさの変わらない音と、減るだけの音では、1 つも数えない', () => {
    for (const envelope of [() => 1, (seconds: number) => Math.exp(-3 * seconds)]) expect(turnsOf(swelling(envelope)).quiet).toEqual([]);
  });
});
