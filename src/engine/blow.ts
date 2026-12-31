// 右の開いた端に、息を当て続けたときの計算（PHY-13、設計書 7.3、AD-26・AD-27）。
//
// 息が作る音圧の差の分だけ、右の端で新しい波 q を足す。左の端と、管の中と、減り方は、たたく管と同じ。
// 吹いている間は、初めて要るときに、鳴り始めから吹き終わりまでを 1 回だけ計算して控える。後は、吹き終わりの輪から、ring.ts で求める。
import { AIR_STIFFNESS } from './constants';
import type { Blow, Body } from './definition/compile';
import { weightsByAge } from './loss';
import { around, createRing, type Ring, smoothed } from './ring';

/** 吹いている間の、1 刻みごとの値。t 番目は、時刻 t から t+1 の間のもの */
export interface Breathing {
  /** 口を通る空気の速さ v（m/s）。管の中へ入る向きが正 */
  readonly flow: Float64Array;
  /** 右の端で足した波 q（音圧 ÷ γp₀） */
  readonly added: Float64Array;
  /** エッジでの、息の横のずれ y（m） */
  readonly bend: Float64Array;
}
export interface Blown {
  readonly blow: Blow;
  /** 吹いている間の値。中の配列は控えそのものなので、エンジンの外へ渡さない */
  breathing(): Breathing;
  readonly ring: Ring;
  /** 時刻 tick までに、開管を通り抜けた流れ。通り抜ける流れの値（輪の 1 周の合計）を、1 刻みずつ足したもの */
  passed(tick: number): number;
}

export function createBlown(body: Body, blow: Blow): Blown {
  const size = 2 * body.cells;
  let kept: March | undefined;
  const marched = (): March => (kept ??= march(body, blow));
  let keptAfter: Ring | undefined;
  /** 吹き終わりの輪を、鳴り始めの輪とみなしたもの（AD-03） */
  const after = (): Ring => (keptAfter ??= createRing({ ...body, start: Array.from(duringAt(blow.ticks)), tap: [] }));
  function duringAt(tick: number): Float64Array {
    const { rings } = marched();
    const count = tick % size;
    const from = tick - count;
    return advanced(marched(), around(rings.subarray(from, from + size), body.turnSign), from, count);
  }
  let keptPassed: ((tick: number) => number) | undefined;
  return {
    blow,
    breathing: marched,
    ring: {
      valueAt: (tick, place) => (tick <= blow.ticks ? duringAt(tick)[place]! + 0 : after().valueAt(tick - blow.ticks, place)),
      valuesAt: (tick) => (tick <= blow.ticks ? duringAt(tick) : after().valuesAt(tick - blow.ticks)),
    },
    passed: (tick) => (keptPassed ??= passedBy(marched().added, size, -body.logGain / size))(tick),
  };
}

/** 計算の途中の値。よく回る所を小さな関数に分けて、この中の値を渡す。1 つの大きな関数に書くと、Safari で 6〜9 倍かかった（付録 F.3） */
interface March extends Breathing {
  readonly body: Body;
  readonly blow: Blow;
  /** 往復ごとの、初めの輪を並べたもの */
  readonly rings: Float64Array;
  /** a 刻みの間のならし方（a = 0〜2N） */
  readonly weights: readonly Float64Array[];
  /** 右の端で足した波のうち、a 刻み後に右の端へかかる割合。a が `near` まで（すぐに広がる分）と、`far` から（1 往復して戻る分）のほかは、0 とみなせる */
  readonly echo: Float64Array;
  readonly near: number;
  readonly far: number;
  /** `flow` を、初めから足したものと、それをもう 1 度足したもの。番号 t は、t より前の分 */
  readonly moved: Float64Array;
  readonly movedTwice: Float64Array;
  /** `flow` を、T と 2T/3 の幅で続けて平均したものと、それを初めから足したもの */
  readonly mean: Float64Array;
  readonly meanMoved: Float64Array;
}
/** これより小さい割合は、足しても値が変わらない */
const TINY = 1e-15;

/** 鳴り始めから吹き終わりまでを、1 往復ずつ計算する（AD-26） */
function march(body: Body, blow: Blow): March {
  const { cells, turnSign } = body;
  const { ticks } = blow;
  const size = 2 * cells;
  const weightsOf = weightsByAge(body);
  const weights = Array.from({ length: size + 1 }, (_, age) => weightsOf(age));
  const echo = Float64Array.from({ length: size }, (_, age) => (age === 0 ? 0 : (weights[age]![age] ?? 0) + turnSign * (weights[age]![size - age] ?? 0)));
  let near = 0;
  while (near + 1 < cells && Math.abs(echo[near + 1]!) > TINY) near++;
  let far = size;
  while (far - 1 > near && Math.abs(echo[far - 1]!) > TINY) far--;
  const list = (length: number): Float64Array => new Float64Array(length);
  const state: March = {
    body, blow, weights, echo, near, far,
    rings: list((Math.floor(ticks / size) + 1) * size),
    flow: list(ticks), added: list(ticks), bend: list(ticks), mean: list(ticks),
    moved: list(ticks + 1), movedTwice: list(ticks + 1), meanMoved: list(ticks + 1),
  };
  let force = 0;
  for (let from = 0; from < ticks; from += size) {
    const lap = around(state.rings.subarray(from, from + size), turnSign);
    force = blowLap(state, lap, from, Math.min(from + size, ticks), force);
    if (from + size <= ticks) state.rings.set(advanced(state, lap, from, size), from + size);
  }
  return state;
}

/** 時刻 from から to の手前まで（1 往復の中）の、右の端での値を求める。`lap` は、往復の初めの輪に、前後の 1 周ぶんを足したもの。`force` は、直前の息の力 */
function blowLap(state: March, lap: Float64Array, from: number, to: number, force: number): number {
  const { body: { cells, waveSpeed }, blow, weights, echo, near, far, flow, added, bend, moved, movedTwice, mean, meanMoved } = state;
  const { ticks, fadeTicks, speed, delay, density, spread, offset, push, opening } = blow;
  const last = delay / 3;
  const gain = blow.bend * Math.exp(blow.growth) / last;
  for (let t = from; t < to; t++) {
    const count = t - from;
    // 右の端に着いた波 A。往復の初めの輪からの分と、この往復の間に足した波（輪では −q）が戻ってきた分
    const arriving = smoothed(lap, 3 * cells - 1 - count, weights[count + 1]!) - returned(echo, added, t, 1, Math.min(near, count)) - returned(echo, added, t, far, count);
    mean[t] = averaged(flow, moved, movedTwice, t, delay);
    const y = gain * (summed(meanMoved, mean, t) - summed(meanMoved, mean, t - last));
    const effect = effectAt(t, ticks, fadeTicks);
    const next = effect * speed * Math.tanh((y - offset) / spread);
    // γp₀·v/c + E·(ρ/2)·|v|v/opening = drive を、v について解く
    const drive = push * (next - force) - 2 * AIR_STIFFNESS * arriving;
    const v = (2 * drive) / density / (waveSpeed + Math.sqrt(waveSpeed ** 2 + (2 * Math.abs(drive) * effect) / (density * opening)));
    force = next;
    bend[t] = y;
    flow[t] = v;
    added[t] = v / waveSpeed + 2 * arriving;
    moved[t + 1] = moved[t]! + v;
    movedTwice[t + 1] = movedTwice[t]! + moved[t + 1]!;
    meanMoved[t + 1] = meanMoved[t]! + mean[t]!;
  }
  return force;
}
/** a = from〜to 刻み前に足した波のうち、いま右の端へかかる分 */
function returned(echo: Float64Array, added: Float64Array, t: number, from: number, to: number): number {
  let sum = 0;
  for (let age = from; age <= to; age++) sum += echo[age]! * added[t - age]!;
  return sum;
}
/** 息の効き目 E。初めと終わりの 20 ミリ秒で、0 と 1 をなめらかにつなぐ */
function effectAt(t: number, ticks: number, fadeTicks: number): number {
  const share = Math.min(t, ticks - t) / fadeTicks;
  return share >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * share);
}

/** 時刻 t より前の値を足したもの。`sums` は、整数の時刻までの合計。時刻 0 より前は 0 */
function summed(sums: Float64Array, values: Float64Array, t: number): number {
  if (t <= 0) return 0;
  const whole = Math.floor(t);
  return whole === t ? sums[whole]! : sums[whole]! + (t - whole) * values[whole]!;
}
/** `summed` を、時刻 t まで、もう 1 度足したもの */
function summedTwice(twice: Float64Array, sums: Float64Array, values: Float64Array, t: number): number {
  if (t <= 0) return 0;
  const whole = Math.floor(t);
  const part = t - whole;
  return part === 0 ? twice[whole]! : twice[whole]! + part * sums[whole]! + ((part * (part + 1)) / 2) * values[whole]!;
}
/** 時刻 t より前の値を、`delay` と、その 3 分の 2 の幅で、続けて平均したもの */
export function averaged(values: Float64Array, sums: Float64Array, twice: Float64Array, t: number, delay: number): number {
  const change = summedTwice(twice, sums, values, t) - summedTwice(twice, sums, values, t - delay);
  const before = summedTwice(twice, sums, values, t - (delay * 2) / 3) - summedTwice(twice, sums, values, t - (delay * 5) / 3);
  return (change - before) / ((delay * delay * 2) / 3);
}

/** 往復の初めの輪を count 刻み（0〜2N）進め、その間に足した波を、1 つずつ進めて重ねる。いつも新しい配列を返す */
function advanced({ body: { cells, turnSign }, weights, added }: March, lap: Float64Array, from: number, count: number): Float64Array {
  const size = 2 * cells;
  // 足した波は、右の端（N 番）から先へ進みながら、前後に広がる。輪の外へ出た分も受けられるように、前に 1 周、後ろに 2 周ぶんを取る
  const wide = new Float64Array(4 * size);
  for (let i = 0; i < count; i++) {
    const age = count - 1 - i;
    scatter(wide, size + cells + age, weights[age]!, -added[from + i]!);
  }
  const ring = new Float64Array(size);
  for (let place = 0; place < size; place++) {
    const crossed = place < count;
    const moved = smoothed(lap, size + place - count + (crossed ? size : 0), weights[count]!);
    ring[place] = (crossed ? turnSign : 1) * moved + wide[size + place]! + wide[3 * size + place]! + turnSign * (wide[place]! + wide[2 * size + place]!) + 0; // −0 を 0 にそろえる
  }
  return ring;
}
/** 1 つの値を、前後に対称な重みで広げて足す */
function scatter(wide: Float64Array, center: number, weights: Float64Array, value: number): void {
  for (let k = weights.length - 1; k > 0; k--) {
    const part = value * weights[k]!;
    wide[center + k]! += part;
    wide[center - k]! += part;
  }
  wide[center]! += value * weights[0]!;
}

/**
 * 開管を通り抜けた流れ（AD-14）。shape.ts の、たたく波の式と同じものを、1 刻みずつ進める形にしてある。
 * 流れは、波が入る 1 刻みの間に 0 から増え（その間に進むのは半分）、入り終わってから、1 刻みに `loss` ずつ減っていく。往復の初めごとに控える。
 */
function passedBy(added: Float64Array, size: number, loss: number): (tick: number) => number {
  const left = Math.exp(-loss);
  /** 1 の流れが、減りながら `ticks` 刻みの間に進む分 */
  const lasting = (ticks: number): number => (loss === 0 ? ticks : -Math.expm1(-loss * ticks) / loss);
  const each = lasting(1);
  const checkpoints = Math.floor(added.length / size) + 1;
  const sums = new Float64Array(checkpoints);
  const flows = new Float64Array(checkpoints);
  /** 往復の初めの控えから、時刻 to まで進める */
  const from = (lap: number, to: number): { readonly sum: number; readonly flow: number } => {
    let [sum, flow] = [sums[lap]!, flows[lap]!];
    for (let t = lap * size; t < to; t++) {
      const value = -added[t]!;
      sum += flow * each + value / 2;
      flow = flow * left + value;
    }
    return { sum, flow };
  };
  for (let lap = 1; lap < checkpoints; lap++) ({ sum: sums[lap], flow: flows[lap] } = from(lap - 1, lap * size));
  return (tick) => {
    const until = Math.min(tick, added.length);
    const { sum, flow } = from(Math.floor(until / size), until);
    return sum + flow * lasting(tick - until);
  };
}
