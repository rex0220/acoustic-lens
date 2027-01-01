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

/** 整数倍からのずれ（セント）。10 より小さければ、小数 1 桁まで。ちょうど 0 なら「0」 */
export const shiftText = (cents: number): string => (cents === 0 ? '0' : signed(cents, Math.abs(rounded(cents, 1)) < 10 ? 1 : 0));

/** 0 でない数字が出るまでの、小数の桁 */
const digitsFor = (value: number): number => (value === 0 ? 0 : Math.max(0, -Math.floor(Math.log10(Math.abs(value)))));
/** 解説に書くずれ（セント）。表の書き方（`shiftText`）では 0 になる小さいずれも、0 とは書かない */
export const centsText = (cents: number): string => fixed(cents, rounded(Math.abs(cents), 1) < 10 ? Math.max(1, digitsFor(cents)) : 0);
/** 解説に書く、速さの比。小数 2 桁で 1 になるときは、違いが出る桁まで書く */
export const ratioText = (ratio: number): string => fixed(ratio, Math.max(2, digitsFor(ratio - 1)));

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

/** 1 秒あたりのエネルギー（W）を、1 秒に何 J かで書く。有効数字 3 桁。小さい値を、0 とは書かない。鳴らない管では、息の働きが、わずかに負のこともある */
export function joulesPerSecond(value: number): string {
  if (value !== 0 && Math.abs(value) < 1e-9) return '< 0.001 µJ';
  const isLarge = Math.abs(value) >= 1e-3;
  const written = value * (isLarge ? 1e3 : 1e6);
  return `${Math.abs(written) < 1 ? fixed(written, 3) : significant(written)} ${isLarge ? 'mJ' : 'µJ'}`;
}

/** 小さい割合（0〜1）も、0 とは書かない */
export function percent(share: number): string {
  const hundredth = share * 100;
  return share > 0 && rounded(hundredth, 2) === 0 ? '< 0.01' : fixed(hundredth, 2);
}
/** 小数 1 桁の割合。0 でないのに 0.1% より小さければ、`tiny` と書く */
export const share = (value: number, tiny: string): string => (value > 0 && value < 0.001 ? tiny : `${fixed(value * 100, 1)}%`);
/** ほぼ同じ高さの、周波数の差。0.001 Hz より小さければ、`tiny` と書く（P20） */
export const smallGap = (value: number, tiny: string): string => (value < 0.001 ? tiny : hertz(value, 3));
/** 有効数字 3 桁 */
export const significant = (value: number): string => fixed(value, Math.max(0, 2 - Math.floor(Math.log10(Math.abs(value) || 1))));
/** 波の高さや音圧。有効数字 3 桁で、正の数にも「+」を付ける。境目より小さければ、1000 分の 1 の単位で書く */
const wave = (value: number, unit: string, small: string): string => {
  const isSmall = Math.abs(value) < 0.1;
  return `${value < 0 ? '−' : '+'}${significant(Math.abs(value) * (isSmall ? 1000 : 1))} ${isSmall ? small : unit}`;
};
/** 弦の波の高さ。「+1.48 mm」「−2.98 µm」 */
export const waveHeight = (metres: number): string => wave(metres * 1e3, 'mm', 'µm');
/** 管の音圧。「+98.2 Pa」「−45.3 mPa」 */
export const wavePressure = (pascals: number): string => wave(pascals, 'Pa', 'mPa');
/** 口を通る空気の速さ（m/s）の大きさ。有効数字 3 桁で、小さければ mm/s か µm/s で書く。「0.257 m/s」「7.90 mm/s」 */
export function airSpeed(value: number): string {
  const size = Math.abs(value);
  const [each, unit] = size >= 0.1 ? [1, 'm/s'] : size >= 1e-4 ? [1e3, 'mm/s'] : [1e6, 'µm/s'];
  return `${significant(size * each)} ${unit}`;
}
export const millimetres = (value: number): string => `${fixed(value * 1e3, 2)} mm`;
export const millimetresPerSecond = (value: number): string => `${fixed(value * 1e3, 1)} mm/s`;

const PREFIXES = [['', 1], ['m', 1e-3], ['µ', 1e-6]] as const;
/** 波形の縦の幅。1・2・5 × 10ⁿ の数を、「±2 N」「±50 mPa」と書く */
export function widthText(width: number, unit: 'N' | 'Pa'): string {
  // 10 の累乗の掛け算で、境目をわずかに下回ることがある
  const [prefix, size] = PREFIXES.find(([, least]) => width > least * 0.999) ?? PREFIXES[2];
  return `±${fixed(width / size, Math.max(0, -Math.floor(Math.log10(width / size) + 1e-9)))} ${prefix}${unit}`;
}

export interface NumberWords {
  /** 続いた番号の間に書く字 */
  readonly to: string;
  readonly separator: string;
}
/** 番号の並び。3 つ以上続けば「9〜12」と縮める */
export function numbersText(numbers: readonly number[], { to, separator }: NumberWords): string {
  const runs: number[][] = [];
  for (const number of numbers) {
    const last = runs.at(-1);
    if (last?.at(-1) === number - 1) last.push(number);
    else runs.push([number]);
  }
  return runs.map((run) => (run.length > 2 ? `${run[0]}${to}${run.at(-1)}` : run.join(separator))).join(separator);
}

/** 数と、すぐ後の単位や語の間で、行を折らせない。「0.207」と「m」が、2 行に分かれないように */
export const unbroken = (sentence: string): string => sentence.replace(/(\d) (?=\S)/g, '$1\u00a0');

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
/** 音名。「A3」「C♯4」 */
export const letterOf = ({ step, octave }: Note): string => `${LETTERS[step]}${fixed(octave, 0)}`;

export interface TimeUnits {
  readonly millisecond: string;
  readonly second: string;
}
/** 秒で書く時間。小数 2 桁 */
export const secondsText = (seconds: number, { second }: TimeUnits): string => `${fixed(seconds, 2)} ${second}`;
/** 鳴り始めからの時刻。1 秒までは「4.55 ミリ秒」、そこから先は「1.23456 秒」。いちばん短い 1/8 の 1 区間（0.06 ミリ秒ほど）でも、数字が変わる桁にする */
export function moment(seconds: number, { millisecond, second }: TimeUnits): string {
  const milliseconds = seconds * 1000;
  return rounded(milliseconds, 2) < 1000 ? `${fixed(milliseconds, 2)} ${millisecond}` : `${fixed(seconds, 5)} ${second}`;
}
