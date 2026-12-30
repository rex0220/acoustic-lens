// 実験の見どころを出すかと、いまの設定で足りないもの（UI-16、P34・P37、docs/architecture.md 6.3）。文は src/text/guide.ts が決める。
import type { Scene } from '../../explain';
import { type ExperimentId, type Guide, type Lack, untouchedIn } from '../../share/experiments';
import type { Look } from '../../share/look';
import { settingsOf } from '../../share/settings';
import type { Player } from './player';

/** 弾いて聴く実験。「前の音」「後の音」は、速さを 1x に替えて鳴らすので、遅い速さでも困らない */
const isPlucked = (id: ExperimentId): boolean => id === 'string' || id === 'beats';

/** 見どころ。出さないときは `null`。いまの状態だけで決め、実験を選んだばかりかは、覚えておかない（AD-24） */
export function guideOf({ pair, speed, unit }: Pick<Player, 'pair' | 'speed' | 'unit'>, scene: Scene['kind'], { figure, span }: Look, isMuted: boolean): Guide | null {
  const id = scene === 'pulled' || scene === 'tap' ? untouchedIn(pair) : null;
  if (id === null) return null;
  const isSlow = isPlucked(id) && speed !== 1;
  const lacks: Lack[] = [];
  if (id === 'string' && unit !== 'eighth') lacks.push('unit');
  if (id === 'string' && figure !== 'body') lacks.push('body'); // 行きと帰りの波は、大きい図にだけ描く（P39）
  if (id === 'beats' && !(figure === 'wave' && span === 'long')) lacks.push('wave');
  if (isSlow || isMuted) lacks.push(!isMuted ? 'slow' : isSlow ? 'silent' : 'muted');
  const [first, second = first] = pair.after.run.bodies.map(({ fundamental }) => fundamental);
  return { id, plucks: [pair.before, pair.after].flatMap((side) => (side === null ? [] : (settingsOf(side.definition).at ?? []))), gap: Math.abs(second! - first!), lacks };
}
