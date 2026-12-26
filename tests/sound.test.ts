import { describe, expect, it } from 'vitest';
import { renderSound, type Run, SAMPLE_RATE } from '../src/engine';
import { snapshotOf, voicesIn } from '../src/engine/run';
import { heardAt } from '../src/engine/sound';
import { type Json, peakOf, pipe, range, runOf, stateOf, string } from './helpers';
import { listen } from './listen';

/** 鳴り終わりを過ぎた、初めての標本の番号。音を作る関数を使わずに決める */
const firstSilent = (run: Run, seconds: number): number => Math.floor(Math.round(seconds / run.tickSeconds) * run.tickSeconds * SAMPLE_RATE) + 1;

describe('刻みごとの聴く音（PHY-08、ENG-03）', () => {
  it('図に使う輪と、ビットまで同じ値から作る', () => {
    const strings = runOf(string());
    const pipes = runOf(pipe());
    for (const tick of [1, 50, 431, 432, 9999]) {
      expect(heardAt(voicesIn(strings)[0]!, tick)).toBe(2 * 80.65 * snapshotOf(stateOf(strings, tick), 0).ring[431]!);
      const [now, before] = [tick, tick - 1].map((at) => snapshotOf(stateOf(pipes, at), 0).ring[111]!);
      const { body } = voicesIn(pipes)[0]!;
      expect(heardAt(voicesIn(pipes)[0]!, tick)).toBe((body.stiffness / (2 * Math.PI * body.waveSpeed * body.tickSeconds)) * (now! - before!));
    }
    for (const run of [strings, pipes]) expect(heardAt(voicesIn(run)[0]!, -1)).toBe(0);
  });
});

describe('48 kHz の音（PHY-08、AD-10）', () => {
  /** 損失 0 の弦の、0.5〜1 秒の音の、周波数ごとの成分（N）と、理論の n 倍音の大きさ */
  function stringSound(length: number, tension: number) {
    const run = runOf(string({ length, tension, decay: null }));
    const [first, count] = [24_000, 24_000];
    const samples = renderSound(run, first, count).map((value, i) => value * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / count)));
    const spectrum = (hertz: number): [number, number] => {
      let re = 0;
      let im = 0;
      samples.forEach((value, i) => {
        const angle = (2 * Math.PI * hertz * (first + i)) / SAMPLE_RATE;
        re += value * Math.cos(angle);
        im += value * Math.sin(angle);
      });
      return [(2 * re) / count, (2 * im) / count];
    };
    /** 時刻 0 に離すので、どれも余弦になる。形をマスごとに平均した分だけ、高い倍音が小さい */
    const theory = (n: number): number => {
      const cell = (Math.PI * n) / run.roundTrip;
      return ((2 * tension * 0.003 * Math.sin(n * Math.PI * 0.23)) / (n * Math.PI * length * 0.23 * 0.77)) * (Math.sin(cell) / cell);
    };
    return { run, pitch: Math.sqrt(tension / 0.000986) / (2 * length), spectrum, theory };
  }

  it.each([[0.65, 80.65], [0.2, 150], [1.5, 20]])('損失 0 の弦 %d m・%d N の音は、倍音の足し算と合い、倍音の間に余計な成分が出ない', (length, tension) => {
    const { pitch, spectrum, theory } = stringSound(length, tension);
    const highest = Math.floor(18_000 / pitch);
    const step = Math.max(1, Math.floor(highest / 30));
    for (let n = 1; n <= highest; n += step) {
      const [re, im] = spectrum(n * pitch);
      expect(Math.hypot(re - theory(n), im) / theory(1), `${n} 倍音`).toBeLessThan(0.002);
    }
    for (let n = 1; (n + 0.5) * pitch < 20_000; n += step) expect(20 * Math.log10(Math.hypot(...spectrum((n + 0.5) * pitch)) / theory(1)), `${n} と ${n + 1} の間`).toBeLessThan(-80);
  });

  it.each([[0.2, 150], [0.65, 80.65], [1.5, 20]])('弦 %d m・%d N の 20 kHz までの倍音を、自分の大きさの 1000 分の 1 以内で、そのまま通す', (length, tension) => {
    const { run, pitch, spectrum } = stringSound(length, tension);
    const highest = Math.floor(20_000 / pitch);
    // 倍音が多い弦では、20 kHz のすぐ下と、その下の 30 個ほどを選ぶ。そのときは、23% が節に近くて弱くなる倍音を除く
    const chosen = (n: number): boolean => (highest - n < 4 || n % Math.ceil(highest / 30) === 0) && Math.abs(Math.sin(n * Math.PI * 0.23)) > 0.2;
    const passed = range(1, highest).filter((n) => highest <= 30 || chosen(n));
    expect(passed.length).toBeGreaterThan(15);
    expect(passed.at(-1)! * pitch).toBeGreaterThan(19_000);
    // 変換する前の、刻みごとの値から測った大きさと比べる
    listen(run, passed.map((n) => n * pitch), 0.5, 0.5).forEach(({ size }, i) => {
      expect(Math.abs(Math.hypot(...spectrum(passed[i]! * pitch)) / size - 1), `${passed[i]} 倍音`).toBeLessThan(0.001);
    });
  });

  it('28 kHz より上は、低い音に化けて出ない', () => {
    const { pitch, spectrum, theory } = stringSound(0.2, 150);
    // 28〜48 kHz の倍音は、間引くと、48 kHz から引いた周波数に化ける
    for (let n = Math.ceil(28_000 / pitch); n * pitch < 47_000; n++) {
      expect(20 * Math.log10(Math.hypot(...spectrum(SAMPLE_RATE - n * pitch)) / Math.abs(theory(1))), `${n} 倍音の化けたもの`).toBeLessThan(-100);
    }
  });

  it('管の音は、たたいた波が右の端に着いたときの、流れの変わり方になる', () => {
    // 1 m 離れた所の音圧 = 断面積 × ρ/(4π) × 流れの速さの変化。流れの速さは、着いた波の 2 倍で 2p/(ρc)
    const run = runOf(pipe({ decay: null }));
    const length = run.tapEnd * run.tickSeconds;
    const arrives = 0.39 / run.bodies[0]!.waveSpeed;
    const peak = (Math.PI * 0.01 ** 2 * 2 * 50 * 2 * Math.PI) / (4 * Math.PI * run.bodies[0]!.waveSpeed * length);
    expect(peak).toBeCloseTo(0.092, 3);
    renderSound(run, 0, 100).forEach((value, i) => {
      const age = i / SAMPLE_RATE - arrives;
      const wanted = age > 0 && age < length ? peak * Math.sin((2 * Math.PI * age) / length) : 0;
      if (i / SAMPLE_RATE < 2 * arrives) expect(Math.abs(value - wanted) / peak, String(i)).toBeLessThan(0.03);
    });
  });

  it('弦 2 本の音は、1 本ずつの音の足し算（PHY-12）', () => {
    const [a, b] = [string(), string({ length: 0.31, tension: 60 })];
    const [both, first, second] = [runOf(a, b), runOf(a), runOf(b)].map((run) => renderSound(run, 1000, 3000));
    expect(both).toEqual(first!.map((value, i) => value + second![i]!));
  });
});

describe('区切り方によらない（ENG-04）と、鳴り終わり（AD-13、STP-05）', () => {
  const cases: [string, Json[], number][] = [
    ['うなりの弦 2 本', [string({ length: 0.325, pluck: { at: 50, height: 3 } }), string({ length: 0.325, tension: 81.753, pluck: { at: 50, height: 3 } })], 4],
    ['1 秒と 10 秒の弦', [string({ decay: 1 }), string({ decay: 10, tension: 90 })], 10],
    ['0.22 m・1 秒と、0.65 m・「減らない」', [string({ length: 0.22, decay: 1 }), string({ decay: null })], 10],
    ['その順を入れ替えたもの', [string({ decay: null }), string({ length: 0.22, decay: 1 })], 10],
    ['開管', [pipe()], 0.5],
    ['閉管', [pipe({ left: 'closed' })], 0.5],
  ];

  it.each(cases)('%s: 128 個ずつ作っても、まとめて作っても、ビットまで同じ。鳴り終わりを過ぎた標本は 0', (_, bodies, seconds) => {
    const run = runOf(...bodies);
    const silent = firstSilent(run, seconds);
    for (const first of [0, silent - 500]) {
      const whole = renderSound(run, first, 1024);
      const parts = range(0, 8).flatMap((i) => [...renderSound(runOf(...bodies), first + 128 * i, 128)]);
      expect([...whole]).toEqual(parts);
    }
    const end = renderSound(run, silent - 500, 1024);
    expect(end.slice(500)).toEqual(new Float64Array(524));
    expect(end.slice(480, 500).every((value) => value !== 0)).toBe(true);
    expect([...renderSound(run, silent + 100_000, 3)]).toEqual([0, 0, 0]);
  });

  it('状態を読んだり、別の所の音を作ったりした後でも、返した配列を書き換えた後でも、同じ音になる（ENG-08、AD-16）', () => {
    for (const bodies of [[string(), string({ length: 0.3 })], [pipe()]]) {
      const run = runOf(...bodies);
      const fresh = (first: number): Float64Array => renderSound(runOf(...bodies), first, 300);
      for (const first of [12_000, 0, 7000, 11_990, 0]) {
        stateOf(run, first + 1);
        const samples = renderSound(run, first, 300);
        expect(samples, String(first)).toEqual(fresh(first));
        samples.fill(9);
      }
    }
  });

  it('頭の値（付録 A.6）。AUD-03 の倍率を決めるもと', () => {
    const peak = (json: Json): number => peakOf(renderSound(runOf(json), 0, 4800));
    expect(peak(string())).toBeCloseTo(1.78, 2);
    expect(peak(string({ pluck: { at: 5, height: 3 }, length: 0.2, tension: 150 }))).toBeCloseTo(49.7, 1);
    expect(peak(pipe())).toBeCloseTo(0.087, 3);
  });

  it('0 個なら空。0 以上の整数でない番号と数は、例外にする', () => {
    const run = runOf(string());
    expect(renderSound(run, 5, 0)).toHaveLength(0);
    for (const [first, count] of [[-1, 5], [0.5, 5], [0, -1], [0, 1.5], [Number.NaN, 1]] as const) expect(() => renderSound(run, first, count)).toThrow(RangeError);
  });
});
