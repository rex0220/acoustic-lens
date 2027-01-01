import { describe, expect, it } from 'vitest';
import { type InstrumentDefinition, isStiff, kindOf, LIMITS, parseInstrument } from '../src/engine';
import { type SampleId, SAMPLES } from '../src/samples';
import { applied, BASES, type Choice, chosenIn, type Difference, differencesOf, HOWS, isSameInstrument, isSwitch, kindAfter, KINDS, limitOf, type NumberKey, SETTING_KEYS, settingsOf, standardOf, turned } from '../src/share/settings';
import { TEXTS } from '../src/text';
import { LONGEST, readNumber, settingName, settingText, sliderText, writeNumber } from '../src/text/settings';
import { blown, pipe, string, wire } from './helpers';

// 組み替えられる値（UI-12・UI-13、DEF-07。設計書 5.11・5.12・7.6・8.5）

const sample = (id: SampleId): InstrumentDefinition => structuredClone(SAMPLES[id]) as unknown as InstrumentDefinition;
const IDS = Object.keys(SAMPLES) as SampleId[];
const isPlayable = (definition: InstrumentDefinition): boolean => parseInstrument(definition).ok;
const numbersOf = (definition: InstrumentDefinition): NumberKey[] => SETTING_KEYS.filter((key): key is NumberKey => !isSwitch(key) && settingsOf(definition)[key] !== undefined);

describe('値の取り出しと当てはめ', () => {
  it('種類ごとに、使う値だけを取り出す。並びは、共有 URL と同じ', () => {
    expect(SETTING_KEYS).toEqual(['length', 'tension', 'tension2', 'at', 'temperature', 'radius', 'correction', 'decay', 'blow', 'diameter', 'stiff']);
    expect(settingsOf(sample('string-1'))).toEqual({ length: 0.65, tension: 80.65, at: 23, decay: 4, diameter: 0.4, stiff: false });
    expect(settingsOf(sample('thick-string-1'))).toEqual({ length: 0.65, tension: 80.65, at: 23, decay: 4, diameter: 1, stiff: false });
    expect(settingsOf(sample('stiff-short-1'))).toEqual({ length: 0.65, tension: 37.5, at: 23, decay: 4, diameter: 1, stiff: true });
    expect(settingsOf(sample('beats-1'))).toEqual({ length: 0.325, tension: 80.65, tension2: 81.753, at: 50, decay: 4 });
    expect(settingsOf(sample('closed-pipe-1'))).toEqual({ length: 0.39, temperature: 20, radius: 10, correction: false, decay: 0.5 });
    expect(settingsOf(sample('blow-closed-strong-1'))).toEqual({ length: 0.39, temperature: 20, radius: 10, correction: false, decay: 0.5, blow: 500 });
  });
  it('当てはめると、その値だけが替わる。元の定義は変えず、使わない名前は読まない', () => {
    for (const id of IDS) {
      const definition = sample(id);
      expect(applied(definition, {})).toEqual(definition);
      expect(applied(definition, settingsOf(definition))).toEqual(definition);
      const next = applied(definition, { length: 0.5, decay: null, ...(kindOf(definition) === 'open' ? { tension: 99, at: 7 } : {}) });
      expect(settingsOf(next)).toEqual({ ...settingsOf(definition), length: 0.5, decay: null });
      expect(definition).toEqual(SAMPLES[id]);
      expect(isPlayable(next)).toBe(true);
    }
    expect(applied(sample('open-pipe-1'), { temperature: 30, radius: 12, correction: true, blow: 300 }).bodies).toEqual([pipe({ temperature: 30, radius: 12, endCorrection: true })]);
    expect(applied(sample('blow-open-1'), { temperature: 30, blow: 300 }).bodies).toEqual([blown(300, { temperature: 30 })]);
  });
  it('弦が 2 本なら、張力は 1 本ずつ、ほかは 2 本に同じ値が入る', () => {
    const next = applied(sample('beats-1'), { length: 0.4, tension: 60, tension2: 61.5, at: 30, decay: 2 });
    const both = { length: 0.4, decay: 2, pluck: { at: 30, height: 3 } };
    expect(next.bodies).toEqual([string({ ...both, tension: 60 }), string({ ...both, tension: 61.5 })]);
  });
});

describe('太さと硬さ（UI-12、DEF-02、設計書 8.5）', () => {
  const plain = sample('string-1');
  it('太さか硬さを替えると、太さを書く書き方になる。線密度は書かない。どちらも標準に戻すと、いままでの書き方に戻る', () => {
    const made = (changes: Parameters<typeof applied>[1], from = plain) => applied(from, changes).bodies;
    expect(made({ diameter: 1 })).toEqual([wire({ stiffness: null })]);
    expect(made({ stiff: true })).toEqual([wire({ diameter: 0.4 })]);
    expect(made({ diameter: 1, stiff: true })).toEqual([wire()]);
    for (const body of [made({ diameter: 1 }), made({ stiff: true })].flat()) expect([Object.hasOwn(body, 'density'), Object.hasOwn(body, 'diameter'), Object.hasOwn(body, 'stiffness')]).toEqual([false, true, true]);
    for (const id of ['thick-string-1', 'stiff-string-1'] as const) {
      const [back] = made({ diameter: 0.4, stiff: false }, sample(id));
      expect(back).toEqual(string());
      expect([Object.hasOwn(back, 'density'), Object.hasOwn(back, 'diameter'), Object.hasOwn(back, 'stiffness')]).toEqual([true, false, false]);
    }
    // 0.4 mm で硬さ無しを、新しい書き方で書いたものも、同じ弦とみなす
    const written = { ...plain, bodies: [wire({ diameter: 0.4, stiffness: null })] } as unknown as InstrumentDefinition;
    expect([isSameInstrument(written, plain), applied(written, {}).bodies, differencesOf(written)]).toEqual([true, [string()], []]);
  });
  it('ほかの値は、そのまま残る。太さと硬さも、ほかの値を替えても残る', () => {
    const changes = { length: 0.5, tension: 60, at: 11, decay: null };
    for (const thickness of [{ diameter: 1.2, stiff: true }, { diameter: 0.7, stiff: false }, { diameter: 0.4, stiff: true }]) {
      for (const order of [[changes, thickness], [thickness, changes]]) {
        const made = order.reduce((definition, each) => applied(definition, each), plain);
        expect(settingsOf(made)).toEqual({ ...changes, ...thickness });
        expect([isPlayable(made), isStiff(made)]).toEqual([true, thickness.stiff]);
      }
    }
  });
  it('弦 2 本と管では、太さと硬さを読まない。「標準と違う値」にも出ない。弦から管へ替えて戻すと、標準の弦から', () => {
    for (const id of ['beats-1', 'open-pipe-1', 'blow-closed-1'] as const) {
      expect(applied(sample(id), { diameter: 1, stiff: true })).toEqual(sample(id));
      for (const values of [settingsOf(sample(id)), standardOf(sample(id))]) expect([values.diameter, values.stiff]).toEqual([undefined, undefined]);
    }
    expect(turned(turned(sample('stiff-string-1'), 'open'), 'string')).toEqual(SAMPLES['string-1']);
    expect(turned(sample('stiff-short-1'), 'string').bodies).toEqual(sample('stiff-short-1').bodies);
  });
});

describe('弦 2 本の減り方（1D-03）', () => {
  it('どう組み替えても、2 本で同じ。鳴り終わりの理由と、減り方の文は、これを前提にしている', () => {
    const losses = ({ bodies }: InstrumentDefinition): unknown[] => bodies.map(({ decay, damping }) => [decay, damping]);
    let pairs = 0;
    for (const id of IDS) for (const first of [sample(id), ...[...KINDS, ...HOWS].map((choice) => turned(sample(id), choice))]) {
      for (const changes of [{}, { decay: 1 }, { decay: null }, { tension: 20, tension2: 150, decay: 10 }, { length: 0.2, at: 5 }]) {
        const [one, ...others] = losses(applied(first, changes));
        for (const other of others) expect(other).toEqual(one);
        pairs += others.length;
      }
    }
    expect(pairs).toBeGreaterThanOrEqual(5);
  });
});

describe('値の範囲（DEF-07）', () => {
  it('画面の範囲の端は、どれも定義の検査に通り、すぐ外は通らない', () => {
    for (const id of ['string-1', 'beats-1', 'open-pipe-1', 'closed-pipe-1', 'blow-open-1', 'blow-closed-1', 'thick-string-1', 'stiff-string-1'] as const) {
      const definition = sample(id);
      const keys = numbersOf(definition);
      expect(keys.length).toBeGreaterThanOrEqual(4);
      for (const key of keys) {
        const { min, max } = limitOf(definition, key);
        for (const value of [min, max]) expect(isPlayable(applied(definition, { [key]: value })), `${id} ${key} ${value}`).toBe(true);
        for (const value of [min - 1e-9, max + 1e-9]) expect(isPlayable(applied(definition, { [key]: value })), `${id} ${key} ${value}`).toBe(false);
      }
    }
  });
  it('値は、要件のとおり', () => {
    expect(LIMITS).toEqual({
      string: { length: { min: 0.2, max: 1.5 }, tension: { min: 20, max: 150 }, at: { min: 5, max: 50 }, decay: { min: 1, max: 10 }, diameter: { min: 0.4, max: 1.2 } },
      pipe: { length: { min: 0.2, max: 1.5 }, temperature: { min: -10, max: 40 }, radius: { min: 5, max: 20 }, decay: { min: 0.2, max: 10 }, blow: { min: 20, max: 1200 } },
    });
  });
});

describe('種類の変更（UI-12・UI-13）', () => {
  it('開管と閉管の間では、ほかの値を引き継ぐ。弦と管の間では、標準から始める', () => {
    const open = applied(sample('open-pipe-1'), { length: 0.7, temperature: 5, radius: 8, correction: true, decay: null });
    const closed = turned(open, 'closed');
    expect([kindOf(closed), settingsOf(closed)]).toEqual(['closed', settingsOf(open)]);
    expect(turned(closed, 'open')).toEqual(open);
    expect(turned(open, 'string')).toEqual(SAMPLES['string-1']);
    for (const kind of ['open', 'closed'] as const) expect(turned(applied(sample('string-1'), { length: 1 }), kind)).toEqual(SAMPLES[BASES[kind]]);
  });
  it('弦 2 本から弦にすると、1 本目の値を引き継ぐ', () => {
    const one = turned(applied(sample('beats-1'), { tension: 70, at: 12 }), 'string');
    expect([kindOf(one), settingsOf(one)]).toEqual(['string', { length: 0.325, tension: 70, at: 12, decay: 4, diameter: 0.4, stiff: false }]);
  });
  it('どの定義からどの種類へ替えても、鳴らせる定義になる', () => {
    for (const id of IDS) for (const choice of [...KINDS, ...HOWS]) {
      const next = turned(sample(id), choice);
      expect([kindOf(next), isPlayable(next)]).toEqual([kindAfter(sample(id), choice), true]);
    }
  });
  it('同じかどうかは、種類と、組み替えられる値だけで決める。名前は見ない', () => {
    expect(isSameInstrument(sample('string-1'), { ...sample('string-1'), name: '別の名前' })).toBe(true);
    for (const one of IDS) for (const other of IDS) expect(isSameInstrument(sample(one), sample(other))).toBe(one === other);
  });
});

describe('鳴らし方の変更（UI-12・UI-13、設計書 7.6 の表）', () => {
  const tapped = applied(sample('open-pipe-1'), { length: 0.7, temperature: 5, radius: 8, correction: true, decay: null });
  const blowing = applied(sample('blow-open-1'), { length: 0.7, temperature: 5, radius: 8, correction: true, decay: null, blow: 640 });
  it('いまの種類と鳴らし方。弦には、鳴らし方が無い', () => {
    expect(IDS.map((id) => chosenIn(sample(id)))).toEqual([
      { kind: 'string', how: null }, { kind: 'open', how: 'tap' }, { kind: 'closed', how: 'tap' }, { kind: 'string', how: null }, { kind: 'string', how: null }, { kind: null, how: null },
      { kind: 'open', how: 'blow' }, { kind: 'open', how: 'blow' }, { kind: 'closed', how: 'blow' }, { kind: 'closed', how: 'blow' },
      ...Array<unknown>(4).fill({ kind: 'string', how: null }),
    ]);
  });
  it('押した後の種類は、表のとおり', () => {
    const wanted: Record<Choice, readonly string[]> = {
      // 弦、開管、閉管、吹く開管、吹く閉管から
      string: ['string', 'string', 'string', 'string', 'string'],
      open: ['open', 'open', 'open', 'blown-open', 'blown-open'],
      closed: ['closed', 'closed', 'closed', 'blown-closed', 'blown-closed'],
      tap: ['string', 'open', 'closed', 'open', 'closed'],
      blow: ['string', 'blown-open', 'blown-closed', 'blown-open', 'blown-closed'],
    };
    const from = (['string-1', 'open-pipe-1', 'closed-pipe-1', 'blow-open-1', 'blow-closed-1'] as const).map(sample);
    for (const [choice, kinds] of Object.entries(wanted)) expect([choice, from.map((each) => kindAfter(each, choice as Choice))]).toEqual([choice, kinds]);
  });
  it('たたく・吹くを替えても、ほかの値は引き継ぐ。吹く強さは、標準の 100 Pa から。たたくに戻すと、無くなる', () => {
    expect(settingsOf(turned(tapped, 'blow'))).toEqual({ ...settingsOf(tapped), blow: 100 });
    expect(turned(turned(tapped, 'blow'), 'tap')).toEqual(tapped);
    const { blow: _, ...rest } = settingsOf(blowing);
    expect(settingsOf(turned(blowing, 'tap'))).toEqual(rest);
    expect(settingsOf(turned(turned(blowing, 'tap'), 'blow'))).toEqual({ ...rest, blow: 100 });
  });
  it('吹いたまま左の端を替えると、吹く強さも引き継ぐ。弦へ移ると標準から、弦から管へは「たたく」', () => {
    expect(settingsOf(turned(blowing, 'closed'))).toEqual(settingsOf(blowing));
    expect(turned(turned(blowing, 'closed'), 'open')).toEqual(blowing);
    expect(turned(blowing, 'string')).toEqual(SAMPLES['string-1']);
    expect(turned(turned(blowing, 'string'), 'open')).toEqual(SAMPLES['open-pipe-1']);
  });
});

describe('標準と違う値（UI-12）', () => {
  it('弦は標準の弦、管は、標準の、たたく開管と比べる。吹く強さは、標準の 100 Pa と比べる', () => {
    const wanted: Record<SampleId, Difference[]> = { 'string-1': [], 'open-pipe-1': [], 'closed-pipe-1': ['left'], 'pluck-end-1': ['at'], 'pluck-middle-1': ['at'], 'beats-1': ['pair', 'length', 'tension2', 'at'], 'blow-open-1': ['how'], 'blow-open-strong-1': ['how', 'blow'], 'blow-closed-1': ['left', 'how'], 'blow-closed-strong-1': ['left', 'how', 'blow'], 'thick-string-1': ['diameter'], 'stiff-string-1': ['diameter', 'stiff'], 'stiff-long-1': ['length', 'tension', 'diameter', 'stiff'], 'stiff-short-1': ['tension', 'diameter', 'stiff'] };
    expect(Object.fromEntries(IDS.map((id) => [id, differencesOf(sample(id))]))).toEqual(wanted);
  });
  it('いちばん多くて 8 つ。1 つずつ標準に戻すと、そのぶんだけ減り、最後は無くなる', () => {
    const cases: readonly (readonly [InstrumentDefinition, Difference[]])[] = [
      [applied(sample('beats-1'), { tension: 70, decay: 3 }), ['pair', 'length', 'tension', 'tension2', 'at', 'decay']],
      [applied(sample('closed-pipe-1'), { length: 0.5, temperature: 0, radius: 6, correction: true, decay: null }), ['left', 'length', 'temperature', 'radius', 'correction', 'decay']],
      [applied(sample('blow-closed-1'), { length: 0.5, temperature: 0, radius: 6, correction: true, decay: null, blow: 700 }), ['left', 'how', 'length', 'temperature', 'radius', 'correction', 'decay', 'blow']],
      [applied(sample('stiff-long-1'), { at: 9, decay: null }), ['length', 'tension', 'at', 'decay', 'diameter', 'stiff']],
    ];
    for (const [first, wanted] of cases) {
      let definition = first;
      expect(differencesOf(definition)).toEqual(wanted);
      for (const key of wanted.filter((each) => each !== 'pair' && each !== 'left' && each !== 'how')) {
        const before = differencesOf(definition);
        definition = applied(definition, { [key]: standardOf(definition)[key as NumberKey] });
        expect(differencesOf(definition)).toEqual(before.filter((each) => each !== key));
      }
    }
  });
});

describe('値の書き方と読み方（5.11）', () => {
  const WIDE = { min: -1e9, max: 1e9 };
  it('丸めず、指数の形にもせずに書く。読み戻すと同じ値になる', () => {
    expect([0.65, 80.65, 81.753, 23, -10, 0, 0.1 + 0.2, 1e-7, 1.5e21, 100].map(writeNumber)).toEqual(['0.65', '80.65', '81.753', '23', '−10', '0', '0.30000000000000004', '0.0000001', '1500000000000000000000', '100']);
    for (let i = 1; i <= 2000; i++) {
      const value = (Math.sin(i * 12.9898) * 43758.5453) % 1 * 10 ** ((i % 9) - 4);
      expect(readNumber(writeNumber(value), WIDE)).toBe(value);
    }
  });
  it('範囲の中の数は、ふつう 22 文字までで書ける（1E-02）', () => {
    const limits = Object.values(LIMITS).flatMap((each) => Object.values(each));
    let longest = 0;
    for (let i = 1; i <= 5000; i++) for (const limit of limits) {
      const value = limit.min + (limit.max - limit.min) * Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) ** 3;
      const written = writeNumber(value);
      longest = Math.max(longest, written.length);
      expect(readNumber(written, limit)).toBe(value);
    }
    expect(longest).toBeGreaterThan(17); // 前の 12 文字では、切れて別の数になる
    expect(longest).toBeLessThanOrEqual(22);
  });
  it('32 文字より長い数は、切らずに断る。0 に近い気温だけが、そうなる（1S-02）', () => {
    const { temperature } = LIMITS.pipe;
    expect([1e-30, 1e-31, -1e-30, 1.2345678901234567e-14].map((value) => [writeNumber(value).length, readNumber(writeNumber(value), temperature)])).toEqual([[32, 1e-30], [33, 'long'], [33, 'long'], [32, 1.2345678901234567e-14]]);
    // 前後の空白は数えない。途中で切ると、別の値になるもの
    expect([`${' '.repeat(40)}20 `, `${'0'.repeat(30)}20`, `${'0'.repeat(31)}20`, `20.${'0'.repeat(29)}`, `20.${'0'.repeat(30)}`, `20.${'0'.repeat(30)} 度`].map((written) => readNumber(written, temperature))).toEqual([20, 20, 'long', 20, 'long', 'long']);
    expect(LONGEST).toBe(32);
    // ほかの値は、範囲が 0 を含まない
    expect(Object.values(LIMITS).flatMap((each) => Object.entries(each)).filter(([, { min, max }]) => min <= 0 && max >= 0).map(([name]) => name)).toEqual(['temperature']);
  });
  it('全角の数字と、いろいろな負の符号を読む。数でないものと、範囲の外は読まない', () => {
    const limit = { min: -10, max: 40 };
    expect(['２０．５', ' 7 ', '−3', '－3', 'ー3', '-3', '.5', '5.', '-0'].map((written) => readNumber(written, limit))).toEqual([20.5, 7, -3, -3, -3, -3, 0.5, 5, 0]);
    expect(Object.is(readNumber('-0', limit), 0)).toBe(true);
    expect(['', ' ', '-', '.', '1e1', '1,0', '20℃', 'NaN', 'Infinity', '0x10', '+5', '1 2', '40.0000001', '-10.1'].map((written) => readNumber(written, limit))).toEqual(Array(14).fill('outside'));
    expect([readNumber('40', limit), readNumber('-10', limit)]).toEqual([40, -10]);
  });
  it('名前と単位を付ける。弦が 2 本なら、張力に、何本目かを付ける', () => {
    const { ja, en } = TEXTS;
    const all = { ...settingsOf(sample('thick-string-1')), ...settingsOf(sample('beats-1')), ...settingsOf(applied(sample('blow-open-1'), { decay: null })) };
    expect(SETTING_KEYS.map((key) => settingText(key, all, ja))).toEqual(['0.39 m', '80.65 N', '81.753 N', '50%', '20 ℃', '10 mm', '無', '減らない', '100 Pa', '1 mm', '無']);
    expect(SETTING_KEYS.map((key) => settingText(key, { ...all, decay: 0.5, correction: true, diameter: 0.45, stiff: true }, en))).toEqual(['0.39 m', '80.65 N', '81.753 N', '50%', '20 °C', '10 mm', 'On', '0.5 s', '100 Pa', '0.45 mm', 'On']);
    expect([settingName('tension', 'string', ja), settingName('tension', 'strings', ja), settingName('tension2', 'strings', ja)]).toEqual(['張力', '1 本目の張力', '2 本目の張力']);
    expect([sliderText('length', 0.65, ja), sliderText('at', 23, ja), sliderText('at', 23.46, ja)]).toEqual(['0.650 m', '23%', '23.5%']);
  });
});
