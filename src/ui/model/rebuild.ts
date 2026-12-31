// 組み替えと、「前」の決め方（UI-12・UI-14、docs/architecture.md 5.11）。時刻と音のことは、player.ts が決める。
import { applied, BASES, type Choice, isSameInstrument, kindAfter, type SettingKey, type Settings, turned } from '../../share/settings';
import { type Source, sourceOf } from './source';

export const SIDES = ['before', 'after'] as const;
export type Side = (typeof SIDES)[number];
/** 聴き比べる 2 つと、いま見ている側 */
export interface Pair {
  /** 無ければ `null` */
  readonly before: Source | null;
  readonly after: Source;
  /** 「前」が無ければ、いつも `after` */
  readonly side: Side;
  /** 直前に組み替えた値。同じ値をまた変えたら、続けての変更とみなす */
  readonly last: SettingKey | null;
}

/** 実験を選んだとき。「後」を見る */
export const openPair = (after: Source, before: Source | null): Pair => ({ before, after, side: 'after', last: null });
export const viewedIn = ({ before, after, side }: Pair): Source => (side === 'before' ? before! : after);
/** 見ていない側。無ければ `null` */
export const otherIn = ({ before, after, side }: Pair): Source | null => (side === 'before' ? after : before);

/**
 * 見ているものを `next` に替えた後の 2 つ（「前」の決め方の表の 3〜6）。替える前と同じ値なら、渡した組をそのまま返す。
 * `key` は、替えた値の名前。種類と鳴らし方の変更と、標準に戻すときは `null`
 */
export function rebuilt(pair: Pair, next: Source, key: SettingKey | null): Pair {
  const viewed = viewedIn(pair);
  if (isSameInstrument(viewed.definition, next.definition)) return pair;
  const isContinued = key !== null && key === pair.last;
  return { before: isContinued ? pair.before : viewed, after: next, side: 'after', last: key };
}

/** 値を替えたもの。もとにした定義の名前は、変えない */
export const adjusted = ({ definition, base }: Source, changes: Settings): Source => sourceOf(applied(definition, changes), base);
/** 種類か、鳴らし方を替えたもの */
export const turnedInto = ({ definition }: Source, choice: Choice): Source => sourceOf(turned(definition, choice), BASES[kindAfter(definition, choice)]);
