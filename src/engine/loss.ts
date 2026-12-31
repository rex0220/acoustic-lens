// 損失の重み（設計書 3.3、AD-05・AD-06）。

/** 合計に対してこれより小さい裾は切る */
const TAIL = 1e-12;
/** 漸化式を始める値。下るにつれて大きくなるので、とても小さくしておく。v が `2 × TAIL` より大きければ、桁あふれしない */
const SEED = 1e-280;

/**
 * 前後 `k` マスの値に掛ける重み `h_k = e^−v · I_k(v)`（I は変形ベッセル関数）を、k = 0 から順に並べて返す。
 * 真ん中を 1 回、前と後ろを 1 回ずつ数えると、合計は 1。1 マスあたりの位相が w の成分は、`exp(−v(1 − cos w))` 倍になる。
 * v が 0 なら `[1]`（ならさない）。隣の重み（約 v/2）が、切る裾より小さいときも同じ。
 */
export function smoothingWeights(v: number): Float64Array {
  if (!Number.isFinite(v)) return Float64Array.of(Number.NaN); // 計算できないことを、値で伝える（ENG-07）
  if (v / 2 <= TAIL) return Float64Array.of(1);
  // 広がりは √v マスほど。その 12 倍より外は、足しても値が変わらない
  const last = Math.ceil(12 * Math.sqrt(Math.max(v, 1)) + 24);
  // 大きい k から下る漸化式 I_{k−1} = I_{k+1} + (2k/v)·I_k。上る向きに計算すると、誤差が広がる
  const values = new Float64Array(last + 2);
  values[last] = SEED;
  for (let k = last; k > 0; k--) values[k - 1] = values[k + 1]! + ((2 * k) / v) * values[k]!;
  let sum = 0;
  for (let k = last; k > 0; k--) sum += 2 * values[k]!;
  sum += values[0]!;

  let reach = 0;
  while (values[reach + 1]! / sum > TAIL) reach++;
  const weights = values.slice(0, reach + 1).map((value) => value / sum);
  // 切った分を真ん中に足して、合計を 1 に戻す
  let sides = 0;
  for (let k = reach; k > 0; k--) sides += 2 * weights[k]!;
  weights[0] = 1 - sides;
  return weights;
}

/**
 * `age` 刻み（0〜2N）の間のならし方。その間に残る割合も掛けてある。一度求めた重みは控えておく。
 * 重みは刻みの数だけで決まり、控えの有無では変わらない（AD-16）。
 */
export function weightsByAge({ cells, smoothing, logGain }: { readonly cells: number; readonly smoothing: number; readonly logGain: number }): (age: number) => Float64Array {
  const size = 2 * cells;
  const table: (Float64Array | undefined)[] = [];
  return (age) => {
    const kept = table[age];
    if (kept) return kept;
    const gain = Math.exp((logGain * age) / size);
    return (table[age] = smoothingWeights((smoothing * age) / size).map((weight) => weight * gain));
  };
}
