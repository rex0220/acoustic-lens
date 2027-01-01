// 実験の見どころを出すかと、いまの設定で足りないもの（UI-16、P34・P37、docs/architecture.md 6.3・7.9・8.8）。文は src/text/guide.ts が決める。
import { nextMark, type Run, steadyOf, stretchOf } from '../../engine';
import { isSilent, type Scene } from '../../explain';
import { type ExperimentId, type Guide, type Lack, type Leap, type Shift, untouchedIn } from '../../share/experiments';
import type { Look } from '../../share/look';
import { settingsOf } from '../../share/settings';
import type { Player } from './player';
import { louderIn } from './wave';

/** 弾いて聴く実験。「前の音」「後の音」は、速さを 1x に替えて鳴らすので、遅い速さでも困らない */
const isPlucked = (id: ExperimentId): boolean => id === 'string' || id === 'beats';

/** 高さの差（半音の数）の呼び方 */
const INTERVALS: Readonly<Record<number, Leap['interval']>> = { 12: 'octave', 19: 'twelfth' };
/** 弱く吹いた音から、強く吹いた音への跳び方。どちらかが鳴らないか、跳ばないか、名前の無い差なら `null` */
export function leapOf(soft: Run, hard: Run): Leap | null {
  const [from, to] = [steadyOf(soft)?.sound, steadyOf(hard)?.sound];
  if (!from || !to || from.overtone === to.overtone) return null;
  const interval = INTERVALS[Math.round(12 * Math.log2(to.pitch / from.pitch))];
  if (interval === undefined) return null;
  const isHeard = (levels: readonly number[]) => (n: number): boolean => !isSilent(levels[n - 1]!);
  const [before, after] = [isHeard(from.levels), isHeard(to.levels)];
  const numbers = [1, 2, 3, 4, 5, 6];
  return { overtone: to.overtone, interval, gone: numbers.filter((n) => before(n) && !after(n)), left: numbers.filter(after) };
}

/** 例に出す倍音。高い倍音ほど、ずれは大きく、音は小さい */
const EXAMPLE = 8;
/** 1/8 の目盛りを、1 倍音の波の 1 往復まで数える */
function stepsIn(run: Run): number {
  let steps = 0;
  for (let tick = 0; tick < run.roundTrip; tick = nextMark(run, tick, 'eighth')) steps += 1;
  return steps;
}
/** 整数倍からのずれ。どちらも硬い弦でなければ `null` */
export function shiftOf(before: Run, after: Run): Shift | null {
  const [from, to] = [stretchOf(before), stretchOf(after)];
  if (from === null && to === null) return null;
  const [own, its] = [from, to].map((stretch) => stretch?.cents[EXAMPLE - 1] ?? 0) as [number, number];
  return { steps: stepsIn(after), number: EXAMPLE, cents: [own, its], louder: louderIn(before, after) };
}

/** 見どころ。出さないときは `null`。いまの状態だけで決め、実験を選んだばかりかは、覚えておかない（AD-24） */
export function guideOf({ pair, speed, unit }: Pick<Player, 'pair' | 'speed' | 'unit'>, scene: Scene['kind'], { figure, span }: Look, isMuted: boolean): Guide | null {
  const id = scene === 'pulled' || scene === 'tap' || scene === 'blow' ? untouchedIn(pair) : null;
  if (id === null) return null;
  const isSlow = isPlucked(id) && speed !== 1;
  const lacks: Lack[] = [];
  const isStepped = id === 'string' || id === 'stiff';
  if (isStepped && unit !== 'eighth') lacks.push('unit');
  if (isStepped && figure !== 'body') lacks.push('body'); // 行きと帰りの波は、大きい図にだけ描く（P39）
  if (id === 'beats' && !(figure === 'wave' && span === 'long')) lacks.push('wave');
  if (id === 'stiff-length' && figure !== 'bars') lacks.push('bars');
  if (isSlow || isMuted) lacks.push(!isMuted ? 'slow' : isSlow ? 'silent' : 'muted');
  const [first, second = first] = pair.after.run.bodies.map(({ fundamental }) => fundamental);
  const sides = [pair.before, pair.after].flatMap((side) => (side === null ? [] : [{ ...settingsOf(side.definition), run: side.run }]));
  const [one, other] = sides.map((side) => side.run);
  return {
    id,
    plucks: sides.flatMap(({ at }) => at ?? []),
    gap: Math.abs(second! - first!),
    pressures: sides.flatMap(({ blow }) => blow ?? []),
    leap: one && other ? leapOf(one, other) : null,
    shift: one && other ? shiftOf(one, other) : null,
    lacks,
  };
}
