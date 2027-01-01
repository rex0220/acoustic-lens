// 太さを書いた弦の値と、輪と、そこからの読み出し（PHY-04・07・17・18、P77、設計書 8.3・8.4・8.10）。聴く音は wire-sound.test.ts。
import { describe, expect, it } from 'vitest';
import { arrivalsOf, createRun, energyOf, harmonicShapeOf, harmonicsOf, rangeOf, renderSound, type Run, shapeOf, stretchOf, swingOf } from '../src/engine';
import type { Body, Wire } from '../src/engine/definition/compile';
import { giveOf, lossOf, pitchOf, sizeOf } from '../src/engine/wire';
import { bodyOf, combine, type Json, peakOf, range, readingsOf, runOf, stateOf, string, sumOf, wire } from './helpers';

const TENSION = 80.65;
const YOUNG = 207e9;
const HEIGHT = 0.003;
/** 線密度（kg/m）と B（PHY-17 の式）。製品の値は使わない */
const densityOf = (json: Json): number => 0.986e-3 * ((json.diameter as number) / 0.4) ** 2;
const bendOf = (json: Json): number => (json.stiffness === null ? 0 : (Math.PI ** 3 * YOUNG * ((json.diameter as number) / 1000) ** 4) / (64 * (json.tension as number) * (json.length as number) ** 2));
const pluckAt = (at: number): Json => ({ pluck: { at, height: 3 } });
/** 太さを書いた弦の、範囲の端どうしの組み合わせ。0.4 mm・硬さ無しは、いままでの計算なので除く */
const WIRES = combine({ stiffness: [207, null], diameter: [0.4, 1.2], length: [0.2, 1.5], tension: [20, 150] }).filter(({ stiffness, diameter }) => stiffness !== null || diameter !== 0.4);
const nameOf = (json: Json): string => `${json.stiffness === null ? '太いだけ' : '硬い'} ${json.diameter} mm ${json.length} m ${json.tension} N`;
const wireIn = (body: Body): Wire => body.wire!;
const totalOf = (run: Run, tick: number): Float64Array => shapeOf(stateOf(run, tick), 0).total;
/** 場所 `share`（0〜1）での値。間は直線で補う */
const readAt = (values: Float64Array, share: number): number => {
  const place = share * (values.length - 1);
  const left = Math.min(Math.floor(place), values.length - 2);
  return values[left]! + (place - left) * (values[left + 1]! - values[left]!);
};

describe('太さから決まる値（DEF-02、PHY-17、設計書 8.3）', () => {
  it('0.4 mm で硬さの無い弦は、新しい書き方でも、いままでの弦とビットまで同じ（P77）', () => {
    for (const changes of [{}, { length: 1.5, tension: 20, decay: null }, { length: 0.2, tension: 150, decay: 1, ...pluckAt(5) }]) {
      const [plain, written] = [string(changes), wire({ diameter: 0.4, stiffness: null, ...changes })];
      expect(bodyOf(written)).toStrictEqual(bodyOf(plain));
      expect(bodyOf(written).wire).toBeNull();
      expect(renderSound(runOf(written), 0, 500)).toEqual(renderSound(runOf(plain), 0, 500));
    }
  });

  it('線密度は太さの 2 乗に比例し、波の速さは、1 倍音の波のもの。1 往復は、1 倍音の波で数える（P67）', () => {
    for (const json of WIRES) {
      const body = bodyOf(wire(json));
      const ideal = Math.sqrt((json.tension as number) / densityOf(json)) / (2 * (json.length as number));
      expect(body.fundamental / (ideal * Math.sqrt(1 + bendOf(json)))).toBeCloseTo(1, 12);
      expect(body.waveSpeed / (2 * body.length * body.fundamental)).toBeCloseTo(1, 12);
      expect(body.tickSeconds * 2 * body.cells * body.fundamental).toBeCloseTo(1, 12);
      expect([body.cells % 8, body.cells >= 96, body.cells <= 512]).toEqual([0, true, true]);
    }
    expect(runOf(wire()).bodies[0]!.fundamental).toBeCloseTo(88.129, 3);
    expect(runOf(wire({ stiffness: null })).bodies[0]!.fundamental).toBeCloseTo(88.0, 2);
    expect(runOf(wire({ diameter: 1.2, length: 1.5, tension: 20, stiffness: null })).bodies[0]!.fundamental).toBeCloseTo(15.82, 2);
  });

  it('整数倍からのずれと、倍音ごとの波の速さ（要件 8.4 の数）。硬い弦のほかでは null', () => {
    const near = (json: Json): number[] => [4, 8, 12].map((n) => Math.round(stretchOf(runOf(json))!.cents[n - 1]!));
    expect(near(wire())).toEqual([37, 147, 303]);
    expect(near(wire({ length: 1.3, tension: 150 }))).toEqual([5, 21, 48]);
    expect(near(wire({ tension: 37.5 }))).toEqual([78, 289, 555]);
    const { b, cents, speeds } = stretchOf(runOf(wire()))!;
    expect(b).toBeCloseTo(bendOf(wire()), 12);
    expect([cents.length, cents[0], speeds.length]).toEqual([12, 0, 12]);
    speeds.forEach((speed, i) => expect(1200 * Math.log2(speed / speeds[0]!)).toBeCloseTo(cents[i]!, 9));
    expect(speeds[0]).toBeCloseTo(runOf(wire()).bodies[0]!.waveSpeed, 9);
    for (const json of [string(), wire({ stiffness: null }), wire({ diameter: 0.4, stiffness: null })]) expect([stretchOf(runOf(json)), swingOf(runOf(json))]).toEqual([null, null]);
  });

  it('減る速さは、いままでの弦と同じ式。1 倍音は、指定した秒数でちょうど 60 dB。N から上の番号で、減り方が遅くならない（3A-06・08）', () => {
    for (const json of WIRES) for (const decay of [1, 10]) {
      const body = bodyOf(wire({ ...json, decay }));
      expect(lossOf(body, 1) * decay).toBeCloseTo(Math.log(1000), 9);
      // 輪の 1 マスあたりの位相から求めた、いままでの弦の式（設計書 3.3）
      for (const n of [2, 7, 12]) expect((body.smoothing * (1 - Math.cos((n * Math.PI) / body.cells)) - body.logGain) / (2 * body.cells * body.tickSeconds)).toBeCloseTo(lossOf(body, n), 9);
      for (let n = 2; n < 3 * body.cells; n++) expect(lossOf(body, n)).toBeGreaterThanOrEqual(lossOf(body, n - 1));
      expect(lossOf(body, 2 * body.cells)).toBeGreaterThan(100 * lossOf(body, 1)); // 式のままなら、2N 番は、0 番と同じに減らない
    }
  });
});

/** 張った梁の、つり合いと運動の式を、`cells` 等分した格子で直に解く。両端は、動かず、曲がらない（ピンで留めた端）。製品の計算とは、別の道で確かめるためのもの */
function gridOf(json: Json, cells: number) {
  const step = (json.length as number) / cells;
  const pull = (json.tension as number) / step ** 2;
  const bend = (bendOf(json) * (json.tension as number) * (json.length as number) ** 2) / Math.PI ** 2 / step ** 4; // EI/h⁴
  const inner = cells - 1;
  /** 元へ戻す力（1 m あたり）。端の外は、裏返した値になる */
  const forceAt = (y: Float64Array, i: number): number => {
    const at = (k: number): number => (k < 0 ? -y[-k]! : k > cells ? -y[2 * cells - k]! : y[k]!);
    return pull * (at(i - 1) - 2 * at(i) + at(i + 1)) - bend * (at(i - 2) - 4 * at(i - 1) + 6 * at(i) - 4 * at(i + 1) + at(i + 2));
  };
  /** `place` を引っぱって、そこの高さが HEIGHT になった、つり合いの形。5 本の対角の連立方程式を、掃き出しで解く */
  function pulled(place: number): Float64Array {
    const rows = Array.from({ length: inner }, (_, r) => {
      const row = new Float64Array(6); // 列 r−2〜r+2 と、右辺
      for (let k = -2; k <= 2; k++) {
        const unit = new Float64Array(cells + 1);
        const column = r + 1 + k;
        if (column < 1 || column > inner) continue;
        unit[column] = 1;
        row[k + 2] = -forceAt(unit, r + 1);
      }
      if (r + 1 === place) row[5] = 1;
      return row;
    });
    for (let r = 0; r < inner; r++) for (let below = r + 1; below <= Math.min(inner - 1, r + 2); below++) {
      const shift = below - r;
      const ratio = rows[below]![2 - shift]! / rows[r]![2]!;
      for (let k = 0; k <= 2; k++) rows[below]![2 - shift + k]! -= ratio * rows[r]![2 + k]!;
      rows[below]![5]! -= ratio * rows[r]![5]!;
    }
    const y = new Float64Array(cells + 1);
    for (let r = inner - 1; r >= 0; r--) y[r + 1] = (rows[r]![5]! - (r + 1 < inner ? rows[r]![3]! * y[r + 2]! : 0) - (r + 2 < inner ? rows[r]![4]! * y[r + 3]! : 0)) / rows[r]![2]!;
    const scale = HEIGHT / y[place]!;
    return y.map((value) => value * scale);
  }
  /** 止まった形から離し、`seconds` ずつ `count` 回進めた形を、順に返す。1 回を、安定な長さに分ける */
  function* released(from: Float64Array, seconds: number, count: number): Generator<Float64Array> {
    const density = densityOf(json);
    const pieces = Math.ceil(seconds / (0.95 / Math.sqrt((pull + 4 * bend) / density)));
    const gain = (seconds / pieces) ** 2 / density;
    let [before, now] = [from.slice(), from.slice()];
    const move = (share: number): void => {
      const next = new Float64Array(cells + 1);
      for (let i = 1; i < cells; i++) next[i] = share === 1 ? 2 * now[i]! - before[i]! + gain * forceAt(now, i) : now[i]! + 0.5 * gain * forceAt(now, i);
      [before, now] = [now, next];
    };
    for (let k = 0; k < count; k++) {
      for (let piece = 0; piece < pieces; piece++) move(k === 0 && piece === 0 ? 0.5 : 1);
      yield now;
    }
  }
  return { pulled, released };
}
const apart = (run: Run, tick: number, y: Float64Array): number => {
  const total = totalOf(run, tick);
  return Math.max(...Array.from(y, (value, i) => Math.abs(value - readAt(total, i / (y.length - 1)))));
};

describe('別の計算との比べ（PHY-04・PHY-17・PHY-18、P65）', () => {
  /** 引っぱりは 3 mm。格子の刻みの分の差で、細かくすると縮む（200・400・800 等分で、標準の弦は 35・21・6 µm、範囲の端は 94・43・12 µm。付録 C.28） */
  const allowed = 50e-6;
  const CASES: [string, Json, number][] = [
    ['硬い弦', wire({ decay: null }), 23],
    ['長い弦', wire({ length: 1.3, tension: 150, decay: null }), 23],
    ['短い弦', wire({ tension: 37.5, decay: null }), 23],
    ['範囲の端（太く短い）', wire({ diameter: 1.2, length: 0.2, tension: 20, decay: null, ...pluckAt(5) }), 5],
    ['太いだけの弦', wire({ stiffness: null, decay: null }), 23],
  ];
  it.each(CASES)('%s: 離す前の形は、つり合いの式を解いた形と、その後の 3 往復は、運動の式を格子でそのまま進めた形と合う', (_, json, at) => {
    const run = runOf({ ...json, ...pluckAt(at) });
    const cells = 400;
    const grid = gridOf(json, cells);
    const from = grid.pulled((at * cells) / 100);
    expect(apart(run, 0, from)).toBeLessThan(10e-6);
    const every = run.roundTrip / 16;
    let tick = 0;
    for (const y of grid.released(from, every * run.tickSeconds, 48)) {
      tick += every;
      expect(apart(run, tick, y), `${tick / run.roundTrip} 往復`).toBeLessThan(allowed);
    }
    expect(peakOf(totalOf(run, tick))).toBeGreaterThan(0.5 * HEIGHT); // 止まっていない
  });

  it('時刻 0 で、弾いた所の高さが 3 mm。打ち切りと、マスの境目からの外れの分だけ違う（3A-03）', () => {
    for (const json of WIRES) for (const at of [5, 23, 50]) {
      const body = bodyOf(wire({ ...json, ...pluckAt(at) }));
      let height = 0;
      for (let n = body.cells - 1; n > 0; n--) height += sizeOf(wireIn(body), n) * Math.sin((n * Math.PI * at) / 100);
      expect(height / HEIGHT, `${nameOf(json)} ${at}%`).toBeLessThan(1 + 1e-9);
      expect(height / HEIGHT, `${nameOf(json)} ${at}%`).toBeGreaterThan(json.stiffness === null ? 0.975 : 0.994);
    }
  });

  it('曲げにくさを 0 に近づけると、倍音の大きさも、高さも、太いだけの弦に、限りなく近づく', () => {
    const { ideal, at, height } = wireIn(bodyOf(wire({ stiffness: null })));
    const made = (bend: number): Wire => ({ bend, ideal, at, height, give: giveOf(bend, at) });
    const gapAt = (bend: number): number => Math.max(...range(1, 12).flatMap((n) => [sizeOf(made(bend), n) / sizeOf(made(0), n), pitchOf(made(bend), n) / pitchOf(made(0), n)]).map((ratio) => Math.abs(ratio - 1)));
    expect(gapAt(1e-4)).toBeGreaterThan(1e-3);
    expect(gapAt(1e-8)).toBeLessThan(2e-4);
    expect(gapAt(1e-12)).toBeLessThan(2e-6);
    // 2h / (π²β(1−β)) · sin(nπβ) / n²（三角の形）
    for (const n of range(1, 12)) expect(sizeOf(made(0), n)).toBeCloseTo(((2 * HEIGHT) / (Math.PI ** 2 * 0.23 * 0.77)) * (Math.sin(n * Math.PI * 0.23) / n ** 2), 15);
  });
});

describe('輪からの読み出し（GEN-02、PHY-02・18、STP-03、設計書 8.4）', () => {
  it('両端はいつも動かず、行きの波は、右の端で正負を変えて、帰りの波になる', () => {
    for (const json of WIRES) {
      const run = runOf(wire({ ...json, decay: null }));
      for (const tick of [0, 1, 77, run.roundTrip / 2, 5 * run.roundTrip + 3]) {
        const { forward, backward, total } = shapeOf(stateOf(run, tick), 0);
        expect(Math.max(Math.abs(total[0]!), Math.abs(total.at(-1)!))).toBeLessThan(1e-15);
        expect(forward.at(-1)! + backward.at(-1)!).toBeCloseTo(0, 15);
        expect(peakOf(forward)).toBeGreaterThan(1e-4);
      }
    }
  });

  it('太いだけの弦は、減らなければ、1 往復で同じ形に戻る。硬い弦は、ちょうどは戻らないが、波は残っている', () => {
    const gap = (json: Json): number => {
      const run = runOf(json);
      const [first, later] = [totalOf(run, 0), totalOf(run, run.roundTrip)];
      return peakOf(first.map((value, i) => value / peakOf(first) - later[i]! / peakOf(later)));
    };
    expect(gap(wire({ stiffness: null, decay: null }))).toBeLessThan(1e-9);
    expect(gap(wire({ decay: null }))).toBeCloseTo(0.105, 2);
    expect(gap(wire({ tension: 37.5, decay: null }))).toBeCloseTo(0.117, 2);
  });

  it('どの順で読んでも、ビットまで同じ', () => {
    const [run, other] = [runOf(wire()), runOf(wire())];
    const ticks = [0, 5, 400, 1024, 30_000, run.end];
    const read = (from: Run, order: readonly number[]) => new Map(order.map((tick) => [tick, readingsOf(stateOf(from, tick))]));
    const [there, back] = [read(run, ticks), read(other, [...ticks].reverse())];
    for (const tick of ticks) expect(back.get(tick)).toStrictEqual(there.get(tick));
  });

  it('輪のどの場所の値も、倍音を 1 つずつ足した式（設計書 8.3）と合う', () => {
    for (const json of [wire({ length: 0.2, tension: 150, diameter: 0.4 }), wire({ stiffness: null, length: 0.2, tension: 150 })]) {
      const body = bodyOf(json);
      const shape = shapeOf(stateOf(runOf(json), 333), 0);
      const seconds = 333 * body.tickSeconds;
      const wave = (way: 1 | -1) => (_: unknown, i: number): number =>
        sumOf(range(1, body.cells - 1).map((n) => (sizeOf(wireIn(body), n) / 2) * Math.exp(-lossOf(body, n) * seconds) * Math.sin((n * Math.PI * i) / body.cells - way * 2 * Math.PI * pitchOf(wireIn(body), n) * seconds)));
      const [forward, backward] = ([1, -1] as const).map((way) => Array.from({ length: body.cells + 1 }, wave(way))) as [number[], number[]];
      expect(peakOf(shape.forward.map((value, i) => value - forward[i]!))).toBeLessThan(1e-14);
      expect(peakOf(shape.backward.map((value, i) => value - backward[i]!))).toBeLessThan(1e-14);
    }
  });

  it('倍音 1 つだけの形は、その倍音の変位の大きさの正弦', () => {
    const json = wire({ length: 0.2, tension: 150, diameter: 0.4 });
    const body = bodyOf(json);
    const state = stateOf(runOf(json), 0);
    for (const n of [1, 5, 12]) expect(peakOf(harmonicShapeOf(state, 0, n)!.shape.map((value, i) => value - sizeOf(wireIn(body), n) * Math.sin((n * Math.PI * i) / body.cells)))).toBeLessThan(1e-15);
  });

  it('倍音の大きさの比は、硬さの有る無しで同じ（PHY-18）。高さだけがずれ、節を弾いた倍音は無く、ほかは残っている（TST-02）', () => {
    for (const at of [23, 50, 25]) {
      const [stiff, thick] = [207, null].map((stiffness) => harmonicsOf(stateOf(runOf(wire({ stiffness, ...pluckAt(at) })), 0))) as [ReturnType<typeof harmonicsOf>, ReturnType<typeof harmonicsOf>];
      const [levels, others] = [stiff.bodies[0]!.levels, thick.bodies[0]!.levels];
      levels.forEach((level, i) => {
        const isNode = Math.abs(Math.sin((i + 1) * Math.PI * (at / 100))) < 1e-9;
        if (isNode) expect(Math.max(level, others[i]!)).toBe(-180);
        else expect([Math.abs(level - others[i]!) < 1e-9, level > -40]).toEqual([true, true]);
      });
      stiff.bodies[0]!.frequencies.forEach((hertz, i) => expect(1200 * Math.log2(hertz / (i + 1) / stiff.bodies[0]!.frequencies[0]!)).toBeCloseTo(stretchOf(runOf(wire()))!.cents[i]!, 9));
      thick.bodies[0]!.frequencies.forEach((hertz, i) => expect(hertz / (i + 1) / thick.bodies[0]!.frequencies[0]!).toBeCloseTo(1, 12));
      expect(stiff.centroid!).toBeGreaterThan(thick.centroid!);
    }
  });

  it('端に着いた波は、正負を変えて返る。硬い弦の山は、1 倍音の速さの見積もりより早く着く。区間の分け方で変わらない（UI-10）', () => {
    const run = runOf(wire());
    const arrivals = arrivalsOf(run, 0, 2 * run.roundTrip);
    for (const { incoming, outgoing } of arrivals) expect(outgoing).toBe(-incoming);
    const [first] = arrivals.filter(({ end }) => end === 'right');
    expect(first!.tick / run.roundTrip).toBeCloseTo(0.349, 2); // 見積もりは (1 − 0.23) / 2 = 0.385
    const [whole] = arrivalsOf(runOf(wire({ stiffness: null })), 0, run.roundTrip).filter(({ end }) => end === 'right');
    expect(whole!.tick / run.roundTrip).toBeCloseTo(0.385, 2);
    const cut = [0, 100, 101, 700, 2 * run.roundTrip];
    expect(cut.slice(1).flatMap((to, i) => arrivalsOf(run, cut[i]!, to))).toEqual(arrivals);
  });

  it('1 周期で動いた範囲は、すべての刻みの形と、硬い弦で 3%、太いだけの弦で 1% の中で合う（3A-07）', () => {
    const corners = [[0.2, 150, 1.2, 5], [0.2, 20, 1.2, 5], [0.65, 80.65, 1, 23], [0.2, 150, 0.4, 5]] as const;
    for (const [length, tension, diameter, at] of corners) for (const stiffness of diameter === 0.4 ? [207] : [207, null]) {
      const run = runOf(wire({ length, tension, diameter, stiffness, decay: null, ...pluckAt(at) }));
      const now = 3 * run.roundTrip;
      const { low, high } = rangeOf(run, now, 0);
      const [least, most] = [low.map(() => Infinity), high.map(() => -Infinity)];
      for (let tick = now - run.roundTrip + 1; tick <= now; tick++) totalOf(run, tick).forEach((value, i) => {
        least[i] = Math.min(least[i]!, value);
        most[i] = Math.max(most[i]!, value);
      });
      const size = Math.max(peakOf(least), peakOf(most));
      const off = Math.max(peakOf(low.map((value, i) => value - least[i]!)), peakOf(high.map((value, i) => value - most[i]!))) / size;
      expect(off, `${length} m ${tension} N ${diameter} mm ${stiffness}`).toBeLessThan(stiffness === null ? 0.01 : 0.03);
      // 図の倍率を決める上限は、いつも、動いた範囲より大きい（8.7）
      if (stiffness !== null) expect(swingOf(run)!).toBeGreaterThanOrEqual(size * (1 - 1e-12));
    }
  });
});

describe('残っているエネルギー（PHY-07、設計書 8.3）', () => {
  const totalAt = (run: Run, tick: number): number => energyOf(stateOf(run, tick), 0).total;

  it('初めの値は、引っぱった力のした仕事 ½·P·h と、打ち切りの分を除いて合う（3A-03）', () => {
    for (const json of WIRES) for (const at of [5, 23, 50]) {
      const run = runOf(wire({ ...json, ...pluckAt(at) }));
      // 引く力は、格子で解いたつり合いの形からでなく、つり合いの式の解（張力 × 高さ ÷ (長さ × g)）から
      const [x, reach] = [at / 100, Math.PI / Math.sqrt(bendOf(json))];
      const give = x * (1 - x) - (json.stiffness === null ? 0 : (Math.sinh(reach * x) * Math.sinh(reach * (1 - x))) / (reach * Math.sinh(reach)));
      const share = totalAt(run, 0) / ((0.5 * (json.tension as number) * HEIGHT ** 2) / ((json.length as number) * (Number.isFinite(give) ? give : x * (1 - x) - 1 / (2 * reach))));
      expect(share, `${nameOf(json)} ${at}%`).toBeLessThan(1 + 1e-9);
      expect(share, `${nameOf(json)} ${at}%`).toBeGreaterThan(json.stiffness === null ? 0.975 : 0.994);
    }
  });

  it('「減らない」では変わらず、減る弦では、時刻とともに減り続ける。割合は、足すと 1', () => {
    for (const stiffness of [207, null]) {
      const [endless, fading] = [null, 1].map((decay) => runOf(wire({ stiffness, decay }))) as [Run, Run];
      for (const tick of [1, 300, 50_000, endless.end]) expect(totalAt(endless, tick) / totalAt(endless, 0)).toBeCloseTo(1, 12);
      let before = totalAt(fading, 0);
      for (const tick of range(1, 300, Math.floor(fading.end / 300))) {
        const now = totalAt(fading, tick);
        expect(now).toBeLessThan(before);
        before = now;
      }
      const { shares } = energyOf(stateOf(fading, 1000), 0);
      expect(sumOf(shares!.harmonics) + shares!.rest).toBeCloseTo(1, 12);
      expect([shares!.harmonics.length, shares!.through]).toEqual([8, 0]);
      const firstAt = (tick: number): number => totalAt(fading, tick) * energyOf(stateOf(fading, tick), 0).shares!.harmonics[0]!;
      expect(10 * Math.log10(firstAt(fading.end) / firstAt(0)) / (fading.end * fading.tickSeconds)).toBeCloseTo(-60, 9);
    }
  });

  it('「硬い弦」では、輪の値の 2 乗の合計より、曲げの分だけ大きい', () => {
    const run = runOf(wire());
    const { forward, backward } = shapeOf(stateOf(run, 0), 0);
    const step = 0.65 / (forward.length - 1);
    const squares = sumOf([forward, backward].map((wave) => sumOf(wave.slice(1).map((value, i) => ((value - wave[i]!) / step) ** 2))));
    const ratio = totalAt(run, 0) / (TENSION * step * squares);
    expect(ratio).toBeGreaterThan(1.02);
    expect(ratio).toBeLessThan(1.03);
  });
});

describe('いままでの計算とのつながり（P77）', () => {
  it('0.4 mm の弦を、2 つの計算で作ると、形・倍音・エネルギーが合う', () => {
    for (const changes of combine({ length: [0.2, 1.5], tension: [20, 150], decay: [4, null] })) for (const at of [5, 23]) {
      const old = runOf(string({ ...changes, ...pluckAt(at) }));
      const body = bodyOf(string({ ...changes, ...pluckAt(at) }));
      const fresh = createRun({ name: 'x', bodies: [{ ...body, start: [], wire: { bend: 0, ideal: body.fundamental, at: at / 100, height: HEIGHT, give: giveOf(0, at / 100) } }] });
      for (const tick of [0, 50, old.roundTrip + 7, 5 * old.roundTrip]) {
        const [a, b] = [old, fresh].map((run) => stateOf(run, tick)) as [ReturnType<typeof stateOf>, ReturnType<typeof stateOf>];
        const other = totalOf(fresh, tick);
        expect(peakOf(totalOf(old, tick).map((value, i) => value - other[i]!)), JSON.stringify(changes)).toBeLessThan(20e-6);
        const [levels, others] = [a, b].map((state) => harmonicsOf(state).bodies[0]!.levels) as [readonly number[], readonly number[]];
        // 0.056 dB は、いままでの計算の、傾きをマスごとに平均した分（N = 96 の 12 倍音）。新しい計算は、その分を戻す
        levels.forEach((level, i) => { if (level > -60) expect(Math.abs(level - others[i]!)).toBeLessThan(0.06); });
        expect(energyOf(b, 0).total / energyOf(a, 0).total).toBeCloseTo(1, 1);
      }
    }
  });
});
