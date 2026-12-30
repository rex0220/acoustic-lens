// 「前」と「後」の、同じ秒数の値（UI-14、docs/architecture.md 5.11）。
import { kindOf, type State, stateAt, tickAt } from '../../engine';
import { SETTING_KEYS, settingsOf, type SettingKey } from '../../share/settings';
import type { Player } from './player';
import { otherIn } from './rebuild';
import type { Source } from './source';
import { peakFor } from './wave';

export interface Moment {
  readonly source: Source;
  /** その秒数の状態。`over` は、もう鳴り終わっている。`failed` は、計算できない（ENG-07） */
  readonly state: State | 'over' | 'failed';
}
export interface Comparison {
  /** 比べる時刻（鳴り始めからの秒）。見ている側の、いまの時刻 */
  readonly seconds: number;
  readonly before: Moment;
  readonly after: Moment;
  /** 種類が違うか。違えば、下の `changed` には、両方にある値だけを入れる */
  readonly isOtherKind: boolean;
  readonly changed: readonly SettingKey[];
  /** 音の頭の、「前」から「後」への差（dB）。弦と管では、力と音圧なので比べられず、`null` */
  readonly louder: number | null;
}

/** その秒数の状態。鳴り終わりの刻みは四捨五入なので、2 つの刻みの半分ずつまでは、過ぎたとみなさない */
export function momentAt(source: Source, seconds: number, slack: number): Moment {
  const { run } = source;
  if (seconds > run.end * run.tickSeconds + (run.tickSeconds + slack) / 2) return { source, state: 'over' };
  const result = stateAt(run, tickAt(run, seconds));
  return { source, state: result.ok ? result.state : 'failed' };
}

/** 比べる「前」が無ければ `null` */
export function comparisonOf({ pair, source, state }: Pick<Player, 'pair' | 'source' | 'state'>): Comparison | null {
  const other = otherIn(pair);
  if (other === null) return null;
  const own: Moment = { source, state };
  const its = momentAt(other, state.seconds, source.run.tickSeconds);
  const [before, after] = pair.side === 'before' ? [own, its] : [its, own];
  const [from, to] = [before.source.definition, after.source.definition];
  const [old, now] = [settingsOf(from), settingsOf(to)];
  return {
    seconds: state.seconds,
    before,
    after,
    isOtherKind: kindOf(from) !== kindOf(to),
    changed: SETTING_KEYS.filter((key) => old[key] !== undefined && now[key] !== undefined && old[key] !== now[key]),
    louder: from.bodies[0].type === to.bodies[0].type ? 20 * Math.log10(peakFor(after.source.run) / peakFor(before.source.run)) : null,
  };
}
