// 1x の間に、ゆっくり動いて見えるように選ぶ、実際の状態（UI-06、AD-20、docs/architecture.md 5.7「1x の間」）。
import { type Range, rangeOf, type Run, type State, stateAt, tickAt } from '../../engine';

/**
 * 1x の間に描く刻み。共鳴体の直近の 1 周期の中から、1 秒で 1 周期ぶん進むように選ぶ。時刻だけで決まる。
 * まだ、その所まで来ていなければ、いまの刻み
 */
export function slowTick(run: Run, tick: number, index: number): number {
  const period = 1 / (run.bodies[index]!.fundamental * run.tickSeconds); // 1 本目では整数。2 本目では、1 本目の刻みで数えるので、端数が出る
  const offset = Math.round(((tick * run.tickSeconds) % 1) * period);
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

/** 弦の範囲を求め直す間隔（秒）。どの弦の 1 周期（最大 21 ミリ秒）よりも長い */
const INTERVAL = 0.05;
/** 動いた範囲を求める刻み。弦は、いちばん早く減るものでも、間に 3 dB しか変わらないので、0.05 秒ごとにする。管は早く減るので、毎回求める */
export function rangeTick(run: Run, tick: number, isString: boolean): number {
  const seconds = tick * run.tickSeconds;
  return isString && seconds >= INTERVAL ? Math.min(tickAt(run, Math.floor(seconds / INTERVAL + 1e-9) * INTERVAL), tick) : tick;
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
