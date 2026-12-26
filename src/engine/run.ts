// 1 つの定義を鳴らす計算（Run）と、ある時刻の状態（State）（設計書 3.5・3.7）。
import type { Body, Instrument } from './definition/compile';
import { createRing, type Ring } from './ring';

/** 鳴らす計算。中には速さのための控えだけを持ち、値は、定義と時刻だけで決まる（AD-16） */
export interface Run {
  /** 鳴り終わりの刻み */
  readonly end: number;
  /** 1 刻みの時間（秒）。1 本目の共鳴体の刻みで、時計になる（AD-12） */
  readonly tickSeconds: number;
  /** 1 往復の刻みの数 */
  readonly roundTrip: number;
  /** たたき終わりの刻み。弦は 0 */
  readonly tapEnd: number;
  readonly bodies: readonly RunBody[];
}
export interface RunBody {
  /** 基音（Hz） */
  readonly fundamental: number;
  /** 波の速さ（m/s） */
  readonly waveSpeed: number;
  /** 計算する長さ（m） */
  readonly length: number;
}

/** ある時刻の状態。値は `shapeOf`・`energyOf` などで読み出す。中の輪は、外から見えない（ENG-08） */
export interface State {
  readonly tick: number;
  readonly seconds: number;
}
export type StateResult = { readonly ok: true; readonly state: State } | { readonly ok: false; readonly reason: 'not-finite' };

/** 状態の中身のうち、共鳴体 1 つぶん。エンジンの中だけで使う */
export interface Snapshot {
  readonly body: Body;
  /** その共鳴体の刻みで数えた時刻 */
  readonly tick: number;
  readonly ring: Float64Array;
}

const voicesOf = new WeakMap<Run, readonly { readonly body: Body; readonly ring: Ring }[]>();
const snapshotsOf = new WeakMap<State, readonly Snapshot[]>();

export function createRun({ bodies }: Instrument): Run {
  const first = bodies[0]!;
  const run: Run = Object.freeze({
    end: Math.round(Math.max(...bodies.map(({ duration }) => duration)) / first.tickSeconds),
    tickSeconds: first.tickSeconds,
    roundTrip: 2 * first.cells,
    tapEnd: first.tap.length,
    bodies: Object.freeze(bodies.map(({ fundamental, waveSpeed, length }) => Object.freeze({ fundamental, waveSpeed, length }))),
  });
  voicesOf.set(run, bodies.map((body) => ({ body, ring: createRing(body) })));
  return run;
}

/** 時刻 tick（0〜end の整数）の状態。有限でない値になったら、状態を作らずに理由を返す（ENG-07） */
export function stateAt(run: Run, tick: number): StateResult {
  if (!Number.isInteger(tick) || tick < 0 || tick > run.end) throw new RangeError(`時刻は 0〜${run.end} の整数にしてください: ${tick}`);
  const seconds = tick * run.tickSeconds;
  const snapshots = voicesOf.get(run)!.map(({ body, ring }, index): Snapshot => {
    // 2 本目の弦は、その時刻にいちばん近い、自分の刻みの状態を使う（AD-12）
    const own = index === 0 ? tick : Math.round(seconds / body.tickSeconds);
    return { body, tick: own, ring: ring.valuesAt(own) };
  });
  if (!snapshots.every(({ ring }) => ring.every(Number.isFinite))) return { ok: false, reason: 'not-finite' };
  const state: State = Object.freeze({ tick, seconds });
  snapshotsOf.set(state, snapshots);
  return { ok: true, state };
}

/** 状態の中身。`index` は共鳴体の番号（0 か 1） */
export function snapshotOf(state: State, index: number): Snapshot {
  const snapshot = snapshotsOf.get(state)?.[index];
  if (!snapshot) throw new RangeError(`共鳴体の番号が違います: ${index}`);
  return snapshot;
}
