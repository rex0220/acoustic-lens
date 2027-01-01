// 1 つの定義を鳴らす計算（Run）と、ある時刻の状態（State）（設計書 3.5・3.7）。
import { type Blown, createBlown } from './blow';
import type { Blow, Body, Instrument, Wire } from './definition/compile';
import { createRing, type Ring } from './ring';
import { createTones, createWireRing, type Tones } from './wire';

/** 鳴らす計算。中には速さのための控えだけを持ち、値は、定義と時刻だけで決まる（AD-16） */
export interface Run {
  /** 鳴り終わりの刻み */
  readonly end: number;
  /** 1 刻みの時間（秒）。1 本目の共鳴体の刻みで、時計になる（AD-12） */
  readonly tickSeconds: number;
  /** 1 往復の刻みの数 */
  readonly roundTrip: number;
  /** たたき終わりの刻み。弦と吹く管は 0 */
  readonly tapEnd: number;
  /** 吹き終わりの刻み。吹く管でなければ `null` */
  readonly blowEnd: number | null;
  readonly bodies: readonly RunBody[];
}
export interface RunBody {
  /** 基音（Hz）。硬い弦では、硬さも入れた 1 倍音の高さ */
  readonly fundamental: number;
  /** 波の速さ（m/s）。硬い弦では、1 倍音の波の速さ */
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

/** 鳴らす計算のうち、共鳴体 1 つぶん。エンジンの中だけで使う */
export interface Voice {
  readonly body: Body;
  readonly ring: Ring;
  /** 息の計算。吹く管でなければ `null` */
  readonly blown: Blown | null;
  /** 太さを書いた弦の聴く音。ほかでは `null` */
  readonly tones: Tones | null;
}
/** 状態の中身のうち、共鳴体 1 つぶん。エンジンの中だけで使う */
export interface Snapshot {
  readonly voice: Voice;
  readonly body: Body;
  /** その共鳴体の刻みで数えた時刻 */
  readonly tick: number;
  readonly ring: Float64Array;
  /** 倍音を測る輪。たたき終わりより前なら、たたき終わりの輪（PHY-10） */
  readonly struck: Float64Array;
}

const voices = new WeakMap<Run, readonly Voice[]>();
export const voicesIn = (run: Run): readonly Voice[] => voices.get(run)!;
const snapshots = new WeakMap<State, readonly Snapshot[]>();
export const snapshotsIn = (state: State): readonly Snapshot[] => snapshots.get(state)!;

/** 渡された値を後で書き換えられても変わらないように、写しを持つ（ENG-08）。`{ ...body }` は、受け継いだ項目を落とすので、1 つずつ読む */
const copyOf = ({ type, length, leftExtension, waveSpeed, fundamental, cells, tickSeconds, duration, stiffness, turnSign, smoothing, logGain, start, tap, blow, wire }: Body): Body =>
  Object.freeze({
    type, length, leftExtension, waveSpeed, fundamental, cells, tickSeconds, duration, stiffness, turnSign, smoothing, logGain,
    start: Object.freeze([...start]), tap: Object.freeze([...tap]), blow: blow && copyOfBlow(blow), wire: wire && copyOfWire(wire),
  });
const copyOfBlow = ({ ticks, fadeTicks, speed, delay, density, bend, growth, spread, offset, push, opening }: Blow): Blow =>
  Object.freeze({ ticks, fadeTicks, speed, delay, density, bend, growth, spread, offset, push, opening });
const copyOfWire = ({ bend, ideal, at, height, give }: Wire): Wire => Object.freeze({ bend, ideal, at, height, give });

function voiceFor(body: Body): Voice {
  const { blow, wire } = body;
  if (wire) return { body, ring: createWireRing(body, wire), blown: null, tones: createTones(body, wire) };
  const blown = blow && createBlown(body, blow);
  return { body, ring: blown ? blown.ring : createRing(body), blown, tones: null };
}

export function createRun(instrument: Instrument): Run {
  const bodies = instrument.bodies.map(copyOf);
  const first = bodies[0]!;
  const run: Run = Object.freeze({
    end: Math.round(Math.max(...bodies.map(({ duration }) => duration)) / first.tickSeconds),
    tickSeconds: first.tickSeconds,
    roundTrip: 2 * first.cells,
    tapEnd: first.tap.length,
    blowEnd: first.blow && first.blow.ticks,
    bodies: Object.freeze(bodies.map(({ fundamental, waveSpeed, length }) => Object.freeze({ fundamental, waveSpeed, length }))),
  });
  voices.set(run, bodies.map(voiceFor));
  return run;
}

/** 0〜end の整数でない時刻を、例外にする。エンジンの中だけで使う */
export function checkTick(run: Run, tick: number): void {
  if (!Number.isInteger(tick) || tick < 0 || tick > run.end) throw new RangeError(`時刻は 0〜${run.end} の整数にしてください: ${tick}`);
}

/** 共鳴体の計算。`index` は共鳴体の番号（0 か 1）。エンジンの中だけで使う */
export function voiceOf(run: Run, index: number): Voice {
  const voice = voicesIn(run)[index];
  if (!voice) throw new RangeError(`共鳴体の番号が違います: ${index}`);
  return voice;
}
/** その時刻にいちばん近い、共鳴体の自分の刻み。1 本目では、時刻そのもの（AD-12） */
export const ownTickOf = (run: Run, tick: number, index: number): number => (index === 0 ? tick : Math.round((tick * run.tickSeconds) / voiceOf(run, index).body.tickSeconds));

/** 時刻（0〜end の整数の刻み）の状態。有限でない値になったら、状態を作らずに理由を返す（ENG-07） */
export function stateAt(run: Run, time: number): StateResult {
  checkTick(run, time);
  const tick = time + 0; // −0 を 0 にそろえる
  const found = voicesIn(run).map((voice, index): Snapshot => {
    const { body, ring } = voice;
    const own = ownTickOf(run, tick, index);
    const values = ring.valuesAt(own);
    return { voice, body, tick: own, ring: values, struck: own < body.tap.length ? ring.valuesAt(body.tap.length) : values };
  });
  if (!found.every(({ ring, struck }) => ring.every(Number.isFinite) && struck.every(Number.isFinite))) return { ok: false, reason: 'not-finite' };
  const state: State = Object.freeze({ tick, seconds: tick * run.tickSeconds });
  snapshots.set(state, found);
  return { ok: true, state };
}

/** 状態の中身。`index` は共鳴体の番号（0 か 1） */
export function snapshotOf(state: State, index: number): Snapshot {
  const snapshot = snapshotsIn(state)[index];
  if (!snapshot) throw new RangeError(`共鳴体の番号が違います: ${index}`);
  return snapshot;
}
