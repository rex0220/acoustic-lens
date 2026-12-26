// 聴く音そのもの（刻みごとの値）から、大きさ・高さ・減り方を測る。`harmonicsOf` や、compile の基音の値の正しさを、当てにしない。
import type { Run } from '../src/engine';
import { voicesIn } from '../src/engine/run';
import { heardAt, heardOffset } from '../src/engine/sound';
import { range } from './helpers';

export interface Heard {
  /** 大きさ。弦では N、管では Pa */
  readonly size: number;
  readonly phase: number;
}
/** 時刻 from から seconds 秒の聴く音の、周波数ごとの成分。前後をなめらかに 0 にする窓（ハン窓）を掛けて測る */
export function listen(run: Run, frequencies: readonly number[], from: number, seconds: number): Heard[] {
  const parts = frequencies.map((hertz) => ({ hertz, re: 0, im: 0 }));
  for (const voice of voicesIn(run)) {
    const { tickSeconds } = voice.body;
    const offset = heardOffset(voice.body);
    for (let tick = Math.ceil(from / tickSeconds - offset); tick <= (from + seconds) / tickSeconds - offset; tick++) {
      const time = (tick + offset) * tickSeconds;
      const value = heardAt(voice, tick) * tickSeconds * (1 - Math.cos((2 * Math.PI * (time - from)) / seconds));
      for (const part of parts) {
        const angle = 2 * Math.PI * part.hertz * time;
        part.re += value * Math.cos(angle);
        part.im -= value * Math.sin(angle);
      }
    }
  }
  return parts.map(({ re, im }) => ({ size: (2 / seconds) * Math.hypot(re, im), phase: Math.atan2(im, re) }));
}

const TRIPS = 16;
const tripSeconds = (run: Run): number => run.roundTrip * run.tickSeconds;
/** 時刻 from から 16 往復の聴く音の、1〜12 倍音の大きさ */
export const heardSizes = (run: Run, from = 0): number[] =>
  listen(run, range(1, 12).map((n) => n * run.bodies[0]!.fundamental), from, TRIPS * tripSeconds(run)).map(({ size }) => size);
/** いちばん大きいものを 0 とした dB */
export const levelsOf = (sizes: readonly number[]): number[] => sizes.map((size) => 20 * Math.log10(Math.max(size / Math.max(...sizes), 1e-12)));

/** n 倍音の、見込みの高さ（基音の n 倍）からのずれ（セント）と、減る速さ（1/s）。1 周期ずらした 2 つの窓を比べる */
export function measure(run: Run, harmonics: readonly number[]): { cents: number; rate: number }[] {
  const { fundamental } = run.bodies[0]!;
  const period = 1 / fundamental;
  const from = run.tapEnd * run.tickSeconds + tripSeconds(run);
  const hertz = harmonics.map((n) => n * fundamental);
  const [first, second] = [from, from + period].map((start) => listen(run, hertz, start, TRIPS * tripSeconds(run))) as [Heard[], Heard[]];
  return harmonics.map((n, i) => {
    let extra = second[i]!.phase - first[i]!.phase; // n 周ちょうどからのずれ
    extra -= 2 * Math.PI * Math.round(extra / (2 * Math.PI));
    return { cents: 1200 * Math.log2(1 + extra / (2 * Math.PI * n)), rate: -Math.log(second[i]!.size / first[i]!.size) / period };
  });
}
