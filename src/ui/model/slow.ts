// 1x の間に、ゆっくり動いて見えるように選ぶ、実際の状態（UI-06、AD-20、docs/architecture.md 5.7「1x の間」・7.8・8.7）。
import { type Range, rangeOf, type Run, type State, stateAt, steadyOf, stretchOf, tickAt } from '../../engine';

/** 同じ形のくり返し。`from`（秒）から数えて、1 秒に `hertz` 回 */
export interface Cycle {
  readonly from: number;
  readonly hertz: number;
}
/** その時刻のくり返し。吹いた音の高さは、管の基音の整数倍から少しずれるので、吹いている間は、鳴っている高さで数える。吹き終わりの後は、管の基音に戻る。境目で、形が跳ばないように、後のほうは、前の数え方の区切りから数え始める */
export function cycleAt(run: Run, seconds: number, index: number): Cycle {
  const { fundamental } = run.bodies[index]!;
  const sound = steadyOf(run)?.sound;
  if (run.blowEnd === null || !sound) return { from: 0, hertz: fundamental };
  const [blown, blowEnd] = [sound.pitch / sound.overtone, run.blowEnd * run.tickSeconds];
  return seconds < blowEnd ? { from: 0, hertz: blown } : { from: Math.floor(blowEnd * blown + 1e-9) / blown, hertz: fundamental };
}

/**
 * 1x の間に描く刻み。共鳴体の直近の 1 周期の中から、1 秒で 1 周期ぶん進むように選ぶ。時刻だけで決まる。
 * まだ、その所まで来ていなければ、いまの刻み
 */
export function slowTick(run: Run, tick: number, index: number): number {
  const { from, hertz } = cycleAt(run, tick * run.tickSeconds, index);
  const period = 1 / (hertz * run.tickSeconds); // 1 本目では整数。2 本目では、1 本目の刻みで数えるので、端数が出る。吹いた音でも出る
  const offset = from / run.tickSeconds + Math.round(((tick * run.tickSeconds) % 1) * period);
  const chosen = Math.round(Math.floor((tick - offset) / period + 1e-9) * period + offset);
  return chosen < 0 ? tick : Math.min(chosen, tick);
}
/** その刻みの状態。計算できなければ、いまの状態のまま */
export function slowState(run: Run, state: State, index: number): State {
  const result = stateAt(run, slowTick(run, state.tick, index));
  return result.ok ? result.state : state;
}

/** 図に描く状態。1x で動いている間は、ゆっくり動いて見えるように選んだもの、ほかは、見せているもの */
export const drawnState = (run: Run, shown: State, index: number, isFast: boolean): State => (isFast ? slowState(run, shown, index) : shown);

/** 弦の範囲を求め直す間隔（秒） */
const INTERVAL = 0.05;
/** 動いた範囲を求める刻み。弦は、いちばん早く減るものでも、間に 3 dB しか変わらないので、0.05 秒ごとにする。ただし、切り下げた時刻が 1 周期より前なら、まだ動いていない所があるので、いまの時刻（太い弦の 1 周期は、63 ミリ秒まである）。管は早く減り、硬い弦は 1 周期ごとに形が変わるので、毎回求める */
export function rangeTick(run: Run, tick: number, isString: boolean): number {
  if (!isString || stretchOf(run) !== null) return tick;
  const from = Math.floor((tick * run.tickSeconds) / INTERVAL + 1e-9) * INTERVAL;
  return from * Math.min(...run.bodies.map(({ fundamental }) => fundamental)) < 1 ? tick : Math.min(tickAt(run, from), tick);
}

/** 直前に求めた範囲。描き替えのたびに、同じ計算をくり返さない */
const ranges = new WeakMap<Run, { readonly tick: number; readonly bodies: readonly Range[] }>();
/** 共鳴体ごとの、直近の 1 周期で動いた範囲 */
export function rangesAt(run: Run, tick: number, isString: boolean): readonly Range[] {
  const at = rangeTick(run, tick, isString);
  const kept = ranges.get(run);
  if (kept?.tick === at) return kept.bodies;
  const bodies = run.bodies.map((_, index) => rangeOf(run, at, index));
  ranges.set(run, { tick: at, bodies });
  return bodies;
}
