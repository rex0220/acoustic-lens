import { barPath, levelScale, placesFor } from '../model/bars';
import { HALO, OUTLINE, widthOf } from './chart';

// 倍音の図の、横の並べ方によらない部品（UI-08、docs/architecture.md 5.8・6.5・8.7）。

/** 棒を描く所（ピクセル）。上の端が 0 dB、下の端が −50 dB */
export interface BarArea {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** 文字の大きさ */
  readonly font: number;
}

/** 枠線を、塗った棒より左右に広くする幅（ピクセル） */
const WIDER = 2.5;
/** 枠線の下に敷く線。塗った棒の上でも、見分けられるようにする */
const EDGE = { ...OUTLINE, stroke: 'var(--color-panel)', strokeWidth: 4 } as const;
interface OutlineProps {
  readonly area: BarArea;
  /** 棒の横の真ん中と、倍音 1 つに使う幅 */
  readonly middle: number;
  readonly each: number;
  readonly level: number;
}
/** 見ていない側の棒。枠線だけ（6.5） */
export function OutlineBar({ area: { top, bottom }, middle, each, level }: OutlineProps) {
  const { left, width } = placesFor(each, 1)[0]!;
  const path = barPath(middle + left - WIDER, width + 2 * WIDER, levelScale(top, bottom)(level), bottom);
  return (
    <>
      <path d={path} {...EDGE} />
      <path data-part="outline" d={path} {...OUTLINE} />
    </>
  );
}

interface SilentProps {
  readonly area: BarArea;
  readonly x: number;
  /** 使える幅 */
  readonly room: number;
  readonly written: string;
  /** 枠線と重なるので、縁取るか */
  readonly hasHalo: boolean;
}
/** 棒の無い所に書く字。横、縦、「0」の順に、入るものを選ぶ */
export function SilentText({ area: { top, bottom, font }, x, room, written, hasHalo }: SilentProps) {
  const halo = hasHalo ? HALO : {};
  const y = bottom - 5;
  if (widthOf(written, font) + 4 <= room) return <text data-part="silent" {...halo} x={x} y={y} textAnchor="middle">{written}</text>;
  if (font * 1.2 <= room && widthOf(written, font) + 10 <= bottom - top) return <text data-part="silent" {...halo} x={x} y={y} dy={font * 0.36} transform={`rotate(-90 ${x} ${y})`}>{written}</text>;
  return <text data-part="silent" {...halo} x={x} y={y} textAnchor="middle">0</text>;
}
