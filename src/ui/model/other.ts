// 倍音の図に重ねる、見ていない側（UI-08、P25、docs/architecture.md 6.5）。
import { type Sounding, soundingOf, type State, steadyOf } from '../../engine';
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

/**
 * 高さと倍音の値が、いつのものか（PHY-10、P52、7.8）。`now` は、その時刻の波。`struck` は、まだたたいている途中なので、たたき終わりの波。
 * `lasting` は、吹いている間なので、続いているときの音。`silent` は、吹いても鳴らない
 */
export type Basis = 'now' | 'struck' | 'lasting' | 'silent';
export function basisOf({ run }: Source, { tick }: State): Basis {
  if (run.blowEnd === null) return tick < run.tapEnd ? 'struck' : 'now';
  if (steadyOf(run)!.sound === null) return 'silent';
  return tick < run.blowEnd ? 'lasting' : 'now';
}
/** 倍音の図の下に書く文を選ぶもの。`sounding` は、吹いた音の高さで、ほかでは `null` */
export interface Told {
  readonly basis: Exclude<Basis, 'struck'>;
  readonly sounding: Sounding | null;
}
export function toldOf(source: Source, state: State): Told {
  const basis = basisOf(source, state);
  return { basis: basis === 'struck' ? 'now' : basis, sounding: soundingOf(state) };
}
/** 時刻が進むと替わりうるもの。説明の文の場所を、先に取っておくために使う。いまと同じ種類のものは、`now` をそのまま入れる */
export function toldIn({ run }: Source, now: Told | null): readonly Told[] {
  const sound = steadyOf(run)?.sound;
  if (!sound) return [now ?? { basis: run.blowEnd === null ? 'now' : 'silent', sounding: null }];
  const { overtone } = sound;
  return [{ basis: 'lasting', sounding: { pitch: sound.pitch, overtone } }, now?.basis === 'now' ? now : { basis: 'now', sounding: { pitch: overtone * run.bodies[0]!.fundamental, overtone } }];
}
/** どれも「減らない」か */
export const isSteady = ({ definition }: Source): boolean => definition.bodies.every(({ decay }) => decay === null);
