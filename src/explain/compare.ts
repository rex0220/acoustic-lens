// 何往復かした後の形を、元の形と比べる（docs/architecture.md 5.9「戻った」の書き方）。
import type { Returned } from './story';

/** 大きさをそろえて比べて、これより違えば、「元の形」とは書かない。仮の値 */
export const NEAR = 0.2;

const topOf = (values: Float64Array): number => values.reduce((top, value) => Math.max(top, Math.abs(value)), 0);

/** `isFlipped` なら、正負を逆にして比べる。`isExact` は、減らず、どの倍音も同じ速さで進むので、測らなくても同じ形か。硬い弦は、減らなくても、形が変わる（8.8） */
export function returnedOf(then: Float64Array, now: Float64Array, { isFlipped = false, isExact }: { readonly isFlipped?: boolean; readonly isExact: boolean }): Returned {
  const [first, last] = [topOf(then), topOf(now)];
  const sign = isFlipped ? -1 : 1;
  const difference = then.reduce((most, value, i) => Math.max(most, Math.abs(value / first - (sign * now[i]!) / last)), 0);
  return { kind: isExact ? 'exact' : difference <= NEAR ? 'near' : 'changed', share: last / first };
}
