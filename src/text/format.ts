// 数の書き方。値は計算の結果（SI 単位）をそのまま受け取り、ここでは換算と、桁と、単位だけを決める（docs/architecture.md 5.10）。
import type { Note } from '../explain';

/** 書く桁に丸めた数。`toLocaleString` に丸めさせると、ちょうど境目の値で `toFixed` と食い違う */
const rounded = (value: number, n: number): number => Number(value.toFixed(n));
/** 小数 n 桁。3 桁ごとに区切り、負の数は「−」で書く。「−0.0」とは書かない */
export function fixed(value: number, n: number): string {
  const near = rounded(value, n);
  const text = Math.abs(near).toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n });
  return near < 0 ? `−${text}` : text;
}
/** 正の数に + を、書いた桁で 0 なら ± を付ける */
export function signed(value: number, n: number): string {
  const near = rounded(value, n);
  return `${near === 0 ? '±' : near > 0 ? '+' : ''}${fixed(near, n)}`;
}

export const hertz = (value: number, n = 1): string => `${fixed(value, n)} Hz`;
export const metres = (value: number): string => `${fixed(value, 3)} m`;
export const metresPerSecond = (value: number): string => `${fixed(value, 1)} m/s`;
export const decibels = (value: number): string => `${fixed(value, 0)} dB`;

/** エネルギー。0.1 mJ から mJ、それより小さければ µJ で書く。書く桁で 0 になる小さい値を、0 とは書かない */
export function joules(value: number): string {
  if (value >= 1e-4) return `${fixed(value * 1e3, 3)} mJ`;
  const micro = value * 1e6;
  return value > 0 && rounded(micro, 3) === 0 ? '< 0.001 µJ' : `${fixed(micro, 3)} µJ`;
}

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
/** 音名。「A3」「C♯4」 */
export const letterOf = ({ step, octave }: Note): string => `${LETTERS[step]}${octave}`;

export interface TimeUnits {
  readonly millisecond: string;
  readonly second: string;
}
/** 鳴り始めからの時刻。1 秒までは「4.55 ミリ秒」、そこから先は「1.23456 秒」。いちばん短い 1/8 の 1 区間（0.06 ミリ秒ほど）でも、数字が変わる桁にする */
export function moment(seconds: number, { millisecond, second }: TimeUnits): string {
  const milliseconds = seconds * 1000;
  return rounded(milliseconds, 2) < 1000 ? `${fixed(milliseconds, 2)} ${millisecond}` : `${fixed(seconds, 5)} ${second}`;
}
