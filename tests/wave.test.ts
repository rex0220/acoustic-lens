import { describe, expect, it } from 'vitest';
import { harmonicShapeOf, type Pressure, pressureOf, type Run, shapeOf } from '../src/engine';
import { HARDEST, type Json, peakOf, pipe, range, repeatingOf, runOf, stateOf, string, sumOf } from './helpers';

const pressureAt = (run: Run, tick: number): Pressure => pressureOf(stateOf(run, tick), 0)!;
const topIndex = (values: Float64Array): number => values.reduce((top, value, i) => (Math.abs(value) > Math.abs(values[top]!) ? i : top), 0);
const TOLERANCE = 1e-9; // 音圧の丸め誤差（Pa）。波の頭は 100 Pa

describe('「減らない」波は、全部の値がビットまで元に戻る（PHY-01・03、TST-02）', () => {
  it.each<[string, Json, number]>([['弦', string(), 1], ['開管', pipe(), 1], ['閉管', pipe({ left: 'closed' }), 2], ['補正を入れた開管', pipe({ endCorrection: true }), 1]])('%s は %d 往復', (_, json, turns) => {
    const run = runOf({ ...json, decay: null });
    for (const shift of [0, 1, 37, run.roundTrip / 2, run.roundTrip - 1]) {
      const [before, after] = [stateOf(run, run.tapEnd + shift), stateOf(run, run.tapEnd + shift + turns * run.roundTrip)];
      expect(repeatingOf(after)).toEqual(repeatingOf(before)); // vitest の toEqual は、数を Object.is で比べる
    }
  });

  it('閉管は、1 往復では戻らず、音圧の正負が逆になる', () => {
    const run = runOf(pipe({ left: 'closed', decay: null }));
    const [before, after] = [pressureAt(run, run.tapEnd + 20), pressureAt(run, run.tapEnd + 20 + run.roundTrip)];
    expect(peakOf(before.total)).toBeGreaterThan(90);
    expect(after.total).toEqual(before.total.map((value) => -value + 0));
  });
});

describe('弦の形（PHY-01・02・04）', () => {
  it('「減らない」弦の形は、三角形の波が両向きに進む式と、1 往復の全部の時刻と位置で合う', () => {
    for (const at of [5, 23, 50]) {
      const run = runOf(string({ decay: null, pluck: { at, height: 3 } }));
      const cells = run.roundTrip / 2;
      const triangle = (x: number): number => 0.003 * Math.min(x / (at / 100), (1 - x) / (1 - at / 100)); // 0〜1
      /** 両端で折り返す、奇関数の延長 */
      const extended = (i: number): number => {
        const place = ((i % (2 * cells)) + 2 * cells) % (2 * cells);
        return place <= cells ? triangle(place / cells) : -triangle((2 * cells - place) / cells);
      };
      let worst = 0;
      for (const tick of range(0, run.roundTrip, 5)) {
        const { forward, backward, total } = shapeOf(stateOf(run, tick), 0);
        for (let i = 0; i <= cells; i++) {
          worst = Math.max(worst, Math.abs(forward[i]! - extended(i - tick) / 2), Math.abs(backward[i]! - extended(i + tick) / 2), Math.abs(total[i]! - (extended(i - tick) + extended(i + tick)) / 2));
        }
      }
      expect(worst / 0.003, `${at}%`).toBeLessThan(1e-12);
    }
  });

  it('両端は、減り方によらず動かない', () => {
    for (const decay of [1, 4, null]) {
      const run = runOf(string({ decay }));
      for (const tick of range(0, 60, 97)) {
        const { total } = shapeOf(stateOf(run, tick), 0);
        expect(Math.max(Math.abs(total[0]!), Math.abs(total[total.length - 1]!)) / 0.003).toBeLessThan(1e-13);
      }
    }
  });

  it('位置は、左の端の 0 から、長さまで', () => {
    const { positions, through } = shapeOf(stateOf(runOf(string()), 0), 0);
    expect([positions.length, positions[0], positions[216], through]).toEqual([217, 0, 0.65, null]);
    expect(pressureOf(stateOf(runOf(string()), 0), 0)).toBeNull();
  });
});

describe('管の音圧（PHY-01・02・05）', () => {
  it('開管と閉管に入る波は同じで、行きの波の頭は右へ、帰りの波の頭は左へ、1 刻みに 1 マスずつ動く', () => {
    const [open, closed] = [runOf(pipe({ decay: null })), runOf(pipe({ left: 'closed', decay: null }))];
    const cells = open.roundTrip / 2;
    expect(pressureAt(closed, open.tapEnd)).toEqual(pressureAt(open, open.tapEnd));
    const start = topIndex(pressureAt(open, open.tapEnd).forward);
    expect(start).toBe(24); // 49 刻みの波の真ん中
    for (const run of [open, closed]) {
      for (const move of range(0, cells - start)) expect(topIndex(pressureAt(run, run.tapEnd + move).forward)).toBe(start + move);
      for (const move of range(0, cells)) expect(topIndex(pressureAt(run, run.tapEnd + cells - start + move).backward)).toBe(cells - 1 - move);
    }
  });

  it('開いた端では正負が逆に、閉じた端ではそのまま返る', () => {
    const heads = (left: string): number[] => {
      const run = runOf(pipe({ left, decay: null }));
      const cells = run.roundTrip / 2;
      return range(1, 8).map((k) => {
        const { total } = pressureAt(run, run.tapEnd - 25 + (k - 0.5) * cells); // 頭が管の真ん中を通る時刻
        return Math.round(total[topIndex(total)]!);
      });
    };
    expect(heads('open')).toEqual([100, -100, 100, -100, 100, -100, 100, -100]);
    expect(heads('closed')).toEqual([100, -100, -100, 100, 100, -100, -100, 100]);
  });

  it('「減らない」管の端では、出ていく波と返る波の和が、返り方の表のとおり。たたいている間は、左の端にたたく波が加わる', () => {
    for (const left of ['open', 'closed']) {
      const run = runOf(pipe({ left, decay: null }));
      const last = run.roundTrip / 2 - 1;
      const tap = (tick: number): number => (tick < run.tapEnd ? 50 * (1 - Math.cos((2 * Math.PI * (tick + 0.5)) / run.tapEnd)) : 0);
      for (const tick of range(0, 2 * run.roundTrip)) {
        const [now, next] = [pressureAt(run, tick), pressureAt(run, tick + 1)];
        // 右の端は、いつも開いている。端の音圧 = 出ていく波 + 返る波 = 0
        expect(Math.abs(now.forward[last]! + next.backward[last]!)).toBeLessThan(TOLERANCE);
        // 左の端: 開管では音圧、閉管では流れ（行き − 帰り）が、たたく波の値になる。たたき終わりより後は 0
        const atLeft = left === 'open' ? next.forward[0]! + now.backward[0]! : next.forward[0]! - now.backward[0]!;
        expect(Math.abs(atLeft - tap(tick))).toBeLessThan(TOLERANCE);
      }
    }
  });

  it('減る管でも、開いた端の音圧は 0', () => {
    // 端の値は、端から半マスと 1 マス半の所の値から、直線で延ばして求める
    const edge = (values: Float64Array, first: number, second: number): number => 1.5 * values[first]! - 0.5 * values[second]!;
    for (const changes of [{}, HARDEST]) {
      for (const left of ['open', 'closed']) {
        const run = runOf(pipe({ ...changes, left }));
        const last = run.roundTrip / 2 - 1;
        for (const tick of range(1, 300, 7)) {
          const { total } = pressureAt(run, tick);
          expect(Math.abs(edge(total, last, last - 1)), `右 ${tick}`).toBeLessThan(0.5);
          if (left === 'open' && tick > run.tapEnd) expect(Math.abs(edge(total, 0, 1)), `左 ${tick}`).toBeLessThan(0.5);
        }
      }
    }
  });

  it('減る管では、たたいている間、左の端の 1〜2 マスだけ、音圧がたたく波と大きく違う（設計書 3.4）', () => {
    // 1 マス目から順に、許す差（Pa）。いちばん早く減る管の 3 マス目からの差は、波そのものがならされた分
    for (const [changes, limits] of [[{}, [2, 0.5, 0.5, 0.5, 0.5, 0.5]], [HARDEST, [75, 25, 11, 11, 11, 11]]] as const) {
      for (const left of ['open', 'closed']) {
        const run = runOf(pipe({ ...changes, left }));
        const worst = limits.map(() => 0);
        for (const tick of range(1, run.tapEnd)) {
          const { total } = pressureAt(run, tick);
          limits.forEach((_, i) => {
            const age = tick - (i + 0.5); // マスの真ん中の波が、端から入った時刻からの刻み
            const tap = age > 0 ? 50 * (1 - Math.cos((2 * Math.PI * age) / run.tapEnd)) : 0;
            worst[i] = Math.max(worst[i]!, Math.abs(total[i]! - tap));
          });
        }
        limits.forEach((limit, i) => expect(worst[i], `${left} の ${i + 1} マス目`).toBeLessThan(limit));
        expect(worst[0]).toBeGreaterThan(limits[0] / 3); // 1 マス目の違いが、測れている
      }
    }
  });

  it('行きと帰りの和が、形になる。位置は、マスの真ん中', () => {
    for (const json of [pipe(), pipe({ left: 'closed' })]) {
      const state = stateOf(runOf(json), 200);
      for (const { forward, backward, total } of [shapeOf(state, 0), pressureOf(state, 0)!]) expect(total).toEqual(forward.map((value, i) => value + backward[i]!));
      const { positions } = pressureOf(state, 0)!;
      expect([positions.length, positions[0]! * 224, (0.39 - positions[111]!) * 224].map((value) => Number(value.toFixed(9)))).toEqual([112, 0.39, 0.39]);
    }
  });

  it('「減らない」波の変位は、行きも帰りも、形を変えずに 1 刻みに 1 マスずつ動く。開管を通り抜ける流れは入らない（P5）', () => {
    for (const json of [string(), pipe(), pipe({ left: 'closed' })]) {
      const run = runOf({ ...json, decay: null });
      const top = peakOf(shapeOf(stateOf(run, run.tapEnd), 0).total);
      for (const tick of range(run.tapEnd, 2 * run.roundTrip, 13)) {
        const [now, next] = [shapeOf(stateOf(run, tick), 0), shapeOf(stateOf(run, tick + 1), 0)];
        for (let i = 0; i < run.roundTrip / 2; i++) {
          expect(Math.abs(next.forward[i + 1]! - now.forward[i]!) / top).toBeLessThan(1e-12);
          expect(Math.abs(next.backward[i]! - now.backward[i + 1]!) / top).toBeLessThan(1e-12);
        }
      }
    }
  });

  it('補正を入れると、位置は、実際の端の外から始まり、外で終わる（PHY-11）', () => {
    const ends = (left: string): (number | undefined)[] => {
      const { positions } = shapeOf(stateOf(runOf(pipe({ endCorrection: true, left })), 0), 0);
      return [positions[0], positions[positions.length - 1]].map((value) => Number(value!.toFixed(9)));
    };
    expect(ends('open')).toEqual([-0.006127, 0.396127]);
    expect(ends('closed')).toEqual([0, 0.396127]);
  });
});

describe('倍音 1 つだけの形と、節・腹（UI-05、PHY-03）', () => {
  const near = (actual: readonly number[], expected: readonly number[]): void => {
    expect(actual).toHaveLength(expected.length);
    actual.forEach((value, i) => expect(Math.abs(value - expected[i]!)).toBeLessThan(1e-12));
  };

  it('弾いた弦の n 倍音の高さは、理論の 2h·sin(nπx₀) / (n²π²x₀(1 − x₀)) と合う', () => {
    const state = stateOf(runOf(string()), 0);
    for (const n of range(1, 12)) {
      const { shape } = harmonicShapeOf(state, 0, n)!;
      const theory = (0.006 * Math.sin(n * Math.PI * 0.23)) / (n ** 2 * Math.PI ** 2 * 0.23 * 0.77);
      shape.forEach((value, i) => expect(Math.abs(value - theory * Math.sin((n * Math.PI * i) / 216))).toBeLessThan(0.003 * 2e-4));
    }
  });

  it('全体の形を、倍音の形に分けたものと同じ（弦・開管・閉管、減っている途中）', () => {
    for (const [json, wave] of [
      [string(), (n: number, share: number) => Math.sin(n * Math.PI * share)],
      [pipe(), (n: number, share: number) => Math.cos(n * Math.PI * share)],
      [pipe({ left: 'closed' }), (n: number, share: number) => Math.sin((n * Math.PI * share) / 2)],
    ] as const) {
      const run = runOf(json);
      const state = stateOf(run, run.tapEnd + 3 * run.roundTrip + 41);
      const { total } = shapeOf(state, 0);
      const cells = total.length - 1;
      // 閉管では、送り込んだ分だけ全体がずれている。左の端は、たたき終わりより後は動かないので、その値を引く
      const base = json.left === 'closed' ? total[0]! : 0;
      for (const n of range(1, 12)) {
        const found = harmonicShapeOf(state, 0, n);
        if (found === null) {
          expect(json.left === 'closed' && n % 2 === 0).toBe(true);
          continue;
        }
        // 形に正弦波を掛けて足し、成分の大きさを取り出す（両端は半分ずつ）
        const amplitude = (2 / cells) * sumOf(total.map((value, i) => (i === 0 || i === cells ? 0.5 : 1) * (value - base) * wave(n, i / cells)));
        found.shape.forEach((value, i) => expect(Math.abs(value - amplitude * wave(n, i / cells))).toBeLessThan(1e-11 * peakOf(total)));
      }
    }
  });

  it('節では動かず、腹でいちばん大きく動く。端は、弦の両端と閉じた端が節、開いた端が腹', () => {
    const state = (json: Json) => { const run = runOf(json); return stateOf(run, run.tapEnd + 30); };
    const of = (json: Json, n: number) => harmonicShapeOf(state(json), 0, n)!;
    near(of(string(), 3).nodes, [0, 0.65 / 3, 1.3 / 3, 0.65]);
    near(of(string(), 3).antinodes, [0.65 / 6, 0.65 / 2, (0.65 * 5) / 6]);
    near(of(pipe(), 2).nodes, [0.39 / 4, (0.39 * 3) / 4]);
    near(of(pipe(), 2).antinodes, [0, 0.195, 0.39]);
    near(of(pipe({ left: 'closed' }), 3).nodes, [0, 0.26]);
    near(of(pipe({ left: 'closed' }), 3).antinodes, [0.13, 0.39]);
    near(of(pipe({ endCorrection: true }), 1).antinodes, [-0.006127, 0.396127]);
    for (const json of [string(), pipe(), pipe({ left: 'closed' })]) {
      const { shape, positions, nodes, antinodes } = of(json, 1);
      const at = (place: number): number => Math.abs(shape[positions.findIndex((value) => Math.abs(value - place) < 1e-9)]!);
      for (const node of nodes) expect(at(node) / peakOf(shape)).toBeLessThan(1e-12);
      for (const antinode of antinodes) expect(at(antinode) / peakOf(shape)).toBeCloseTo(1, 12);
    }
  });
});
