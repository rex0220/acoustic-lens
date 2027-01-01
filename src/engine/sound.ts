// 聴く音: 刻みごとの値と、48 kHz の音への変換（PHY-08、設計書 3.4「聴く音」、AD-10・AD-13）。
import type { Blown } from './blow';
import { SAMPLE_RATE } from './constants';
import type { Body } from './definition/compile';
import { type Run, type Voice, voicesIn } from './run';

/** 1 刻みの間の、管の端の値の変わり方を、音圧（Pa）にする係数。流れの速さは `2c × 値`、音圧は `断面積 × ρ × 流れの変化 ÷ (4π·dt)` で、1 m 離れた所の値 */
export const pipeGain = ({ stiffness, waveSpeed, tickSeconds }: Body): number => stiffness / (2 * Math.PI * waveSpeed * tickSeconds);

/** 刻みごとの聴く音。弦は、左の端にかかる力（N）で、時刻は `tick + ½` 刻み。管は、右の開いた端から出る音（Pa）で、時刻は `tick` 刻み */
export function heardAt(voice: Voice, tick: number): number {
  const { body, ring } = voice;
  if (tick < 0) return 0;
  if (body.type === 'string') return 2 * body.stiffness * ring.valueAt(tick, 2 * body.cells - 1);
  if (voice.blown) return pipeGain(body) * (blownOutflow(voice, voice.blown, tick) - (tick === 0 ? 0 : blownOutflow(voice, voice.blown, tick - 1)));
  const end = body.cells - 1;
  return pipeGain(body) * (ring.valueAt(tick, end) - (tick === 0 ? 0 : ring.valueAt(tick - 1, end)));
}
/**
 * 吹く管の、右の端から外へ出る流れ（÷ 2c）。たたく管の「輪の N−1 番」に当たる、`A − q/2`（設計書 7.3）。
 * 吹き終わりの後も同じ式で、q を 0 とする。1 刻み後の輪の N 番になる。たたく管の式に替えると、1 刻みぶんの減りの段ができる。
 */
const blownOutflow = ({ body, ring }: Voice, { blow, breathing }: Blown, tick: number): number =>
  tick < blow.ticks ? -breathing().flow[tick]! / (2 * body.waveSpeed) : ring.valueAt(tick + 1, body.cells);
export const heardOffset = ({ type }: Body): number => (type === 'string' ? 0.5 : 0);

/** カイザー窓を掛けた sinc。20 kHz まで通し、28 kHz より上を落とす */
const CUTOFF = 24_000;
const HALF_WIDTH = 0.32e-3; // 片側の幅（秒）
const BETA = 7.86;
/** 1 刻みを何等分した表にするか。間は直線で補う */
const STEPS = 512;

/** 変換の係数の表。刻みの長さだけで決まる */
const tables = new WeakMap<Body, Float64Array>();
function tableOf(body: Body): Float64Array {
  const kept = tables.get(body);
  if (kept) return kept;
  const reach = HALF_WIDTH / body.tickSeconds;
  const ratio = 2 * CUTOFF * body.tickSeconds;
  const scale = ratio / bessel0(BETA);
  const table = Float64Array.from({ length: Math.ceil(reach * STEPS) + 2 }, (_, i) => {
    const distance = i / STEPS;
    if (distance >= reach) return 0;
    const angle = Math.PI * ratio * distance;
    return scale * (i === 0 ? 1 : Math.sin(angle) / angle) * bessel0(BETA * Math.sqrt(1 - (distance / reach) ** 2));
  });
  tables.set(body, table);
  return table;
}
/** 変形ベッセル関数 I₀ の級数 */
function bessel0(x: number): number {
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 40; k++) {
    term *= (x / 2 / k) ** 2;
    sum += term;
  }
  return sum;
}

/**
 * 48 kHz の聴く音を、firstSample 番目（0 以上）から count 個。単位は、弦では N、管では Pa。弦が 2 本なら足し合わせる。
 * 標本の値は、番号だけで決まる。何個ずつ作っても、ビットまで同じになる（ENG-03・ENG-04）。鳴り終わりを過ぎた標本は 0。
 */
export function renderSound(run: Run, firstSample: number, count: number): Float64Array {
  if (!Number.isInteger(firstSample) || firstSample < 0 || !Number.isInteger(count) || count < 0) throw new RangeError(`標本の番号と数は 0 以上の整数にしてください: ${firstSample}, ${count}`);
  const samples = new Float64Array(count);
  const stop = run.end * run.tickSeconds;
  let audible = count;
  while (audible > 0 && (firstSample + audible - 1) / SAMPLE_RATE > stop) audible--;
  if (audible === 0) return samples;

  for (const voice of voicesIn(run)) addSound(samples, voice, firstSample, audible);
  return samples;
}

/** 共鳴体 1 つの音を、samples の初めから count 個に足す */
function addSound(samples: Float64Array, voice: Voice, firstSample: number, count: number): void {
  const { body } = voice;
  if (voice.tones) return voice.tones.addTo(samples, firstSample, count);
  const table = tableOf(body);
  const reach = HALF_WIDTH / body.tickSeconds;
  /** 標本の時刻を、刻みごとの値の番号で数えたもの */
  const centerOf = (sample: number): number => sample / SAMPLE_RATE / body.tickSeconds - heardOffset(body);
  const first = Math.ceil(centerOf(firstSample) - reach);
  const last = Math.floor(centerOf(firstSample + count - 1) + reach);
  const values = Float64Array.from({ length: last - first + 1 }, (_, i) => heardAt(voice, first + i));
  for (let i = 0; i < count; i++) {
    const center = centerOf(firstSample + i);
    let sum = 0;
    for (let tick = Math.ceil(center - reach); tick <= center + reach; tick++) {
      const place = Math.abs(tick - center) * STEPS;
      const index = Math.floor(place);
      sum += values[tick - first]! * (table[index]! + (place - index) * (table[index + 1]! - table[index]!));
    }
    samples[i]! += sum;
  }
}

/**
 * 聴く音の頭（弦では N、管では Pa）。音の倍率を決めるために使う（AUD-03、設計書 5.3）。
 * 共鳴体ごとの、初めの 2 周期の標本の頭を足す。音は減るだけなので、頭は初めにある。標本の取り方で、後の周期が最大 6% 高く出ることはある（付録 D.1）。
 * 吹く管では、鳴り始めから吹き終わりまでの、刻みごとの値の頭。後は小さくなるだけ。硬い弦では、後の周期のほうが高いことがあるので、探し方を替える（設計書 8.6）。
 */
export function peakOf(run: Run): number {
  return voicesIn(run).reduce((sum, voice) => {
    if (voice.tones) return sum + voice.tones.peak();
    if (voice.blown) return sum + blownPeak(voice, voice.blown.blow.ticks);
    const samples = new Float64Array(Math.ceil((2 / voice.body.fundamental) * SAMPLE_RATE));
    addSound(samples, voice, 0, samples.length);
    return sum + samples.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
  }, 0);
}
function blownPeak(voice: Voice, ticks: number): number {
  let top = 0;
  for (let tick = 0; tick <= ticks; tick++) top = Math.max(top, Math.abs(heardAt(voice, tick)));
  return top;
}

/**
 * 音の倍率と、波形の縦の幅を決めるときの、基準の大きさ（弦では N、管では Pa。AUD-03、設計書 8.6）。
 * 「減らない」硬い弦では、どの時刻でも越えない上限（P73）。山がいつ重なるかを、先に全部は調べきれないため。ほかは `peakOf` と同じで、後の標本が、わずかに越えることがある。
 */
export function ceilingOf(run: Run): number {
  const [{ body, tones }] = voicesIn(run) as readonly [Voice];
  return tones !== null && body.wire!.bend > 0 && body.logGain === 0 ? tones.bound : peakOf(run);
}
