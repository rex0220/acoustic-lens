// 定義の JSON の検査（設計書 3.2）。形と範囲だけを見る。SI 単位への換算は compile.ts で行う。
import { type Limit, LIMITS, STRINGS } from './limits';
import type { BlownPipeDefinition, Diagnostic, InstrumentDefinition, PipeItems, PlainStringDefinition, TappedPipeDefinition, WireDefinition } from './types';

export const FORMAT = 'acoustic-lens-instrument';
export const VERSION = 1;

export type DefinitionResult =
  | { readonly ok: true; readonly definition: InstrumentDefinition }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

type Fields = Readonly<Record<string, unknown>>;
type Fault = Omit<Diagnostic, 'where'>;
/** 1 つの値を調べ、初めに当てはまった誤りだけを返す。正しければ `undefined` */
type Check = (value: unknown) => Fault | undefined;
/** 項目ごとの調べ方。並びは、設計書 3.2 の項目の表と同じにする（知らせの順になる） */
interface Items {
  readonly [key: string]: Check | Items;
}
/** 定義の型にある項目を、漏れなく、余りなく並べる */
type ItemsOf<T> = { readonly [K in keyof T]-?: T[K] extends object ? ItemsOf<T[K]> : Check };

const number =
  (check: (value: number) => Fault | undefined): Check =>
  (value) => {
    if (typeof value !== 'number') return { kind: 'type', message: '数にしてください。' };
    if (!Number.isFinite(value)) return { kind: 'range', message: '有限の数にしてください。' };
    return check(value);
  };
/** 範囲。端の値を含む。JSON の単位のまま比べる */
const between = ({ min, max }: Limit): Check =>
  number((value) => (value >= min && value <= max ? undefined : { kind: 'range', message: `${min} 以上 ${max} 以下にしてください。` }));
/** 標準の値に固定する項目。後の版で標準の値を変えても、公開した定義の意味が変わらないように、定義には書く */
const only = (standard: number): Check =>
  number((value) => (value === standard ? undefined : { kind: 'fixed', message: `標準の値 ${standard} だけを使えます。` }));
/** `null` は「減らない」 */
const orNull =
  (check: Check): Check =>
  (value) =>
    value === null ? undefined : check(value);
const word =
  (...words: readonly string[]): Check =>
  (value) => {
    if (typeof value !== 'string') return { kind: 'type', message: '文字列にしてください。' };
    if (!words.includes(value)) return { kind: 'value', message: `${words.map((each) => `"${each}"`).join(' か ')} にしてください。` };
    return undefined;
  };
const flag: Check = (value) => (typeof value === 'boolean' ? undefined : { kind: 'type', message: 'true か false にしてください。' });

const MAX_NAME = 60;
const checkName: Check = (value) => {
  if (typeof value !== 'string') return { kind: 'type', message: '文字列にしてください。' };
  const { length } = [...value]; // コードポイントで数える
  return length >= 1 && length <= MAX_NAME ? undefined : { kind: 'range', message: `1〜${MAX_NAME} 文字にしてください。` };
};

/** 弦の項目。`weight` は、重さを決めるもの */
const stringItems = <T extends Items>(weight: T) => ({
  type: word('string'),
  length: between(LIMITS.string.length),
  tension: between(LIMITS.string.tension),
  ...weight,
  decay: orNull(between(LIMITS.string.decay)),
  damping: only(0.06),
  pluck: { at: between(LIMITS.string.at), height: only(3) },
});
const PLAIN: ItemsOf<Omit<PlainStringDefinition, 'diameter' | 'stiffness'>> = stringItems({ density: only(STRINGS.plainDensity) });
const THICKNESS = { diameter: between(LIMITS.string.diameter), stiffness: orNull(only(STRINGS.steel)) };
const WIRE: ItemsOf<Omit<WireDefinition, 'density'>> = stringItems(THICKNESS);
/** 線密度と、太さか硬さの、両方を書いた弦。線密度は太さから決まるので、食い違うことがある */
const WEIGHED: Items = stringItems({ density: () => ({ kind: 'value', message: '"diameter" と "density" は、どちらか 1 つにしてください。' }), ...THICKNESS });
/** 太さと硬さの項目。中の値は見ない */
const thicknessIn = (body: Fields): string[] => Object.keys(THICKNESS).filter((key) => Object.hasOwn(body, key));
/** 弦の項目。太さか硬さがあれば、新しい書き方とみなす（設計書 8.5） */
const stringItemsFor = (body: Fields): Items => (thicknessIn(body).length === 0 ? PLAIN : Object.hasOwn(body, 'density') ? WEIGHED : WIRE);
const PIPE: ItemsOf<PipeItems> = {
  type: word('pipe'),
  length: between(LIMITS.pipe.length),
  left: word('open', 'closed'),
  temperature: between(LIMITS.pipe.temperature),
  radius: between(LIMITS.pipe.radius),
  endCorrection: flag,
  decay: orNull(between(LIMITS.pipe.decay)),
  damping: only(0.1),
};
const TAPPED: ItemsOf<Omit<TappedPipeDefinition, 'blow'>> = { ...PIPE, tap: { duration: only(0.5), pressure: only(100) } };
const BLOWN: ItemsOf<Omit<BlownPipeDefinition, 'tap'>> = {
  ...PIPE,
  blow: { pressure: between(LIMITS.pipe.blow), duration: only(2), distance: only(4), thickness: only(1), offset: only(0.1), ratio: only(5) },
};
/** 両方を書いた管。どちらの鳴らし方か分からないので、2 つの中は調べない */
const UNCLEAR: Items = { ...PIPE, tap: () => undefined, blow: () => ({ kind: 'value', message: '"tap" と "blow" は、どちらか 1 つにしてください。' }) };
/** 管の項目。`tap` と `blow` は、中の値を見ずに、項目があるかどうかだけで選ぶ。どちらも無ければ、`tap` が無いことになる（設計書 7.6） */
const pipeItemsFor = (body: Fields): Items => (!Object.hasOwn(body, 'blow') ? TAPPED : Object.hasOwn(body, 'tap') ? UNCLEAR : BLOWN);

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
/** `a.b` という名前の項目と、`a` の中の `b` を区別する */
const pathOf = (where: string, key: string): string => {
  if (!/^\w+$/.test(key)) return `${where}[${JSON.stringify(key)}]`;
  return where === '' ? key : `${where}.${key}`;
};
const at = (where: string, fault: Fault): Diagnostic => ({ where, ...fault });
const MISSING: Fault = { kind: 'missing', message: '項目がありません。' };
const NOT_FIELDS: Fault = { kind: 'type', message: 'オブジェクトにしてください。' };
/** 知らせを足す。`push(...)` は、数が多いと、引数の数の上限を超えて例外になる */
function append(list: Diagnostic[], more: readonly Diagnostic[]): void {
  for (const diagnostic of more) list.push(diagnostic);
}
const unknownKeys = (fields: Fields, where: string, known: readonly string[]): Diagnostic[] =>
  Object.keys(fields)
    .filter((key) => !known.includes(key))
    .map((key) => at(pathOf(where, key), { kind: 'unknown', message: '知らない項目です。' }));

interface Checked {
  readonly values: Fields;
  /** 決まっている項目の誤りと、知らない項目。知らせる順が違うので分ける */
  readonly faults: readonly Diagnostic[];
  readonly unknown: readonly Diagnostic[];
}
function checkItems(fields: Fields, where: string, items: Items): Checked {
  const values: Record<string, unknown> = {};
  const faults: Diagnostic[] = [];
  const unknown = unknownKeys(fields, where, Object.keys(items));
  for (const [key, item] of Object.entries(items)) {
    const place = pathOf(where, key);
    const value = fields[key];
    if (!Object.hasOwn(fields, key)) faults.push(at(place, MISSING));
    else if (typeof item === 'function') {
      const fault = item(value);
      if (fault) faults.push(at(place, fault));
      values[key] = typeof value === 'number' ? value + 0 : value; // -0 を 0 にそろえる
    } else if (!isFields(value)) faults.push(at(place, NOT_FIELDS));
    else {
      const inner = checkItems(value, place, item);
      append(faults, inner.faults);
      append(unknown, inner.unknown);
      values[key] = inner.values;
    }
  }
  return { values, faults, unknown };
}

interface CheckedBody {
  readonly found: readonly Diagnostic[];
  readonly values?: Fields;
  /** 種類が分かり、まだ鳴らせない項目も無いときだけ入れる。組み合わせを調べるのに使う */
  readonly type?: 'string' | 'pipe';
}
/** `isPaired` は、弦が 2 本の定義のうちの 1 本 */
function checkBody(body: unknown, where: string, isPaired: boolean): CheckedBody {
  if (!isFields(body)) return { found: [at(where, NOT_FIELDS)] };
  const { type } = body;
  const place = pathOf(where, 'type');
  if (!Object.hasOwn(body, 'type')) return { found: [at(place, MISSING)] };
  if (type === 'cone') return { found: [at(place, { kind: 'unsupported', message: '円錐形の管（"cone"）は、まだ鳴らせません。' })] };
  if (type !== 'string' && type !== 'pipe') return { found: [at(place, word('string', 'pipe')(type) as Fault)] };

  const future = futureItems(body, type, isPaired);
  if (future.length > 0) return { found: future.map(([key, message]) => at(pathOf(where, key), { kind: 'unsupported', message })) };
  const { values, faults, unknown } = checkItems(body, where, (type === 'string' ? stringItemsFor : pipeItemsFor)(body));
  return { found: [...faults, ...unknown], values, type };
}
/** 名前は決まっているが、まだ鳴らせない項目（DEF-06）。中の値は調べない */
function futureItems(body: Fields, type: 'string' | 'pipe', isPaired: boolean): (readonly [key: string, message: string])[] {
  if (type === 'string') return isPaired ? thicknessIn(body).map((key) => [key, '2 本の弦では、太さと硬さは、まだ変えられません。']) : [];
  return [
    ...(Object.hasOwn(body, 'holes') ? [['holes', '指穴は、まだ使えません。'] as const] : []),
    ...(Object.hasOwn(body, 'right') && body.right === 'closed' ? [['right', '右の端の閉じた管は、まだ鳴らせません。'] as const] : []),
  ];
}
/** 鳴らせる組み合わせ（DEF-01） */
const PLAYABLE = ['string', 'string+string', 'pipe'];

/** `JSON.parse` した値を検査する。見つかる誤りは、まとめて返す（DEF-04・DEF-06・DEF-07）。返す定義は写しで、渡した値を後で書き換えても変わらない */
export function parseDefinition(input: unknown): DefinitionResult {
  const failed = (diagnostics: readonly Diagnostic[]): DefinitionResult => ({ ok: false, diagnostics });

  // 形式か版が違えば、ほかの項目の意味も分からないので、ここでやめる
  if (!isFields(input)) return failed([at('', NOT_FIELDS)]);
  if (input.format !== FORMAT) return failed([at('format', { kind: 'format', message: `形式は "${FORMAT}" にしてください。` })]);
  if (input.version !== VERSION) return failed([at('version', { kind: 'version', message: `読める版は ${VERSION} だけです。` })]);

  const nameFault = Object.hasOwn(input, 'name') ? checkName(input.name) : MISSING;
  const found: Diagnostic[] = [
    ...(nameFault ? [at('name', nameFault)] : []),
    ...unknownKeys(input, '', ['format', 'version', 'name', 'bodies']),
  ];
  const { bodies } = input;
  if (!Object.hasOwn(input, 'bodies')) return failed([...found, at('bodies', MISSING)]);
  if (!Array.isArray(bodies)) return failed([...found, at('bodies', { kind: 'type', message: '配列にしてください。' })]);
  if (bodies.length === 0) return failed([...found, at('bodies', { kind: 'range', message: '共鳴体を 1 つ以上書いてください。' })]);

  const isPaired = bodies.length === 2 && bodies.every((body: unknown) => isFields(body) && body.type === 'string');
  const checked = bodies.map((body: unknown, index) => checkBody(body, `bodies[${index}]`, isPaired));
  for (const each of checked) append(found, each.found);
  const types = checked.map(({ type }) => type);
  if (!types.includes(undefined) && !PLAYABLE.includes(types.join('+')))
    found.push(at('bodies', { kind: 'unsupported', message: '鳴らせる組み合わせは、弦 1 本、弦 2 本、管 1 本だけです。' }));

  if (found.length > 0) return failed(found);
  // 誤りが無ければ、すべての項目がそろっている
  return { ok: true, definition: { format: FORMAT, version: VERSION, name: input.name, bodies: checked.map(({ values }) => values) } as unknown as InstrumentDefinition };
}
