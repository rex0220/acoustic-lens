// 倍音の棒の形と、文字の入れ方（UI-08、docs/architecture.md 5.8）。
import { SILENT } from '../../explain';

/** 目盛り（dB）。上から */
export const LEVELS = [0, -10, -20, -30, -40, SILENT] as const;
/** 大きさ（dB）を、縦の場所にする。下の端が −50 dB */
export const levelScale = (top: number, bottom: number) => (level: number): number => top + ((bottom - top) * level) / SILENT;

/** 目盛りの数を、いくつおきに書けば、上下に重ならないか。低い図では 1 つおき、もっと低ければ、上と下の端だけにする */
export const levelStrideFor = (top: number, bottom: number, font: number): number => [1, 2].find((stride) => ((bottom - top) * stride) / (LEVELS.length - 1) >= font * 1.1) ?? LEVELS.length - 1;
/** 棒の下に、番号と周波数のほかに、ずれの行も書くと、棒の高さが文字 3 つ分より低くなるか。そのときは、周波数の行を省く（8.7） */
export const isCramped = (height: number, font: number): boolean => height - font * (2 + 4.55) < font * 3;

/** 棒 1 本の幅の上限（ピクセル） */
const THICKEST = 24;
/** 並べる棒の間（ピクセル） */
const GAP = 2;
/** 1 つの倍音に使える幅の中に、`count` 本を並べる。返すのは、真ん中からの左の端と、幅 */
export function placesFor(each: number, count: number): readonly { readonly left: number; readonly width: number }[] {
  const width = Math.max(1, Math.min(THICKEST, (each * 0.7 - GAP * (count - 1)) / count));
  const whole = width * count + GAP * (count - 1);
  return Array.from({ length: count }, (_, i) => ({ left: (width + GAP) * i - whole / 2, width }));
}
/** 枠線を、塗った棒より左右に広くする幅（ピクセル） */
const WIDER = 2.5;
/** 枠線だけの棒の、真ん中からの左の端と、幅。`each` は、倍音 1 つに使う幅 */
export function outlineFor(each: number): { readonly left: number; readonly width: number } {
  const { left, width } = placesFor(each, 1)[0]!;
  return { left: left - WIDER, width: width + 2 * WIDER };
}
/** 上の角だけを丸めた棒 */
export function barPath(left: number, width: number, top: number, bottom: number): string {
  const round = Math.max(0, Math.min(4, width / 2, bottom - top));
  const at = (value: number): string => value.toFixed(1);
  return `M${at(left)} ${at(bottom)}V${at(top + round)}q0 ${at(-round)} ${at(round)} ${at(-round)}h${at(width - 2 * round)}q${at(round)} 0 ${at(round)} ${at(round)}V${at(bottom)}Z`;
}
/** 幅 `needed` の字を、いくつおきに書けば重ならないか。1・2・3・4・6 の中で、いちばん小さいもの */
export const strideFor = (needed: number, each: number): number => [1, 2, 3, 4, 6].find((stride) => stride * each >= needed) ?? 12;
