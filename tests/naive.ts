// 輪の答え合わせに使う、素朴な計算。実装（ring.ts）は重みを掛けて足すが、こちらは波を正弦波に分け、1 つずつ進めて足す。
import { averaged } from '../src/engine/blow';
import { AIR_STIFFNESS } from '../src/engine/constants';
import type { Body } from '../src/engine/definition/compile';
import { smoothingWeights } from '../src/engine/loss';
import { range } from './helpers';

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

/** 右の端に息を当てた管を、1 刻みずつ進める、素朴な計算。輪は 1 刻みごとに 1 マスずらし、1 刻みぶんだけならして減らす。息の広がりは、`spread`（j 刻み前の流れに掛ける重み。j = 1 から）で受け取る */
export function naiveBlown({ cells, turnSign, smoothing, logGain, waveSpeed, blow }: Body, spread: readonly number[], until: number): { readonly rings: (tick: number) => Float64Array; readonly flow: Float64Array; readonly added: Float64Array } {
  const { ticks, fadeTicks, speed, density, bend, growth, spread: width, offset, push, opening } = blow!;
  const size = 2 * cells;
  const weights = smoothingWeights(smoothing / size).map((weight) => weight * Math.exp(logGain / size));
  const history = new Float64Array(size * (until + 1));
  const [flow, added] = [new Float64Array(until), new Float64Array(until)];
  let force = 0;
  for (let t = 0; t < until; t++) {
    const now = history.subarray(size * t, size * (t + 1));
    const at = (place: number): number => (place < 0 ? turnSign * now[place + size]! : place >= size ? turnSign * now[place - size]! : now[place]!);
    const next = history.subarray(size * (t + 1), size * (t + 2));
    for (let place = 0; place < size; place++) {
      let sum = weights[0]! * at(place - 1);
      for (let k = 1; k < weights.length; k++) sum += weights[k]! * (at(place - 1 - k) + at(place - 1 + k));
      next[place] = sum;
    }
    const arriving = next[cells]!; // 1 刻み進めた波が、右の端を越えた所。輪では、返る波は正負を変えて並べる
    if (t < ticks) {
      let mean = 0;
      for (let j = 1; j <= Math.min(t, spread.length); j++) mean += spread[j - 1]! * flow[t - j]!;
      const share = Math.min(1, t / fadeTicks, (ticks - t) / fadeTicks);
      const effect = Math.sin((Math.PI / 2) * share) ** 2;
      const pushed = effect * speed * Math.tanh((bend * Math.exp(growth) * mean - offset) / width);
      const drive = push * (pushed - force) - 2 * AIR_STIFFNESS * arriving;
      force = pushed;
      // ρc·v + E·ρ/(2·opening)·|v|·v = drive を、2 分法で解く
      let [low, high] = [0, Math.abs(drive) / (density * waveSpeed)];
      for (let i = 0; i < 60; i++) {
        const middle = (low + high) / 2;
        if (density * waveSpeed * middle + ((effect * density) / (2 * opening)) * middle ** 2 < Math.abs(drive)) low = middle;
        else high = middle;
      }
      flow[t] = Math.sign(drive) * low;
      added[t] = flow[t]! / waveSpeed + 2 * arriving;
      next[cells] = arriving - added[t]!;
    }
  }
  return { rings: (tick) => history.slice(size * tick, size * (tick + 1)), flow, added };
}

/** 息の広がりの重み。1 刻みだけ流れた空気に、T と 2T/3 と T/3 の平均が、j 刻み後にどれだけ応えるか */
export function spreadOf(delay: number): number[] {
  const length = Math.ceil(2 * delay) + 4;
  const values = new Float64Array(length).fill(0);
  values[0] = 1;
  const sums = new Float64Array(length + 1);
  const twice = new Float64Array(length + 1);
  for (let i = 0; i < length; i++) {
    sums[i + 1] = sums[i]! + values[i]!;
    twice[i + 1] = twice[i]! + sums[i + 1]!;
  }
  const mean = range(0, length).map((t) => averaged(values, sums, twice, t, delay));
  const width = delay / 3;
  return range(1, length - 1).map((t) => {
    const start = t - width;
    return range(0, t).reduce((sum, k) => sum + Math.max(0, Math.min(1, k + 1 - start)) * mean[k]!, 0) / width;
  });
}
