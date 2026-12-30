// 倍音の図に重ねる、見ていない側（UI-08、P25、docs/architecture.md 6.5）。
import type { State } from '../../engine';
import { isSameInstrument } from '../../share/settings';
import { momentAt } from './compare';
import type { Player } from './player';
import { otherIn, type Side } from './rebuild';
import type { Source } from './source';

export interface Overlay {
  readonly side: Side;
  readonly source: Source;
  /** `over` は、もう鳴り終わっている */
  readonly state: State | 'over';
}
/** 重ねないときは `null`。時刻は、図に出ているもの。`Step` の途中では、着く先と違う（AD-25） */
export function overlayOf({ pair, source, shown }: Pick<Player, 'pair' | 'source' | 'shown'>): Overlay | null {
  const other = otherIn(pair);
  if (other === null || source.run.bodies.length > 1 || other.run.bodies.length > 1 || isSameInstrument(source.definition, other.definition)) return null;
  const { state } = momentAt(other, shown.seconds, source.run.tickSeconds);
  return state === 'failed' ? null : { side: pair.side === 'before' ? 'after' : 'before', source: other, state };
}

/** まだ、たたいている途中か。倍音は、たたき終わりの値になる（PHY-10） */
export const isStruck = ({ run }: Source, { tick }: State): boolean => tick < run.tapEnd;
/** どれも「減らない」か */
export const isSteady = ({ definition }: Source): boolean => definition.bodies.every(({ decay }) => decay === null);
