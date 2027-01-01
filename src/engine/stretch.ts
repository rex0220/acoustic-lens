// 硬い弦の、整数倍からのずれと、揺れる幅の上限（PHY-17、設計書 8.4）。
import type { Wire } from './definition/compile';
import { type Run, voicesIn } from './run';
import { HARMONICS } from './steady';
import { toCents } from './units';
import { bentBy, pitchOf, swingBound } from './wire';

/** 硬い弦の倍音の、整数倍からのずれ */
export interface Stretch {
  /** PHY-17 の B */
  readonly b: number;
  /** 1〜12 倍音の高さが、基音の n 倍より、どれだけ高いか（セント）。1 倍音は 0 */
  readonly cents: readonly number[];
  /** 1〜12 倍音の波の速さ（m/s） */
  readonly speeds: readonly number[];
}

/** 硬い弦の値。太いだけの弦、いままでの弦、管では `null` */
function stiffIn(run: Run): Wire | null {
  const { wire } = voicesIn(run)[0]!.body;
  return wire !== null && wire.bend > 0 ? wire : null;
}

/** 整数倍からのずれ。硬い弦でなければ `null` */
export function stretchOf(run: Run): Stretch | null {
  const wire = stiffIn(run);
  if (wire === null) return null;
  const numbers = Array.from({ length: HARMONICS }, (_, i) => i + 1);
  return {
    b: wire.bend,
    cents: numbers.map((n) => toCents(Math.sqrt(bentBy(wire, n) / bentBy(wire, 1)))),
    speeds: numbers.map((n) => (2 * run.bodies[0]!.length * pitchOf(wire, n)) / n),
  };
}

/** 硬い弦の変位が、どの時刻でも越えない大きさ（m）。図の倍率を決めるのに使う（8.7）。硬い弦でなければ `null` */
export function swingOf(run: Run): number | null {
  const wire = stiffIn(run);
  return wire && swingBound(voicesIn(run)[0]!.body, wire);
}
