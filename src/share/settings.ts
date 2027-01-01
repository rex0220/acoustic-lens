// 組み替えられる値（UI-12・UI-13、docs/architecture.md 5.11・5.12・7.6・8.5）。定義から取り出し、当てはめ、標準と比べる。
import { type InstrumentDefinition, isStiff, type Kind, kindOf, type Limit, LIMITS, type PipeDefinition, type StringDefinition, STRINGS } from '../engine';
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
  /** 吹く強さ */
  readonly blow: number;
  /** 太さ。弦が 1 本のときだけ */
  readonly diameter: number;
  /** 硬さの有る無し。弦が 1 本のときだけ */
  readonly stiff: boolean;
}
export type SettingKey = keyof Values;
/** 有るか無いかの、2 つから選ぶ値 */
export type SwitchKey = 'correction' | 'stiff';
export type NumberKey = Exclude<SettingKey, SwitchKey>;
export const isSwitch = (key: SettingKey): key is SwitchKey => key === 'correction' || key === 'stiff';
/** 値の組。その定義で使わない名前は、入れない */
export type Settings = Partial<Values>;
/** 並べる順。共有 URL でも同じなので、足すときは終わりに足す（SHR-01） */
export const SETTING_KEYS = ['length', 'tension', 'tension2', 'at', 'temperature', 'radius', 'correction', 'decay', 'blow', 'diameter', 'stiff'] as const satisfies readonly SettingKey[];

/** 画面で選べる種類。弦 2 本は、実験「うなり」だけのもの */
export const KINDS = ['string', 'open', 'closed'] as const;
export type ChosenKind = (typeof KINDS)[number];
/** 画面で選べる、管の鳴らし方。たたくか、吹くか */
export const HOWS = ['tap', 'blow'] as const;
export type How = (typeof HOWS)[number];
/** 画面で 1 回に替えるもの。種類か、鳴らし方のどちらか */
export type Choice = ChosenKind | How;
/** 種類ごとの、もとにする定義（5.12） */
export const BASES: Readonly<Record<Kind, SampleId>> = { string: 'string-1', strings: 'beats-1', open: 'open-pipe-1', closed: 'closed-pipe-1', 'blown-open': 'blow-open-1', 'blown-closed': 'blow-closed-1' };
const sampleOf = (id: SampleId): InstrumentDefinition => SAMPLES[id] as unknown as InstrumentDefinition;
const isPipe = ({ bodies: [{ type }] }: InstrumentDefinition): boolean => type === 'pipe';

/** いまの種類と鳴らし方。弦が 2 本なら、種類は `null`。弦では、鳴らし方は `null` */
export function chosenIn({ bodies: [body, second] }: InstrumentDefinition): { readonly kind: ChosenKind | null; readonly how: How | null } {
  if (body.type === 'string') return { kind: second === undefined ? 'string' : null, how: null };
  return { kind: body.left, how: body.blow ? 'blow' : 'tap' };
}
/** 1 つ替えた後の種類（設計書 7.6 の表）。開管と閉管の間では、鳴らし方を変えない。弦から管へは「たたく」 */
export function kindAfter(definition: InstrumentDefinition, choice: Choice): Exclude<Kind, 'strings'> {
  const isHow = choice === 'tap' || choice === 'blow';
  const now = chosenIn(definition);
  const [kind, how] = isHow ? [now.kind ?? 'string', choice] : [choice, now.how];
  if (kind === 'string') return kind;
  return how === 'blow' ? `blown-${kind}` : kind;
}

export function settingsOf(definition: InstrumentDefinition): Settings {
  const { bodies: [body, second] } = definition;
  const { length, decay } = body;
  if (body.type === 'pipe') return { length, temperature: body.temperature, radius: body.radius, correction: body.endCorrection, decay, ...(body.blow ? { blow: body.blow.pressure } : {}) };
  const own = { length, tension: body.tension, at: body.pluck.at, decay };
  return second === undefined ? { ...own, diameter: body.diameter ?? STRINGS.plainDiameter, stiff: isStiff(definition) } : { ...own, tension2: second.tension };
}
/** 太さと硬さの書き方。0.4 mm で硬さが無ければ、いままでの書き方にして、同じ弦の書き方を 1 通りにする（設計書 8.5） */
function withThickness(string: StringDefinition, diameter: number, stiff: boolean): StringDefinition {
  const { density: _, diameter: __, stiffness: ___, ...items } = string;
  if (diameter === STRINGS.plainDiameter && !stiff) return { ...items, density: STRINGS.plainDensity };
  return { ...items, diameter, stiffness: stiff ? STRINGS.steel : null };
}
/** 値を当てはめた、新しい定義。その定義で使わない名前は、読まない。範囲は、ここでは見ない */
export function applied(definition: InstrumentDefinition, changes: Settings): InstrumentDefinition {
  // その定義で使う名前は、すべてそろう
  const { length, tension, tension2, at, temperature, radius, correction, decay, blow, diameter, stiff } = { ...settingsOf(definition), ...changes } as Values;
  const bodies = definition.bodies.map((body: StringDefinition | PipeDefinition, index) => {
    if (body.type === 'string') {
      const string = { ...body, length, tension: index === 0 ? tension : tension2, decay, pluck: { ...body.pluck, at } };
      return definition.bodies.length === 1 ? withThickness(string, diameter, stiff) : string;
    }
    const pipe = { ...body, length, temperature, radius, endCorrection: correction, decay };
    return body.blow ? { ...pipe, blow: { ...body.blow, pressure: blow } } : pipe;
  });
  return { ...definition, bodies: bodies as unknown as InstrumentDefinition['bodies'] };
}
/** 種類か鳴らし方を替えた、新しい定義。弦どうし、管どうしなら、ほかの値を引き継ぐ。弦が 2 本なら、1 本目の値を使う。たたく管を吹く管にするとき、吹く強さは標準から */
export function turned(definition: InstrumentDefinition, choice: Choice): InstrumentDefinition {
  const base = sampleOf(BASES[kindAfter(definition, choice)]);
  return isPipe(base) === isPipe(definition) ? applied(base, settingsOf(definition)) : base;
}
/** 種類と、組み替えられる値が、すべて同じか */
export function isSameInstrument(one: InstrumentDefinition, other: InstrumentDefinition): boolean {
  const [own, its] = [settingsOf(one), settingsOf(other)];
  return kindOf(one) === kindOf(other) && SETTING_KEYS.every((key) => own[key] === its[key]);
}

/** 数で書く値の範囲。その定義で使う名前だけを渡す */
export function limitOf(definition: InstrumentDefinition, key: NumberKey): Limit {
  const { length, tension, at, decay, diameter } = LIMITS.string;
  const limits: Partial<Record<NumberKey, Limit>> = isPipe(definition) ? LIMITS.pipe : { length, tension, tension2: tension, at, decay, diameter };
  return limits[key]!;
}

/** 標準の値（UI-12）。管は、たたく開管。吹く強さは、`blow-open-1` のもの */
export function standardOf(definition: InstrumentDefinition): Settings {
  const { kind, how } = chosenIn(definition);
  const standard = settingsOf(sampleOf(BASES[how === null ? 'string' : how === 'blow' ? 'blown-open' : 'open']));
  if (kind !== null) return standard;
  const { diameter: _, stiff: __, ...own } = standard; // 弦が 2 本なら、太さと硬さは選べない
  return { ...own, tension2: standard.tension! };
}
/** 標準と違うもの。`pair` は、弦が 2 本。`left` は、左の端が閉じていること。`how` は、吹くこと */
export type Difference = 'pair' | 'left' | 'how' | SettingKey;
export function differencesOf(definition: InstrumentDefinition): readonly Difference[] {
  const [{ kind, how }, own, standard] = [chosenIn(definition), settingsOf(definition), standardOf(definition)];
  const extra: readonly Difference[] = [...(kind === null ? (['pair'] as const) : []), ...(kind === 'closed' ? (['left'] as const) : []), ...(how === 'blow' ? (['how'] as const) : [])];
  return [...extra, ...SETTING_KEYS.filter((key) => own[key] !== standard[key])];
}
