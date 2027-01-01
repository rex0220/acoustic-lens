// 共有 URL の `#` の後ろ（SHR-01〜05、docs/architecture.md 5.12）。
//
// 同じ定義・時刻・見え方からは、いつも同じ文字ができる。読むときは、他人が作ったものとして検査し、例外は出さない。
import { type InstrumentDefinition, parseInstrument, type StepUnit } from '../engine';
import { type SampleId, SAMPLES } from '../samples';
import { FIGURES, FIRST_LOOK, FIRST_UNIT, type Look, OVERTONES, SPANS, TABS, UNITS } from './look';
import { applied, isSwitch, SETTING_KEYS, type SettingKey, type Settings, settingsOf } from './settings';

/** 定義と、もとにした定義の名前。`definition` は、もとの定義に、組み替えた値を当てはめたもの */
export interface SharedInstrument {
  readonly base: SampleId;
  readonly definition: InstrumentDefinition;
}
/** URL で開くもの */
export interface Shared {
  readonly after: SharedInstrument;
  /** 聴き比べる「前」。無ければ `null` */
  readonly before: SharedInstrument | null;
  /** 見ている側。「前」が無ければ `after` */
  readonly side: 'before' | 'after';
  /** 見ている側の時刻（秒）。鳴り終わりを過ぎていても、断らない */
  readonly seconds: number;
  readonly look: Look;
  readonly unit: StepUnit;
}

/** 開けないわけ。`unreadable` は書き方が違う、`newer` は知らない版、`unknown-sample` は知らない定義の名前、`out-of-range` は値が範囲の外 */
export type ShareProblem = 'unreadable' | 'newer' | 'unknown-sample' | 'out-of-range';
export type ShareResult = { readonly ok: true; readonly shared: Shared } | { readonly ok: false; readonly problem: ShareProblem };

const VERSION = '1';
/** これより長い文字は読まない（SHR-05） */
export const MAX_LENGTH = 2000;
/** 書く順 */
const KEYS = ['v', 'e', 'set', 'from', 'fset', 't', 'side', 'fig', 'only', 'wave', 'tab', 'len'] as const;
type Key = (typeof KEYS)[number];

const isSampleId = (name: string): name is SampleId => Object.hasOwn(SAMPLES, name);
const sampleOf = (id: SampleId): InstrumentDefinition => SAMPLES[id] as unknown as InstrumentDefinition;

// 数の書き方は 1 通り。`String()` は、読み戻すと同じ値になる、いちばん短い十進で書く

/** 組み替える値の数の、文字の数の上限。数の欄（text/settings.ts の `LONGEST`）と同じ。欄で決められない値は、URL でも開かない（1S-02） */
const LONGEST = 32;
/** `String()` の書いた数を、画面のように、指数を使わずに書いたときの文字の数 */
function plainLength(written: string): number {
  const [digits = '', power] = written.split('e-');
  return power === undefined ? written.length : digits.replace('.', '').length + Number(power) + 1; // 「0.」と、続く 0
}
function readNumber(written: string): number | null {
  const value = Number(written);
  return Number.isFinite(value) && String(value) === written && plainLength(written) <= LONGEST ? value : null;
}

const writeSetting = (value: Settings[SettingKey]): string => (value === null ? 'none' : String(typeof value === 'boolean' ? Number(value) : value));
/** 値 1 つを読む。`null` は「減らない」なので、読めないときは `undefined` */
function readSetting(key: SettingKey, written: string): Settings[SettingKey] {
  if (isSwitch(key)) return written === '1' ? true : written === '0' ? false : undefined;
  if (key === 'decay' && written === 'none') return null;
  return readNumber(written) ?? undefined;
}
const isSettingKey = (name: string): name is SettingKey => (SETTING_KEYS as readonly string[]).includes(name);
/** もとの定義と違う値 */
function writeSettings({ base, definition }: SharedInstrument): string {
  const [usual, own] = [settingsOf(sampleOf(base)), settingsOf(definition)];
  return SETTING_KEYS.filter((key) => own[key] !== usual[key]).map((key) => `${key}:${writeSetting(own[key])}`).join();
}
/** 順は問わない。知らない名前、重なった名前、その定義で使わない名前、もとの定義と同じ値は断る */
function readSettings(text: string | undefined, base: SampleId): Settings | null {
  if (text === undefined) return {};
  const usual = settingsOf(sampleOf(base));
  const changes = new Map<SettingKey, Settings[SettingKey]>();
  for (const item of text.split(',')) {
    const [name = '', written = '', ...rest] = item.split(':');
    if (rest.length > 0 || !isSettingKey(name) || usual[name] === undefined || changes.has(name)) return null;
    const value = readSetting(name, written);
    if (value === undefined || value === usual[name]) return null;
    changes.set(name, value);
  }
  return Object.fromEntries(changes);
}

/** 秒。いちばん短い刻み（5.3 マイクロ秒）を分けられる、小数 7 桁まで。終わりの 0 は付けない */
const writeSeconds = (seconds: number): string => String(Number(seconds.toFixed(7)));
const SECONDS = /^(?:0|[1-9]\d*)(?:\.\d{1,7})?$/;
/** 書いてなければ 0。省くはずの `0` は断る */
function readSeconds(text: string | undefined): number | null {
  if (text === undefined) return 0;
  return SECONDS.test(text) && writeSeconds(Number(text)) === text && Number(text) > 0 ? Number(text) : null;
}

/** 選ぶもの。初めのものは、書かない */
const writeChoice = <T extends string | number | null>(value: T, first: T): string => (value === first ? '' : String(value));
/** 書いてなければ、初めのもの。省くはずのものと、知らないものは断る */
const readChoice = <T extends string | number | null>(text: string | undefined, choices: readonly T[], first: T): T | undefined => (text === undefined ? first : choices.find((each) => each !== first && String(each) === text));

/** `#` の後ろに書く文字を作る */
export function encodeShare({ after, before, side, seconds, look: { figure, overtone, span, tab }, unit }: Shared): string {
  const time = writeSeconds(seconds);
  /** 省くものは空 */
  const values: Readonly<Record<Key, string>> = {
    v: VERSION,
    e: after.base,
    set: writeSettings(after),
    from: before?.base ?? '',
    fset: before === null ? '' : writeSettings(before),
    t: time === '0' ? '' : time,
    side: writeChoice(side, 'after'),
    fig: writeChoice(figure, FIRST_LOOK.figure),
    only: writeChoice(overtone, FIRST_LOOK.overtone),
    wave: writeChoice(span, FIRST_LOOK.span),
    tab: writeChoice(tab, FIRST_LOOK.tab),
    len: writeChoice(unit, FIRST_UNIT),
  };
  return KEYS.filter((key) => values[key] !== '').map((key) => `${key}=${values[key]}`).join('&');
}

/** `#` の後ろを読む（SHR-02）。調べる順は、設計書 5.12 の表のとおり */
export function decodeShare(text: string): ShareResult {
  const no = (problem: ShareProblem): ShareResult => ({ ok: false, problem });

  if (text.length > MAX_LENGTH) return no('unreadable');
  const values = new Map<string, string>();
  for (const item of text.split('&')) {
    const at = item.indexOf('=');
    const key = item.slice(0, Math.max(at, 0));
    if (values.has(key)) return no('unreadable');
    values.set(key, item.slice(at + 1));
  }
  // 版が違えば、ほかの鍵の意味も分からないので、先に見る
  const version = values.get('v') ?? '';
  if (version !== VERSION) return no(/^[1-9]\d{0,3}$/.test(version) ? 'newer' : 'unreadable');

  if ([...values].some(([key, value]) => !(KEYS as readonly string[]).includes(key) || value === '')) return no('unreadable');
  const read = (key: Key): string | undefined => values.get(key);
  const [base, from] = [read('e'), read('from')];
  if (base === undefined || (from === undefined && (read('fset') ?? read('side')) !== undefined)) return no('unreadable');
  if (!isSampleId(base) || (from !== undefined && !isSampleId(from))) return no('unknown-sample');

  const own = readSettings(read('set'), base);
  const its = from === undefined ? null : readSettings(read('fset'), from);
  if (own === null || (from !== undefined && its === null)) return no('unreadable');
  const after = { base, definition: applied(sampleOf(base), own) };
  const before = from === undefined || its === null ? null : { base: from, definition: applied(sampleOf(from), its) };
  if ([after, before].some((each) => each !== null && !parseInstrument(each.definition).ok)) return no('out-of-range');

  const seconds = readSeconds(read('t'));
  const side = readChoice<Shared['side']>(read('side'), ['before'], 'after');
  const figure = readChoice(read('fig'), FIGURES, FIRST_LOOK.figure);
  const overtone = readChoice<Look['overtone']>(read('only'), OVERTONES, FIRST_LOOK.overtone);
  const span = readChoice(read('wave'), SPANS, FIRST_LOOK.span);
  const tab = readChoice(read('tab'), TABS, FIRST_LOOK.tab);
  const unit = readChoice(read('len'), UNITS, FIRST_UNIT);
  if (seconds === null || side === undefined || figure === undefined || overtone === undefined || span === undefined || tab === undefined || unit === undefined) return no('unreadable');
  return { ok: true, shared: { after, before, side, seconds, look: { figure, overtone, span, tab }, unit } };
}
