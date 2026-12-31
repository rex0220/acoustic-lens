// 図に描く線と、倍率（docs/architecture.md 5.7）。

/** 値を画面の場所（ピクセル）に直す式 */
export type Scale = (value: number) => number;

/** 図に使う倍率: 1・1.5・2・3・4・5・6・8 × 10ⁿ */
const TIMES = [1, 1.5, 2, 3, 4, 5, 6, 8] as const;
/** `limit` 以下で、いちばん大きい倍率。1 倍より小さくはしない。大きさが 0 のもの（`limit` が無限大）は、1 倍とする */
export function timesFor(limit: number): number {
  let best = 1;
  if (!Number.isFinite(limit)) return best;
  for (let digit = 1; digit <= limit; digit *= 10) for (const each of TIMES) if (each * digit <= limit) best = each * digit;
  return best;
}

/** `least` 以上で、いちばん小さい、同じ並びの数。吹く管の、音圧の目盛りに使う（7.8） */
export function scaleAbove(least: number): number {
  const digit = 10 ** Math.floor(Math.log10(least));
  return (TIMES.find((each) => each * digit >= least) ?? 10) * digit;
}

/** 折れ線の `d` */
export function pathOf(positions: Float64Array, values: Float64Array, x: Scale, y: Scale): string {
  let path = '';
  for (let i = 0; i < values.length; i++) path += `${i === 0 ? 'M' : 'L'}${x(positions[i]!).toFixed(1)} ${y(values[i]!).toFixed(1)}`;
  return path;
}
/** 2 本の線の間を塗る `d`。上の縁を右へ、下の縁を左へたどる */
export const bandOf = (positions: Float64Array, low: Float64Array, high: Float64Array, x: Scale, y: Scale): string =>
  `${pathOf(positions, high, x, y)}${pathOf(positions.slice().reverse(), low.slice().reverse(), x, y).replace('M', 'L')}Z`;

/** 大きさの最大 */
export function reachOf(values: Float64Array): number {
  let reach = 0;
  for (const value of values) reach = Math.max(reach, Math.abs(value));
  return reach;
}
