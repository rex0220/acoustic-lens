// 時刻の目盛り: `Step` と `Step Back` の行き先（STP-01〜05、設計書 3.6）。
import { checkTick, type Run } from './run';

/** 1 区間の長さ。`eighth` は波が端から端まで進む時間の 8 分の 1、`round-trip` は 1 往復、`tenth` は 0.1 秒 */
export type StepUnit = 'eighth' | 'round-trip' | 'tenth';

/** 1 区間の刻みの数（`tenth` は端数が出る）と、k 番目の目盛り。番号から直に求めるので、丸めたずれが積み重ならない（STP-02） */
function marksOf({ roundTrip, tickSeconds }: Run, unit: StepUnit): { readonly spacing: number; readonly at: (k: number) => number } {
  if (unit === 'tenth') return { spacing: 0.1 / tickSeconds, at: (k) => Math.round(k / 10 / tickSeconds) };
  const spacing = unit === 'eighth' ? roundTrip / 16 : roundTrip; // N は 8 の倍数なので、割り切れる（AD-02）
  return { spacing, at: (k) => k * spacing };
}

/** 吹く管では、どの区間の長さでも、吹き終わりを目盛りに足す（設計書 7.4）。`first` と `last` の間（端は含まない）にあれば、それを返す */
const blowEndIn = ({ blowEnd }: Run, first: number, last: number): number | null => (blowEnd !== null && blowEnd > first && blowEnd < last ? blowEnd : null);

/** いまの時刻より後の、いちばん早い目盛り。鳴り終わりを越えるなら、鳴り終わり（STP-05） */
export function nextMark(run: Run, tick: number, unit: StepUnit): number {
  checkTick(run, tick);
  const { spacing, at } = marksOf(run, unit);
  let k = Math.floor(tick / spacing);
  while (at(k) <= tick) k++;
  return blowEndIn(run, tick, at(k)) ?? Math.min(at(k), run.end);
}

/** いまの時刻より前の、いちばん遅い目盛り。鳴り始めより前へは行かない（STP-03） */
export function previousMark(run: Run, tick: number, unit: StepUnit): number {
  checkTick(run, tick);
  const { spacing, at } = marksOf(run, unit);
  let k = Math.ceil(tick / spacing);
  while (at(k) >= tick) k--;
  return blowEndIn(run, at(k), tick) ?? Math.max(at(k), 0);
}

/** 秒にいちばん近い刻み。鳴り始めから鳴り終わりまでに収める */
export function tickAt(run: Run, seconds: number): number {
  return Math.min(Math.max(Math.round(seconds / run.tickSeconds), 0), run.end);
}
