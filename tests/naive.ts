// 輪の答え合わせに使う、素朴な計算。実装（ring.ts）は重みを掛けて足すが、こちらは波を正弦波に分け、1 つずつ進めて足す。
import type { Body } from '../src/engine/definition/compile';

/** 時刻 tick の輪 */
export function naiveRing({ cells, turnSign, smoothing, logGain, start, tap }: Body, tick: number): Float64Array {
  const size = 2 * cells;
  // 輪を 1 周して同じ（閉管は、正負が逆の）値になる正弦波だけが、輪に乗る。1 マスあたりの位相は 2π·wave/(2·size)
  const waves = Array.from({ length: size }, (_, n) => 2 * n + (turnSign === 1 ? 0 : 1));
  const cosine = Float64Array.from({ length: 2 * size }, (_, i) => Math.cos((Math.PI * i) / size));
  const sine = Float64Array.from({ length: 2 * size }, (_, i) => Math.sin((Math.PI * i) / size));
  // 波のもと。弦は時刻 0 の全部のマス、管は、1 刻みずつ左の端に入る波
  const sources = tap.length === 0
    ? start.map((value, place) => ({ value, place, age: tick }))
    : tap.slice(0, tick).map((value, i) => ({ value, place: 0, age: tick - 1 - i }));
  const parts = waves.map((wave) => {
    const rate = (logGain - smoothing * (1 - cosine[wave]!)) / size; // 1 刻みで残る割合の対数
    let re = 0;
    let im = 0;
    for (const { value, place, age } of sources) {
      const angle = (wave * (place + age)) % (2 * size);
      const left = value * Math.exp(rate * age);
      re += left * cosine[angle]!;
      im += left * sine[angle]!;
    }
    return { wave, re, im };
  });
  return Float64Array.from({ length: size }, (_, place) => {
    let sum = 0;
    for (const { wave, re, im } of parts) {
      const angle = (wave * place) % (2 * size);
      sum += re * cosine[angle]! + im * sine[angle]!;
    }
    return sum / size;
  });
}
