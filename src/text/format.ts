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

/** 倍率。いらない小数は書かない */
export const times = (value: number): string => fixed(value, Number.isInteger(value) ? 0 : 1);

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

/** 小さい割合（0〜1）も、0 とは書かない */
export function percent(share: number): string {
  const hundredth = share * 100;
  return share > 0 && rounded(hundredth, 2) === 0 ? '< 0.01' : fixed(hundredth, 2);
}
/** 有効数字 3 桁 */
export const significant = (value: number): string => fixed(value, Math.max(0, 2 - Math.floor(Math.log10(Math.abs(value) || 1))));
export const millimetres = (value: number): string => `${fixed(value * 1e3, 2)} mm`;
export const millimetresPerSecond = (value: number): string => `${fixed(value * 1e3, 1)} mm/s`;

const PREFIXES = [['', 1], ['m', 1e-3], ['µ', 1e-6]] as const;
/** 波形の縦の幅。1・2・5 × 10ⁿ の数を、「±2 N」「±50 mPa」と書く */
export function widthText(width: number, unit: 'N' | 'Pa'): string {
  // 10 の累乗の掛け算で、境目をわずかに下回ることがある
  const [prefix, size] = PREFIXES.find(([, least]) => width > least * 0.999) ?? PREFIXES[2];
  return `±${fixed(width / size, Math.max(0, -Math.floor(Math.log10(width / size) + 1e-9)))} ${prefix}${unit}`;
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
