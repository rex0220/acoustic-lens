// 行きの波と帰りの波の線が、図の上で重なって、1 本に見えるか（UI-04、P28、docs/architecture.md 6.7）。
import { reachOf } from './plot';

/** 2 本の線の、いちばん離れた所（ピクセル）。これ以下なら、1 本に見える */
const NEAREST = 1;
/** 波の山の高さ（ピクセル）。これより低ければ、どちらの線も平らに見えるので、重なっていると言わない */
const LOWEST = 4;

interface Waves {
  readonly forward: Float64Array;
  readonly backward: Float64Array;
  readonly total: Float64Array;
}
/** 重なっていれば、形のある側（上か下）。重なっていなければ `null`。`pixels` は、値 1 の高さ */
export function overlapOf({ forward, backward, total }: Waves, pixels: number): 'above' | 'below' | null {
  const isHigh = Math.max(reachOf(forward), reachOf(backward)) * pixels >= LOWEST;
  if (!isHigh || reachOf(forward.map((value, i) => value - backward[i]!)) * pixels > NEAREST) return null;
  return total.reduce((sum, value) => sum + value, 0) >= 0 ? 'above' : 'below';
}
