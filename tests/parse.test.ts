import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDefinition } from '../src/engine/definition/parse';
import { blown, instrument, type Json, pipe, string, wire, without } from './helpers';

/** 知らせを「種類 場所」の並びにする。順と件数も確かめられる */
const faults = (input: unknown): string[] => {
  const result = parseDefinition(input);
  return result.ok ? [] : result.diagnostics.map(({ kind, where }) => `${kind} ${where}`);
};
/** 共鳴体 1 つの定義の知らせ */
const bodyFaults = (body: unknown): string[] => faults(instrument([body]));
const read = (text: string): unknown => JSON.parse(text) as unknown;

describe('読める定義（DEF-01〜03）', () => {
  it('弦 1 本、弦 2 本、管 1 本を読める', () => {
    for (const bodies of [[string()], [wire()], [wire({ diameter: 0.4, stiffness: null })], [string(), string({ tension: 90 })], [pipe()], [pipe({ left: 'closed' })], [blown()], [blown(1200, { left: 'closed', decay: null })]]) {
      const json = instrument(bodies);
      expect(parseDefinition(json)).toEqual({ ok: true, definition: json });
    }
  });

  it('テストの標準の弦と管と、吹く管と、太さを書いた弦は、設計書 3.2・7.6・8.5 の例と同じ', () => {
    const design = readFileSync(new URL('../docs/architecture.md', import.meta.url), 'utf8');
    const examples = [...design.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => read(match[1] ?? ''));
    expect(examples).toEqual([instrument([string()]), pipe(), blown(), wire()]);
  });

  it('渡した値を後で書き換えても、返した定義は変わらない（DEF-05）', () => {
    const pluck = { at: 23, height: 3 };
    const json = instrument([string({ pluck })]);
    const result = parseDefinition(json);
    pluck.at = 50;
    (json.bodies as Json[]).push(pipe());
    expect(result).toEqual({ ok: true, definition: instrument([string()]) });
  });

  it('-0 は 0 にそろえる', () => {
    const result = parseDefinition(instrument([pipe({ temperature: -0 })]));
    expect(result.ok && result.definition.bodies[0].type === 'pipe' && Object.is(result.definition.bodies[0].temperature, 0)).toBe(true);
  });
});

describe('迷いやすい入力（設計書 3.2 の表の全部の行）', () => {
  it.each<[string, unknown, string[]]>([
    ['null', null, ['type ']],
    ['[]', [], ['type ']],
    ['bodies: [null]', instrument([null]), ['type bodies[0]']],
    ['type: "strng" と、弦の項目', instrument([string({ type: 'strng' })]), ['value bodies[0].type']],
    ['管に right: "open"', instrument([pipe({ right: 'open' })]), ['unknown bodies[0].right']],
    ['管に right: "clsoed"', instrument([pipe({ right: 'clsoed' })]), ['unknown bodies[0].right']],
    ['管に right: "closed"', instrument([pipe({ right: 'closed' })]), ['unsupported bodies[0].right']],
    ['硬さと線密度の両方がある弦', instrument([wire({ density: 0.986 })]), ['value bodies[0].density']],
    ['太さが無く、硬さだけがある弦', instrument([without(wire(), 'diameter')]), ['missing bodies[0].diameter']],
    ['硬さが無く、太さだけがある弦', instrument([without(wire(), 'stiffness')]), ['missing bodies[0].stiffness']],
    ['太さも硬さも線密度も無い弦', instrument([without(string(), 'density')]), ['missing bodies[0].density']],
    ['硬い弦 2 本', instrument([wire(), wire()]), ['diameter', 'stiffness', 'diameter', 'stiffness'].map((key, i) => `unsupported bodies[${i < 2 ? 0 : 1}].${key}`)],
    ['blow が数で、tap が無い管', instrument([blown(100, { blow: 1 })]), ['type bodies[0].blow']],
    ['blow と tap の両方がある管', instrument([pipe({ blow: {} })]), ['value bodies[0].blow']],
    ['blow も tap も無い管', instrument([without(pipe(), 'tap')]), ['missing bodies[0].tap']],
    ['管に right: "closed" と holes', instrument([pipe({ right: 'closed', holes: [] })]), ['unsupported bodies[0].holes', 'unsupported bodies[0].right']],
    ['format が無い、version: "1"', without(instrument([string()], { version: '1' }), 'format'), ['format format']],
    ['format は正しく、version: "1"', instrument([string()], { version: '1' }), ['version version']],
    ['name: null', instrument([string()], { name: null }), ['type name']],
    ['共鳴体の type: null', instrument([string({ type: null })]), ['type bodies[0].type']],
    ['damping: 1e400 の弦', read(JSON.stringify(instrument([string()])).replace('"damping":0.06', '"damping":1e400')), ['range bodies[0].damping']],
    ['damping: 0.07 の弦', instrument([string({ damping: 0.07 })]), ['fixed bodies[0].damping']],
    ['弦に、知らない項目 "b"・"9"・"2"', instrument([string({ b: 1, 9: 1, 2: 1 })]), ['unknown bodies[0].2', 'unknown bodies[0].9', 'unknown bodies[0].b']],
    ['bodies: [] と、61 文字の name', instrument([], { name: 'あ'.repeat(61) }), ['range name', 'range bodies']],
    ['弦 1 本と "cone"', instrument([string(), { type: 'cone' }]), ['unsupported bodies[1].type']],
  ])('%s', (_, input, expected) => {
    expect(faults(input)).toEqual(expected);
  });
});

describe('検査の順（設計書 3.2 の 1〜8、DEF-04・DEF-06）', () => {
  it('1: 全体・形式・版は、先に見つかった 1 件で終わる', () => {
    const wrong = { name: 1, bodies: 0, extra: 1 };
    for (const value of [undefined, 3, 'x', true]) expect(faults(value)).toEqual(['type ']);
    for (const format of ['engine-lens-engine', null, 1]) expect(faults(instrument(0, { ...wrong, format, version: 2 }))).toEqual(['format format']);
    for (const version of [2, 0, null, true]) expect(faults(instrument(0, { ...wrong, version }))).toEqual(['version version']);
    expect(faults(without(instrument(0, wrong), 'version'))).toEqual(['version version']);
  });

  it('2・3: name、全体の知らない項目、bodies の順。bodies が誤りなら、そこで終わる', () => {
    expect(faults(instrument(0, { extra: 1, name: '' }))).toEqual(['range name', 'unknown extra', 'type bodies']);
    expect(faults(without(without(instrument([]), 'name'), 'bodies'))).toEqual(['missing name', 'missing bodies']);
    for (const bodies of [null, {}, 'x']) expect(faults(instrument(bodies))).toEqual(['type bodies']);
    expect(faults(instrument([string({ decay: 0 })], { extra: 1, name: '' }))).toEqual(['range name', 'unknown extra', 'range bodies[0].decay']);
  });

  it('4: 共鳴体の種類が分からなければ、ほかの項目は調べない', () => {
    for (const body of [1, 'x', [], undefined]) expect(bodyFaults(body)).toEqual(['type bodies[0]']);
    expect(bodyFaults({ length: 'x', stiffness: 1 })).toEqual(['missing bodies[0].type']);
    for (const type of [1, true, []]) expect(bodyFaults(string({ type, length: 9 }))).toEqual(['type bodies[0].type']);
    for (const type of ['', 'String', 'constructor']) expect(bodyFaults(string({ type, length: 9 }))).toEqual(['value bodies[0].type']);
  });

  it('5: まだ鳴らせない項目があれば、ほかの項目も、その中の値も調べない', () => {
    expect(bodyFaults({ type: 'cone', length: 9 })).toEqual(['unsupported bodies[0].type']);
    for (const value of [1, null, 'x', {}]) {
      expect(bodyFaults(pipe({ right: 'closed', blow: value, holes: value, length: 9 }))).toEqual(['holes', 'right'].map((key) => `unsupported bodies[0].${key}`));
    }
    // 種類の違う共鳴体に書いたものは、ただの知らない項目
    expect(bodyFaults(pipe({ stiffness: 1 }))).toEqual(['unknown bodies[0].stiffness']);
    expect(bodyFaults(string({ holes: 1, blow: 1, right: 'closed' }))).toEqual(['holes', 'blow', 'right'].map((key) => `unknown bodies[0].${key}`));
  });

  it('5: 太さと硬さは、どちらも弦の 2 本のときだけ未対応。中の値と、その弦のほかの項目は調べず、もう片方の弦は調べる（DEF-06、設計書 8.5）', () => {
    for (const value of [1, null, 'x', {}]) {
      expect(faults(instrument([string({ stiffness: value, length: 9, extra: 1 }), string({ tension: 9 })]))).toEqual(['unsupported bodies[0].stiffness', 'range bodies[1].tension']);
      expect(faults(instrument([string(), string({ diameter: value, length: 9 })]))).toEqual(['unsupported bodies[1].diameter']);
    }
    // 片方が弦でないときや、3 本のときは、1 本の弦と同じに調べてから、組み合わせを知らせる
    expect(faults(instrument([wire({ length: 9 }), pipe()]))).toEqual(['range bodies[0].length', 'unsupported bodies']);
    expect(faults(instrument([wire(), { type: 'cone' }]))).toEqual(['unsupported bodies[1].type']);
    expect(faults(instrument([wire(), string(), string()]))).toEqual(['unsupported bodies']);
    const paired = parseDefinition(instrument([wire(), string()]));
    expect(!paired.ok && new Set(paired.diagnostics.map(({ message }) => message))).toEqual(new Set(['2 本の弦では、太さと硬さは、まだ変えられません。']));
  });

  it('5・6: 太さか硬さの項目があれば、中の値を見ずに、新しい書き方とみなす。線密度もあれば、どちらか 1 つにする（P74、設計書 8.5）', () => {
    expect(bodyFaults(string({ stiffness: 1, length: 9, extra: 1 }))).toEqual(['range bodies[0].length', 'value bodies[0].density', 'missing bodies[0].diameter', 'fixed bodies[0].stiffness', 'unknown bodies[0].extra']);
    for (const density of [0.986, 6, null, 'x']) expect(bodyFaults(wire({ density }))).toEqual(['value bodies[0].density']);
    expect(bodyFaults(wire({ diameter: 'x', stiffness: 1, pluck: 0 }))).toEqual(['type bodies[0].diameter', 'fixed bodies[0].stiffness', 'type bodies[0].pluck']);
    expect(bodyFaults(wire({ diameter: undefined, stiffness: undefined }))).toEqual(['type bodies[0].diameter', 'type bodies[0].stiffness']);
  });

  it('5・6: tap と blow は、中の値を見ずに、項目があるかどうかで選ぶ。両方あれば、2 つの中は調べず、ほかの項目は調べる（設計書 7.6）', () => {
    const { tap } = pipe();
    for (const [one, other] of [[tap, blown().blow], [null, blown().blow], [tap, null], [undefined, undefined], [{}, 1]]) {
      expect(bodyFaults(pipe({ tap: one, blow: other }))).toEqual(['value bodies[0].blow']);
      expect(bodyFaults(pipe({ tap: one, blow: other, length: 9, extra: 1 }))).toEqual(['range bodies[0].length', 'value bodies[0].blow', 'unknown bodies[0].extra']);
    }
    for (const value of [null, 1, 'x', []]) expect(bodyFaults(blown(100, { blow: value }))).toEqual(['type bodies[0].blow']);
    expect(bodyFaults(blown(100, { blow: {} }))).toEqual(['pressure', 'duration', 'distance', 'thickness', 'offset', 'ratio'].map((key) => `missing bodies[0].blow.${key}`));
    expect(bodyFaults(blown(100, { blow: { ...(blown().blow as Json), extra: 1 } }))).toEqual(['unknown bodies[0].blow.extra']);
  });

  it('6・7: 1 つの共鳴体の誤りは、項目の表の順、知らない項目の順にまとめて返す', () => {
    const wrongString = { z: 1, pluck: { depth: 1, height: 4, at: 'x' }, damping: 0, decay: false, density: 1, tension: null, length: 9, type: 'string', a: 1 };
    expect(bodyFaults(wrongString)).toEqual([
      'range bodies[0].length', 'type bodies[0].tension', 'fixed bodies[0].density', 'type bodies[0].decay', 'fixed bodies[0].damping',
      'type bodies[0].pluck.at', 'fixed bodies[0].pluck.height', 'unknown bodies[0].z', 'unknown bodies[0].a', 'unknown bodies[0].pluck.depth',
    ]);
    expect(bodyFaults({ type: 'pipe', tension: 1, left: 'shut', tap: 0, endCorrection: 0 })).toEqual([
      'missing bodies[0].length', 'value bodies[0].left', 'missing bodies[0].temperature', 'missing bodies[0].radius', 'type bodies[0].endCorrection',
      'missing bodies[0].decay', 'missing bodies[0].damping', 'type bodies[0].tap', 'unknown bodies[0].tension',
    ]);
  });

  it('6: pluck と tap がオブジェクトでなければ、その中は調べない', () => {
    for (const value of [null, [], 1]) {
      expect(bodyFaults(string({ pluck: value }))).toEqual(['type bodies[0].pluck']);
      expect(bodyFaults(pipe({ tap: value }))).toEqual(['type bodies[0].tap']);
    }
    expect(bodyFaults(string({ pluck: {} }))).toEqual(['missing bodies[0].pluck.at', 'missing bodies[0].pluck.height']);
  });

  it('8: 弦と管、管 2 本、3 つ以上は、組み合わせの未対応 1 件。項目の誤りがあっても、最後に知らせる', () => {
    for (const bodies of [[string(), pipe()], [pipe(), string()], [pipe(), pipe()], [string(), string(), string()]]) {
      expect(faults(instrument(bodies))).toEqual(['unsupported bodies']);
    }
    expect(faults(instrument([string({ length: 9 }), pipe({ extra: 1 })]))).toEqual(['range bodies[0].length', 'unknown bodies[1].extra', 'unsupported bodies']);
    // 種類の分からないものや、まだ鳴らせない項目があれば、組み合わせは調べない
    expect(faults(instrument([pipe(), pipe({ holes: 1 })]))).toEqual(['unsupported bodies[1].holes']);
    expect(faults(instrument([null, pipe(), string({ type: 'x' })]))).toEqual(['type bodies[0]', 'value bodies[2].type']);
  });

  it('1 つの場所の知らせは 1 件まで。名前に記号のある項目も、ほかの場所と区別する', () => {
    expect(faults(read('{"format":"acoustic-lens-instrument","version":1,"name":"x","bodies":[],"bodies[0].length":1,"__proto__":1,"":1}'))).toEqual([
      'unknown ["bodies[0].length"]', 'unknown __proto__', 'unknown [""]', 'range bodies',
    ]);
    const both = bodyFaults(string({ 'pluck.at': 1, pluck: { at: 1, height: 3 } }));
    expect(both).toEqual(['range bodies[0].pluck.at', 'unknown bodies[0]["pluck.at"]']);
  });

  it('知らせには、空でない理由が付く', () => {
    const result = parseDefinition(instrument([string({ length: 9, density: 1, extra: 1 }), pipe({ left: 'x', tap: 1, endCorrection: 1 }), { type: 'cone' }], { name: '' }));
    const messages = result.ok ? [] : result.diagnostics.map(({ message }) => message);
    expect(messages).toHaveLength(8);
    for (const message of messages) expect(message).toMatch(/。$/);
    expect(messages).toContain('0.2 以上 1.5 以下にしてください。');
    expect(messages).toContain('標準の値 0.986 だけを使えます。');
    expect(messages).toContain('"open" か "closed" にしてください。');
  });
});

describe('項目の型と範囲（DEF-07）', () => {
  const inside = (body: (changes: Json) => Json, key: string, value: unknown): Json => {
    const [outer = '', inner] = key.split('.');
    return inner === undefined ? body({ [outer]: value }) : body({ [outer]: { ...(body({})[outer] as Json), [inner]: value } });
  };

  it.each<[string, (changes: Json) => Json, string, number, number, number, number]>([
    // すぐ外の値は、端の隣の浮動小数の数
    ['弦の長さ', string, 'length', 0.2, 1.5, 0.19999999999999998, 1.5000000000000002],
    ['張力', string, 'tension', 20, 150, 19.999999999999996, 150.00000000000003],
    ['弦の減り方', string, 'decay', 1, 10, 0.9999999999999999, 10.000000000000002],
    ['弦の太さ', wire, 'diameter', 0.4, 1.2, 0.39999999999999997, 1.2000000000000002],
    ['弾く位置', string, 'pluck.at', 5, 50, 4.999999999999999, 50.00000000000001],
    ['管の長さ', pipe, 'length', 0.2, 1.5, 0.19999999999999998, 1.5000000000000002],
    ['気温', pipe, 'temperature', -10, 40, -10.000000000000002, 40.00000000000001],
    ['管の半径', pipe, 'radius', 5, 20, 4.999999999999999, 20.000000000000004],
    ['管の減り方', pipe, 'decay', 0.2, 10, 0.19999999999999998, 10.000000000000002],
    ['吹く強さ', (changes) => blown(100, changes), 'blow.pressure', 20, 1200, 19.999999999999996, 1200.0000000000002],
  ])('%s の、端の値と、そのすぐ外', (_, body, key, min, max, below, above) => {
    expect([below < min, above > max]).toEqual([true, true]);
    for (const value of [min, max]) expect(bodyFaults(inside(body, key, value)), String(value)).toEqual([]);
    for (const value of [below, above, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NaN]) expect(bodyFaults(inside(body, key, value)), String(value)).toEqual([`range bodies[0].${key}`]);
    for (const value of ['1', true, [], {}]) expect(bodyFaults(inside(body, key, value)), String(value)).toEqual([`type bodies[0].${key}`]);
  });

  it.each<[string, (changes: Json) => Json, string, number]>([
    ['線密度', string, 'density', 0.986],
    ['弦の damping', string, 'damping', 0.06],
    ['引っぱる高さ', string, 'pluck.height', 3],
    ['弦の硬さ', wire, 'stiffness', 207],
    ['管の damping', pipe, 'damping', 0.1],
    ['たたく波の長さ', pipe, 'tap.duration', 0.5],
    ['たたく波の強さ', pipe, 'tap.pressure', 100],
    ...(['duration', 'distance', 'thickness', 'offset', 'ratio'] as const).map((key): [string, (changes: Json) => Json, string, number] => [`息の ${key}`, (changes) => blown(100, changes), `blow.${key}`, (blown().blow as Record<string, number>)[key]!]),
  ])('%s は、標準の値だけ', (_, body, key, standard) => {
    expect(bodyFaults(inside(body, key, standard))).toEqual([]);
    for (const value of [standard * 1.01, 0, -standard]) expect(bodyFaults(inside(body, key, value))).toEqual([`fixed bodies[0].${key}`]);
    expect(bodyFaults(inside(body, key, Number.POSITIVE_INFINITY))).toEqual([`range bodies[0].${key}`]);
    expect(bodyFaults(inside(body, key, String(standard)))).toEqual([`type bodies[0].${key}`]);
  });

  it('null を書けるのは、decay と、弦の stiffness だけ', () => {
    for (const body of [string, wire, pipe]) {
      for (const key of ['decay', ...(body === wire ? ['stiffness'] : [])]) expect(bodyFaults(body({ [key]: null }))).toEqual([]);
      for (const key of Object.keys(body()).filter((name) => name !== 'decay' && name !== 'stiffness')) expect(bodyFaults(body({ [key]: null })), key).toEqual([`type bodies[0].${key}`]);
    }
    for (const key of ['at', 'height']) expect(bodyFaults(inside(string, `pluck.${key}`, null))).toEqual([`type bodies[0].pluck.${key}`]);
    for (const key of ['duration', 'pressure']) expect(bodyFaults(inside(pipe, `tap.${key}`, null))).toEqual([`type bodies[0].tap.${key}`]);
  });

  it('項目は、どれも必須', () => {
    for (const body of [string(), wire(), pipe()]) for (const key of Object.keys(body)) expect(bodyFaults(without(body, key)), key).toEqual([`missing bodies[0].${key}`]);
  });

  it('左の端と、開口端補正', () => {
    for (const left of ['Open', '', 'half']) expect(bodyFaults(pipe({ left }))).toEqual(['value bodies[0].left']);
    expect(bodyFaults(pipe({ left: true }))).toEqual(['type bodies[0].left']);
    expect(bodyFaults(pipe({ endCorrection: true }))).toEqual([]);
    for (const endCorrection of [0, 1, 'true']) expect(bodyFaults(pipe({ endCorrection }))).toEqual(['type bodies[0].endCorrection']);
  });

  it('名前は 1〜60 文字。絵文字も 1 文字と数える', () => {
    for (const name of ['弦', 'あ'.repeat(60), '🎸'.repeat(60)]) expect(faults(instrument([string()], { name }))).toEqual([]);
    for (const name of ['', '🎸'.repeat(61)]) expect(faults(instrument([string()], { name }))).toEqual(['range name']);
    expect(faults(instrument([string()], { name: 1 }))).toEqual(['type name']);
  });

  it('読んだ時点で端の値と同じ数になる書き方は、端の値として扱う', () => {
    const text = JSON.stringify(instrument([string({ length: 0.2 })])).replace('"length":0.2', '"length":0.199999999999999999');
    expect(text).toContain('0.199999999999999999');
    expect(faults(read(text))).toEqual([]);
  });

  it('誤りがとても多くても、例外にせず、全部を知らせる（DEF-04）', () => {
    const many = 150_000;
    const extra = Object.fromEntries(Array.from({ length: many }, (_, i) => [`x${i}`, 1]));
    expect(faults(instrument(Array(many).fill(null)))).toHaveLength(many);
    expect(faults(instrument([string(extra)]))).toHaveLength(many);
    expect(faults(instrument([string({ pluck: { at: 23, height: 3, ...extra } })]))).toHaveLength(many);
    for (const changes of [extra, { ...extra, bodies: 1 }, { ...extra, bodies: [] }]) expect(faults(instrument([string()], changes)).length).toBeGreaterThanOrEqual(many);
    expect(faults(without(instrument([string()], extra), 'bodies'))).toHaveLength(many + 1);
    expect(faults(instrument(Array(many).fill(string())))).toEqual(['unsupported bodies']);
  });
});
