// 波形（UI-07、docs/architecture.md 5.8・7.8・8.6・8.7）。描く値は、どれも `renderSound` のもの。
import { ceilingOf, isStiff, peakOf, renderSound, type Run, SAMPLE_RATE, steadyOf } from '../../engine';
import { type Source, sourceOf } from './source';
import { reachOf, type Scale } from './plot';
import { cycleAt } from './slow';

/** 描く区間（鳴り始めからの秒） */
export interface Stretch {
  readonly from: number;
  readonly to: number;
}

/** 一度に描く周期の数 */
const PERIODS = 3;
/** 割り算の丸めで、周期や区切りの境目を外さないための余裕 */
const SLACK = 1e-9;
const endOf = ({ end, tickSeconds }: Run): number => end * tickSeconds;

/** その時刻を含む周期の番号。鳴り終わりの近くでは、3 周期が鳴り終わりを含むところまでに抑える（1R-03）。吹いている間は、鳴っている高さで数える。管の基音で数えると、描き始めの所が、周期ごとに少しずつずれる（7.8） */
export function periodAt(run: Run, seconds: number): number {
  const { from, hertz } = cycleAt(run, seconds, 0);
  const last = Math.ceil((endOf(run) - from) * hertz - SLACK) - PERIODS;
  return Math.max(0, Math.min(Math.floor((seconds - from) * hertz + SLACK), last));
}

export interface Periods extends Stretch {
  /** 初めの標本の番号 */
  readonly first: number;
  readonly values: Float64Array;
}
/** その時刻を含む周期の初めから、3 周期ぶん。長さは、いつも管の基音の 3 周期（2B-05） */
function stretchAt(run: Run, seconds: number): Stretch {
  const { from, hertz } = cycleAt(run, seconds, 0);
  const start = from + periodAt(run, seconds) / hertz;
  return { from: start, to: start + PERIODS / run.bodies[0]!.fundamental };
}
function render(run: Run, { from, to }: Stretch): Periods {
  const [first, last] = [from, to].map((seconds) => Math.round(seconds * SAMPLE_RATE)) as [number, number];
  return { from, to, first, values: renderSound(run, first, last - first + 1) };
}
/** 直前に作った 3 周期。同じ周期の中では、作り直さない */
const periods = new WeakMap<Run, Periods>();
/** その時刻を含む周期の初めから、3 周期ぶんの音。両方の端の標本を含む */
export function periodsAt(run: Run, seconds: number): Periods {
  const stretch = stretchAt(run, seconds);
  const kept = periods.get(run);
  if (kept?.from === stretch.from) return kept;
  const made = render(run, stretch);
  periods.set(run, made);
  return made;
}

/** 頭に足す余裕。標本の取り方で、後の周期の頭が高く出ることがある（付録 D.1） */
const MARGIN = 1.06;
/** 頭が入る、いちばん小さい 1・2・5 × 10ⁿ */
export function widthFor(head: number): number {
  const wanted = head * MARGIN;
  if (!(wanted > 0)) return 1;
  const digit = 10 ** Math.floor(Math.log10(wanted));
  return (([1, 2, 5] as const).find((each) => each * digit >= wanted) ?? 10) * digit;
}

/** 求めるのに数ミリ秒かかるので、1 回だけ求める */
function once(measure: (run: Run) => number): (run: Run) => number {
  const kept = new WeakMap<Run, number>();
  return (run) => {
    const value = kept.get(run) ?? measure(run);
    kept.set(run, value);
    return value;
  };
}
/** 音の頭 */
export const peakFor = once(peakOf);
/** 音の倍率を決める、基準の大きさ。「減らない」硬い弦のほかは、頭と同じ（8.6） */
export const ceilingFor = once(ceilingOf);
/** 音の頭の、`before` から `after` への差（dB） */
export const louderIn = (before: Run, after: Run): number => 20 * Math.log10(peakFor(after) / peakFor(before));
/** 吹く管の幅は、頭がこれより小さくても、この大きさで決める（Pa、P53）。鳴らない管のかすかな音を、幅いっぱいに描かないため */
const FAINTEST = 0.01;
/** 1 秒ぶんの縦の幅。鳴り始めから変えない。「減らない」硬い弦では、どの時刻でも越えない上限から */
export const longWidth = (run: Run): number => widthFor(run.blowEnd === null ? ceilingFor(run) : Math.max(peakFor(run), FAINTEST));

/** 減り方の秒数を、いくつに分けて頭を求め直すか。1 つの間に、基音は約 1 dB 減る */
const STAGES = 64;
/** 弦 1 本ずつの音。うなりで変わらない頭を求めるために使う。1 本だけなら、そのもの */
const singles = new WeakMap<Run, readonly Run[]>();
function singlesOf({ definition, run }: Source): readonly Run[] {
  const kept = singles.get(run);
  if (kept) return kept;
  const made = run.bodies.length === 1 ? [run] : definition.bodies.map((body) => sourceOf({ ...definition, bodies: [body] }).run);
  singles.set(run, made);
  return made;
}
/** 硬い弦の、その間に見える 3 周期の全部の頭。形が周期ごとに変わるので、初めの 3 周期だけでは、後の山が入らないことがある（8.7） */
const reachWithin = (run: Run, start: number, end: number): number => reachOf(render(run, { from: stretchAt(run, start).from, to: stretchAt(run, end).to }).values);
const widths = new WeakMap<Run, { readonly stage: number; readonly width: number }>();
/** 3 周期の縦の幅。吹いている間は、音の頭で決めて動かさない。初めは平らで、だんだん大きくなるのが見える。鳴らない管も動かさない。ほかは、減り方に合わせて替える（吹く管では、吹き終わりから数える）。境目の近くで行ったり来たりしないように、決まった時刻の頭で決める。弦が 2 本なら、1 本ずつの頭を足す（山が重なったときの大きさ）。「減らない」硬い弦は、1 秒ぶんと同じ幅で動かさない */
export function shortWidth(source: Source, seconds: number): number {
  const { definition, run } = source;
  const blown = (run.blowEnd ?? 0) * run.tickSeconds;
  const decay = Math.min(...definition.bodies.map((body) => body.decay ?? Infinity));
  const isChanging = isStiff(definition);
  if (seconds < blown || steadyOf(run)?.sound === null || (isChanging && decay === Infinity)) return longWidth(run);
  const stage = Number.isFinite(decay) ? Math.floor(((seconds - blown) / decay) * STAGES + SLACK) : 0;
  const kept = widths.get(run);
  if (kept?.stage === stage) return kept.width;
  const start = blown + (stage === 0 ? 0 : (stage * decay) / STAGES);
  const width = widthFor(isChanging ? reachWithin(run, start, start + decay / STAGES) : singlesOf(source).reduce((sum, single) => sum + reachOf(render(single, stretchAt(single, start)).values), 0));
  widths.set(run, { stage, width });
  return width;
}

/** 折れ線を、いまの時刻で 2 つに分ける。境目の点は、両方に入れる */
export function splitPath({ first, values }: Periods, now: number, x: Scale, y: Scale): { readonly past: string; readonly future: string } {
  let [past, future] = ['', ''];
  const add = (path: string, seconds: number, value: number): string => `${path}${path === '' ? 'M' : 'L'}${x(seconds).toFixed(1)} ${y(value).toFixed(1)}`;
  values.forEach((value, i) => {
    const seconds = (first + i) / SAMPLE_RATE;
    if (seconds <= now) {
      past = add(past, seconds, value);
      return;
    }
    if (future === '' && i > 0) {
      const share = (now - (first + i - 1) / SAMPLE_RATE) * SAMPLE_RATE;
      const border = values[i - 1]! + share * (value - values[i - 1]!);
      past = add(past, now, border);
      future = add(future, now, border);
    }
    future = add(future, seconds, value);
  });
  return { past, future };
}

/** 1 秒ぶんで描く区間。1 秒を過ぎたら、いまを右の端にする */
export const secondAt = (seconds: number): Stretch => (seconds <= 1 ? { from: 0, to: 1 } : { from: seconds - 1, to: seconds });

/** 最小と最大を控える細かさ（標本の数。1 ミリ秒） */
export const BIN = 48;
/** 一度に作る量（控えの数。0.1 秒） */
export const CHUNK = 100;
/** 0.1 秒ぶんの、1 ミリ秒ごとの最小と最大 */
export interface Envelope {
  readonly low: Float64Array;
  readonly high: Float64Array;
}
/** 1 ミリ秒ごとの最小と最大。次の 1 ミリ秒の初めの標本も入れ、となりとの間を空けない */
function makeEnvelope(run: Run, chunk: number): Envelope {
  const values = renderSound(run, chunk * CHUNK * BIN, CHUNK * BIN + 1);
  const [low, high] = [new Float64Array(CHUNK).fill(Infinity), new Float64Array(CHUNK).fill(-Infinity)];
  for (let bin = 0; bin < CHUNK; bin++) for (let i = bin * BIN; i <= (bin + 1) * BIN; i++) {
    low[bin] = Math.min(low[bin]!, values[i]!);
    high[bin] = Math.max(high[bin]!, values[i]!);
  }
  return { low, high };
}

export interface Second {
  /** 0.1 秒の番号から引く。まだ作っていなければ無い */
  readonly envelopes: ReadonlyMap<number, Envelope>;
  /** 区間の全部を作ってあるか */
  readonly isWhole: boolean;
}
const envelopes = new WeakMap<Run, Map<number, Envelope>>();
const longestPeriodOf = ({ bodies }: Run): number => 1 / Math.min(...bodies.map(({ fundamental }) => fundamental));
/** 区間と、その外で見る分（`secondPath` の `spread`）の、作ってある分。足りなければ、1 つだけ作り足す。いまの時刻を含む所が先 */
export function fillSecond(run: Run, { from, to }: Stretch, now: number): Second {
  const made = envelopes.get(run) ?? new Map<number, Envelope>();
  envelopes.set(run, made);
  const chunkOf = (seconds: number): number => Math.floor((seconds * SAMPLE_RATE) / BIN / CHUNK + SLACK);
  // 外で見る分が、まだ作っていないかどうかで、端の線が変わらないように、先に作る（1D-04）。広がりは、半周期と 1 ミリ秒より狭い
  const margin = longestPeriodOf(run) / 2 + BIN / SAMPLE_RATE;
  const [start, end] = [Math.max(from - margin, 0), Math.min(to + margin, endOf(run))];
  const missing: number[] = [];
  for (let chunk = chunkOf(start); chunk <= chunkOf(end); chunk++) if (!made.has(chunk)) missing.push(chunk);
  if (missing.length > 0) {
    const next = missing.includes(chunkOf(now)) ? chunkOf(now) : missing[0]!;
    made.set(next, makeEnvelope(run, next));
  }
  return { envelopes: made, isWhole: missing.length <= 1 };
}

/** 1 周期がこれより狭ければ（ピクセル）、揺れを 1 つずつは見分けられない */
const NARROW = 6;
const THIN = 0.6;
/**
 * 縦の線を並べた `d`。いまより後の分を、別にする。`across` は、1 秒の横のピクセル。
 * 1 周期が狭いときは、線 1 本に、前後 1 周期ぶんの最小と最大を描く。線が 1 周期より短いと、山を拾えない線が、細い切れ込みに見えるため
 */
export function secondPath(run: Run, { envelopes: made }: Second, { from, to }: Stretch, now: number, across: number, y: Scale): { readonly past: string; readonly future: string; readonly step: number } {
  // 線 1 本は、1 ピクセルより狭くしない。区切りは、時刻 0 から数える
  const bins = Math.max(1, Math.ceil(SAMPLE_RATE / BIN / across));
  const seconds = (bins * BIN) / SAMPLE_RATE;
  const period = longestPeriodOf(run);
  /** 線の左右に、同じだけ広げて見る量 */
  const spread = period * across < NARROW ? Math.max(0, Math.ceil(((period * SAMPLE_RATE) / BIN - bins) / 2)) : 0;
  let [past, future] = ['', ''];
  for (let line = Math.ceil(from / seconds - SLACK); (line + 1) * seconds <= to + SLACK; line++) {
    let [low, high] = [Infinity, -Infinity];
    for (let bin = Math.max(0, line * bins - spread); bin < (line + 1) * bins + spread; bin++) {
      const envelope = made.get(Math.floor(bin / CHUNK));
      if (!envelope) continue;
      low = Math.min(low, envelope.low[bin % CHUNK]!);
      high = Math.max(high, envelope.high[bin % CHUNK]!);
    }
    if (low > high) continue;
    const middle = (line + 0.5) * seconds;
    // 音が無い所も、細い線として見えるように、上下に少し足す
    const mark = `M${((middle - from) * across).toFixed(1)} ${(y(high) - THIN).toFixed(1)}V${(y(low) + THIN).toFixed(1)}`;
    if (middle <= now) past += mark;
    else future += mark;
  }
  return { past, future, step: seconds * across };
}
