// 解説の場面と、書く値（UI-10、docs/architecture.md 5.9）。文字は含まない。文は src/text/story.ts が作る。
import type { Arrival, Kind } from '../engine';
import type { Head } from './heads';
import type { Voiced } from './overtones';
import type { Gap, Note } from './pitch';

export interface Story {
  readonly kind: Kind;
  /** 硬い弦か。弦が同じ形に戻らないので、文を替える（8.8） */
  readonly isStiff: boolean;
  readonly scene: Scene;
}
/** 硬い弦で、例に出す倍音 1 つ（8.8） */
export interface Example {
  readonly number: number;
  /** 基音の `number` 倍より、どれだけ高いか（セント） */
  readonly cents: number;
  /** 波の速さが、1 倍音の波の何倍か */
  readonly ratio: number;
}
/** 倍音の段落。弦が 2 本で、1 本ずつ違えば 2 つ */
export interface Overtones {
  readonly voices: readonly [Voiced] | readonly [Voiced, Voiced];
  /** この先の変わり方。`blown` は、吹いて育つ途中で、続いているときの値。`lasting` は、吹いて続いている間。鳴り終わりでは `null` */
  readonly course: 'fading' | 'steady' | 'blown' | 'lasting' | null;
}
/** 元の形と比べた結果。`near` は少し、`changed` はだいぶ、形が変わった。`share` は、振れ幅の割合（0〜1） */
export interface Returned {
  readonly kind: 'exact' | 'near' | 'changed';
  readonly share: number;
}
/** 「この間」に端に着いた波。時刻は秒 */
export interface Bounce {
  readonly from: number;
  readonly to: number;
  readonly arrivals: readonly Arrival[];
  /** 吹いている間か。右の端で返る波に、息が足した分が入る */
  readonly isBlown: boolean;
}
/** 吹いている間の、大きさの移り方（P58）。`rising` は、育っている途中。`unfinished` は、吹き終わるまでに育ちきらない。`lasting` は、釣り合って続いている */
export type Growth = 'rising' | 'unfinished' | 'lasting';
/** 息が届く時間と、周期の比（UI-19、2B-07） */
export interface Reach {
  /** 届く時間（秒） */
  readonly delay: number;
  /** 鳴っているのが、管の何倍音か */
  readonly number: number;
  /** 鳴っている倍音の周期の、何倍か */
  readonly share: number;
  /** 1 倍音の周期の、何倍か */
  readonly first: number;
}
/** 2 本の基音のずれ。`offset` は、1 周期の中の割合（0〜0.5） */
export interface Beat {
  readonly kind: 'adding' | 'parting' | 'cancelling' | 'meeting';
  readonly offset: number;
  readonly gap: Gap;
}

/** 場面。時間は秒、往復は 1 本目で数えた回数。`end` と `tenth` では、端数も入る */
export type Scene =
  | {
      readonly kind: 'playing';
      readonly fundamentals: readonly number[];
      readonly note: Note;
      /** 弦が 2 本のときだけ */
      readonly gap: Gap | null;
      readonly tripTime: number;
      readonly hasCorrection: boolean;
      readonly overtones: Overtones;
      /** 1 倍音が、低すぎて、ほとんど聴こえないか（P76） */
      readonly isLow: boolean;
      /** 硬い弦で、聴こえている上の倍音。ほかでは `null` */
      readonly example: Example | null;
    }
  /** 遅い速さ。`trip` は、何往復めか。`speed` は、何分の 1 の速さか */
  | { readonly kind: 'slow'; readonly trip: number; readonly tripTime: number; readonly speed: number; readonly isBlown: boolean }
  /** `after` は、吹く管で、吹き終わりからの時間（秒）と、鳴っていた倍音。ほかでは `null` */
  | { readonly kind: 'end'; readonly time: number; readonly trips: number; readonly isFading: boolean; readonly overtones: Overtones; readonly after: { readonly time: number; readonly number: number } | null }
  /** 弦の鳴り始め。`at` は %、`height` は m。2 本とも同じなら 1 つ */
  | { readonly kind: 'pulled'; readonly plucks: readonly { readonly at: number; readonly height: number }[] }
  /** 管の鳴り始め。たたく波の頭（Pa）と、長さ（秒） */
  | { readonly kind: 'tap'; readonly pressure: number; readonly duration: number; readonly hasCorrection: boolean }
  /** 吹く管の、吹き始める前。吹く強さ（Pa）と、吹いている長さ（秒） */
  | { readonly kind: 'blow'; readonly pressure: number; readonly duration: number; readonly hasCorrection: boolean }
  /** 吹く管が、1x で動いている。`natural` は、鳴っている倍音の、管の高さ。`reach` は、吹き終わりの後では `null` */
  | {
      readonly kind: 'blown';
      readonly pitch: number;
      readonly note: Note;
      readonly number: number;
      readonly natural: number;
      readonly course: Growth | 'fading' | 'ringing';
      readonly reach: Reach | null;
      readonly hasCorrection: boolean;
      readonly overtones: Overtones;
    }
  /** 吹いても鳴らない（UI-20）。`losing` は、育たない。`late` は、育つのが遅く、吹いている `duration` 秒では足りない */
  | { readonly kind: 'silent'; readonly why: 'losing' | 'late'; readonly duration: number }
  /** 吹き終わり。高さは、`pitch` から、管の倍音 `natural` に戻る。`decay` は、減り方（秒） */
  | { readonly kind: 'released'; readonly isUnfinished: boolean; readonly decay: number | null; readonly number: number; readonly pitch: number; readonly natural: number }
  /** 吹いている間の、0.1 秒の目盛り。`easing` は、`fade` 秒かけて息を弱めている間。`share` は、続いているとき（弱め始めたとき）の大きさとの比。足す分と失う分は、続いているときの、1 秒あたり（W）。`pipe` は、減らない設定では `null` */
  | { readonly kind: 'growing'; readonly time: number; readonly trips: number; readonly growth: Growth | 'easing'; readonly fade: number; readonly share: number; readonly fed: number; readonly vortex: number; readonly pipe: number | null }
  /** 吹いている間の、往復の節目 */
  | { readonly kind: 'lap'; readonly trips: number; readonly time: number; readonly reach: Reach; readonly bounce: Bounce | null }
  /** 吹いている間の、ほかの所。口の空気の速さ（m/s、管の中へが正）と、遅れて着いた息が中へ向いている割合 */
  | { readonly kind: 'mouth'; readonly flow: number; readonly inward: number; readonly reach: Reach }
  /** `time` と `trips` は、鳴り始めから。吹く管では、吹き終わりから */
  | {
      readonly kind: 'tenth';
      readonly time: number;
      readonly trips: number;
      readonly isFading: boolean;
      /** 音の大きさの、鳴り始めからの差（dB）。弦が 2 本で、うなりとも、ほぼ同じ高さとも呼べなければ `null` */
      readonly level: number | null;
      /** 残っているエネルギーの割合 */
      readonly energy: number;
      readonly beat: Beat | null;
    }
  /** 管の数え始め */
  | { readonly kind: 'counting'; readonly isFading: boolean; readonly bounce: Bounce | null }
  /** 管で、数え始めから `trips` 往復した所。`isFlipped` は、正負が逆か */
  | { readonly kind: 'counted'; readonly trips: number; readonly isFlipped: boolean; readonly returned: Returned; readonly bounce: Bounce | null }
  /** 弦の往復の節目。`other` は、2 本目の 1 往復の時間と、高さの違い。`example` は、硬い弦だけ */
  | {
      readonly kind: 'triangle';
      readonly trips: number;
      readonly returned: Returned;
      readonly tripTime: number;
      readonly fundamental: number;
      readonly other: { readonly tripTime: number; readonly gap: Gap } | null;
      readonly isFading: boolean;
      readonly example: Example | null;
      readonly bounce: Bounce | null;
    }
  /** 管の往復の節目。`trips` は、鳴り始めから。`time` も同じで、吹く管では、吹き終わりから。`number` は、鳴っている倍音（たたく管では 1） */
  | { readonly kind: 'front'; readonly trips: number; readonly time: number; readonly tripTime: number; readonly fundamental: number; readonly number: number; readonly bounce: Bounce | null }
  | { readonly kind: 'bounced'; readonly bounce: Bounce }
  /** `next` は、次に端に着くまでの時間と、着く端。硬い弦では、山が形を変えながら進み、どちらも言い当てられないので `null`（8.8） */
  | { readonly kind: 'travelling'; readonly heads: readonly [Head, ...Head[]]; readonly next: { readonly index: number; readonly time: number; readonly end: 'left' | 'right' | 'both' } | null }
  /** 波の頭が、ちょうど端のマスにある */
  | { readonly kind: 'turning'; readonly end: 'left' | 'right' }
  /** 管をたたいている途中。波の先頭の場所（m）と、たたき終わりの時刻 */
  | { readonly kind: 'tapping'; readonly front: number; readonly until: number };
