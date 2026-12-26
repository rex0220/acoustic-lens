// 聴く音そのもの（刻みごとの値）から、大きさ・高さ・減り方・うなりを測る。`harmonicsOf` や、compile の基音の値の正しさを、当てにしない。
// 測る道具そのものの確かめは、listen.test.ts にある。
import { type Run, SAMPLE_RATE } from '../src/engine';
import { voicesIn } from '../src/engine/run';
import { heardAt, heardOffset } from '../src/engine/sound';
import { range } from './helpers';

/** 測る音。番号 tick の値の時刻は `(tick + offset) × tickSeconds` */
export interface Source {
  readonly tickSeconds: number;
  readonly offset: number;
  valueAt(tick: number): number;
}
const sourcesOf = (run: Run): Source[] => voicesIn(run).map((voice) => ({ tickSeconds: voice.body.tickSeconds, offset: heardOffset(voice.body), valueAt: (tick) => heardAt(voice, tick) }));

export interface Heard {
  /** 大きさ。弦では N、管では Pa */
  readonly size: number;
  readonly phase: number;
  /** 音全体の強さ（2 乗の合計）のうち、この成分の割合。共鳴体が 1 つのときだけ意味がある。無音なら NaN */
  readonly share: number;
}
/** 時刻 from から seconds 秒の聴く音の、周波数ごとの成分。前後をなめらかに 0 にする窓（ハン窓）を掛けて測る */
export function listen(run: Run, frequencies: readonly number[], from: number, seconds: number, sources: readonly Source[] = sourcesOf(run)): Heard[] {
  const parts = frequencies.map((hertz) => ({ hertz, re: 0, im: 0 }));
  let power = 0;
  for (const source of sources) {
    const { tickSeconds, offset } = source;
    for (let tick = Math.ceil(from / tickSeconds - offset); tick <= (from + seconds) / tickSeconds - offset; tick++) {
      const time = (tick + offset) * tickSeconds;
      const windowed = source.valueAt(tick) * (1 - Math.cos((2 * Math.PI * (time - from)) / seconds));
      const value = windowed * tickSeconds;
      power += windowed * value;
      for (const part of parts) {
        const angle = 2 * Math.PI * part.hertz * time;
        part.re += value * Math.cos(angle);
        part.im -= value * Math.sin(angle);
      }
    }
  }
  return parts.map(({ re, im }) => {
    const size = (2 / seconds) * Math.hypot(re, im);
    // 大きさ size の正弦波に、この窓を掛けると、2 乗の合計は ¾ × size² × 秒数
    return { size, phase: Math.atan2(im, re), share: (0.75 * size ** 2 * seconds) / power };
  });
}

const TRIPS = 16;
const tripSeconds = (run: Run): number => run.roundTrip * run.tickSeconds;
/** 時刻 from から 16 往復の聴く音の、1〜12 倍音の大きさ */
export const heardSizes = (run: Run, from = 0): number[] =>
  listen(run, range(1, 12).map((n) => n * run.bodies[0]!.fundamental), from, TRIPS * tripSeconds(run)).map(({ size }) => size);
/** いちばん大きいものを 0 とした dB */
export const levelsOf = (sizes: readonly number[]): number[] => sizes.map((size) => 20 * Math.log10(Math.max(size / Math.max(...sizes), 1e-12)));

/** この割合より弱い成分は、鳴っていないとみなす。測る倍音でいちばん弱いのは 3e-6、鳴っていないときは 1e-30 ほど */
const AUDIBLE_SHARE = 1e-7;
/**
 * n 倍音の、見込みの高さ（基音の n 倍）からのずれ（セント）と、減る速さ（1/s）。1 周期ずらした 2 つの窓を比べる。
 * 鳴っていない成分にも位相の値は出るので、どちらかの窓で鳴っていなければ、例外にする。
 */
export function measure(run: Run, harmonics: readonly number[], sources: readonly Source[] = sourcesOf(run)): { cents: number; rate: number }[] {
  const { fundamental } = run.bodies[0]!;
  const period = 1 / fundamental;
  const from = run.tapEnd * run.tickSeconds + tripSeconds(run);
  const hertz = harmonics.map((n) => n * fundamental);
  const [first, second] = [from, from + period].map((start) => listen(run, hertz, start, TRIPS * tripSeconds(run), sources)) as [Heard[], Heard[]];
  return harmonics.map((n, i) => {
    for (const { share } of [first[i]!, second[i]!]) if (!(share > AUDIBLE_SHARE)) throw new Error(`${n} 倍音が鳴っていないので、高さを測れません（音の強さの割合 ${share}）`);
    let extra = second[i]!.phase - first[i]!.phase; // n 周ちょうどからのずれ
    extra -= 2 * Math.PI * Math.round(extra / (2 * Math.PI));
    return { cents: 1200 * Math.log2(1 + extra / (2 * Math.PI * n)), rate: -Math.log(second[i]!.size / first[i]!.size) / period };
  });
}
/** 聴く音から測った基音（Hz）。`compile` の値は、どのあたりを探すかにだけ使う */
export const pitchOf = (run: Run): number => run.bodies[0]!.fundamental * 2 ** (measure(run, [1])[0]!.cents / 1200);

/** この倍率より小さい上下は、山や谷と数えない */
const CLEAR_RATIO = 1.5;
export interface Turn {
  readonly seconds: number;
  /** 20 ミリ秒ごとの音の大きさ（2 乗の平均の平方根） */
  readonly size: number;
}
/**
 * 時刻 0 からの音（48 kHz）の、静かになる所と、その間の大きくなる所の全部。どこで静かになるかの見込みは使わない。
 * 20 ミリ秒ごとの大きさを 10 ミリ秒おきに測り、1.5 倍以上の上下を、初めから順に数える。
 */
export function turnsOf(samples: Float64Array): { quiet: Turn[]; loud: Turn[] } {
  const [hop, width] = [SAMPLE_RATE / 100, SAMPLE_RATE / 50];
  const powers = range(0, Math.floor((samples.length - width) / hop) + 1).map((i) => samples.slice(i * hop, i * hop + width).reduce((sum, value) => sum + value ** 2, 0) / width);
  const quiet: Turn[] = [];
  const loud: Turn[] = [];
  let rising = false;
  let turn = 0; // いまの上りか下りの、いちばん端
  powers.forEach((power, i) => {
    if (rising ? power > powers[turn]! : power < powers[turn]!) turn = i;
    const [low, high] = rising ? [power, powers[turn]!] : [powers[turn]!, power];
    if (high <= low * CLEAR_RATIO ** 2) return;
    // 前後の 3 点を通る放物線の、頂点の時刻
    const [before, peak, after] = [powers[turn - 1] ?? powers[turn]!, powers[turn]!, powers[turn + 1]!];
    const seconds = (turn * hop + width / 2 + (hop * (before - after)) / (2 * (before - 2 * peak + after))) / SAMPLE_RATE;
    (rising ? loud : quiet).push({ seconds, size: Math.sqrt(peak) });
    rising = !rising;
    turn = i;
  });
  return { quiet, loud };
}
