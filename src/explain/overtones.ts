// 倍音の大きさの読み方と、弱い倍音のわけ（UI-05・UI-08・UI-10、docs/architecture.md 5.8・5.9）。
import type { BodyHarmonics, InstrumentDefinition } from '../engine';

/** これより小さい倍音は、棒を描かず、「ほぼ 0」とする（dB。いちばん大きい倍音が 0） */
export const SILENT = -50;
export const isSilent = (level: number): boolean => level < SILENT;

/**
 * 弱いわけ。`absent` は、この管に無い。`node` は、弾いた所が節。`near` は、弾いた所が節に近い。`untapped` は、たたいた波にほとんど無い。
 * `faded` は、鳴っている間に減った
 */
export type Weakness = 'absent' | 'node' | 'near' | 'untapped' | 'faded';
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
  /** いちばん強い倍音が基音でないとき、その番号と、基音との差（dB） */
  readonly strongest: { readonly number: number; readonly above: number } | null;
  readonly weak: readonly Weak[];
  /** 弾く位置（%）。管では `null` */
  readonly at: number | null;
}

const REASONS: readonly Weakness[] = ['absent', 'node', 'near', 'untapped', 'faded'];
/** 掛け算の丸めで、整数を外さないための余裕 */
const ROUNDING = 1e-9;
/** 差が、書く桁で 0 になるなら、いちばん強い倍音のことは書かない（dB） */
const LEAST_GAP = 0.5;

/** 上から順に見て、初めに当てはまったわけ。`first` は、鳴り始め（管は、たたき終わり）の大きさ */
function reasonFor(body: InstrumentDefinition['bodies'][number], number: number, first: number): Weakness {
  if (body.type === 'pipe') return body.left === 'closed' && number % 2 === 0 ? 'absent' : isSilent(first) ? 'untapped' : 'faded';
  const turns = (number * body.pluck.at) / 100;
  if (Math.abs(turns - Math.round(turns)) < ROUNDING) return 'node';
  return isSilent(first) ? 'near' : 'faded';
}

/** 共鳴体ごとの倍音。2 本の弦で、番号の並びとわけが同じなら、1 つにまとめる */
export function voicedOf({ bodies }: InstrumentDefinition, now: readonly BodyHarmonics[], first: readonly BodyHarmonics[]): readonly [Voiced] | readonly [Voiced, Voiced] {
  const voices = bodies.map((body, index): Voiced => {
    const levels = Array.from(now[index]!.levels);
    const numbers = levels.map((_, i) => i + 1);
    const top = levels.indexOf(Math.max(...levels));
    const above = levels[top]! - levels[0]!;
    const silent = numbers.filter((number) => isSilent(levels[number - 1]!));
    const reasons = new Map(silent.map((number) => [number, reasonFor(body, number, first[index]!.levels[number - 1]!)]));
    return {
      index,
      sounding: numbers.filter((number) => !reasons.has(number)),
      strongest: above < LEAST_GAP ? null : { number: top + 1, above },
      weak: REASONS.map((reason) => ({ reason, numbers: silent.filter((number) => reasons.get(number) === reason) })).filter((group) => group.numbers.length > 0),
      at: body.type === 'string' ? body.pluck.at : null,
    };
  });
  const [one, other] = voices.map((voice) => ({ ...voice, index: null }));
  return other === undefined || JSON.stringify(one) === JSON.stringify(other) ? [one!] : [voices[0]!, voices[1]!];
}
