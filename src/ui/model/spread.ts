// 倍音の、整数倍からのずれと、それを横の離れ方で見せる目盛り（UI-08・11・14、AD-34、docs/architecture.md 8.7）。
import { type BodyHarmonics, isStiff, type Run, stretchOf } from '../../engine';
import { isSilent } from '../../explain';
import type { Player } from './player';
import { otherIn } from './rebuild';
import type { Source } from './source';

const NUMBERS: readonly number[] = Array.from({ length: 12 }, (_, i) => i + 1);

/** 1〜12 倍音の、整数倍からのずれ（セント）。硬さの無い弦では、どれも 0。管では `null`。響かない倍音や、鳴らないときがあり、「ずれ 0」と書くと、そこに音があるように読めるため */
export const shiftsOf = ({ definition, run }: Source): readonly number[] | null => (definition.bodies[0].type === 'pipe' ? null : (stretchOf(run)?.cents ?? NUMBERS.map(() => 0)));
/** 1〜12 倍音が、基音の何倍か。倍音の図の、その倍音の周波数 ÷ 1 倍音の棒の周波数。硬い弦のほかは、番号と同じ。上の倍音で鳴っている吹く管も、鳴っている高さで割り直さない */
export function multiplesOf(run: Run): readonly number[] {
  const speeds = stretchOf(run)?.speeds;
  return speeds ? NUMBERS.map((n) => (n * speeds[n - 1]!) / speeds[0]!) : NUMBERS;
}

/** 倍音の図の横を、「基音の何倍か」にするか。見ている側か、重ねる側が硬い弦のとき。弦 2 本の側があれば重ねないので、見ている側だけで決める。重ねる相手が鳴り終わっても、変えない */
export function isSpread({ pair, source }: Pick<Player, 'pair' | 'source'>): boolean {
  const other = otherIn(pair);
  return isStiff(source.definition) || (source.run.bodies.length === 1 && other !== null && isStiff(other.definition));
}

/** 横の幅の上限（基音の何倍か）。範囲の端の硬い弦では、12 倍音が 66 倍の所に来る */
const WIDEST = 24;
/** 横の幅（基音の何倍まで入れるか）。両方の側のいちばん右の倍音が入る幅で、12 より狭くしない */
export const slotsFor = (...runs: readonly Run[]): number => Math.min(WIDEST, Math.max(NUMBERS.length, ...runs.flatMap(multiplesOf)));
/** 図の右の外になる倍音の番号 */
export const outsideOf = (run: Run, slots: number): readonly number[] => multiplesOf(run).flatMap((multiple, i) => (multiple > slots ? [i + 1] : []));

/** 図に置く倍音 1 つ */
export interface Placed {
  readonly n: number;
  /** 基音の何倍か */
  readonly multiple: number;
  readonly frequency: number;
  readonly level: number;
  /** 整数倍からのずれ（セント）。管では `null` */
  readonly shift: number | null;
}
/** 図に入る倍音。左から順に並ぶ */
export function placedIn(source: Source, { levels, frequencies }: BodyHarmonics, slots: number): readonly Placed[] {
  const [multiples, shifts] = [multiplesOf(source.run), shiftsOf(source)];
  return NUMBERS.filter((n) => multiples[n - 1]! <= slots).map((n) => ({ n, multiple: multiples[n - 1]!, frequency: frequencies[n - 1]!, level: levels[n - 1]!, shift: shifts && shifts[n - 1]! }));
}

/** 棒に重ねると説明が出る範囲。塗った棒ごとに、となりの棒との真ん中まで */
export interface Zone {
  readonly own: Placed;
  /** この範囲に、少しでもかかる枠線の棒 */
  readonly others: readonly Placed[];
  /** 左と右の端（基音の何倍か） */
  readonly from: number;
  readonly to: number;
}
/** 左の端は 0.5 倍、右の端は `slots` + 0.5 倍。その間を、すき間なく分ける。`reach` は、枠線の棒の幅の半分（基音の何倍か）。描いていない枠線は、真ん中の場所だけで決める */
export function zonesOf(own: readonly Placed[], its: readonly Placed[], slots: number, reach: number): readonly Zone[] {
  const borders = [0.5, ...own.slice(1).map(({ multiple }, i) => (own[i]!.multiple + multiple) / 2), slots + 0.5];
  return own.map((each, i) => {
    const [from, to] = [borders[i]!, borders[i + 1]!];
    return { own: each, from, to, others: its.filter(({ multiple, level }) => (from <= multiple && multiple < to) || (!isSilent(level) && from < multiple + reach && multiple - reach < to)) };
  });
}

/** 横の真ん中と、幅（ピクセル） */
export interface Label {
  readonly x: number;
  readonly width: number;
}
/** 左から順に並んだ字を、いくつおきに書けば重ならないか。間隔がそろっていなくてもよい。1・2・3・4・6 の中で、いちばん小さいもの */
export function strideOf(labels: readonly Label[], gap: number): number {
  const isApart = (stride: number): boolean => labels.filter((_, i) => i % stride === 0).every(({ x, width }, i, chosen) => i === 0 || x - chosen[i - 1]!.x >= (width + chosen[i - 1]!.width) / 2 + gap);
  return [1, 2, 3, 4, 6].find(isApart) ?? NUMBERS.length;
}
