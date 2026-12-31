// ある時刻の、口のようす（UI-19、設計書 7.4）。どれも、計算に使った値（blow.ts）から読み出す。
import { AIR_STIFFNESS } from './constants';
import { averaged, type Blown } from './blow';
import { checkTick, type Run, snapshotsIn, type State, type Voice, voicesIn } from './run';
import { steadyIn } from './steady';

export interface Breath {
  /** 息の速さ（m/s） */
  readonly speed: number;
  /** 息が、出口からエッジまで届く時間（秒） */
  readonly delay: number;
  /** 息のうち、管の中へ向かう割合（0〜1） */
  readonly inward: number;
  /** 口を通る空気の速さ（m/s）。管の中へ入る向きが正 */
  readonly flow: number;
  /** 息が、右の端に足している音圧（Pa） */
  readonly added: number;
  /** エッジのずれ（m）。`bend` の終わりがこの値のとき、割合が半分になる */
  readonly edge: number;
  /** 息の横のずれ（m）。出口からエッジまでを等分した所の値で、終わりは、計算に使った値。管の中への向きが正 */
  readonly bend: Float64Array;
}

/** 出口からエッジまでを、いくつに分けるか */
const PARTS = 24;
/** 1 周期を、いくつに分けて調べるか */
const TIMES = 32;

/** 吹いている間の、口のようす。吹く管でないとき、吹き終わりから後は `null` */
export function breathOf(state: State): Breath | null {
  const { voice: { body, blown }, tick } = snapshotsIn(state)[0]!;
  if (!blown || tick >= blown.blow.ticks) return null;
  const { blow } = blown;
  const { flow, added, bend } = blown.breathing();
  return {
    speed: blow.speed,
    delay: blow.delay * body.tickSeconds,
    inward: 0.5 + 0.5 * Math.tanh((bend[tick]! - blow.offset) / blow.spread),
    flow: flow[tick]!,
    added: AIR_STIFFNESS * added[tick]! + 0, // −0 を 0 にそろえる
    edge: blow.offset,
    bend: bendsBetween(blown, tick, tick)(tick),
  };
}

/** 直近の 1 周期（鳴っている音の。鳴らない管では、管の基音の）で、息の線が動いた範囲。1x の図に使う。吹いている間だけで、ほかは `null` */
export function breathRangeOf(run: Run, tick: number): { readonly low: Float64Array; readonly high: Float64Array } | null {
  checkTick(run, tick);
  const voice: Voice = voicesIn(run)[0]!;
  const { body, blown } = voice;
  if (!blown || tick >= blown.blow.ticks) return null;
  const period = 1 / (steadyIn(voice)!.sound?.pitch ?? body.fundamental) / body.tickSeconds;
  const times = Array.from({ length: TIMES }, (_, i) => tick - Math.round((i * period) / TIMES)).filter((time) => time >= 0);
  const bendAt = bendsBetween(blown, times.at(-1)!, tick);
  const low = new Float64Array(PARTS + 1).fill(Infinity);
  const high = new Float64Array(PARTS + 1).fill(-Infinity);
  for (const time of times) {
    bendAt(time).forEach((value, i) => {
      low[i] = Math.min(low[i]!, value);
      high[i] = Math.max(high[i]!, value);
    });
  }
  return { low, high };
}

/**
 * 時刻 first から last までの、息の線。出口から s の割合だけ進んだ所には、`s × 届く時間` より前を中心にならした流れが、そこまでの分だけ育って着いている。
 * エッジの式（設計書 7.3）で、長さを s 倍にしたもの。出口では動かないように、出口の近くだけ、0 からなめらかに増やす。
 */
function bendsBetween({ blow, breathing }: Blown, first: number, last: number): (tick: number) => Float64Array {
  const { flow, bend } = breathing();
  // いちばん前に要る所から、足し直す。平均は、足した値の差だけで決まるので、初めの値は 0 でよい
  const from = Math.max(0, Math.floor(first - 2 * blow.delay) - 2);
  const values = flow.subarray(from, last + 1);
  const sums = new Float64Array(values.length + 1);
  const twice = new Float64Array(values.length + 1);
  values.forEach((value, i) => {
    sums[i + 1] = sums[i]! + value;
    twice[i + 1] = twice[i]! + sums[i + 1]!;
  });
  /** `delay` 刻み前を中心にならした流れ */
  const meanAt = (t: number, delay: number): number => {
    const width = delay / 3;
    const start = t - width;
    let sum = 0;
    for (let k = Math.max(0, Math.floor(start)); k < t; k++) sum += Math.min(1, k + 1 - start) * averaged(values, sums, twice, k, delay);
    return sum / width;
  };
  return (tick) =>
    Float64Array.from({ length: PARTS + 1 }, (_, i) => {
      if (i === 0) return 0;
      if (i === PARTS) return bend[tick]!;
      const share = i / PARTS;
      return blow.bend * Math.exp(blow.growth * share) * meanAt(tick - from, blow.delay * share) * (1 - (1 - share) ** 3);
    });
}
