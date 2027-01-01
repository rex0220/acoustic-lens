// 吹く強さのつまみ（UI-12、P55、docs/architecture.md 7.8）。割合で並ぶように、目盛りは強さの対数にする。

/** つまみで選べる強さ（Pa）。20〜99 は 1 おき、100〜1200 は 10 おき */
export const STRENGTHS: readonly number[] = [...Array.from({ length: 80 }, (_, i) => 20 + i), ...Array.from({ length: 111 }, (_, i) => 100 + 10 * i)];
/** つまみの上の場所。桁を短くしておく。長いと、ブラウザーが字を縮めた分の差で、動かしていないのに、動いたことになる（付録 C.23） */
export const positionOf = (strength: number): number => Number(Math.log(strength).toFixed(4));
/** 動いたとみなす、いちばん小さな差。となりどうしは、0.008 より離れている */
const SLACK = 5e-4;

/** つまみの場所に、いちばん近い、選べる強さ */
export const strengthAt = (position: number): number =>
  STRENGTHS.reduce((best, each) => (Math.abs(positionOf(each) - position) < Math.abs(positionOf(best) - position) ? each : best));
/** いまの値より大きい（`count` が負なら小さい）ほうへ、選べる強さを `count` 個進める。端では、端の値。いまの値は、選べる値でなくてもよい（2B-10） */
export function strengthBeside(now: number, count: number): number {
  const wanted = count > 0 ? STRENGTHS.filter((each) => each > now) : STRENGTHS.filter((each) => each < now).reverse();
  return wanted[Math.min(Math.abs(count), wanted.length) - 1] ?? now;
}
/** キーで選ぶ強さ。働かないキーなら `null` */
export function strengthFor(key: string, now: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return strengthBeside(now, 1);
    case 'ArrowLeft':
    case 'ArrowDown':
      return strengthBeside(now, -1);
    case 'PageUp':
      return strengthBeside(now, 10);
    case 'PageDown':
      return strengthBeside(now, -10);
    case 'Home':
      return STRENGTHS[0]!;
    case 'End':
      return STRENGTHS.at(-1)!;
    default:
      return null;
  }
}
/** 指やマウスで押さえずに、つまみが動いたとき（読み上げの操作など）。動きが小さくて、いちばん近い値が、いまの値か、動いた向きと逆にあるときは、となりへ動かす（2D-04）。動いていなければ、選べない値でも、そのまま */
export function strengthMoved(now: number, position: number): number {
  const moved = position - positionOf(now);
  if (Math.abs(moved) < SLACK) return now;
  const near = strengthAt(position);
  return (near - now) * moved > 0 ? near : strengthBeside(now, moved > 0 ? 1 : -1);
}
