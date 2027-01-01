// 検査の済んだ定義を、計算に使う値にする（設計書 3.3）。SI 単位への換算は、ここだけで行う。
import { AIR_GAS_CONSTANT, AIR_HEAT_RATIO, AIR_STIFFNESS, BLOWN_RATE, BREATH_FADE, CELL_MULTIPLE, END_CORRECTION, ENDLESS_SECONDS, JET, MAX_BLOWN_CELLS, MAX_CELLS, MIN_BLOWN_CELLS, MIN_CELLS, STRING_DENSITY, STRING_DIAMETER, TARGET_RATE } from '../constants';
import { smoothingWeights } from '../loss';
import { fromGigapascals, fromGramsPerMeter, fromMilliseconds, fromMillimeters, fromPercent, toKelvin } from '../units';
import { giveOf } from '../wire';
import { parseDefinition } from './parse';
import type { BlownPipeDefinition, Diagnostic, InstrumentDefinition, PipeDefinition, StringDefinition, StringItems, WireDefinition } from './types';

/** 右の端に当てる息（設計書 7.3）。吹いている間、どれも変わらない */
export interface Blow {
  /** 吹き終わりの刻み */
  readonly ticks: number;
  /** 効き目が 0 から 1 になるまでの刻み（端数が出る）。吹き終わりの前も同じ */
  readonly fadeTicks: number;
  /** 息の速さ U（m/s） */
  readonly speed: number;
  /** 息の出口からエッジまで、揺れが届く時間 T（刻み。端数が出る） */
  readonly delay: number;
  /** 空気の密度 ρ（kg/m³） */
  readonly density: number;
  /** 口の流れ 1 m/s あたりの、出口での息の横のずれ（m）と、エッジに届くまでに育つ割合の対数 */
  readonly bend: number;
  readonly growth: number;
  /** 流れの幅 b と、エッジのずれ y₀（m） */
  readonly spread: number;
  readonly offset: number;
  /** 流れの分かれ方（m/s）が、1 刻みに 1 変わったときの音圧（Pa） */
  readonly push: number;
  /** 口を通る流れの太さの比の 2 乗 */
  readonly opening: number;
}

/** 太さを書いた弦の、倍音ごとの計算に使う値（設計書 8.3）。太さ 0.4 mm で硬さの無い弦には、付けない */
export interface Wire {
  /** 曲げにくさ B（PHY-17）。硬さの無い弦では 0 */
  readonly bend: number;
  /** 曲げにくさが無いときの基音（Hz） */
  readonly ideal: number;
  /** 弾く位置（左の端からの割合）と、引っぱる高さ（m） */
  readonly at: number;
  readonly height: number;
  /** 引いた所の高さ × 張力 ÷（引く力 × 長さ） */
  readonly give: number;
}

/** 共鳴体 1 つ。波は、行きの波 N 個と、裏返した帰りの波 N 個をつないだ「輪」で持つ（AD-03）。値は、弦では傾き、管では `音圧 / γp₀`（AD-04） */
export interface Body {
  readonly type: 'string' | 'pipe';
  /** 計算する長さ（m）。管では、開口端補正を足した長さ */
  readonly length: number;
  /** 実際の左の端より外へ伸ばした分（m）。補正を入れた開管のほかは 0 */
  readonly leftExtension: number;
  /** 波の速さ（m/s）。硬い弦では、1 倍音の波の速さ */
  readonly waveSpeed: number;
  /** 基音（Hz）。波の計算には使わない */
  readonly fundamental: number;
  /** マスの数 N */
  readonly cells: number;
  /** 1 刻みの時間（秒）。波が 1 マス進む時間 */
  readonly tickSeconds: number;
  /** 鳴り終わりまでの時間（秒）。「減らない」では 10 秒 */
  readonly duration: number;
  /** 輪の値の 2 乗 × 1 マスの長さを、エネルギー（J）にする係数（N）。弦では張力、管では `断面積 × γp₀` */
  readonly stiffness: number;
  /** 1 往復した波に掛かる正負（R）。両端での返り方の積で、閉管だけ −1 */
  readonly turnSign: 1 | -1;
  /** 1 往復の間のならし方（V）と、残る割合の対数（ln g）。「減らない」では、どちらも 0 */
  readonly smoothing: number;
  readonly logGain: number;
  /** 時刻 0 の輪（2N 個）。管では、まだ波が無いので全部 0。太さを書いた弦では、輪を式から直に求めるので、空 */
  readonly start: readonly number[];
  /** 管の左の端から、1 刻みに 1 つずつ入れる波（P 個）。弦では空 */
  readonly tap: readonly number[];
  /** 右の端に当てる息。吹く管でなければ `null` */
  readonly blow: Blow | null;
  /** 太さを書いた弦の値。ほかでは `null` */
  readonly wire: Wire | null;
}

/** 鳴らせる形にした定義。中の値は、どれも書き換えられない（DEF-05） */
export interface Instrument {
  readonly name: string;
  readonly bodies: readonly Body[];
}

export type ParseResult =
  | { readonly ok: true; readonly instrument: Instrument }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

/** `JSON.parse` した値を検査し、鳴らせる形にする。見つかる誤りは、まとめて返す（DEF-04）。 */
export function parseInstrument(json: unknown): ParseResult {
  const result = parseDefinition(json);
  return result.ok ? { ok: true, instrument: compileInstrument(result.definition) } : result;
}

export const compileInstrument = ({ name, bodies }: InstrumentDefinition): Instrument =>
  Object.freeze({ name, bodies: Object.freeze(bodies.map((body) => (body.type === 'string' ? compileString(body) : compilePipe(body)))) });

/** 弦。太さ 0.4 mm で硬さの無い弦は、新しい書き方でも、いままでの計算にする（P77） */
function compileString(definition: StringDefinition): Body {
  if (definition.diameter === undefined) return compilePlain(definition, fromGramsPerMeter(definition.density));
  const isStandard = fromMillimeters(definition.diameter) === STRING_DIAMETER && definition.stiffness === null;
  return isStandard ? compilePlain(definition, STRING_DENSITY) : compileWire(definition);
}
function compilePlain(definition: StringItems, density: number): Body {
  const { length } = definition;
  const waveSpeed = Math.sqrt(definition.tension / density);
  const frame = frameOf(definition, length, waveSpeed, 1);
  return finish({
    type: 'string',
    ...frame,
    leftExtension: 0,
    stiffness: definition.tension,
    start: pluckedRing(frame.cells, length, fromPercent(definition.pluck.at), fromMillimeters(definition.pluck.height)),
    tap: [],
    blow: null,
    wire: null,
  });
}
/** 太さを書いた弦（PHY-17、設計書 8.3）。1 往復は、1 倍音の波で数える（P67） */
function compileWire(definition: WireDefinition): Body {
  const { length, tension, stiffness, pluck } = definition;
  const diameter = fromMillimeters(definition.diameter);
  const ideal = Math.sqrt(tension / (STRING_DENSITY * (diameter / STRING_DIAMETER) ** 2)) / (2 * length);
  const bend = stiffness === null ? 0 : (Math.PI ** 3 * fromGigapascals(stiffness) * diameter ** 4) / (64 * tension * length ** 2);
  const at = fromPercent(pluck.at);
  return finish({
    type: 'string',
    ...frameOf(definition, length, 2 * length * ideal * Math.sqrt(1 + bend), 1),
    leftExtension: 0,
    stiffness: tension,
    start: [],
    tap: [],
    blow: null,
    wire: Object.freeze({ bend, ideal, at, height: fromMillimeters(pluck.height), give: giveOf(bend, at) }),
  });
}

function compilePipe(definition: PipeDefinition): Body {
  const closed = definition.left === 'closed';
  const waveSpeed = Math.sqrt(AIR_HEAT_RATIO * AIR_GAS_CONSTANT * toKelvin(definition.temperature));
  const radius = fromMillimeters(definition.radius);
  const extension = definition.endCorrection ? END_CORRECTION * radius : 0; // 開いた端 1 つぶん
  const leftExtension = closed ? 0 : extension;
  const frame = frameOf(definition, leftExtension + definition.length + extension, waveSpeed, closed ? -1 : 1, definition.blow && BLOWN_CELLS);
  return finish({
    type: 'pipe',
    ...frame,
    leftExtension,
    stiffness: Math.PI * radius ** 2 * AIR_STIFFNESS,
    start: Array.from({ length: 2 * frame.cells }, () => 0),
    ...(definition.blow
      ? { duration: definition.decay === null ? ENDLESS_SECONDS : definition.blow.duration + definition.decay, tap: [], blow: blowOf(definition.blow, waveSpeed, frame.tickSeconds) }
      : { tap: tapWave(Math.round(fromMilliseconds(definition.tap.duration) / frame.tickSeconds), definition.tap.pressure / AIR_STIFFNESS), blow: null }),
    wire: null,
  });
}

/** 息の値（設計書 7.3 の式の、変わらない所） */
function blowOf({ pressure, duration, distance, thickness, offset, ratio }: BlownPipeDefinition['blow'], waveSpeed: number, tickSeconds: number): Blow {
  const [reach, height] = [fromMillimeters(distance), fromMillimeters(thickness)];
  const density = AIR_STIFFNESS / waveSpeed ** 2;
  const speed = Math.sqrt((2 * pressure) / density);
  const spread = JET.spread * height;
  const depth = (4 / Math.PI) * Math.sqrt(2 * height * reach); // 口の効き目の長さ δ
  return Object.freeze({
    ticks: Math.round(duration / tickSeconds),
    fadeTicks: BREATH_FADE / tickSeconds,
    speed,
    delay: reach / (JET.travel * speed) / tickSeconds,
    density,
    bend: (height / speed) * ratio,
    growth: (JET.growth * reach) / height,
    spread,
    offset: fromMillimeters(offset),
    push: (density * depth * spread) / reach / tickSeconds,
    opening: (JET.narrowing / ratio) ** 2,
  });
}

/** 長さの分け方の、1 秒の刻みの数の目安と、N の範囲 */
interface CellRule {
  readonly rate: number;
  readonly min: number;
  readonly max: number;
}
const CELLS: CellRule = { rate: TARGET_RATE, min: MIN_CELLS, max: MAX_CELLS };
const BLOWN_CELLS: CellRule = { rate: BLOWN_RATE, min: MIN_BLOWN_CELLS, max: MAX_BLOWN_CELLS };

/** 長さの分け方と、損失の係数（PHY-06、AD-02・AD-07） */
function frameOf({ decay, damping }: Pick<StringItems, 'decay' | 'damping'>, length: number, waveSpeed: number, turnSign: 1 | -1, { rate: ticksPerSecond, min, max }: CellRule = CELLS) {
  const crossing = length / waveSpeed; // 端から端まで進む時間 τ
  const cells = Math.min(max, Math.max(min, CELL_MULTIPLE * Math.round((crossing * ticksPerSecond) / CELL_MULTIPLE)));
  const roundTrip = 2 * crossing;
  const rate = decay === null ? 0 : Math.log(1000) / decay; // 基音の減る速さ σ₁（1/s）。指定した秒数で 60 dB 小さくなる
  const smoothing = (2 * rate * damping * roundTrip * cells ** 2) / Math.PI ** 2;
  const phase = Math.PI / (turnSign === 1 ? cells : 2 * cells); // 基音の、1 マスあたりの位相 w₁
  return {
    length,
    waveSpeed,
    fundamental: 1 / (turnSign === 1 ? roundTrip : 2 * roundTrip),
    cells,
    tickSeconds: crossing / cells,
    duration: decay ?? ENDLESS_SECONDS,
    turnSign,
    smoothing,
    logGain: smoothing * (1 - Math.cos(phase)) - rate * roundTrip,
  };
}

/** 弾く位置を頂点とする三角形に引っぱった弦の輪（PHY-04）。傾きをマスごとに平均し、行きと帰りに半分ずつ分ける */
function pluckedRing(cells: number, length: number, at: number, height: number): number[] {
  const before = height / (length * at);
  const after = -height / (length * (1 - at));
  const forward = Array.from({ length: cells }, (_, i) => {
    const share = Math.min(1, Math.max(0, at * cells - i)); // マスのうち、頂点より左にある割合
    return (share * before + (1 - share) * after) / 2;
  });
  return [...forward, ...[...forward].reverse()];
}

/** たたく波（PHY-05）。`½(1 − cos)` の形で、頭の高さが height */
const tapWave = (ticks: number, height: number): number[] =>
  Array.from({ length: ticks }, (_, i) => (height / 2) * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / ticks)));

/** 輪の計算（ring.ts）が成り立つ条件を確かめ、書き換えられなくする。DEF-07 の範囲の中では、いつも成り立つ（設計書 付録 A.4） */
function finish(body: Body): Body {
  if (!(body.logGain <= 0)) throw new Error('1 往復で波が大きくなる係数です。');
  if (smoothingWeights(body.smoothing).length - 1 > 2 * body.cells) throw new Error('1 往復のならし方が、輪の長さを超えています。');
  if (body.tap.length > body.cells) throw new Error('たたく波が、端から端までより長くなっています。');
  return Object.freeze({ ...body, start: Object.freeze(body.start), tap: Object.freeze(body.tap) });
}
