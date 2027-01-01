// テストで使う定義。どれも JSON のとおりの、書き換えてよい新しい値を返す。
import { type Body, compileInstrument, parseInstrument } from '../src/engine/definition/compile';
import type { InstrumentDefinition } from '../src/engine/definition/types';
import { energyOf } from '../src/engine/energy';
import { harmonicsOf } from '../src/engine/harmonics';
import { createRun, type Run, type State, stateAt } from '../src/engine/run';
import { harmonicShapeOf, pressureOf, shapeOf } from '../src/engine/shape';

export type Json = Record<string, unknown>;

/** 標準の弦と管（設計書 3.2 の例） */
export const string = (changes: Json = {}): Json => ({
  type: 'string', length: 0.65, tension: 80.65, density: 0.986, decay: 4, damping: 0.06, pluck: { at: 23, height: 3 }, ...changes,
});
/** 太さと硬さを書いた弦（設計書 8.5 の例）。`stiffness: null` で、太いだけの弦 */
export const wire = (changes: Json = {}): Json => ({
  type: 'string', length: 0.65, tension: 80.65, diameter: 1, stiffness: 207, decay: 4, damping: 0.06, pluck: { at: 23, height: 3 }, ...changes,
});
export const pipe = (changes: Json = {}): Json => ({
  type: 'pipe', length: 0.39, left: 'open', temperature: 20, radius: 10, endCorrection: false, decay: 0.5, damping: 0.1, tap: { duration: 0.5, pressure: 100 }, ...changes,
});
/** 標準の管の右の端を、吹き続けるもの（設計書 7.6 の例） */
export const blown = (pressure: unknown = 100, changes: Json = {}): Json => ({
  type: 'pipe', length: 0.39, left: 'open', temperature: 20, radius: 10, endCorrection: false, decay: 0.5, damping: 0.1,
  blow: { pressure, duration: 2, distance: 4, thickness: 1, offset: 0.1, ratio: 5 }, ...changes,
});
export const instrument = (bodies: unknown, changes: Json = {}): Json => ({ format: 'acoustic-lens-instrument', version: 1, name: '標準の弦', bodies, ...changes });

/** 項目を 1 つ除いた写し */
export const without = (json: Json, key: string): Json => Object.fromEntries(Object.entries(json).filter(([name]) => name !== key));

/** 1 つの共鳴体の定義を、計算に使う形にする */
export function bodyOf(json: Json): Body {
  const result = parseInstrument(instrument([json]));
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.instrument.bodies[0]!;
}
/** 範囲の検査をせずに、計算に使う形にする。範囲の外の値で確かめるときだけ使う */
export const uncheckedBodyOf = (json: Json): Body => compileInstrument(instrument([json]) as unknown as InstrumentDefinition).bodies[0]!;
/** DEF-07 の範囲で、いちばん早く減る管 */
export const HARDEST: Json = { length: 1.5, temperature: -10, radius: 20, endCorrection: true, decay: 0.2 };

export const combine = (choices: Record<string, readonly unknown[]>): Json[] =>
  Object.entries(choices).reduce<Json[]>((list, [key, values]) => list.flatMap((json) => values.map((value) => ({ ...json, [key]: value }))), [{}]);
/** DEF-07 の範囲の端どうしの、全部の組み合わせ（弦 24 通り、管 96 通り） */
export const CORNERS: readonly Json[] = [
  ...combine({ length: [0.2, 1.5], tension: [20, 150], decay: [1, 10, null], pluck: [5, 50].map((at) => ({ at, height: 3 })) }).map(string),
  ...combine({ length: [0.2, 1.5], temperature: [-10, 40], radius: [5, 20], endCorrection: [true, false], left: ['open', 'closed'], decay: [0.2, 10, null] }).map(pipe),
];

/** 定義を鳴らす計算 */
export function runOf(...bodies: readonly Json[]): Run {
  const result = parseInstrument(instrument(bodies));
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return createRun(result.instrument);
}
export function stateOf(run: Run, tick: number): State {
  const result = stateAt(run, tick);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}
/** 共鳴体 1 つの、公開している読み出しの全部。同じ時刻どうしを比べるときに使う */
export const readingsOf = (state: State, index = 0) => ({
  tick: state.tick, seconds: state.seconds, shape: shapeOf(state, index), pressure: pressureOf(state, index), energy: energyOf(state, index),
  single: range(1, 12).map((n) => harmonicShapeOf(state, index, n)), harmonics: harmonicsOf(state),
});
/** 何往復か離れた時刻どうしを比べるとき用。時刻と、通り抜けた距離を除く。この 2 つは、元に戻らない */
export function repeatingOf(state: State, index = 0): unknown {
  const { shape: { through, ...shape }, pressure, energy, single, harmonics: { bodies, centroid } } = readingsOf(state, index);
  return { shape, speed: through?.speed, pressure, energy, single, bodies, centroid };
}
export const peakOf = (values: ArrayLike<number>): number => Array.from(values).reduce((top, value) => Math.max(top, Math.abs(value)), 0);
export const sumOf = (values: ArrayLike<number>): number => Array.from(values).reduce((sum, value) => sum + value, 0);
export const range = (from: number, count: number, step = 1): number[] => Array.from({ length: count }, (_, i) => from + i * step);
