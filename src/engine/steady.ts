// 吹く管の、続いている音の値と、鳴ったかどうか（PHY-14〜16、設計書 7.5、AD-29）。
import { AIR_STIFFNESS, BREATH_FADE } from './constants';
import type { Body } from './definition/compile';
import { partOf } from './parts';
import { type Run, snapshotsIn, type State, type Voice, voicesIn } from './run';
import { heardAt } from './sound';
import { toDecibels } from './units';

/** 続いている音の値。吹き始めから吹き終わりまで、ずっと同じものを使う（P52） */
export interface Steady {
  /** 測る所の終わりの刻み。息が弱まり始める直前 */
  readonly tick: number;
  /** 測る所での、口の流れの大きさ（2 乗して平均したものの平方根。m/s） */
  readonly speed: number;
  /** その 0.2 秒前と比べて、大きくなっているか、続いているか、小さくなっているか（P58）。鳴る音が、育ちきったかどうかに使う */
  readonly trend: 'growing' | 'steady' | 'fading';
  /** 測る所で、息が足す分のほうが、失われる分より多いか。鳴らないわけに使う（P58、7.5） */
  readonly isGaining: boolean;
  /** 鳴っている音。鳴らないなら `null`（UI-20） */
  readonly sound: SteadySound | null;
  /** 1 秒あたりに、息が足す分（W）。口の渦で失う分も入れた全体（P57） */
  readonly fed: number;
  /** 1 秒あたりに、口の渦と、管の中で失われる分（W） */
  readonly lost: { readonly vortex: number; readonly pipe: number };
  /** 続いている大きさの 9 割に育った刻み。鳴らないときと、まだ育っているときは `null` */
  readonly grownTick: number | null;
  /** 続いている間の、管の中の音圧の頭（Pa）。行きと帰りの波が重なったときの、いちばん大きな値 */
  readonly pressure: number;
}
export interface SteadySound extends Sounding {
  /** 1〜12 倍音の大きさ（dB）。番号は、管の倍音。13 倍音以上で鳴っていれば、それを 0 とする（P56）。下は −180 で止める */
  readonly levels: readonly number[];
  /** 1〜12 倍音の周波数（Hz）。`pitch ÷ overtone` の整数倍 */
  readonly frequencies: readonly number[];
  /** 1〜12 倍音と、鳴っている倍音の、大きさの 2 乗で平均した周波数（Hz） */
  readonly centroid: number;
}
export interface Sounding {
  /** 鳴っている高さ（Hz） */
  readonly pitch: number;
  /** 管の何倍音か。13 以上のこともある */
  readonly overtone: number;
}

/** 棒に出す倍音の数と、dB の下限 */
export const HARMONICS = 12;
export const FLOOR = -180;
/** いちばん強い倍音を探す範囲 */
const SEARCHED = 40;
/** 口の流れがこれより小さければ、鳴らないとみなす（m/s、P53） */
const SILENT = 0.01;
/** 口の流れがこれより小さければ、揺れはもう消えている（m/s）。残るのは、丸めの誤差だけになる（7.5、付録 F.8） */
const GONE = 1e-9;
/** 測る窓の長さ。棒の間隔（鳴っている高さ ÷ 倍音の番号）の、周期の数 */
const PERIODS = 8;
/** 育ち方を比べる間隔（秒）と、変わったとみなす比 */
const EARLIER = 0.2;
const CHANGED = 1.02;
/** 「育った」とみなす、続いている大きさに対する割合 */
const GROWN = 0.9;

const known = new WeakMap<Voice, Steady>();
/** 続いている音の値。吹く管でなければ `null`。何度呼んでも、同じ、書き換えられないもの */
export const steadyOf = (run: Run): Steady | null => steadyIn(voicesIn(run)[0]!);
export function steadyIn(voice: Voice): Steady | null {
  if (!voice.blown) return null;
  let steady = known.get(voice);
  if (!steady) known.set(voice, (steady = measure(voice)));
  return steady;
}

/** いま鳴っている高さ。吹いている間は、続いている音の値。後は、その時刻の輪の、いちばん強い倍音。鳴らないときと、吹く管でないときは `null` */
export function soundingOf(state: State): Sounding | null {
  const { voice, body, tick, ring } = snapshotsIn(state)[0]!;
  const sound = steadyIn(voice)?.sound;
  if (!sound) return null;
  if (tick < body.blow!.ticks) return { pitch: sound.pitch, overtone: sound.overtone };
  const overtone = strongestOf(body, ring);
  return { pitch: overtone * body.fundamental, overtone };
}

/** 輪の中で、いちばん強い倍音の番号。口を通る流れの大きさで選ぶ。聴く音の大きさで選ぶと、2・4・6 倍音が並ぶ音で、6 倍音と取り違えることがある */
export function strongestOf(body: Body, ring: Float64Array): number {
  let [best, top] = [1, 0];
  for (let n = 1; n <= SEARCHED && n < body.cells / 2; n++) {
    const { cosine, sine } = partOf(body, ring, n);
    const size = Math.hypot(cosine, sine);
    if (size > top) [best, top] = [n, size];
  }
  return best;
}

/** 大きさの並びを、`top` を 0 とした dB にする */
export const levelsOf = (sizes: readonly number[], top: number): number[] => sizes.map((size) => Math.max(FLOOR, toDecibels(size / top)));
export function centroidOf(parts: readonly { readonly size: number; readonly frequency: number }[]): number {
  const power = parts.reduce((sum, { size }) => sum + size ** 2, 0);
  return parts.reduce((sum, { size, frequency }) => sum + size ** 2 * frequency, 0) / power;
}
/** 棒に出す倍音の番号に、鳴っている倍音を足したもの */
export const heardNumbers = (overtone: number): number[] => {
  const numbers = Array.from({ length: HARMONICS }, (_, i) => i + 1);
  return overtone > HARMONICS ? [...numbers, overtone] : numbers;
};

function measure(voice: Voice): Steady {
  const { body, ring } = voice;
  const { blow } = voice.blown!;
  const { flow } = voice.blown!.breathing();
  // 息が弱まり始める直前を終わりとする、棒の間隔の 8 周期
  const end = Math.round(blow.ticks - BREATH_FADE / body.tickSeconds);
  const { pitch, overtone } = pitchAt(voice, end);
  const width = (PERIODS * overtone) / pitch / body.tickSeconds;
  const start = Math.round(end - width);
  const speed = sizeOf(flow, start, end);
  const earlier = Math.round(EARLIER / body.tickSeconds);
  const growth = speed / sizeOf(flow, start - earlier, end - earlier);
  const trend = growth > CHANGED ? 'growing' : growth < 1 / CHANGED ? 'fading' : 'steady';
  const sounds = speed >= SILENT;
  const powers = powersOf(voice, start, end);
  return Object.freeze({
    tick: end,
    speed,
    trend,
    isGaining: speed >= GONE && powers.fed > powers.lost.vortex + powers.lost.pipe,
    sound: sounds ? soundOf(voice, { pitch, overtone }, end, width) : null,
    ...powers,
    grownTick: sounds && trend !== 'growing' ? grownAt(flow, end, Math.round(width / 2), 2 * body.cells, GROWN * speed) : null,
    pressure: 2 * AIR_STIFFNESS * ring.valuesAt(end).reduce((top, value) => Math.max(top, Math.abs(value)), 0),
  });
}
/** 口の流れの、from から to の手前までの大きさ */
function sizeOf(flow: Float64Array, from: number, to: number): number {
  let sum = 0;
  for (let t = from; t < to; t++) sum += flow[t]! ** 2;
  return Math.sqrt(sum / (to - from));
}

/** 高さ。いちばん強い倍音の位相が、1・4・16・64 往復で、管の倍音よりどれだけ多く進んだかから求める。離れているほど細かく分かるが、何周したかが分からなくなるので、近いほうから順に決める */
function pitchAt({ body, ring }: Voice, end: number): Sounding {
  const size = 2 * body.cells;
  const last = Math.floor(end / size);
  const latest = ring.valuesAt(last * size);
  const overtone = strongestOf(body, latest);
  const angleOf = (values: Float64Array): number => {
    const { cosine, sine } = partOf(body, values, overtone);
    return Math.atan2(sine, cosine);
  };
  const angle = angleOf(latest);
  /** 管の倍音が、1 往復で進む位相。閉管では、1 往復が半周期 */
  const natural = overtone * (body.turnSign === 1 ? 2 : 1) * Math.PI;
  let extra = 0; // 1 往復あたりの、余分な進み
  for (const laps of [1, 4, 16, 64]) {
    if (last - laps < 0) break;
    const turn = angle - angleOf(ring.valuesAt((last - laps) * size)) - (natural + extra) * laps;
    extra += (turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI))) / laps;
  }
  return { pitch: overtone * body.fundamental + extra / (2 * Math.PI * size * body.tickSeconds), overtone };
}

/** 聴く音の、時刻 end までの `width` 刻みを、両端をなめらかに 0 にして測った、倍音の大きさ（P47） */
function soundOf(voice: Voice, { pitch, overtone }: Sounding, end: number, width: number): SteadySound {
  const first = Math.ceil(end - width);
  const values = Float64Array.from({ length: end - first }, (_, i) => heardAt(voice, first + i) * (1 - Math.cos((2 * Math.PI * (first + i - end + width)) / width)));
  const base = pitch / overtone;
  const parts = heardNumbers(overtone).map((n) => ({ size: toneOf(values, 2 * Math.PI * n * base * voice.body.tickSeconds), frequency: n * base }));
  const top = Math.max(...parts.map(({ size }) => size));
  const bars = parts.slice(0, HARMONICS);
  return Object.freeze({
    pitch,
    overtone,
    levels: Object.freeze(levelsOf(bars.map(({ size }) => size), top)),
    frequencies: Object.freeze(bars.map(({ frequency }) => frequency)),
    centroid: centroidOf(parts),
  });
}
function toneOf(values: Float64Array, phase: number): number {
  let cosine = 0;
  let sine = 0;
  for (let i = 0; i < values.length; i++) {
    cosine += values[i]! * Math.cos(phase * i);
    sine += values[i]! * Math.sin(phase * i);
  }
  return Math.hypot(cosine, sine);
}

/** 1 秒あたりのエネルギーの出入り（W）。息が足す分は、息の作る音圧が口の流れを押す仕事で、口の渦で失う分と、管に入る分の和（P57） */
function powersOf({ body, ring, blown }: Voice, from: number, to: number): Pick<Steady, 'fed' | 'lost'> {
  const { blow } = blown!;
  const { flow, added } = blown!.breathing();
  const area = body.stiffness / AIR_STIFFNESS;
  let work = 0;
  let cubes = 0;
  for (let t = from; t < to; t++) {
    work += added[t]! * flow[t]!;
    cubes += Math.abs(flow[t]!) ** 3;
  }
  const seconds = (to - from) * body.tickSeconds;
  const net = (body.stiffness * work) / (to - from);
  const vortex = (area * blow.density * cubes) / (2 * blow.opening) / (to - from);
  const heldAt = (tick: number): number => body.stiffness * (body.length / body.cells) * ring.valuesAt(tick).reduce((sum, value) => sum + value * value, 0);
  // 管の中で失われる分は、管に入った分から、たまった分を引いたもの
  return { fed: net + vortex, lost: Object.freeze({ vortex, pipe: net - (heldAt(to) - heldAt(from)) / seconds }) };
}

/** 口の流れの、`width` 刻みの間の大きさが `enough` を超え、そのまま下がらなくなった所。終わりから、`step` 刻みずつさかのぼって探す */
function grownAt(flow: Float64Array, end: number, width: number, step: number, enough: number): number {
  let last = end;
  while (last - step - width >= 0 && sizeOf(flow, last - step - width, last - step) >= enough) last -= step;
  return last - Math.round(width / 2);
}
