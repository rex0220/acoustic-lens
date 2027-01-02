// 太さを書いた弦の計算: 倍音ごとの値、輪、聴く音、音の頭（PHY-17・18、設計書 8.3・8.6、AD-31・32）。
// 曲げにくい弦では、細かい波ほど速く進む。輪を波長ごとに分けて、それぞれの速さで回す。曲げにくさが 0 なら、太いだけの弦になる（P77）。
import { HEARD_LIMIT, SAMPLE_RATE } from './constants';
import type { Body, Wire } from './definition/compile';
import type { Ring } from './ring';

/** n 倍音の高さが、曲げにくさの無いときの何倍か、の 2 乗。端にかかる力と、エネルギーも、この倍になる */
export const bentBy = ({ bend }: Wire, n: number): number => 1 + bend * n * n;
/** n 倍音の高さ（Hz） */
export const pitchOf = (wire: Wire, n: number): number => n * wire.ideal * Math.sqrt(bentBy(wire, n));
/** n 倍音の、離す前の変位の大きさ（m）。1 点を引っぱって、つり合った形（P65） */
export const sizeOf = (wire: Wire, n: number): number => ((2 * wire.height) / (Math.PI ** 2 * wire.give)) * (Math.sin(n * Math.PI * wire.at) / (n * n * bentBy(wire, n)));
/** n 倍音が、1 秒に減る割合の対数。いままでの弦と、同じ式と同じ係数。N から上の番号では、N のもの。式のままだと、減り方が、また遅くなる */
export function lossOf({ cells, tickSeconds, smoothing, logGain }: Body, n: number): number {
  return (smoothing * (1 - Math.cos((Math.PI * Math.min(n, cells)) / cells)) - logGain) / (2 * cells * tickSeconds);
}
/** つり合いの形の式の g。引いた所の高さ × 張力 ÷（引く力 × 長さ）で、曲げにくさが 0 なら、三角の形の β(1−β) */
export function giveOf(bend: number, at: number): number {
  const sharp = at * (1 - at);
  if (bend === 0) return sharp;
  const reach = Math.PI / Math.sqrt(bend);
  const risen = (share: number): number => -Math.expm1(-2 * reach * share);
  return sharp - (risen(at) * risen(1 - at)) / (2 * risen(1)) / reach;
}

/** いちばん大きい項の、この割合より小さい項は、輪に足さない */
const FAINT = 1e-15;
/** 時刻から直に求める輪。値の意味は、いままでの輪（ring.ts）と同じで、マスごとの傾きの平均。前の時刻の値も、控えも使わない */
export function createWireRing(body: Body, wire: Wire): Ring {
  const { cells, length, tickSeconds } = body;
  const half = cells / 2;
  const whole = 4 * cells;
  /** cos(πj/2N)。1 周は 4N 個 */
  const cosines = Float64Array.from({ length: whole }, (_, j) => Math.cos((Math.PI * j) / (2 * cells)));
  /** 番号から、倍音の傾きの大きさ、1 刻みに回る角度、1 刻みの減り方。0 番は使わない */
  const perNumber = (read: (n: number) => number): Float64Array => Float64Array.from({ length: cells }, (_, n) => (n === 0 ? 0 : read(n)));
  const slopes = perNumber((n) => (sizeOf(wire, n) * Math.sin((Math.PI * n) / (2 * cells)) * cells) / length);
  const turns = perNumber((n) => 2 * Math.PI * pitchOf(wire, n) * tickSeconds);
  const losses = perNumber((n) => lossOf(body, n) * tickSeconds);
  const faintest = FAINT * slopes.reduce((top, slope) => Math.max(top, Math.abs(slope)), 0);

  /** s 番目の値は Σ 傾き × cos(πn(s + ½)/N − 回った角度)。s を、輪の両端と真ん中で折り返すと、cos と sin の正負だけが変わるので、4 か所をまとめて求める */
  function valuesAt(tick: number): Float64Array {
    // 番号が偶数のものと奇数のものの、cos の和と sin の和
    const sums = [0, 1].map(() => ({ cosine: new Float64Array(half), sine: new Float64Array(half) }));
    for (let n = cells - 1; n > 0; n--) {
      const size = slopes[n]! * Math.exp(-losses[n]! * tick);
      if (Math.abs(size) < faintest) continue;
      const [along, across] = [size * Math.cos(turns[n]! * tick), size * Math.sin(turns[n]! * tick)];
      const { cosine, sine } = sums[n % 2]!;
      for (let s = 0, j = n; s < half; s++) {
        cosine[s]! += along * cosines[j]!;
        sine[s]! += across * cosines[j >= cells ? j - cells : j + 3 * cells]!; // sin は、4 分の 1 周ずらした cos
        j += 2 * n;
        if (j >= whole) j -= whole;
      }
    }
    const [even, odd] = sums as [(typeof sums)[0], (typeof sums)[0]];
    const ring = new Float64Array(2 * cells);
    for (let s = 0; s < half; s++) {
      const [cosine, sine] = [even.cosine[s]! + odd.cosine[s]!, even.sine[s]! + odd.sine[s]!];
      const [mirroredCosine, mirroredSine] = [even.cosine[s]! - odd.cosine[s]!, even.sine[s]! - odd.sine[s]!];
      ring[s] = cosine + sine;
      ring[cells - 1 - s] = mirroredCosine - mirroredSine;
      ring[cells + s] = mirroredCosine + mirroredSine;
      ring[2 * cells - 1 - s] = cosine - sine;
    }
    return ring;
  }
  return { valuesAt, valueAt: (tick, place) => valuesAt(tick)[place]! };
}

/** 聴く音。左の端にかかる力（N）を、倍音から、48 kHz の標本として直に作る */
export interface Tones {
  /** firstSample 番目から count 個を、samples の初めから足す */
  addTo(samples: Float64Array, firstSample: number, count: number): void;
  /** 標本の頭 */
  peak(): number;
  /** どの時刻でも越えない上限。倍音の山が、全部重なったときの大きさ */
  readonly bound: number;
}
/** 標本の区切りの長さ。区切りの初めは、標本の番号だけから求めるので、何個ずつ作っても、ビットまで同じになる（TST-05） */
const BLOCK = 256;
/** いちばん大きい倍音の、この割合より小さくなった倍音は、足さない */
const INAUDIBLE = 1e-12;
/** 倍音の大きさの合計を、上限にするときの余裕。標本とは足す順が違うので、丸めの分だけ、合計のほうが小さくなることがある */
const ROUNDING = 1e-12;
/** 「減らない」弦の頭を探す長さ（標本の数）。1 秒 */
const SEARCHED = SAMPLE_RATE;

export function createTones(body: Body, wire: Wire): Tones {
  let count = 0;
  while (pitchOf(wire, count + 1) < HEARD_LIMIT) count++;
  const perTone = (read: (n: number) => number): Float64Array => Float64Array.from({ length: count }, (_, i) => read(i + 1));
  /** 張力の分に、曲げの分を足した力（PHY-08） */
  const forces = perTone((n) => sizeOf(wire, n) * ((n * Math.PI) / body.length) * body.stiffness * bentBy(wire, n));
  const turns = perTone((n) => (2 * Math.PI * pitchOf(wire, n)) / SAMPLE_RATE);
  const losses = perTone((n) => lossOf(body, n) / SAMPLE_RATE);
  const faintest = INAUDIBLE * forces.reduce((top, force) => Math.max(top, Math.abs(force)), 0);
  /** その標本から先の、倍音の大きさの合計。この先の音は、これを越えない */
  const leftAt = (sample: number): number => forces.reduce((sum, force, i) => sum + Math.abs(force) * Math.exp(-losses[i]! * sample), 0);

  function blockAt(index: number): Float64Array {
    const block = new Float64Array(BLOCK);
    const first = index * BLOCK;
    for (let i = count - 1; i >= 0; i--) {
      const size = forces[i]! * Math.exp(-losses[i]! * first);
      if (Math.abs(size) < faintest) continue;
      let real = size * Math.cos(turns[i]! * first);
      let imaginary = size * Math.sin(turns[i]! * first);
      // 1 標本ぶんの、回転と減り
      const shrink = Math.exp(-losses[i]!);
      const [cosine, sine] = [shrink * Math.cos(turns[i]!), shrink * Math.sin(turns[i]!)];
      for (let k = 0; k < BLOCK; k++) {
        block[k]! += real;
        const next = real * cosine - imaginary * sine;
        imaginary = real * sine + imaginary * cosine;
        real = next;
      }
    }
    return block;
  }
  function addTo(samples: Float64Array, firstSample: number, wanted: number): void {
    const end = firstSample + wanted;
    for (let index = Math.floor(firstSample / BLOCK); index * BLOCK < end; index++) {
      const block = blockAt(index);
      const start = index * BLOCK;
      for (let sample = Math.max(firstSample, start); sample < Math.min(end, start + BLOCK); sample++) samples[sample - firstSample]! += block[sample - start]!;
    }
  }

  /** 太いだけの弦は、同じ形をくり返すので、初めの 2 周期。硬い弦は、後で山が重なることがあるので、残りの倍音の合計が、それまでの頭を越えなくなるまで探す（8.6） */
  function peak(): number {
    const isRepeating = wire.bend === 0;
    const isEndless = lossOf(body, 1) === 0;
    const last = Math.ceil(isRepeating ? (2 / body.fundamental) * SAMPLE_RATE : isEndless ? SEARCHED : body.duration * SAMPLE_RATE);
    let top = 0;
    for (let first = 0; first < last && (isRepeating || isEndless || leftAt(first) > top); first += BLOCK) top = blockAt(first / BLOCK).subarray(0, last - first).reduce((most, value) => Math.max(most, Math.abs(value)), top);
    return top;
  }
  return { addTo, peak, bound: leftAt(0) * (1 + ROUNDING) };
}

/** 弦の変位が、どの時刻でも越えない大きさ（m）。場所ごとに、倍音の変位の大きさを全部足したものの、いちばん大きい値 */
export function swingBound({ cells }: Body, wire: Wire): number {
  const sizes = Float64Array.from({ length: cells }, (_, n) => (n === 0 ? 0 : Math.abs(sizeOf(wire, n))));
  /** |sin(πj/N)|。N 個で元に戻る */
  const sines = Float64Array.from({ length: cells }, (_, j) => Math.sin((Math.PI * j) / cells));
  let top = 0;
  for (let place = 1; place < cells; place++) {
    let sum = 0;
    for (let n = cells - 1, j = (place * (cells - 1)) % cells; n > 0; n--, j = j >= place ? j - place : j - place + cells) sum += sizes[n]! * sines[j]!;
    top = Math.max(top, sum);
  }
  return top;
}
