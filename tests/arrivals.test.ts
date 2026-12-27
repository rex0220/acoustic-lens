// 端に着いて返った波の頭（arrivalsOf。UI-10、設計書 5.3）。
import { describe, expect, it } from 'vitest';
import { type Arrival, arrivalsOf, pressureOf, type Run, shapeOf } from '../src/engine';
import { SAMPLES } from '../src/samples';
import { type Json, pipe, range, runOf, stateOf, string } from './helpers';

const placesOf = (arrivals: readonly Arrival[]): string[] => arrivals.map(({ tick, index, end }) => `${tick} ${index} ${end}`);
/** 区間を size 刻みずつに分けて調べ、つなげたもの */
const inPieces = (run: Run, to: number, size: number): Arrival[] => range(0, Math.ceil(to / size), size).flatMap((from) => arrivalsOf(run, from, Math.min(from + size, to)));

describe('端に着いた波（UI-10）', () => {
  it.each([5, 23, 37, 50])('弦は、弾いた所から左右へ分かれた頭が、進んだ距離のとおりに着く（弾く位置 %d）', (at) => {
    const run = runOf(string({ decay: null, pluck: { at, height: 3 } }));
    const cells = run.roundTrip / 2;
    const found = arrivalsOf(run, 0, 2 * run.roundTrip);
    // 左へ at%、右へ 残りを進むと着く。その後は、端から端まで（N 刻み）ごとに、反対の端へ着く
    const want = [0, 1, 2, 3].flatMap((k) => [[k + at / 100, k % 2 === 0 ? 'left' : 'right'], [k + 1 - at / 100, k % 2 === 0 ? 'right' : 'left']] as [number, string][]).sort((a, b) => a[0] - b[0]);
    expect(found).toHaveLength(8);
    const ends = (list: readonly string[]): string[] => [list.slice(0, 2), list.slice(2, 4), list.slice(4, 6), list.slice(6)].flatMap((pair) => (at === 50 ? pair.sort() : pair));
    expect(ends(found.map(({ end }) => end))).toEqual(ends(want.map(([, end]) => end)));
    found.forEach(({ tick }, i) => expect(Math.abs(tick - want[i]![0] * cells)).toBeLessThanOrEqual(0.5));
    // 減る弦では、弾いた角がならされて丸くなり、頭が、なだらかな側へ少しずつ寄っていく
    const fading = arrivalsOf(runOf(string({ pluck: { at, height: 3 } })), 0, 2 * run.roundTrip);
    expect(fading.map(({ end }) => end)).toEqual(found.map(({ end }) => end));
    fading.forEach(({ tick }, i) => expect(Math.abs(tick - found[i]!.tick)).toBeLessThanOrEqual(0.03 * cells));
  });

  it('管では、たたいた波の頭が、右、左、右の順に着く', () => {
    for (const left of ['open', 'closed']) {
      const run = runOf(pipe({ left }));
      const found = arrivalsOf(run, 0, 2 * run.roundTrip);
      expect(found.map(({ end }) => end)).toEqual(['right', 'left', 'right']);
      found.forEach(({ tick }, i) => expect(Math.abs(tick - ((i + 1) * run.roundTrip) / 2 - run.tapEnd / 2)).toBeLessThanOrEqual(3));
    }
  });

  it('値は、行きと帰りの波の、端の値そのもの。弦と開いた端では正負が逆、閉じた端では同じ符号で返る（PHY-02）', () => {
    const check = (run: Run, read: (tick: number) => { forward: Float64Array; backward: Float64Array }, leftTurn: number): void => {
      const found = arrivalsOf(run, 0, 2 * run.roundTrip);
      expect(new Set(found.map(({ end }) => end))).toEqual(new Set(['left', 'right']));
      for (const { tick, end, incoming, outgoing } of found) {
        const { forward, backward } = read(tick);
        expect(incoming).toBe(end === 'left' ? backward[0] : forward.at(-1));
        expect(outgoing).toBe(end === 'left' ? leftTurn * incoming : -incoming);
      }
    };
    const string1 = runOf(string());
    check(string1, (tick) => shapeOf(stateOf(string1, tick), 0), -1);
    for (const [left, turn] of [['open', -1], ['closed', 1]] as const) {
      const run = runOf(pipe({ left }));
      check(run, (tick) => pressureOf(stateOf(run, tick), 0)!, turn);
    }
  });

  it('標準の弦の初めの頭は、約 1.5 mm（付録 D.5）', () => {
    const [first] = arrivalsOf(runOf(string()), 0, 100);
    expect(first).toMatchObject({ end: 'left', index: 0 });
    expect(first!.incoming * 1000).toBeCloseTo(1.49, 2);
  });

  const forms: [string, Json, readonly number[]][] = [
    ...[5, 23, 50].flatMap((at) => [[0.2, 150, 1], [0.65, 80.65, 4], [1.5, 20, null]].map(([length, tension, decay]): [string, Json, number[]] => [`弦 ${at}% ${length} m`, string({ length, tension, decay, pluck: { at, height: 3 } }), [4, 4, 4]])),
    ...['open', 'closed'].flatMap((left) => [[0.2, 0.2], [0.39, 0.5], [1.5, null]].map(([length, decay]): [string, Json, number[]] => [`管 ${left} ${length} m`, pipe({ left, length, decay }), [1, 2, 2]])),
  ];
  it.each(forms)('%s で、区間をどう分けても、同じ並びになる。1 往復に着く数', (_, json, counts) => {
    const run = runOf(json);
    const trip = run.roundTrip;
    const whole = arrivalsOf(run, 0, 3 * trip);
    expect(inPieces(run, 3 * trip, trip / 16)).toEqual(whole);
    expect(inPieces(run, 3 * trip, 17)).toEqual(whole);
    expect([0, 1, 2].map((k) => whole.filter(({ tick }) => tick > k * trip && tick <= (k + 1) * trip).length)).toEqual(counts);
  });

  it('平らな頭は、後の 1 つだけを数える（1.5 m の閉管）', () => {
    const run = runOf(pipe({ length: 1.5, left: 'closed', decay: null }));
    const [first] = arrivalsOf(run, 0, 600);
    const endAt = (tick: number): number => pressureOf(stateOf(run, tick), 0)!.forward.at(-1)!;
    expect(first!.tick).toBe(440);
    expect(endAt(439)).toBe(endAt(440)); // 前の刻みも、同じ大きさ
    expect(arrivalsOf(run, 438, 439)).toEqual([]);
    expect(arrivalsOf(run, 439, 440)).toEqual([first]);
  });

  it('弦が 2 本のとき、2 本目は、いちばん近い Run の刻みに直して、同じ並びに入れる', () => {
    const { bodies } = SAMPLES['beats-1'] as unknown as { bodies: Json[] };
    const run = runOf(...bodies);
    const found = arrivalsOf(run, 0, 2 * run.roundTrip);
    expect(placesOf(inPieces(run, 2 * run.roundTrip, 7))).toEqual(placesOf(found));
    bodies.forEach((body, index) => {
      const alone = runOf(body);
      const want = arrivalsOf(alone, 0, 3 * alone.roundTrip).map((arrival) => ({ ...arrival, index, tick: Math.round((arrival.tick * alone.tickSeconds) / run.tickSeconds) }));
      expect(found.filter((arrival) => arrival.index === index)).toEqual(want.filter(({ tick }) => tick <= 2 * run.roundTrip));
    });
    expect(found.map(({ tick, index }) => tick * 2 + index)).toEqual(found.map(({ tick, index }) => tick * 2 + index).sort((a, b) => a - b));
  });

  it('空の区間と、鳴り終わりまでの区間。範囲の外と、逆の順は例外にする', () => {
    const run = runOf(pipe());
    expect(arrivalsOf(run, 100, 100)).toEqual([]);
    expect(arrivalsOf(run, 0, 1)).toEqual([]); // 送り込み始めた波は、着いた波ではない
    expect(arrivalsOf(run, run.end - run.roundTrip, run.end)).toHaveLength(2);
    expect(() => arrivalsOf(run, 0, run.end + 1)).toThrow(RangeError);
    expect(() => arrivalsOf(run, 5, 4)).toThrow(RangeError);
  });
});
