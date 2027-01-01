import type { Breath } from '../../engine';
import { type Blow, jetBand, jetLine, jetScale, type Mouth } from '../model/jet';

// 息の図（UI-19、P54、docs/architecture.md 7.8）。管の右の開いた端に、上から下へ横切る息と、下のエッジを描く。

/** 出口の高さ（ピクセル）。この分だけ、断面を下げる */
export const NOZZLE = 16;
/** 出口の管の、横の長さ */
const LIP = 9;
/** エッジの三角の、横の半分 */
export const EDGE = 5;
const LINE = { fill: 'none', stroke: 'var(--color-breath)', strokeWidth: 2, strokeLinejoin: 'round' } as const;
/** エッジの、横の場所。息の線が、ここに来たときに、ちょうど半分が管の中へ入る（2B-06） */
export const edgeAt = (blow: Blow, mouth: Mouth): number => jetScale(blow, mouth).place(1, blow.offset / 1000)[0];

/** 1x で動いている間に、息が動いた範囲 */
export interface Sway {
  readonly low: Float64Array;
  readonly high: Float64Array;
}
interface JetProps {
  readonly blow: Blow;
  readonly mouth: Mouth;
  /** いまの息。吹き終わりの後は `null` で、息を描かない */
  readonly breath: Breath | null;
  /** 吹き始める前か。まだ曲がっていない息を、点線で描く */
  readonly isWaiting: boolean;
  readonly sway: Sway | null;
  /** 「視差効果を減らす」の 1x では、線を動かさず、範囲だけを描く */
  readonly isLineHidden: boolean;
  /** 小さい図か。出口とエッジを省き、息だけを描く */
  readonly isSmall: boolean;
}
export function Jet({ blow, mouth, breath, isWaiting, sway, isLineHidden, isSmall }: JetProps) {
  const scale = jetScale(blow, mouth);
  const { x, top, tall } = mouth;
  const edge = edgeAt(blow, mouth);
  return (
    <g>
      {isSmall ? null : (
        <>
          <path data-part="nozzle" d={[-1, 1].map((side) => `M${x + side * (scale.half + LIP)} ${top - NOZZLE + 2}H${x + side * scale.half}V${top}`).join('')} fill="none" stroke="var(--color-muted)" strokeWidth={2} />
          <path data-part="edge" d={`M${edge} ${top + tall - 1}l${EDGE} 12h${-2 * EDGE}Z`} fill="var(--color-ink)" />
        </>
      )}
      {breath === null ? null : isWaiting ? (
        <path data-part="breath-to-come" d={jetLine(scale, breath.bend)} {...LINE} strokeDasharray="2 4" />
      ) : (
        <>
          <path data-part={sway === null ? 'breath-body' : 'breath-range'} d={sway === null ? jetBand(scale, breath.bend) : jetBand(scale, sway.low, sway.high)} fill="var(--color-breath)" opacity={0.35} />
          {isLineHidden ? null : <path data-part="breath" d={jetLine(scale, breath.bend)} {...LINE} />}
        </>
      )}
    </g>
  );
}
