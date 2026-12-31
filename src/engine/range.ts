// 直近の 1 周期で動いた範囲（UI-06、設計書 5.3）。1x の間に、弦の揺れる幅と、管の音圧の幅を塗るために使う。
import type { Body } from './definition/compile';
import { checkTick, ownTickOf, type Run, voiceOf } from './run';
import { wavesOf } from './shape';

/** 場所ごとの、いちばん小さい値と大きい値。弦は変位（m）で `shapeOf`、管は音圧（Pa）で `pressureOf` と同じ場所 */
export interface Range {
  readonly low: Float64Array;
  readonly high: Float64Array;
}

/** 1 周期を、いくつに分けて調べるか */
const PARTS = 32;

/** その共鳴体の、直近の 1 周期（鳴り始めから 1 周期がたっていなければ、時刻 0 から）で動いた範囲 */
export function rangeOf(run: Run, tick: number, index: number): Range {
  checkTick(run, tick);
  const { body, ring, blown } = voiceOf(run, index);
  const last = ownTickOf(run, tick, index);
  const period = 2 * body.cells * (body.turnSign === 1 ? 1 : 2);
  const first = Math.max(0, last - period + 1);
  const struck = Math.max(first, body.tap.length);
  const places = body.type === 'string' ? body.cells + 1 : body.cells;
  const low = new Float64Array(places).fill(Infinity);
  const high = new Float64Array(places).fill(-Infinity);
  /** 自分の刻み time の波を、`from` マス手前から count 通りずらして、範囲に入れる */
  const include = (time: number, from = 0, count = 1): void => widen(low, high, lapsOf(body, wavesOf(body, time, ring.valuesAt(time))), from, count);

  if (blown) {
    // 右の端で波が足されるので、1 つの輪をずらすだけでは足りない。行きの波は、まだ右の端を通っていない、区切りの初めの輪から、帰りの波は、もう通った、区切りの終わりの輪から取る
    const lapsAt = (time: number): Float64Array => lapsOf(body, wavesOf(body, time, ring.valuesAt(time)));
    include(last);
    let newer = lapsAt(last);
    for (let newest = last; newest > first; ) {
      const oldest = Math.max(first, newest - Math.ceil(period / PARTS));
      const older = lapsAt(oldest);
      widenBetween(low, high, older, newer, newest - oldest);
      [newest, newer] = [oldest, older];
    }
    return { low, high };
  }

  // たたき終わりから後は、区切りの真ん中の時刻の波を、前後へずらす。間に減る分は小さい
  const step = Math.ceil(period / PARTS);
  for (let newest = last; newest >= struck; newest -= step) {
    const count = Math.min(step, newest - struck + 1);
    const middle = newest - (count >> 1);
    include(middle, middle - newest, count);
  }
  // 両端の形は、そのまま入れる。いまの形は、いつも範囲の中にある。弦を離したときの角は、数刻みで丸くなるので、ずらした波では足りない
  include(last);
  if (struck <= last) include(struck);
  // たたいている間は、波を送り込んでいる途中で、ずらせない。すべての刻みを見る（1R-02）
  for (let time = Math.min(last, struck - 1); time >= first; time--) include(time);
  return { low, high };
}

/** 輪の形に並べた波（帰りの波は、裏返して正負を変える）に、前後の 1 周ぶんを足した列 */
function lapsOf({ cells, turnSign }: Body, { forward, backward }: ReturnType<typeof wavesOf>): Float64Array {
  const size = 2 * cells;
  const mirror = size - 1 + forward.length - cells;
  const laps = new Float64Array(3 * size);
  for (let place = 0; place < size; place++) {
    const value = place < forward.length ? forward[place]! : -backward[mirror - place]!;
    laps[size + place] = value;
    laps[place] = laps[2 * size + place] = turnSign * value;
  }
  return laps;
}
/** 波を `from` マス手前から count 通りずらし、場所ごとの足し算の値で、範囲を広げる */
function widen(low: Float64Array, high: Float64Array, laps: Float64Array, from: number, count: number): void {
  const size = laps.length / 3;
  const mirror = 2 * size - 1 + low.length - size / 2;
  for (let i = 0; i < low.length; i++) {
    let least = low[i]!;
    let most = high[i]!;
    for (let shift = from; shift < from + count; shift++) {
      const value = laps[size + i + shift]! - laps[mirror - i + shift]!;
      if (value < least) least = value;
      if (value > most) most = value;
    }
    low[i] = least;
    high[i] = most;
  }
}
/** `span` 刻み離れた 2 つの時刻の波から、その間のすべての刻み（両端も）の、場所ごとの値を求めて、範囲を広げる */
function widenBetween(low: Float64Array, high: Float64Array, older: Float64Array, newer: Float64Array, span: number): void {
  const size = older.length / 3;
  for (let i = 0; i < low.length; i++) {
    let least = low[i]!;
    let most = high[i]!;
    for (let elapsed = 0; elapsed <= span; elapsed++) {
      const value = older[size + i - elapsed]! - newer[2 * size - 1 - i + span - elapsed]!;
      if (value < least) least = value;
      if (value > most) most = value;
    }
    low[i] = least;
    high[i] = most;
  }
}
