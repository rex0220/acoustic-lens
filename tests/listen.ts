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
/** 後の窓の、見込みとの違い（大きさの比と、位相のラジアン）の上限。範囲の端の基音と、標準の弦と管の倍音では 4e-4 以下、近い 2 つの音を混ぜると 0.05 以上 */
const STEADY = 0.01;
/**
 * n 倍音の、見込みの高さ（基音の n 倍）からのずれ（セント）と、減る速さ（1/s）。1 周期ずらした 2 つの窓を比べる。
 * 鳴っていない成分にも位相の値は出るし、近くに 2 つの音があると、窓の幅のせいで、間に 1 つの音があるように見える。
 * そこで、どちらかの窓で鳴っていないときと、5 周期と 11 周期ずらした窓が、1 つの減る音の見込みと合わないときは、例外にする。
 */
export function measure(run: Run, harmonics: readonly number[], sources: readonly Source[] = sourcesOf(run)): { cents: number; rate: number }[] {
  const { fundamental } = run.bodies[0]!;
  const period = 1 / fundamental;
  const from = run.tapEnd * run.tickSeconds + tripSeconds(run);
  const hertz = harmonics.map((n) => n * fundamental);
  const LATER = [5, 11];
  const [first, second, ...later] = [0, 1, ...LATER].map((periods) => listen(run, hertz, from + periods * period, TRIPS * tripSeconds(run), sources)) as [Heard[], Heard[], ...Heard[][]];
  const wrapped = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
  return harmonics.map((n, i) => {
    const [start, next] = [first[i]!, second[i]!];
    for (const { share } of [start, next]) if (!(share > AUDIBLE_SHARE)) throw new Error(`${n} 倍音が鳴っていないので、高さを測れません（音の強さの割合 ${share}）`);
    const extra = wrapped(next.phase - start.phase); // n 周ちょうどからのずれ
    const drop = Math.log(next.size / start.size);
    later.forEach((heard, k) => {
      const { size, phase } = heard[i]!;
      const periods = LATER[k]!;
      const off = Math.max(Math.abs(size / start.size / Math.exp(drop * periods) - 1), Math.abs(wrapped(phase - start.phase - extra * periods)));
      if (!(off < STEADY)) throw new Error(`${n} 倍音のあたりの音は、1 つの減る音ではないので、高さを測れません（${periods} 周期後の違い ${off}）`);
    });
    return { cents: 1200 * Math.log2(1 + extra / (2 * Math.PI * n)), rate: -drop / period };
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
 * 20 ミリ秒ごとの大きさを 10 ミリ秒おきに測り、1.5 倍以上の上下を、初めから順に数える。静かに始まって大きくなる音では、初めも静かな所に数える。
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
    if (high === low || high < low * CLEAR_RATIO ** 2) return;
    const peak = powers[turn]!;
    let last = turn; // 同じ大きさが続くなら、その終わり
    while (powers[last + 1] === peak) last++;
    const [before, after] = [powers[turn - 1], powers[last + 1]!];
    // 端が 1 か所なら、前後の 3 点を通る放物線の頂点。同じ大きさが続くか、音の初めなら、その真ん中
    const shift = last > turn || before === undefined ? (last - turn) / 2 : (before - after) / (2 * (before - 2 * peak + after));
    (rising ? loud : quiet).push({ seconds: ((turn + shift) * hop + width / 2) / SAMPLE_RATE, size: Math.sqrt(peak) });
    rising = !rising;
    turn = i;
  });
  return { quiet, loud };
}
