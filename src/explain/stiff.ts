// 硬い弦の解説で、例に出す倍音（UI-10、docs/architecture.md 8.8）。
import { harmonicsOf, type Run, type State, stretchOf } from '../engine';
import { isSilent } from './overtones';
import type { Example } from './story';

/** ずれがはっきり見えて、鳴り始めには、たいてい残っている倍音 */
const WANTED = 8;
/** 例に出す番号。聴こえている 2 倍音から上の中で、8 にいちばん近いもの。同じ近さなら、小さいほう。無ければ `null` */
export function exampleIn(levels: ArrayLike<number>): number | null {
  const heard = Array.from(levels, (level, i) => ({ number: i + 1, level })).filter(({ number, level }) => number > 1 && !isSilent(level));
  return heard.reduce<number | null>((best, { number }) => (best === null || Math.abs(number - WANTED) < Math.abs(best - WANTED) ? number : best), null);
}

/** 硬い弦でなければ `null` */
export function exampleOf(run: Run, state: State): Example | null {
  const stretch = stretchOf(run);
  const number = stretch && exampleIn(harmonicsOf(state).bodies[0]!.levels);
  return number === null ? null : { number, cents: stretch!.cents[number - 1]!, ratio: stretch!.speeds[number - 1]! / stretch!.speeds[0]! };
}
