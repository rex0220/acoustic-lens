import type { Kind, Limit } from '../engine';
import type { NumberKey, SettingKey, Settings } from '../share/settings';
import { fixed } from './format';
import type { Text } from './index';

// 組み替える値の、名前と、数の書き方と読み方（docs/architecture.md 5.11）。単位は、定義の JSON と同じ。
// 書いた文字を読み戻すと、いつも同じ値になる。違う値が、同じ文字になることも無い。

/** 数を、丸めず、指数の形にもせずに書く。桁は、読み戻すと同じ値になる、いちばん短いもの。負の符号は「−」 */
export function writeNumber(value: number): string {
  const [mantissa = '', exponent] = Math.abs(value).toExponential().split('e');
  const digits = mantissa.replace('.', '');
  const point = Number(exponent) + 1; // 小数点の左の桁の数
  const whole = point > 0 ? digits.slice(0, point).padEnd(point, '0') : '0';
  const rest = point > 0 ? digits.slice(point) : digits.padStart(digits.length - point, '0');
  return `${value < 0 ? '−' : ''}${whole}${rest === '' ? '' : `.${rest}`}`;
}

const NUMBER = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
/** 全角の数字と小数点を半角に、負の符号とみなす字を `-` にする。「ー」は、日本語の入力のまま `-` を打つと出る */
const narrow = (written: string): string => written.replace(/[０-９．]/g, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0)).replace(/^[−－ー]/, '-');
/** 数に使ってよい文字の数。これより長くなるのは、0 に近い気温だけ。長い値が、狭い窓の欄からはみ出さないようにする（1S-02） */
export const LONGEST = 32;
/** 決められないわけ。`long` は、書いた文字か、`writeNumber()` で書き直した文字が、`LONGEST` より長い。`outside` は、数でないか、範囲の外 */
export type Wrong = 'long' | 'outside';
/** 欄に書いた数を読む。長くても切らない。切ると、別の値になる */
export function readNumber(written: string, { min, max }: Limit): number | Wrong {
  const text = narrow(written.trim());
  if (text.length > LONGEST) return 'long';
  if (!NUMBER.test(text)) return 'outside';
  const value = Number(text) + 0; // -0 を 0 にそろえる
  if (!(value >= min && value <= max)) return 'outside';
  return writeNumber(value).length > LONGEST ? 'long' : value; // 「.001」のように頭の 0 を省くと、書き直したときに 1 文字増える（1F-01）
}

/** 値の名前。弦が 2 本なら、張力に、何本目かを付ける */
export const settingName = (key: SettingKey, kind: Kind, { settings: t }: Text): string => (key === 'tension' && kind === 'strings' ? t.firstTension : t.names[key]);

const withUnit = (written: string, unit: string): string => `${written}${unit === '%' ? '' : ' '}${unit}`;
/** 値 1 つ。丸めずに書き、数には単位を付ける。`settings` に、その名前があること */
export function settingText(key: SettingKey, settings: Settings, { settings: t }: Text): string {
  if (key === 'correction' || key === 'stiff') return t.corrections[settings[key] ? 'on' : 'off'];
  const value = settings[key];
  return value === null ? t.noDecay : withUnit(writeNumber(value!), t.units[key]);
}
/** スライダーの横の数。長さは小数 3 桁、弾く位置は、要るときだけ小数 1 桁。吹く強さは、書いてあるとおり（57 Pa と 57.1 Pa は、鳴るかどうかが分かれる。2B-10） */
export function sliderText(key: Extract<NumberKey, 'length' | 'at' | 'blow'>, value: number, { settings: { units } }: Text): string {
  if (key === 'blow') return withUnit(writeNumber(value), units[key]);
  return withUnit(fixed(value, key === 'length' ? 3 : Number.isInteger(value) ? 0 : 1), units[key]);
}
