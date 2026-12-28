import { describe, expect, it } from 'vitest';
import { isLanguage, languageFor, TEXTS } from '../src/text';
import { decibels, fixed, hertz, joules, letterOf, metres, metresPerSecond, millimetres, millimetresPerSecond, moment, percent, signed, significant, times, widthText } from '../src/text/format';
import { range, runOf, string } from './helpers';

// 数の書き方と、2 つの言語の文（UI-09・UI-10。設計書 5.10）

describe('数の書き方（UI-09）', () => {
  it('負の数は「−」で書き、書いた桁で 0 なら、符号を付けない', () => {
    expect([fixed(1234.56, 1), fixed(-1234.56, 1), fixed(-0.04, 1), fixed(-0, 0), fixed(0.05, 1)]).toEqual(['1,234.6', '−1,234.6', '0.0', '0', '0.1']);
    expect([signed(1.24, 0), signed(-1.24, 0), signed(0.4, 0), signed(-0.4, 0), signed(0, 0)]).toEqual(['+1', '−1', '±0', '±0', '±0']);
  });
  it('単位を付ける', () => {
    expect([hertz(219.98), hertz(1618.6, 0), metres(1.3), metresPerSecond(343.2), decibels(-12), decibels(0), letterOf({ step: 1, octave: 4, cents: 3 })]).toEqual(['220.0 Hz', '1,619 Hz', '1.300 m', '343.2 m/s', '−12 dB', '0 dB', 'C♯4']);
  });
  it('エネルギーは、大きさで mJ と µJ を替える。小さくても、0 とは書かない', () => {
    expect([3.1521e-3, 1e-4, 9.99994e-5, 1.379e-6, 5.1e-10, 4.9e-10, 1e-15, 0].map(joules)).toEqual(['3.152 mJ', '0.100 mJ', '99.999 µJ', '1.379 µJ', '0.001 µJ', '< 0.001 µJ', '< 0.001 µJ', '0.000 µJ']);
  });
  it('割合は、小さくても 0 とは書かない。音の倍率は、有効数字 3 桁で書く（UI-11）', () => {
    expect([0.91068, 0.5, 1, 0.0001, 0.00004, 0].map(percent)).toEqual(['91.07', '50.00', '100.00', '0.01', '< 0.01', '0.00']);
    expect([0.2812, 5.734, 0.1470, 0.0123, 12.34, 456.7, 1234.4].map(significant)).toEqual(['0.281', '5.73', '0.147', '0.0123', '12.3', '457', '1,234']);
    expect([millimetres(0.00196), millimetresPerSecond(0.0285), times(80), times(1.5), times(1000)]).toEqual(['1.96 mm', '28.5 mm/s', '80', '1.5', '1,000']);
  });
  it('波形の縦の幅は、大きさで単位を替える（UI-07）', () => {
    expect([5, 1, 0.5, 0.05, 0.001, 0.0005, 2e-6, 5e-7].map((width) => widthText(width, 'N'))).toEqual(['±5 N', '±1 N', '±500 mN', '±50 mN', '±1 mN', '±500 µN', '±2 µN', '±0.5 µN']);
    // 10 の累乗の掛け算の丸めが残っていても、同じに書く
    for (const digit of range(-7, 9)) for (const each of [1, 2, 5]) expect(widthText(each * 10 ** digit, 'Pa'), `${each}e${digit}`).toMatch(/^±(?:0\.[125]|[125]0{0,2}) [mµ]?Pa$/);
  });
  it('時刻は、1 秒まではミリ秒、そこから先は秒で書く', () => {
    const { time } = TEXTS.ja;
    expect([0, 0.000284, 0.00454545, 0.5, 0.99999, 0.999996, 1, 4, 10].map((seconds) => moment(seconds, time))).toEqual(['0.00 ミリ秒', '0.28 ミリ秒', '4.55 ミリ秒', '500.00 ミリ秒', '999.99 ミリ秒', '1.00000 秒', '1.00000 秒', '4.00000 秒', '10.00000 秒']);
    expect([moment(0.25, TEXTS.en.time), moment(2, TEXTS.en.time)]).toEqual(['250.00 ms', '2.00000 s']);
    // いちばん短い 1/8 の 1 区間でも、書いた数が変わる
    const { tickSeconds, roundTrip, end } = runOf(string({ length: 0.2, tension: 150 }));
    const step = roundTrip / 16;
    for (let tick = 0; tick + step <= end; tick += step * 97) expect(moment((tick + step) * tickSeconds, time)).not.toBe(moment(tick * tickSeconds, time));
  });
});

describe('2 つの言語（UI-10）', () => {
  it('ブラウザーの言語から、初めの言語を決める', () => {
    expect(['ja', 'ja-JP', 'JA', 'en-US', 'fr', 'jam', ''].map(languageFor)).toEqual(['ja', 'ja', 'ja', 'en', 'en', 'en', 'en']);
    expect([isLanguage('ja'), isLanguage('fr'), isLanguage(null), isLanguage('toString')]).toEqual([true, false, false, false]);
  });
  /** 文を、すべて集める。関数には、目印の文字を渡す */
  const texts = (value: unknown, at = ''): (readonly [string, string])[] => {
    if (typeof value === 'string') return [[at, value]];
    if (typeof value === 'function') return [[at, (value as (...marks: string[]) => string)('〈1〉', '〈2〉')]];
    return Object.entries(value as object).flatMap(([key, inner]) => texts(inner, `${at}.${key}`));
  };
  it('同じ場所に、空でない文がある。英語の文に日本語が残らず、渡した値を捨てない', () => {
    const [ja, en] = [texts(TEXTS.ja), texts(TEXTS.en)];
    expect(en.map(([at]) => at)).toEqual(ja.map(([at]) => at));
    ja.forEach(([at, text], i) => {
      const [, other] = en[i]!;
      for (const written of [text, other]) expect(written.trim(), at).not.toBe('');
      expect(other, at).not.toMatch(/[ぁ-んァ-ヶ一-龠。、]/);
      const marks = (written: string): string => (written.match(/〈\d〉/g) ?? []).sort().join();
      expect(marks(other), at).toBe(marks(text));
    });
  });
});
