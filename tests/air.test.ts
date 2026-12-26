import { describe, expect, it } from 'vitest';
import { pressureOf, shapeOf } from '../src/engine';
import { createRing } from '../src/engine/ring';
import { displacementOf } from '../src/engine/shape';
import { bodyOf, HARDEST, type Json, peakOf, pipe, range, runOf, stateOf, string, sumOf } from './helpers';

const PIPES: [string, Json][] = [['標準の開管', pipe()], ['標準の閉管', pipe({ left: 'closed' })], ['いちばん早く減る開管', pipe(HARDEST)], ['いちばん早く減る閉管', pipe({ ...HARDEST, left: 'closed' })]];

describe('空気の粒の動き（PHY-02・PHY-09、AD-14）', () => {
  it.each<[string, Json]>([['標準の弦', string()], ...PIPES])('%s: 1 刻みを「進む」と「ならす」に分けると、進む分の動きは、境目を通る波の速さ × 時間と、全部の位置で合う', (_, json) => {
    const body = bodyOf(json);
    const { cells, tap, turnSign } = body;
    const size = 2 * cells;
    const step = body.length / cells;
    const isString = body.type === 'string';
    const ring = createRing(body);
    const total = (tick: number, values: Float64Array): Float64Array => {
      const { forward, backward } = displacementOf(body, tick, values);
      return forward.map((value, i) => value + backward[i]!);
    };
    let worst = 0;
    let top = 0;
    for (const tick of range(0, tap.length + 2 * size, body.cells > 300 ? 7 : 1)) {
      const before = ring.valuesAt(tick);
      const entered = tap[tick] ?? 0;
      const moved = before.map((_, place) => (place === 0 ? turnSign * before[size - 1]! + entered : before[place - 1]!));
      const [from, to] = [total(tick, before), total(tick + 1, moved)];
      // 動きに入れない、通り抜ける流れの分（開管だけ）。前の流れと、この刻みに入る波の半分
      const flow = !isString && turnSign === 1 ? (2 * sumOf(before) + entered) / size : 0;
      for (let i = 0; i <= cells; i++) {
        // 境目を右へ越えた行きの波と、左へ越えた帰りの波。左の端では、入ったばかりの波が越える
        const right = i === 0 ? moved[0]! : before[i - 1]!;
        const left = (isString ? 1 : -1) * before[i === cells ? cells - 1 : size - 1 - i]!;
        const passed = (isString ? left - right : right - left) * step;
        worst = Math.max(worst, Math.abs(to[i]! - from[i]! + flow * step - passed));
      }
      top = Math.max(top, peakOf(from));
    }
    expect(worst / top).toBeLessThan(1e-12);
  });

  it.each(['open', 'closed'])('「減らない」管では、粒の速さを 1 刻みずつ足したものと「動き + 通り抜けた距離」が合う（left: %s）', (left) => {
    const run = runOf(pipe({ left, decay: null }));
    const cells = run.roundTrip / 2;
    const { waveSpeed } = run.bodies[0]!;
    /** 境目での粒の速さ（m/s）。音圧から、流れの式 `(行き − 帰り) / (ρc)` で求め、両どなりのマスを平均する */
    const speeds = (tick: number): Float64Array => {
      const { forward, backward } = pressureOf(stateOf(run, tick), 0)!;
      const cell = forward.map((value, i) => ((value - backward[i]!) / 141_855) * waveSpeed);
      return Float64Array.from({ length: cells + 1 }, (_, i) => (i === 0 || i === cells ? 0 : (cell[i - 1]! + cell[i]!) / 2));
    };
    const moved = new Float64Array(cells + 1);
    let before = speeds(0);
    let worst = 0;
    let top = 0;
    for (const tick of range(1, run.tapEnd + 4 * run.roundTrip)) {
      const now = speeds(tick);
      now.forEach((speed, i) => { moved[i]! += ((speed + before[i]!) / 2) * run.tickSeconds; });
      before = now;
      const { total, through } = shapeOf(stateOf(run, tick), 0);
      for (let i = 1; i < cells; i++) worst = Math.max(worst, Math.abs(moved[i]! - total[i]! - (through?.distance ?? 0)));
      top = Math.max(top, peakOf(total));
    }
    expect(worst / top).toBeLessThan(0.002); // 1 刻みずつ足す粗さの分（設計書 付録 A.2 の 0.16%）
  });

  it.each(PIPES)('%s: 波が着く前の空気は動かない', (_, json) => {
    const run = runOf(json);
    const cells = run.roundTrip / 2;
    let top = 0;
    let still = 0;
    // ならすと、波の先は少し前へにじむ。たたいている間の、右の端で確かめる
    for (const tick of range(0, run.tapEnd)) {
      const { total, through } = shapeOf(stateOf(run, tick), 0);
      still = Math.max(still, Math.abs(total[cells]! + (through?.distance ?? 0)));
      top = Math.max(top, total[0]! + (through?.distance ?? 0));
    }
    expect(still / top).toBeLessThan(0.02);
  });

  it('閉じた左の端は、たたく間に右へ押され、たたき終わりより後は動かない', () => {
    for (const changes of [{}, HARDEST, { decay: null }]) {
      const run = runOf(pipe({ ...changes, left: 'closed' }));
      const left = (tick: number): number => shapeOf(stateOf(run, tick), 0).total[0]!;
      const pushes = range(0, run.tapEnd + 1).map(left);
      pushes.slice(1).forEach((value, i) => expect(value).toBeGreaterThan(pushes[i]!));
      const rest = pushes[run.tapEnd]!;
      for (const tick of range(run.tapEnd, 40, 53)) expect(Math.abs(left(tick) - rest) / rest).toBeLessThan(1e-12);
    }
    const run = runOf(pipe({ left: 'closed' }));
    expect(shapeOf(stateOf(run, run.tapEnd), 0).total[0]! * 1e6).toBeCloseTo(60, 0); // 標準で 60 µm
  });
});

describe('開管を通り抜ける流れ（P5）', () => {
  it('「減らない」開管では、距離が、1 往復ごとに、速さ × 1 往復の時間だけ増える', () => {
    const run = runOf(pipe({ decay: null }));
    const at = (tick: number) => shapeOf(stateOf(run, tick), 0).through!;
    const [first, next] = [at(run.tapEnd), at(run.tapEnd + run.roundTrip)];
    expect(next.speed).toBe(first.speed);
    expect((next.distance - first.distance) / (first.speed * run.roundTrip * run.tickSeconds)).toBeCloseTo(1, 12);
    expect([first.distance * 1e6, next.distance * 1e6]).toEqual([expect.closeTo(13.16, 2), expect.closeTo(133.44, 2)]);
  });

  it('減る開管でも、距離は、速さを時間で足したものになる。たたき終わりより後は、減りながら進む式とも合う', () => {
    for (const changes of [{}, HARDEST]) {
      const run = runOf(pipe(changes));
      const at = (tick: number) => shapeOf(stateOf(run, tick), 0).through!;
      for (const tick of [run.tapEnd, run.tapEnd + 1, 3000]) {
        const [now, next] = [at(tick), at(tick + 1)];
        const loss = Math.log(now.speed / next.speed); // 1 刻みに減る割合の対数
        expect(loss).toBeGreaterThan(1e-5);
        expect((next.distance - now.distance) / ((now.speed * run.tickSeconds * (1 - Math.exp(-loss))) / loss)).toBeCloseTo(1, 7);
      }
      let distance = 0;
      let speed = 0;
      for (const tick of range(1, run.tapEnd + 2 * run.roundTrip)) {
        const through = at(tick);
        distance += ((through.speed + speed) / 2) * run.tickSeconds;
        ({ speed } = through);
        expect(Math.abs(through.distance / distance - 1), String(tick)).toBeLessThan(1e-6); // 台形で足した分の誤差
      }
    }
  });

  it('時刻 0 では、動きも流れも、ちょうど 0', () => {
    for (const [, json] of PIPES) {
      const { total, through } = shapeOf(stateOf(runOf(json), 0), 0);
      expect(peakOf(total)).toBe(0);
      if (through) expect(through).toEqual({ distance: 0, speed: 0 });
    }
  });
});
