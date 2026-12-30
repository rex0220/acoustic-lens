// 重みを付けた直線の当てはめ。時計（main.ts）と録音（recording.mjs）の両方で使う
export interface Fit { readonly slope: number; readonly at: (x: number) => number }
/** points は [x, y, 重み]。重みを書かなければ 1 */
export function fitLine(points: readonly (readonly number[])[]): Fit {
  let w = 0, mx = 0, my = 0; for (const [x, y, k = 1] of points as [number, number, number?][]) { w += k; mx += k * x; my += k * y; } mx /= w; my /= w;
  let xy = 0, xx = 0; for (const [x, y, k = 1] of points as [number, number, number?][]) { xy += k * (x - mx) * (y - my); xx += k * (x - mx) ** 2; }
  const slope = xy / xx; return { slope, at: (x) => my + slope * (x - mx) };
}
export const centsOf = (ratio: number): number => 1200 * Math.log2(ratio);
