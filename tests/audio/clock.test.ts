// いま聴こえている時刻と、止めた時刻（AUD-05、設計書 5.4）。
import { describe, expect, it } from 'vitest';
import { catchUp, createPlayClock, endSampleOf, heardNow, sampleOf } from '../../src/audio/clock';
import { renderSound } from '../../src/engine';
import { SAMPLES } from '../../src/samples';
import { CORNERS, runOf } from '../helpers';

describe('どの時計を使うか', () => {
  const times = { currentTime: 10, baseLatency: 0.005, outputLatency: 0.016, now: 50_000 };
  it('出口の時計が使えるなら、いまの時刻まで進めて使う', () => {
    const { seconds, source } = heardNow({ ...times, stamp: { contextTime: 9.97, performanceTime: 49_990 } });
    expect([seconds, source]).toEqual([expect.closeTo(9.98, 9), 'output']);
  });
  it.each([
    ['無い', undefined],
    ['0 のまま', { contextTime: 0, performanceTime: 0 }],
    ['片方だけ 0', { contextTime: 9.97, performanceTime: 0 }],
    ['いまより先', { contextTime: 9.99, performanceTime: 49_980 }],
    ['1 秒より古い', { contextTime: 8.9, performanceTime: 49_999 }],
  ])('出口の時計が、%s なら、見積もりにする', (_, stamp) => {
    expect(heardNow({ ...times, stamp })).toEqual({ seconds: expect.closeTo(9.979, 9), source: 'estimate' });
  });
  it('遅れを知らせないブラウザーでは、遅れを 0 とみなす', () => {
    expect(heardNow({ currentTime: 3, now: 0 })).toEqual({ seconds: 3, source: 'estimate' });
  });
});

describe('止めた時刻の、時計の遅れを直す（Firefox。付録 C.7）', () => {
  const reading = (seconds: number, now: number, source: 'output' | 'estimate' = 'output') => ({ heard: { seconds, source }, now });
  it('画面がふさがる間、時計が進んでいなければ、前に読んだ値から進める', () => {
    expect(catchUp(reading(2.01, 1_200), reading(2, 1_000)).seconds).toBeCloseTo(2.2, 12);
  });
  it('ふつうに進んでいれば、いまの値を使う', () => {
    expect(catchUp(reading(2.017, 1_016), reading(2, 1_000)).seconds).toBe(2.017);
  });
  it('前の値が、無い・1 秒より古い・別の時計のものなら、使わない', () => {
    expect([null, reading(2, 100), reading(2, 1_100, 'estimate')].map((last) => catchUp(reading(2.01, 1_200), last).seconds)).toEqual([2.01, 2.01, 2.01]);
  });
});

describe('再生 1 回ぶんの時計', () => {
  it('鳴り始めの知らせが届くまでは、始めの時刻のまま。止めても、始めの時刻', () => {
    const clock = createPlayClock(0.5, 2, 0.5);
    expect([clock.show(100), clock.read(100)]).toEqual([0.5, 0.5]);
  });
  it('鳴り始めた所から数え、始めより前と、鳴り終わりより後にはしない', () => {
    const clock = createPlayClock(0.5, 2, 0.5);
    clock.begin(10);
    expect([9.99, 10, 10.25, 12].map((heard) => clock.read(heard))).toEqual([0.5, 0.5, 0.75, 2]);
  });
  it('始めの時刻は、出し始める標本の時刻でなく、頼んだ時刻。鳴り始めてからも、それより前にはしない（1C-02）', () => {
    const [from, asked] = [0.499_99, 0.5];
    const clock = createPlayClock(from, 2, asked);
    expect([clock.read(0), clock.show(0)]).toEqual([asked, asked]);
    clock.begin(10);
    expect([clock.read(9), clock.read(10), clock.show(10)]).toEqual([asked, asked, asked]);
    expect(clock.read(10.5)).toBeCloseTo(0.999_99, 12); // 鳴り始めた後は、出している標本の時刻
  });
  it('動いている間は戻らない。止めた時刻は、待たせた値でなく、時計の値（1A-04）', () => {
    const clock = createPlayClock(0, 4, 0);
    clock.begin(10);
    expect([10.5, 10.45, 10.52].map((heard) => clock.show(heard))).toEqual([0.5, 0.5, expect.closeTo(0.52, 12)]);
    expect(clock.read(10.45)).toBeCloseTo(0.45, 12);
  });
});

describe('時刻と標本の番号', () => {
  it('刻みを、いちばん近い標本にする', () => {
    const run = runOf(...(SAMPLES['string-1'].bodies as never[]));
    for (const tick of [0, 1, 1_000, run.end]) expect(Math.abs(sampleOf(run, tick) / 48_000 - tick * run.tickSeconds)).toBeLessThanOrEqual(0.5 / 48_000 + 1e-12);
  });
  it.each([...Object.values(SAMPLES).map(({ bodies }) => bodies as never[]), ...CORNERS.map((json) => [json])].map((bodies) => [bodies] as const))('鳴り終わりの標本は、renderSound が 0 にする初めの標本（AD-13）', (bodies) => {
    const run = runOf(...bodies);
    const end = endSampleOf(run);
    expect((end - 1) / 48_000).toBeLessThanOrEqual(run.end * run.tickSeconds);
    expect(end / 48_000).toBeGreaterThan(run.end * run.tickSeconds);
    expect(Array.from(renderSound(run, end, 3))).toEqual([0, 0, 0]);
  });
});
