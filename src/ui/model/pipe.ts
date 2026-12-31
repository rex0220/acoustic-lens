// 管の図の形: 音圧の色、空気の粒、音圧の曲線（UI-03・UI-04、P10、docs/architecture.md 5.7・7.8）。
import { AIR_STIFFNESS, type PipeDefinition, type Pressure, pressureOf, type Range, type Run, type Shape, shapeOf, stateAt, steadyOf } from '../../engine';
import { bandOf, pathOf, reachOf, type Scale, scaleAbove, timesFor } from './plot';

/** 粒の数。横に 60 個、縦に 4 段 */
export const COLUMNS = 60;
export const ROWS = 4;
/** 動きの頭の上限（管の長さに対する割合） */
const WIDEST_MOVE = 0.1;
/** 隣の粒との間隔の縮みの上限。元の 3 割より狭くしない */
const TIGHTEST = 0.7;
/** 動きの頭を求めるために、1 周期を分ける数 */
const PARTS = 16;
/** 色の濃さの段の数。1 段は、地の色との差の 5% で、段は見えない */
const SHADES = 20;

/** 粒の動きの頭（m）。たたく管では、初めの 1 周期、吹く管では、続いている音の 1 周期から。流れを除いたもの */
function moveOf(run: Run): number {
  const period = 1 / (run.bodies[0]!.fundamental * run.tickSeconds);
  const from = Math.max(0, (steadyOf(run)?.tick ?? period) - period);
  let head = 0;
  for (let part = 0; part <= PARTS; part++) {
    const result = stateAt(run, Math.min(Math.round(from + (period * part) / PARTS), run.end));
    if (result.ok) head = Math.max(head, reachOf(shapeOf(result.state, 0).total));
  }
  return head;
}
/** 色と目盛りの基準にする音圧（Pa）。たたく管では、たたく波の頭。吹く管では、続いている波の、いちばん大きな音圧を切り上げたもの。鳴らなければ、吹く強さ */
export function basePressureOf(run: Run, { tap, blow }: PipeDefinition): number {
  if (tap) return tap.pressure;
  const { sound, pressure } = steadyOf(run)!;
  return sound === null ? blow.pressure : scaleAbove(pressure);
}
/** 波が重なったときの、いちばん大きな音圧（Pa）。たたいた波は、閉じた端で重なるので、頭の 2 倍。吹く管の基準は、重なった後の大きさ */
const highestOf = (run: Run, pipe: PipeDefinition): number => basePressureOf(run, pipe) * (pipe.tap && pipe.left === 'closed' ? 2 : 1);
const grainTimes = new WeakMap<Run, number>();
/**
 * 粒の動きを、何倍に大きく描くか。動きの頭が管の長さの 10% を超えず、粒の間隔が元の 3 割より狭くならない所まで（1A-07）。
 * 間隔の縮みの上限は、いちばん大きな音圧 ÷ 空気の硬さ
 */
export function grainTimesOf(run: Run, pipe: PipeDefinition): number {
  const kept = grainTimes.get(run);
  if (kept !== undefined) return kept;
  const squeeze = highestOf(run, pipe) / AIR_STIFFNESS;
  const times = timesFor(Math.min((WIDEST_MOVE * run.bodies[0]!.length) / moveOf(run), TIGHTEST / squeeze));
  grainTimes.set(run, times);
  return times;
}

/** 粒の、止まっているときの場所。計算する長さを 1 とする。1 段おきに、半分ずらす */
export const restOf = (column: number, row: number): number => (column + (row % 2 === 0 ? 0.25 : 0.75)) / COLUMNS;

/**
 * 粒の横の場所（計算する長さを 1 とする）。段ごとに `COLUMNS` 個ずつ。
 * 開管で `withFlow` なら、通り抜けた距離を足し、端から出た粒は反対の端から入れ直す（P10）。閉管の粒は、右の端から出ても、すぐ戻るので、そのまま
 */
export function grainsOf({ positions, total, through }: Shape, times: number, withFlow: boolean): readonly number[] {
  const last = total.length - 1;
  const length = positions[last]! - positions[0]!;
  const flow = withFlow && through !== null ? through.distance : 0;
  const grains: number[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const rest = restOf(column, row);
      const cell = Math.min(Math.floor(rest * last), last - 1);
      const share = rest * last - cell;
      const moved = total[cell]! + share * (total[cell + 1]! - total[cell]!);
      const place = rest + ((moved + flow) * times) / length;
      grains.push(through === null || !withFlow ? place : place - Math.floor(place));
    }
  }
  return grains;
}
/** 粒を、1 本の線にまとめる。長さ 0 の線を、丸い端で描く */
export const grainPath = (grains: readonly number[], x: Scale, rowY: (row: number) => number): string =>
  grains.map((place, i) => `M${x(place).toFixed(1)} ${rowY(Math.floor(i / COLUMNS)).toFixed(1)}h0`).join('');

/** 同じ濃さの所を、まとめて塗る四角 */
export interface Tint {
  readonly isHigh: boolean;
  /** 1〜`SHADES` */
  readonly shade: number;
  /** 濃さ（0〜1） */
  readonly strength: number;
  readonly path: string;
}
/** 音圧の色。濃さの基準 `head` は、`basePressureOf`。時刻では変えない。`x` は、位置（m）から */
export function tintsOf({ total }: Pressure, edges: (cell: number) => number, head: number, top: number, bottom: number): readonly Tint[] {
  const paths = new Map<number, string>();
  const shadeAt = (cell: number): number => Math.round(Math.max(-1, Math.min(1, total[cell]! / head)) * SHADES);
  for (let start = 0; start < total.length; ) {
    const shade = shadeAt(start);
    let end = start + 1;
    while (end < total.length && shadeAt(end) === shade) end++;
    // `−0` と 0 は、同じ「地の色」
    if (shade !== 0) paths.set(shade, `${paths.get(shade) ?? ''}M${edges(start).toFixed(1)} ${top}H${edges(end).toFixed(1)}V${bottom}H${edges(start).toFixed(1)}Z`);
    start = end;
  }
  return [...paths].sort(([a], [b]) => a - b).map(([shade, path]) => ({ isHigh: shade > 0, shade: Math.abs(shade), strength: Math.abs(shade) / SHADES, path }));
}

export interface PressureLines {
  readonly forward: string;
  readonly backward: string;
  readonly total: string;
}
export const pressureLines = ({ positions, forward, backward, total }: Pressure, x: Scale, y: Scale): PressureLines => ({
  forward: pathOf(positions, forward, x, y), backward: pathOf(positions, backward, x, y), total: pathOf(positions, total, x, y),
});
export const pressureBand = ({ positions }: Pressure, { low, high }: Range, x: Scale, y: Scale): string => bandOf(positions, low, high, x, y);
const reaches = new WeakMap<Run, number>();
/**
 * 音圧の頭（Pa）。曲線の縦の幅を決める。
 * たたいた波が減る管では、たたいている間だけ、左の端の 1〜2 マスの音圧が、たたく波の頭を超える（3.4）。線が切れないように、計算した頭も見る
 */
export function pressureReach(run: Run, pipe: PipeDefinition): number {
  const kept = reaches.get(run);
  if (kept !== undefined) return kept;
  let reach = highestOf(run, pipe);
  for (let tick = 1; tick <= run.tapEnd; tick++) {
    const result = stateAt(run, tick);
    if (!result.ok) continue;
    const { forward, backward, total } = pressureOf(result.state, 0)!;
    reach = Math.max(reach, reachOf(forward), reachOf(backward), reachOf(total));
  }
  reaches.set(run, reach);
  return reach;
}
