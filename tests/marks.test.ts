import { describe, expect, it } from 'vitest';
import { nextMark, previousMark, type Run, type StepUnit, tickAt } from '../src/engine';
import { type Json, pipe, range, readingsOf, runOf, stateOf, string } from './helpers';

const UNITS: readonly StepUnit[] = ['eighth', 'round-trip', 'tenth'];
/** 標準の弦と管、短い弦、うなりの弦 2 本（2 本目のほうが 1 往復が短い） */
const CASES: [string, Json[]][] = [
  ['標準の弦', [string()]], ['標準の開管', [pipe()]], ['標準の閉管', [pipe({ left: 'closed' })]],
  ['0.2 m の弦', [string({ length: 0.2, tension: 150, decay: 1 })]],
  ['弦 2 本', [string({ decay: 1 }), string({ length: 0.325, decay: 1 })]],
];
/** 目盛りの全部を、番号から別に求めたもの。最後は鳴り終わり */
function marksIn(run: Run, unit: StepUnit): number[] {
  const seconds = { eighth: (run.roundTrip * run.tickSeconds) / 16, 'round-trip': run.roundTrip * run.tickSeconds, tenth: 0.1 }[unit];
  const marks: number[] = [];
  for (let k = 0; Math.round((k * seconds) / run.tickSeconds) < run.end; k++) marks.push(Math.round((k * seconds) / run.tickSeconds));
  return [...marks, run.end];
}

describe('目盛り（STP-01・02・05・08、ENG-04）', () => {
  it.each(CASES)('%s: 鳴り始めから 1 区間ずつ進めると、番号から求めた目盛りに 1 つずつ着く。戻すと、逆の順に着く', (_, bodies) => {
    const run = runOf(...bodies);
    for (const unit of UNITS) {
      const marks = marksIn(run, unit);
      expect(marks.length, unit).toBeGreaterThan(5);
      const forward = [0];
      while (forward.at(-1)! < run.end) forward.push(nextMark(run, forward.at(-1)!, unit));
      expect(forward).toEqual(marks);
      const backward = [run.end];
      while (backward.at(-1)! > 0) backward.push(previousMark(run, backward.at(-1)!, unit));
      expect(backward.reverse()).toEqual(marks);
    }
  });

  it('標準の弦の区間は、約 0.28 ミリ秒・4.5 ミリ秒・0.1 秒。0.1 秒は、いちばん近い刻みに丸めても、9 秒後までずれが積み重ならない', () => {
    const run = runOf(string({ decay: 10 }));
    const [eighth, trip, tenth] = UNITS.map((unit) => nextMark(run, 0, unit));
    expect([eighth, trip]).toEqual([27, 432]);
    expect(trip).toBe(run.roundTrip); // 「1 往復め」（STP-08）
    expect(eighth! * run.tickSeconds * 1000).toBeCloseTo(0.284, 3);
    expect(trip! * run.tickSeconds * 1000).toBeCloseTo(4.545, 3);
    let tick = 0;
    for (const count of range(1, 90)) {
      tick = nextMark(run, tick, 'tenth');
      expect(Math.abs(tick * run.tickSeconds - count / 10), `${count} 回目`).toBeLessThanOrEqual(run.tickSeconds / 2 + 1e-12);
    }
    expect(tick).not.toBe(90 * tenth!); // 丸めた長さを足していくと、ここへは着かない
  });

  it('弦が 2 本でも、1 本目の往復を使う', () => {
    const [long, short] = [string(), string({ length: 0.325 })];
    for (const [first, second] of [[long, short], [short, long]] as const) {
      expect(nextMark(runOf(first, second), 0, 'round-trip')).toBe(runOf(first).roundTrip);
      expect(nextMark(runOf(first, second), 0, 'eighth')).toBe(runOf(first).roundTrip / 16);
    }
    expect(runOf(long).roundTrip).not.toBe(runOf(short).roundTrip);
  });

  it('鳴り始めで戻っても 0、鳴り終わりで進んでも鳴り終わり。目盛りから外れた時刻からは、隣の目盛りに着く（STP-03・04・05）', () => {
    const run = runOf(string());
    for (const unit of UNITS) {
      expect(Object.is(previousMark(run, 0, unit), 0)).toBe(true);
      expect(nextMark(run, run.end, unit)).toBe(run.end);
      const marks = marksIn(run, unit);
      for (const place of [1, 2, 7, marks.length - 2]) {
        const [mark, following] = [marks[place]!, marks[place + 1]!];
        for (const tick of [mark + 1, following - 1]) expect([previousMark(run, tick, unit), nextMark(run, tick, unit)], `${unit} ${tick}`).toEqual([mark, following]);
      }
    }
  });

  it('範囲の外の時刻は、例外にする', () => {
    const run = runOf(string());
    for (const tick of [-1, 0.5, run.end + 1, Number.NaN, Number.POSITIVE_INFINITY]) {
      for (const move of [nextMark, previousMark]) expect(() => move(run, tick, 'eighth'), String(tick)).toThrow(RangeError);
    }
  });
});

describe('進めて戻す（STP-03・04、ENG-04）', () => {
  it.each(CASES)('%s: 3 つの長さを混ぜて進めて戻しても、同じ時刻なら、直に移ったときと全部の値が同じ', (_, bodies) => {
    const run = runOf(...bodies);
    const found = new Map<number, unknown[]>();
    const read = (target: Run, tick: number): unknown[] => bodies.map((__, index) => readingsOf(stateOf(target, tick), index));
    let tick = 0;
    const visit = (next: number): void => {
      tick = next;
      const values = read(run, tick);
      if (found.has(tick)) expect(values, String(tick)).toEqual(found.get(tick));
      found.set(tick, values);
    };
    visit(0);
    for (const unit of ['eighth', 'eighth', 'eighth', 'round-trip', 'eighth', 'tenth', 'round-trip', 'eighth', 'tenth'] as const) visit(nextMark(run, tick, unit));
    for (const unit of ['tenth', 'eighth', 'eighth', 'round-trip', 'eighth', 'tenth'] as const) visit(previousMark(run, tick, unit));
    while (tick > 0) visit(previousMark(run, tick, tick > run.roundTrip * 3 ? 'tenth' : 'eighth'));
    for (const unit of ['eighth', 'eighth', 'eighth', 'round-trip'] as const) visit(nextMark(run, tick, unit)); // 初めと同じ道
    expect(found.size).toBeGreaterThan(10);
    for (const [at, values] of found) expect(read(runOf(...bodies), at), String(at)).toEqual(values);
  });
});

describe('秒と刻み（STP-04、SHR-01）', () => {
  it.each(CASES)('%s: 秒へ書き出して読み直すと、同じ刻みに戻る', (_, bodies) => {
    const run = runOf(...bodies);
    expect(stateOf(run, run.end).seconds).toBe(run.end * run.tickSeconds); // 状態に書かれる秒
    const step = Math.max(1, Math.floor(run.end / 5000));
    for (const tick of [...range(0, 500), ...range(0, Math.floor(run.end / step), step), run.end - 1, run.end]) {
      const seconds = tick * run.tickSeconds;
      expect(tickAt(run, seconds)).toBe(tick);
      expect(tickAt(run, JSON.parse(JSON.stringify(seconds)) as number)).toBe(tick);
    }
  });

  it('いちばん近い刻みに丸める。鳴り始めより前は 0、鳴り終わりの後は鳴り終わり', () => {
    const run = runOf(string());
    expect([99.51, 100, 100.49].map((ticks) => tickAt(run, ticks * run.tickSeconds))).toEqual([100, 100, 100]);
    expect(Object.is(tickAt(run, -0.001), 0)).toBe(true);
    expect([4, 4.1, Number.POSITIVE_INFINITY].map((seconds) => tickAt(run, seconds))).toEqual([run.end, run.end, run.end]);
  });
});
