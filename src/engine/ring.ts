// 時刻 t の輪を、鳴り始めの輪から直に求める（設計書 3.4、AD-03）。順に進めた記録は持たない。
import type { Body } from './definition/compile';
import { smoothingWeights } from './loss';

/**
 * 共鳴体 1 つの輪。`place` 番目の値は、1 刻みで次の番号へ移り、最後から 0 番へ回るときに `turnSign` が掛かる。
 * 中には、速さのための控えだけを持つ。値は時刻だけで決まり、控えの有無や、呼ぶ順では変わらない（AD-16）。
 */
export interface Ring {
  /** 時刻 tick（0 以上の整数）の、輪の place 番目（0〜2N−1）の値 */
  valueAt(tick: number, place: number): number;
  /** 時刻 tick の輪の全部。いつも新しい配列を返す */
  valuesAt(tick: number): Float64Array;
}

/** 何往復ぶんの輪を控えておくか */
const KEPT_TRIPS = 4;

export function createRing({ cells, turnSign, smoothing, logGain, start, tap }: Body): Ring {
  const size = 2 * cells;
  /** 輪を laps 回まわった波に掛かる正負 */
  const signOf = (laps: number): number => (laps % 2 === 0 ? 1 : turnSign);

  /** `age` 刻み（0〜2N）の間のならし方。その間に残る割合も掛けてある */
  const weightTable: (Float64Array | undefined)[] = [];
  function weightsOf(age: number): Float64Array {
    const kept = weightTable[age];
    if (kept) return kept;
    const gain = Math.exp((logGain * age) / size);
    return (weightTable[age] = smoothingWeights((smoothing * age) / size).map((weight) => weight * gain));
  }

  /** たたいている間（tick ≦ P）の値。入った波を、入ってからの時間ぶんだけ進めて、ならして足す */
  function enteredAt(tick: number, place: number): number {
    let sum = 0;
    for (let i = 0; i < tick; i++) {
      const age = tick - 1 - i;
      const weights = weightsOf(age);
      for (let lap = -1; lap <= 1; lap++) {
        const distance = Math.abs(place - age + lap * size);
        if (distance < weights.length) sum += signOf(lap) * tap[i]! * weights[distance]!;
      }
    }
    return sum;
  }

  /** 前後に 1 周ぶんずつ足した輪（6N 個）。真ん中の 2N 個が、もとの輪。どこから前後を見ても、番号が外へ出ない */
  const around = (values: ArrayLike<number>): Float64Array =>
    Float64Array.from({ length: 3 * size }, (_, i) => (i >= size && i < 2 * size ? 1 : turnSign) * values[i % size]!);

  /** たたき終わりの輪（弦では、鳴り始めの輪） */
  let first: Float64Array | undefined;
  const firstRing = (): Float64Array => (first ??= around(tap.length === 0 ? start : Float64Array.from({ length: size }, (_, place) => enteredAt(tap.length, place))));

  const trips = new Map<number, Float64Array>();
  /** たたき終わりから count 往復した後の輪。いつも、たたき終わりの輪から 1 回で求める。1 往復前の輪からは求めない */
  function afterTrips(count: number): Float64Array {
    const kept = trips.get(count);
    if (kept) return kept;
    const from = firstRing();
    const weights = foldedWeights(smoothingWeights(smoothing * count));
    const gain = signOf(count) * Math.exp(logGain * count);
    const ring = around(Float64Array.from({ length: size }, (_, place) => gain * smoothed(from, size + place, weights)));
    if (trips.size >= KEPT_TRIPS) trips.delete(trips.keys().next().value!);
    trips.set(count, ring);
    return ring;
  }
  /** 輪の長さを超える重みを、輪に折りたたむ。返す重みは、k = 0〜N */
  function foldedWeights(weights: Float64Array): Float64Array {
    const folded = new Float64Array(Math.min(weights.length, cells + 1));
    for (let k = weights.length - 1; k > 0; k--) {
      const laps = Math.round(k / size); // いちばん近い、輪の長さの倍数
      const distance = Math.abs(k - laps * size);
      // 前と後ろが同じ所に重なる（distance = 0）なら、2 回ぶん
      folded[distance]! += (distance === 0 ? 2 : 1) * signOf(laps) * weights[k]!;
    }
    folded[0]! += weights[0]!;
    return folded;
  }

  function valueAt(tick: number, place: number): number {
    if (tick < tap.length) return enteredAt(tick, place);
    const elapsed = tick - tap.length;
    const shift = elapsed % size;
    const ring = afterTrips((elapsed - shift) / size);
    // shift マス手前にあった波が、ここへ来ている。0 番より手前なら、輪の端を 1 回越えてきた
    const crossed = place < shift;
    const value = smoothed(ring, size + place - shift + (crossed ? size : 0), weightsOf(shift));
    return (crossed ? turnSign : 1) * value + 0; // −0 を 0 にそろえる
  }
  return { valueAt, valuesAt: (tick) => Float64Array.from({ length: size }, (_, place) => valueAt(tick, place)) };
}

/** 前後に対称な重みを掛けて足す。足す順は、いつも外側から */
function smoothed(ring: Float64Array, center: number, weights: Float64Array): number {
  let sum = 0;
  for (let k = weights.length - 1; k > 0; k--) sum += weights[k]! * (ring[center - k]! + ring[center + k]!);
  return sum + weights[0]! * ring[center]!;
}
