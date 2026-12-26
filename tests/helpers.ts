// テストで使う定義。どれも JSON のとおりの、書き換えてよい新しい値を返す。
import { type Body, compileInstrument, parseInstrument } from '../src/engine/definition/compile';
import type { InstrumentDefinition } from '../src/engine/definition/types';

export type Json = Record<string, unknown>;

/** 標準の弦と管（設計書 3.2 の例） */
export const string = (changes: Json = {}): Json => ({
  type: 'string', length: 0.65, tension: 80.65, density: 0.986, decay: 4, damping: 0.06, pluck: { at: 23, height: 3 }, ...changes,
});
export const pipe = (changes: Json = {}): Json => ({
  type: 'pipe', length: 0.39, left: 'open', temperature: 20, radius: 10, endCorrection: false, decay: 0.5, damping: 0.1, tap: { duration: 0.5, pressure: 100 }, ...changes,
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

const combine = (choices: Record<string, readonly unknown[]>): Json[] =>
  Object.entries(choices).reduce<Json[]>((list, [key, values]) => list.flatMap((json) => values.map((value) => ({ ...json, [key]: value }))), [{}]);
/** DEF-07 の範囲の端どうしの、全部の組み合わせ（弦 24 通り、管 96 通り） */
export const CORNERS: readonly Json[] = [
  ...combine({ length: [0.2, 1.5], tension: [20, 150], decay: [1, 10, null], pluck: [5, 50].map((at) => ({ at, height: 3 })) }).map(string),
  ...combine({ length: [0.2, 1.5], temperature: [-10, 40], radius: [5, 20], endCorrection: [true, false], left: ['open', 'closed'], decay: [0.2, 10, null] }).map(pipe),
];
