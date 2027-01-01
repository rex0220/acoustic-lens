// 息の図の形（UI-19、P54、docs/architecture.md 7.8）。口の大きさと息のずれを、同じ倍率で、管の断面の高さに合わせて大きく描く。
import { type BlownPipeDefinition, breathOf, type Run, stateAt, steadyOf } from '../../engine';

export type Blow = BlownPipeDefinition['blow'];
/** 図の中の、口の場所（ピクセル） */
export interface Mouth {
  /** 右の端の、口の真ん中 */
  readonly x: number;
  readonly top: number;
  /** 断面の高さ。息が、出口からエッジまで進む長さに当てる */
  readonly tall: number;
}
/** 息の線の場所を、画面の場所にする。`share` は、出口からエッジまでの割合、`bend` は、横のずれ（m。管の中へが正で、図では左） */
export interface JetScale {
  /** 1 m の、ピクセル */
  readonly each: number;
  /** 息の厚さの半分（ピクセル） */
  readonly half: number;
  readonly place: (share: number, bend: number) => readonly [x: number, y: number];
}
export function jetScale({ distance, thickness }: Blow, { x, top, tall }: Mouth): JetScale {
  const each = tall / (distance / 1000);
  return { each, half: ((thickness / 1000) * each) / 2, place: (share, bend) => [x - bend * each, top + share * tall] };
}

const lineOf = (points: readonly (readonly [x: number, y: number])[]): string => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
const pointsOf = ({ place }: JetScale, bend: Float64Array, shift: number): (readonly [number, number])[] => Array.from(bend, (value, i) => {
  const [x, y] = place(i / (bend.length - 1), value);
  return [x + shift, y] as const;
});
/** 息の真ん中の線 */
export const jetLine = (scale: JetScale, bend: Float64Array): string => `M${lineOf(pointsOf(scale, bend, 0))}`;
/** 息の厚さの帯。`low` と `high` に、動いた範囲を渡すと、息が通った所の全部になる */
export const jetBand = (scale: JetScale, low: Float64Array, high = low): string =>
  `M${lineOf(pointsOf(scale, high, -scale.half))}L${lineOf(pointsOf(scale, low, scale.half).reverse())}Z`;

/** 値の欄に出す、息の値（PHY-14・UI-11）。足す分と失う分は、1 秒あたり（W） */
export interface BreathValues {
  readonly fed: number;
  readonly vortex: number;
  readonly pipe: number;
  /** 息の速さ（m/s）と、エッジに届くまでの時間（秒） */
  readonly speed: number;
  readonly delay: number;
  /** 届く時間が、鳴っている音の周期の何倍か。鳴らなければ `null` */
  readonly share: number | null;
}
/** 吹く管でなければ `null` */
export function breathValuesOf(run: Run): BreathValues | null {
  const [steady, start] = [steadyOf(run), stateAt(run, 0)];
  const breath = start.ok ? breathOf(start.state) : null;
  if (steady === null || breath === null) return null;
  const { fed, lost, sound } = steady;
  const { speed, delay } = breath;
  return { fed, ...lost, speed, delay, share: sound && delay * sound.pitch };
}
