// 吹く強さを上げていったときに、鳴る倍音の番号（PHY-15）。1 回が 2 秒ぶんの計算なので、開管と閉管で、テストのファイルを分けて同時に動かす。
import { steadyOf } from '../src/engine';
import { blown, type Json, runOf } from './helpers';

/** つまみで選べる強さ（20〜99 は 1 おき、100〜1200 は 10 おき）を、割合で同じくらいの間に選んだもの */
export function strengths(count: number): number[] {
  const all = Array.from({ length: count }, (_, i) => 20 * 60 ** (i / (count - 1))).map((value) => (value < 100 ? Math.round(value) : 10 * Math.round(value / 10)));
  return [...new Set(all)];
}
/** 強さごとの、鳴っている倍音。鳴らなければ 0 */
export const overtonesAt = (pressures: readonly number[], changes: Json): number[] => pressures.map((pressure) => steadyOf(runOf(blown(pressure, changes)))!.sound?.overtone ?? 0);
/** 順に並べた、違う番号だけ */
export const stepsIn = (overtones: readonly number[]): number[] => overtones.filter((each, i) => each !== overtones[i - 1]);
export const LENGTHS = [0.2, 0.3, 0.39, 0.65, 1, 1.2, 1.5];
export const DECAYS = [0.2, 0.5, 2, 10, null];
/** 前より小さくなった所（鳴らなくなった所も） */
export const dropsIn = (overtones: readonly number[]): number => overtones.filter((each, i) => i > 0 && each < overtones[i - 1]!).length;
