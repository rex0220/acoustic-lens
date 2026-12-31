// 弦と管の形: 変位、管の音圧、倍音 1 つだけの形（設計書 3.4「変位と粒の動き」、AD-14）。
import { AIR_STIFFNESS } from './constants';
import type { Body } from './definition/compile';
import { partOf } from './parts';
import { snapshotOf, type State, type Voice } from './run';

/** 変位（m）。弦は上下、管は空気の粒の左右の動き。場所は、マスの境目の N+1 か所 */
export interface Shape {
  /** 実際の左の端を 0 とした位置（m）。補正を入れた開管では、負の値から始まる */
  readonly positions: Float64Array;
  /** 行きの波（右へ進む）、帰りの波（左へ進む）と、その和 */
  readonly forward: Float64Array;
  readonly backward: Float64Array;
  readonly total: Float64Array;
  /** 開管を通り抜ける一定の流れの、時刻 0 からの距離（m）と、いまの速さ（m/s）。動きには入れない（P5）。弦と閉管では `null` */
  readonly through: { readonly distance: number; readonly speed: number } | null;
}
/** 音圧（Pa）。場所は、マスの真ん中の N か所 */
export interface Pressure {
  readonly positions: Float64Array;
  readonly forward: Float64Array;
  readonly backward: Float64Array;
  readonly total: Float64Array;
}
export interface HarmonicShape {
  readonly positions: Float64Array;
  /** その倍音だけの、いまの変位（m） */
  readonly shape: Float64Array;
  /** 変位の節と腹の位置（m）。管では、音圧の節と腹は、この逆になる */
  readonly nodes: readonly number[];
  readonly antinodes: readonly number[];
}

const isOpenPipe = ({ type, turnSign }: Body): boolean => type === 'pipe' && turnSign === 1;
/** 長さの share 倍の所の位置（m） */
const positionAt = ({ length, leftExtension }: Body, share: number): number => length * share - leftExtension;
const boundaries = (body: Body): Float64Array => Float64Array.from({ length: body.cells + 1 }, (_, i) => positionAt(body, i / body.cells));
function sum(values: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i]!;
  return total;
}
const add = (a: Float64Array, b: Float64Array): Float64Array => a.map((value, i) => value + b[i]!);

export function shapeOf(state: State, index: number): Shape {
  const { voice, body, tick, ring } = snapshotOf(state, index);
  const { forward, backward } = displacementOf(body, tick, ring);
  return { positions: boundaries(body), forward, backward, total: add(forward, backward), through: isOpenPipe(body) ? throughOf(voice, tick, ring) : null };
}

/** 輪を 1 周ぶん足し合わせて（積分して）、行きと帰りの変位にする。tick は、その共鳴体の刻み */
export function displacementOf(body: Body, tick: number, ring: Float64Array): Waves {
  const { type, cells, length, turnSign, tap } = body;
  const size = ring.length;
  const step = length / cells;
  const slope = type === 'string' ? 1 : -1; // 弦の値は変位の傾き、管の値は縮みで、傾きの逆
  const mean = isOpenPipe(body) ? meanOf(ring) : 0; // 通り抜ける流れは、動きに入れない
  const path = new Float64Array(size + 1);
  for (let i = 0; i < size; i++) path[i + 1] = path[i]! + slope * (ring[i]! - mean) * step;

  // 積分の定数。弦と開管は「1 周の平均が 0」、閉管は「1 周で正負が逆になる」ことから決まる
  const offset = turnSign === 1 ? -sum(path) / size : -path[size]! / 2;
  // 閉管では、たたく間に送り込んだ分だけ、空気が右へ動いたままになる
  const pushed = turnSign === 1 ? 0 : sum(tap.slice(0, tick)) * step;
  return {
    forward: Float64Array.from({ length: cells + 1 }, (_, i) => path[i]! + offset + pushed / 2),
    backward: Float64Array.from({ length: cells + 1 }, (_, i) => -slope * (path[size - i]! + offset) + pushed / 2),
  };
}
const meanOf = (ring: Float64Array): number => sum(ring) / ring.length;

/** 開管を通り抜ける流れ。入った波ごとに、減りながら進んだ距離を足す */
function throughOf({ body, blown }: Voice, tick: number, ring: Float64Array): { distance: number; speed: number } {
  const { cells, length, waveSpeed } = body;
  const size = 2 * cells;
  return { distance: ((2 * length) / cells / size) * (blown ? blown.passed(tick) : tappedThrough(body, tick)), speed: 2 * waveSpeed * meanOf(ring) };
}
function tappedThrough({ cells, logGain, tap }: Body, tick: number): number {
  const size = 2 * cells;
  const loss = -logGain / size; // 流れが 1 刻みに減る割合の対数
  let moved = 0;
  tap.slice(0, tick).forEach((value, i) => {
    // 流れは、波が入る 1 刻みの間に 0 から増え（その間に進むのは半分）、入り終わってから減っていく
    const age = tick - i - 1;
    moved += value * (0.5 + (loss === 0 ? age : -Math.expm1(-loss * age) / loss));
  });
  return moved;
}

/** 管の中の音圧。弦では `null` */
export function pressureOf(state: State, index: number): Pressure | null {
  const { body, ring } = snapshotOf(state, index);
  if (body.type === 'string') return null;
  const { forward, backward } = pressureWavesOf(body, ring);
  return { positions: Float64Array.from({ length: body.cells }, (_, i) => positionAt(body, (i + 0.5) / body.cells)), forward, backward, total: add(forward, backward) };
}

interface Waves {
  readonly forward: Float64Array;
  readonly backward: Float64Array;
}
const pressureWavesOf = ({ cells }: Body, ring: Float64Array): Waves => ({
  forward: ring.slice(0, cells).map((value) => AIR_STIFFNESS * value),
  // 帰りの波は、輪の後ろ半分を裏返したもの。開いた右の端で、正負が変わっている
  backward: Float64Array.from({ length: cells }, (_, i) => -AIR_STIFFNESS * ring[2 * cells - 1 - i]! + 0),
});
/** 行きと帰りの波。弦では変位（m、N+1 か所）、管では音圧（Pa、N か所）。tick は、その共鳴体の刻み。エンジンの中だけで使う */
export const wavesOf = (body: Body, tick: number, ring: Float64Array): Waves => (body.type === 'string' ? displacementOf(body, tick, ring) : pressureWavesOf(body, ring));

/** n 倍音だけの形と、節・腹（UI-05）。閉管の偶数倍音では `null` */
export function harmonicShapeOf(state: State, index: number, n: number): HarmonicShape | null {
  const { body, ring } = snapshotOf(state, index);
  if (!Number.isInteger(n) || n < 1 || n >= body.cells) throw new RangeError(`倍音の番号が違います: ${n}`);
  const closed = body.turnSign === -1;
  if (closed && n % 2 === 0) return null;
  const { cosine, sine, phase } = partOf(body, ring, n);
  // 成分を、マスの境目まで足し合わせて、行きと帰りを足した式。左の端は、弦と閉管では節、開管では腹になる
  const scale = body.length / body.cells / Math.sin(phase / 2);
  const wave = body.type === 'string' ? (i: number) => scale * cosine * Math.sin(phase * i) : closed ? (i: number) => -scale * cosine * Math.sin(phase * i) : (i: number) => scale * sine * Math.cos(phase * i);

  // 節と腹は、半波長の半分ずつに、交互に並ぶ
  const quarters = closed ? n : 2 * n; // 長さが、4 分の 1 波長の何個ぶんか
  const places = Array.from({ length: quarters + 1 }, (_, i) => positionAt(body, i / quarters));
  const startsWithNode = !isOpenPipe(body);
  return {
    positions: boundaries(body),
    shape: Float64Array.from({ length: body.cells + 1 }, (_, i) => wave(i)),
    nodes: places.filter((_, i) => (i % 2 === 0) === startsWithNode),
    antinodes: places.filter((_, i) => (i % 2 === 0) !== startsWithNode),
  };
}
