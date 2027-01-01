// 倍音の大きさの読み方と、弱い倍音のわけ（UI-05・UI-08・UI-10、docs/architecture.md 5.8・5.9）。
import type { BodyHarmonics, InstrumentDefinition } from '../engine';

/** これより小さい倍音は、棒を描かず、「ほぼ 0」とする（dB。いちばん大きい倍音が 0） */
export const SILENT = -50;
export const isSilent = (level: number): boolean => level < SILENT;

/**
 * 弱いわけ。`absent` は、この管に無い。`node` は、弾いた所が節。`near` は、弾いた所が節に近い。`untapped` は、たたいた波にほとんど無い。
 * `faded` は、鳴っている間に減った。`dull`・`skipped`・`uneven`・`unblown` は、吹く管だけ。`dull` は、閉管の偶数倍で、この管では響かない。`skipped` は、上の倍音の高さでくり返すので、その整数倍でないものが無い。`uneven` は、上の倍音で鳴る閉管で、その 2 つを合わせたもの。`unblown` は、吹いている間も、ほとんど無い
 */
export type Weakness = 'absent' | 'node' | 'near' | 'untapped' | 'dull' | 'skipped' | 'uneven' | 'unblown' | 'faded';
export interface Weak {
  readonly reason: Weakness;
  /** 倍音の番号 */
  readonly numbers: readonly number[];
}
/** 共鳴体 1 つの倍音 */
export interface Voiced {
  /** 何本目の弦か。1 つだけか、2 本とも同じなら `null` */
  readonly index: number | null;
  /** 鳴っている倍音の番号 */
  readonly sounding: readonly number[];
  /** 吹く閉管で、響かないのに、息がじかに起こす揺れで、わずかに鳴っている倍音。ほかでは空 */
  readonly driven: readonly number[];
  /** いちばん強い倍音が基音でないとき、その番号と、基音との差（dB） */
  readonly strongest: { readonly number: number; readonly above: number } | null;
  readonly weak: readonly Weak[];
  /** 弾く位置（%）。管では `null` */
  readonly at: number | null;
  /** 吹く管で、鳴っている高さが、管の何倍音か。ほかでは `null` */
  readonly blown: number | null;
}

const REASONS: readonly Weakness[] = ['absent', 'node', 'near', 'untapped', 'dull', 'skipped', 'uneven', 'unblown', 'faded'];
/** 掛け算の丸めで、整数を外さないための余裕 */
const ROUNDING = 1e-9;
/** 差が、書く桁で 0 になるなら、いちばん強い倍音のことは書かない（dB） */
const LEAST_GAP = 0.5;

/** 閉管の、偶数倍か。たたく管には無い。吹く管では、響かないが、息が口の空気をじかに揺らす分だけ、わずかに鳴る（付録 C.24） */
const isDull = (body: InstrumentDefinition['bodies'][number], number: number): boolean => body.type === 'pipe' && body.left === 'closed' && number % 2 === 0;
/** 上から順に見て、初めに当てはまったわけ。`first` は、鳴り始め（管は、たたき終わりか、吹き終わり）の大きさ */
function reasonFor(body: InstrumentDefinition['bodies'][number], number: number, first: number, blown: number | null): Weakness {
  if (body.type === 'pipe') {
    if (blown !== null && blown > 1 && (number % blown !== 0 || isDull(body, number))) return body.left === 'closed' ? 'uneven' : 'skipped';
    if (isDull(body, number)) return blown === null ? 'absent' : 'dull';
    return isSilent(first) ? (blown === null ? 'untapped' : 'unblown') : 'faded';
  }
  const turns = (number * body.pluck.at) / 100;
  if (Math.abs(turns - Math.round(turns)) < ROUNDING) return 'node';
  return isSilent(first) ? 'near' : 'faded';
}

/** 共鳴体ごとの倍音。2 本の弦で、番号の並びとわけが同じなら、1 つにまとめる。`blown` は、吹く管で、鳴っている高さが、管の何倍音か */
export function voicedOf({ bodies }: InstrumentDefinition, now: readonly BodyHarmonics[], first: readonly BodyHarmonics[], blown: number | null = null): readonly [Voiced] | readonly [Voiced, Voiced] {
  const voices = bodies.map((body, index): Voiced => {
    const levels = Array.from(now[index]!.levels);
    const numbers = levels.map((_, i) => i + 1);
    const top = levels.indexOf(Math.max(...levels));
    const above = levels[top]! - levels[0]!;
    const silent = numbers.filter((number) => isSilent(levels[number - 1]!));
    const reasons = new Map(silent.map((number) => [number, reasonFor(body, number, first[index]!.levels[number - 1]!, blown)]));
    const heard = numbers.filter((number) => !reasons.has(number));
    const driven = blown === null ? [] : heard.filter((number) => isDull(body, number));
    const sounding = heard.filter((number) => !driven.includes(number));
    return {
      index,
      // 吹く管では、棒に出す 12 本より上の倍音で鳴ることがある（P56）
      sounding: blown !== null && blown > numbers.length ? [...sounding, blown] : sounding,
      driven,
      // 吹く管で、基音がほぼ 0 のときは、弱い倍音のわけに書く。小さすぎる値との差は、書かない
      strongest: above < LEAST_GAP || (blown !== null && reasons.has(1)) ? null : { number: top + 1, above },
      weak: REASONS.map((reason) => ({ reason, numbers: silent.filter((number) => reasons.get(number) === reason) })).filter((group) => group.numbers.length > 0),
      at: body.type === 'string' ? body.pluck.at : null,
      blown,
    };
  });
  const [one, other] = voices.map((voice) => ({ ...voice, index: null }));
  return other === undefined || JSON.stringify(one) === JSON.stringify(other) ? [one!] : [voices[0]!, voices[1]!];
}
