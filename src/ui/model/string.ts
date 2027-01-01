// 弦の図の形（UI-03・UI-04、docs/architecture.md 5.7・8.7）。
import { isStiff, type Range, type Run, type Shape, shapeOf, stateAt, swingOf } from '../../engine';
import type { Player } from './player';
import { bandOf, pathOf, reachOf, type Scale, timesFor } from './plot';
import { otherIn } from './rebuild';

/** 図の置き場所（ピクセル） */
export interface Area {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
/** 弦 1 本の段 */
export interface Lane {
  readonly top: number;
  readonly bottom: number;
  readonly middle: number;
  /** 変位（m）を、縦の場所にする */
  readonly y: Scale;
}
export interface StringFrame {
  /** 左の端からの位置（m）を、横の場所にする */
  readonly x: Scale;
  readonly lanes: readonly Lane[];
  /** 揺れを、長さと比べて何倍に大きく描くか */
  readonly times: number;
}

/** 図に入れる高さ（m）。どの時刻の変位も、これを超えない。行きの波と帰りの波も同じ。引っぱった高さだが、硬い弦では、離した後のほうが高くなることがあるので、越えない上限（8.7） */
const heights = new WeakMap<Run, number>();
export function heightOf(run: Run): number {
  const kept = heights.get(run);
  if (kept !== undefined) return kept;
  const result = stateAt(run, 0);
  const height = swingOf(run) ?? (result.ok ? Math.max(...run.bodies.map((_, index) => reachOf(shapeOf(result.state, index).total))) : 0);
  heights.set(run, height);
  return height;
}
/** 倍率をそろえる相手（8.7）。どちらかが硬い弦で、2 本の長さが同じなら、もう一方の弦。片方だけが小さく描かれると、形を比べにくいため */
export function peerOf({ pair, source }: Pick<Player, 'pair' | 'source'>): Run | null {
  const other = otherIn(pair);
  if (other === null) return null;
  const sides = [source.definition, other.definition];
  const isAlike = sides.every(({ bodies }) => bodies.length === 1 && bodies[0].type === 'string' && bodies[0].length === source.definition.bodies[0].length);
  return isAlike && sides.some(isStiff) ? other.run : null;
}

/** 弦を並べる枠。2 本なら、上下の 2 段。倍率は、枠と長さから決め、時刻では変えない。`spare` は、線の太さのために、段の上下に空ける幅。`peer` があれば、2 本とも入る倍率にする */
export function stringFrame(run: Run, { left, right, top, bottom }: Area, spare: number, peer: Run | null = null): StringFrame {
  const count = run.bodies.length;
  const tall = (bottom - top) / count;
  const across = (right - left) / run.bodies[0]!.length; // 横の 1 m のピクセル
  const times = timesFor((tall / 2 - spare) / (Math.max(heightOf(run), peer === null ? 0 : heightOf(peer)) * across));
  const lanes = run.bodies.map((_, index): Lane => {
    const middle = top + tall * (index + 0.5);
    return { top: top + tall * index, bottom: top + tall * (index + 1), middle, y: (value) => middle - value * across * times };
  });
  return { x: (position) => left + position * across, lanes, times };
}

export interface StringLines {
  readonly forward: string;
  readonly backward: string;
  readonly total: string;
}
export const linesOf = ({ positions, forward, backward, total }: Shape, x: Scale, { y }: Lane): StringLines => ({
  forward: pathOf(positions, forward, x, y), backward: pathOf(positions, backward, x, y), total: pathOf(positions, total, x, y),
});
/** 動いた範囲に、いま描く形も入れる（8.7）。範囲は、区切りの中を同じ速さでずらして求めるので、太さを書いた弦では、線が、わずかに外へ出ることがある */
export const including = ({ low, high }: Range, { total }: Shape): Range => ({ low: low.map((value, i) => Math.min(value, total[i]!)), high: high.map((value, i) => Math.max(value, total[i]!)) });
/** 動いた範囲。場所は `shapeOf` と同じ、マスの境目 */
export function rangeBand({ low, high }: Range, length: number, x: Scale, { y }: Lane): string {
  const positions = low.map((_, i) => (length * i) / (low.length - 1));
  return bandOf(positions, low, high, x, y);
}
