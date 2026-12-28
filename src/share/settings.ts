// 組み替えられる値（UI-12・UI-13、docs/architecture.md 5.11・5.12）。定義から取り出し、当てはめ、標準と比べる。
import { type InstrumentDefinition, type Kind, kindOf, type Limit, LIMITS, type PipeDefinition, type StringDefinition } from '../engine';
import { type SampleId, SAMPLES } from '../samples';

export type { SampleId };

/** 値の名前と形。単位は、定義の JSON のまま。弦が 2 本なら、張力のほかは、2 本に同じ値を入れる */
export interface Values {
  readonly length: number;
  /** 弦が 2 本なら、1 本目 */
  readonly tension: number;
  readonly tension2: number;
  /** 弾く位置 */
  readonly at: number;
  readonly temperature: number;
  readonly radius: number;
  /** 開口端補正 */
  readonly correction: boolean;
  /** `null` は「減らない」 */
  readonly decay: number | null;
}
export type SettingKey = keyof Values;
export type NumberKey = Exclude<SettingKey, 'correction'>;
/** 値の組。その定義で使わない名前は、入れない */
export type Settings = Partial<Values>;
/** 並べる順。共有 URL でも同じ */
export const SETTING_KEYS = ['length', 'tension', 'tension2', 'at', 'temperature', 'radius', 'correction', 'decay'] as const satisfies readonly SettingKey[];

/** 画面で選べる種類。弦 2 本は、実験「うなり」だけのもの */
export const KINDS = ['string', 'open', 'closed'] as const;
export type ChosenKind = (typeof KINDS)[number];
/** 種類ごとの、もとにする定義（5.12） */
export const BASES: Readonly<Record<Kind, SampleId>> = { string: 'string-1', strings: 'beats-1', open: 'open-pipe-1', closed: 'closed-pipe-1' };
const sampleOf = (id: SampleId): InstrumentDefinition => SAMPLES[id] as unknown as InstrumentDefinition;
const isPipe = ({ bodies: [{ type }] }: InstrumentDefinition): boolean => type === 'pipe';

export function settingsOf({ bodies: [body, second] }: InstrumentDefinition): Settings {
  const { length, decay } = body;
  if (body.type === 'pipe') return { length, temperature: body.temperature, radius: body.radius, correction: body.endCorrection, decay };
  return { length, tension: body.tension, ...(second === undefined ? {} : { tension2: second.tension }), at: body.pluck.at, decay };
}
/** 値を当てはめた、新しい定義。その定義で使わない名前は、読まない。範囲は、ここでは見ない */
export function applied(definition: InstrumentDefinition, changes: Settings): InstrumentDefinition {
  // その定義で使う名前は、すべてそろう
  const { length, tension, tension2, at, temperature, radius, correction, decay } = { ...settingsOf(definition), ...changes } as Values;
  const bodies = definition.bodies.map((body: StringDefinition | PipeDefinition, index) =>
    body.type === 'pipe' ? { ...body, length, temperature, radius, endCorrection: correction, decay } : { ...body, length, tension: index === 0 ? tension : tension2, decay, pluck: { ...body.pluck, at } },
  );
  return { ...definition, bodies: bodies as unknown as InstrumentDefinition['bodies'] };
}
/** 種類を替えた、新しい定義。弦どうし、管どうしなら、ほかの値を引き継ぐ。弦が 2 本なら、1 本目の値を使う */
export function turned(definition: InstrumentDefinition, kind: ChosenKind): InstrumentDefinition {
  const base = sampleOf(BASES[kind]);
  return isPipe(base) === isPipe(definition) ? applied(base, settingsOf(definition)) : base;
}
/** 種類と、組み替えられる値が、すべて同じか */
export function isSameInstrument(one: InstrumentDefinition, other: InstrumentDefinition): boolean {
  const [own, its] = [settingsOf(one), settingsOf(other)];
  return kindOf(one) === kindOf(other) && SETTING_KEYS.every((key) => own[key] === its[key]);
}

/** 数で書く値の範囲。その定義で使う名前だけを渡す */
export function limitOf(definition: InstrumentDefinition, key: NumberKey): Limit {
  const { length, tension, at, decay } = LIMITS.string;
  const limits: Partial<Record<NumberKey, Limit>> = isPipe(definition) ? LIMITS.pipe : { length, tension, tension2: tension, at, decay };
  return limits[key]!;
}

/** 標準の値（UI-12）。管は、開管 */
export function standardOf(definition: InstrumentDefinition): Settings {
  const standard = settingsOf(sampleOf(BASES[isPipe(definition) ? 'open' : 'string']));
  return kindOf(definition) === 'strings' ? { ...standard, tension2: standard.tension! } : standard;
}
/** 標準と違うもの。`pair` は、弦が 2 本。`left` は、左の端が閉じていること */
export type Difference = 'pair' | 'left' | SettingKey;
export function differencesOf(definition: InstrumentDefinition): readonly Difference[] {
  const [kind, own, standard] = [kindOf(definition), settingsOf(definition), standardOf(definition)];
  const extra: readonly Difference[] = kind === 'strings' ? ['pair'] : kind === 'closed' ? ['left'] : [];
  return [...extra, ...SETTING_KEYS.filter((key) => own[key] !== standard[key])];
}
