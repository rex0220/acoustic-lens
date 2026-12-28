// いま聴こえている時刻（AUD-05、AD-19、設計書 5.4「時計と、止めた時刻」）。ブラウザーの API は使わない。
import { type Run, SAMPLE_RATE } from '../engine';

/** 時刻を、いちばん近い標本の番号にする */
export const sampleOf = (run: Run, tick: number): number => Math.round(tick * run.tickSeconds * SAMPLE_RATE);
/** 鳴り終わりの標本（出さない初めの番号）。`renderSound` が 0 にする、初めの標本と同じ */
export function endSampleOf(run: Run): number {
  const seconds = run.end * run.tickSeconds;
  let sample = Math.floor(seconds * SAMPLE_RATE) + 1;
  while ((sample - 1) / SAMPLE_RATE > seconds) sample--; // 掛け算の丸めで、1 つずれることがある
  while (sample / SAMPLE_RATE <= seconds) sample++;
  return sample;
}

/** 音の出口（AudioContext）から読んだ値。どれも秒。`performanceTime` と `now` だけ、ミリ秒 */
export interface ContextTimes {
  readonly currentTime: number;
  readonly baseLatency?: number | undefined;
  readonly outputLatency?: number | undefined;
  /** `getOutputTimestamp()` の値。無いブラウザーでは `undefined` */
  readonly stamp?: { readonly contextTime?: number | undefined; readonly performanceTime?: number | undefined } | undefined;
  /** いまの `performance.now()` */
  readonly now: number;
}
/** `output` は、ブラウザーが知らせる、出口の時計。`estimate` は、知らされた遅れからの見積もりで、ずれの上限を約束しない */
export type ClockSource = 'output' | 'estimate';
export interface Heard {
  /** いま聴こえている所。AudioContext の時計で数えた秒 */
  readonly seconds: number;
  readonly source: ClockSource;
}

/** 出口の時計が使えるなら、その値。0 のまま、先を指している、1 秒より古い、のどれかなら、見積もる */
export function heardNow({ currentTime, baseLatency = 0, outputLatency = 0, stamp, now }: ContextTimes): Heard {
  const { contextTime = 0, performanceTime = 0 } = stamp ?? {};
  if (contextTime > 0 && performanceTime > 0) {
    const seconds = contextTime + (now - performanceTime) / 1000;
    if (seconds <= currentTime && seconds >= currentTime - 1) return { seconds, source: 'output' };
  }
  return { seconds: currentTime - baseLatency - outputLatency, source: 'estimate' };
}

/** 前に読んだ値。`now` は、そのときの `performance.now()` */
export interface Reading {
  readonly heard: Heard;
  readonly now: number;
}
/**
 * 止めた時刻を求めるときに使う。前に読んだ値から、ふつうの時計で進めた所より遅れていたら、そちらにする。
 * Firefox では、画面の処理が長く続く間、出口の時計が進まず、その分だけ遅れた値になる（付録 C.7）。前の値が 1 秒より古ければ、使わない。
 */
export function catchUp(current: Reading, last: Reading | null): Heard {
  const elapsed = last ? (current.now - last.now) / 1000 : Infinity;
  if (!last || elapsed > 1 || last.heard.source !== current.heard.source) return current.heard;
  return { ...current.heard, seconds: Math.max(current.heard.seconds, last.heard.seconds + elapsed) };
}

/** 再生 1 回ぶんの時計。値は、音の時刻（鳴り始めからの秒） */
export interface PlayClock {
  /** 鳴り始めた。seconds は、AudioContext の時計 */
  begin(seconds: number): void;
  /** 動いている間に見せる時刻。時計が替わっても、前に見せた時刻より前には戻さない */
  show(heard: number): number;
  /** いま聴こえている時刻。止めたときに使う。待たせた値でなく、時計の値 */
  read(heard: number): number;
}

/**
 * 始めの時刻から、鳴り終わりまで。鳴り始めの知らせが届くまでは、始めの時刻のまま。
 * from は、初めに出す標本の時刻、asked は、頼んだ時刻。標本に丸めた時刻から刻みを求めると、1 つ前になることがあるので、分けて持つ（1C-02）
 */
export function createPlayClock(from: number, end: number, asked: number): PlayClock {
  let began: number | null = null;
  let shown = asked;
  const read = (heard: number): number => (began === null ? asked : Math.min(Math.max(from + heard - began, asked), end));
  return {
    begin(seconds) {
      began = seconds;
    },
    show: (heard) => (shown = Math.max(shown, read(heard))),
    read,
  };
}
