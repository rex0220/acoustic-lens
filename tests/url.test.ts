import { describe, expect, it } from 'vitest';
import { type InstrumentDefinition, type Kind, kindOf, LIMITS, nextMark, shapeOf, type stateAt, type StepUnit, tickAt } from '../src/engine';
import { type SampleId, SAMPLES } from '../src/samples';
import { FIGURES, FIRST_LOOK, type Look, OVERTONES, SPANS, TABS, UNITS } from '../src/share/look';
import { applied, BASES, HOWS, isSwitch, KINDS, limitOf, SETTING_KEYS, type SettingKey, settingsOf } from '../src/share/settings';
import { decodeShare, encodeShare, MAX_LENGTH, type Shared, type SharedInstrument } from '../src/share/url';
import { LONGEST, readNumber, writeNumber } from '../src/text/settings';
import { openedFrom, openIn, sharedFrom } from '../src/ui/model/opened';
import { adjusted, turnedInto } from '../src/ui/model/rebuild';
import { type Source, sourceOf } from '../src/ui/model/source';
import { randomFrom } from './audio/helpers';
import { stateOf } from './helpers';
import { studio } from './studio';

// 共有 URL の書き方と検査（SHR-01〜05。設計書 5.12）。画面での開き方とコピーは、ui/share.test.tsx

const IDS = Object.keys(SAMPLES) as SampleId[];
const sample = (id: SampleId): Source => sourceOf(SAMPLES[id], id);
const plain = (base: SampleId): SharedInstrument => ({ base, definition: SAMPLES[base] as unknown as InstrumentDefinition });
const FIRST: Shared = { after: plain('string-1'), before: null, side: 'after', seconds: 0, look: FIRST_LOOK, unit: 'eighth' };
const read = (text: string): Shared => {
  const result = decodeShare(text);
  if (!result.ok) throw new Error(`${result.problem}: ${text}`);
  return result.shared;
};
const problem = (text: string): string => {
  const result = decodeShare(text);
  return result.ok ? 'ok' : result.problem;
};

describe('書き方（SHR-01・SHR-03・SHR-04）', () => {
  it('初めのものは、短く書く', () => {
    expect(encodeShare(FIRST)).toBe('v=1&e=string-1');
    expect(read('v=1&e=string-1')).toEqual(FIRST);
  });
  it('設計書の例。すべての鍵を、決まった順に書く', () => {
    const text = 'v=1&e=closed-pipe-1&set=length:0.5&from=open-pipe-1&fset=length:0.5&t=0.0008569&side=before&fig=wave&only=3&wave=long&tab=compare&len=round-trip';
    const shared = read(text);
    expect(shared).toEqual({
      after: { base: 'closed-pipe-1', definition: applied(plain('closed-pipe-1').definition, { length: 0.5 }) },
      before: { base: 'open-pipe-1', definition: applied(plain('open-pipe-1').definition, { length: 0.5 }) },
      side: 'before', seconds: 0.0008569, look: { figure: 'wave', overtone: 3, span: 'long', tab: 'compare' }, unit: 'round-trip',
    } satisfies Shared);
    expect(encodeShare(shared)).toBe(text);
    const { player } = studio();
    openIn(player, openedFrom(shared));
    expect(encodeShare(sharedFrom(player, shared.look))).toBe(text); // 開いて、すぐコピーしても同じ
  });
  it('違う値を、決まった順に、読み戻すと同じになる、いちばん短い数で書く。「減らない」は none、補正は 1・0', () => {
    const write = (base: SampleId, changes: Parameters<typeof applied>[1]): string => encodeShare({ ...FIRST, after: { base, definition: applied(plain(base).definition, changes) } });
    expect(write('beats-1', { decay: null, at: 12.5, tension2: 0.1 + 81.2, tension: 80, length: 0.4 })).toBe(`v=1&e=beats-1&set=length:0.4,tension:80,tension2:${0.1 + 81.2},at:12.5,decay:none`);
    expect(write('open-pipe-1', { correction: true, temperature: -5, radius: 12 })).toBe('v=1&e=open-pipe-1&set=temperature:-5,radius:12,correction:1');
    expect(write('open-pipe-1', { temperature: 1e-7 })).toBe('v=1&e=open-pipe-1&set=temperature:1e-7');
  });
  it('太さと硬さは、終わりに書く。硬さは 1・0。もとの定義と同じなら書かない（8.5）', () => {
    const write = (base: SampleId, changes: Parameters<typeof applied>[1]): string => encodeShare({ ...FIRST, after: { base, definition: applied(plain(base).definition, changes) } });
    for (const [base, changes, text] of [
      ['string-1', { diameter: 1 }, 'v=1&e=string-1&set=diameter:1'],
      ['string-1', { stiff: true }, 'v=1&e=string-1&set=stiff:1'],
      ['string-1', { stiff: true, diameter: 0.85, decay: null, length: 0.5 }, 'v=1&e=string-1&set=length:0.5,decay:none,diameter:0.85,stiff:1'],
      ['stiff-string-1', {}, 'v=1&e=stiff-string-1'],
      ['stiff-string-1', { stiff: false }, 'v=1&e=stiff-string-1&set=stiff:0'],
      ['stiff-short-1', { diameter: 0.4, stiff: false, tension: 150 }, 'v=1&e=stiff-short-1&set=tension:150,diameter:0.4,stiff:0'],
    ] as const) {
      expect(write(base, changes)).toBe(text);
      const { definition } = read(text).after;
      expect(definition).toEqual(applied(plain(base).definition, changes));
      expect(encodeShare({ ...FIRST, after: { base, definition } })).toBe(text);
    }
    // 0.4 mm・硬さ無しに戻した弦は、いままでの弦と、同じ計算になる
    expect(read('v=1&e=stiff-string-1&set=diameter:0.4,stiff:0').after.definition.bodies).toEqual(SAMPLES['string-1'].bodies);
  });
  it('`set` の順が違っても、意味は同じ', () => {
    expect(read('v=1&e=string-1&set=decay:2,length:0.5')).toEqual(read('v=1&e=string-1&set=length:0.5,decay:2'));
    expect(read('len=tenth&e=string-1&v=1').unit).toBe('tenth');
  });

  const random = randomFrom(20261228);
  const among = <T,>(all: readonly T[]): T => all[random(all.length)]!;
  /** 範囲の中の数。端、きりのよい数、桁の多い数 */
  function numberIn({ min, max }: { min: number; max: number }): number {
    const share = random(1_000_003) / 1_000_002;
    return among([() => min, () => max, () => Math.round((min + (max - min) * share) * 100) / 100, () => min + (max - min) * share, () => Math.min(max, min + share * 1e-9)])();
  }
  /** 画面での組み替えを、でたらめに重ねたもの。`kind` を渡すと、その種類のまま */
  function made(kind: Kind | null = null): Source {
    let source = sample(kind === null ? among(IDS) : BASES[kind]);
    for (let i = random(7); i > 0; i -= 1) {
      if (kind === null && random(4) === 0) source = turnedInto(source, among([...KINDS, ...HOWS]));
      const own = settingsOf(source.definition);
      const key = among(SETTING_KEYS.filter((each) => own[each] !== undefined)) as SettingKey;
      source = adjusted(source, { [key]: isSwitch(key) ? random(2) === 0 : key === 'decay' && random(3) === 0 ? null : numberIn(limitOf(source.definition, key as 'length')) });
    }
    return source;
  }
  const lookOf = (): Look => ({ figure: among(FIGURES), overtone: among([null, ...OVERTONES]), span: among(SPANS), tab: among(TABS) });

  /** 時刻だけの状態。URL に書くのは時刻だけなので、波は求めない。吹く管の波は、時刻 0 から進めるので、1 つに 35 ミリ秒ほどかかる */
  const timeOnly: typeof stateAt = (run, tick) => ({ ok: true, state: { tick, seconds: tick * run.tickSeconds } });
  it('でたらめに組み替えた 2 つ・時刻・見え方で、読み戻すと同じになり、もう一度書くと同じ文字になる。2,000 文字に収まる（SHR-05）', () => {
    let longest = 0;
    const kinds = new Set<string>();
    // 初めに、6 種類 × 「前」が無いか、6 種類の、すべての組。その後は、でたらめに
    const pairs = (Object.keys(BASES) as Kind[]).flatMap((own, _, all) => [null, ...all].map((its) => [own, its] as const));
    for (let i = 0; i < 1500; i += 1) {
      const [after, before] = i < pairs.length ? [made(pairs[i]![0]), pairs[i]![1] && made(pairs[i]![1])] : [made(), random(3) === 0 ? null : made()];
      const side = before !== null && random(2) === 0 ? 'before' : 'after';
      const { run } = side === 'before' ? before! : after;
      const tick = among([0, 1, run.end, run.end - 1, run.roundTrip, random(run.end), random(run.end)]);
      const { player } = studio(after, { read: timeOnly });
      player.open(after, before, { side, tick });
      player.setUnit(among(UNITS));
      const look = lookOf();
      const text = encodeShare(sharedFrom(player, look));
      const shared = read(text);
      const opened = openedFrom(shared);
      expect([opened.after.definition, opened.before?.definition ?? null, opened.after.base, opened.side, opened.tick, opened.look, opened.unit]).toEqual([after.definition, before?.definition ?? null, after.base, side, tick, look, player.unit]);
      expect(encodeShare(shared)).toBe(text);
      longest = Math.max(longest, text.length);
      kinds.add(`${kindOf(after.definition)} ${before === null ? '-' : kindOf(before.definition)}`);
    }
    expect(kinds.size).toBe(42);
    expect(longest).toBeGreaterThan(250);
    expect(`https://rex0220.github.io/acoustic-lens/#`.length + longest).toBeLessThan(600);
  });
  it('どの刻みの時刻も、小数 7 桁の秒から、同じ刻みに戻る', () => {
    for (const source of [sample('string-1'), sample('closed-pipe-1'), adjusted(sample('string-1'), { length: 0.2, tension: 150 }), adjusted(sample('open-pipe-1'), { length: 0.2, temperature: 40 })]) {
      const { run } = source;
      for (let i = 0; i < 3000; i += 1) {
        const tick = i < 300 ? i : random(run.end + 1);
        const { seconds } = read(encodeShare({ ...FIRST, after: source, seconds: tick * run.tickSeconds }));
        if (tickAt(run, seconds) !== tick) throw new Error(`${tick} 刻みに戻りません`);
      }
    }
  });
  it('鳴り終わりを過ぎた秒は、鳴り終わりとして開く。機械による最後の桁の違いで、断らない', () => {
    const { run } = sample('string-1');
    for (const seconds of ['4.0000001', '4.1', '12345']) expect(openedFrom(read(`v=1&e=string-1&t=${seconds}`)).tick).toBe(run.end);
    expect(openedFrom(read('v=1&e=closed-pipe-1&from=string-1&side=before&t=3')).tick).toBeGreaterThan(sample('closed-pipe-1').run.end); // 見ている側の長さで決める
  });
});

describe('検査（SHR-02）', () => {
  const GOOD = 'v=1&e=closed-pipe-1&set=length:0.5&from=open-pipe-1&fset=length:0.5&t=0.0008569&side=before&fig=wave&only=3&wave=long&tab=compare&len=round-trip';
  it.each([
    // 1. 長さ、同じ鍵、版
    ['', 'unreadable'], ['#v=1&e=string-1', 'unreadable'], ['e=string-1', 'unreadable'], ['v=1&v=1&e=string-1', 'unreadable'], ['v=1&e=string-1&e=string-1', 'unreadable'],
    ['v=2', 'newer'], ['v=10&what=ever&e=x', 'newer'], ['v=0&e=string-1', 'unreadable'], ['v=01&e=string-1', 'unreadable'], ['v=1.0&e=string-1', 'unreadable'], ['v=99999&e=string-1', 'unreadable'],
    // 2. 知らない鍵、`from` の無いもの、空の値、`e` が無い
    ['v=1&e=string-1&speed=1', 'unreadable'], ['v=1&e=string-1&', 'unreadable'], ['v=1&e=string-1&fig', 'unreadable'], ['v=1&e=string-1&set=', 'unreadable'], ['v=1&e=string-1&t=', 'unreadable'], ['v=1', 'unreadable'], ['v=1&e=', 'unreadable'],
    ['v=1&e=string-1&side=before', 'unreadable'], ['v=1&e=string-1&fset=length:0.5', 'unreadable'], ['v=1&e=nothing-1&side=before', 'unreadable'],
    // 3. 名前
    ['v=1&e=string-9', 'unknown-sample'], ['v=1&e=toString', 'unknown-sample'], ['v=1&e=__proto__', 'unknown-sample'], ['v=1&e=string', 'unknown-sample'], ['v=1&e=string-1&from=string-9', 'unknown-sample'], ['v=1&e=string-9&set=x', 'unknown-sample'], ['v=1&e=string%2D1', 'unknown-sample'],
    // 4. 値の名前と書き方
    ...['nothing:1', 'length', 'length:', ':0.5', 'length:0.5:1', 'length:0.5,', ',length:0.5', 'length:0.5,length:0.6', 'tension2:80', 'temperature:20', 'correction:1', 'length:0.65', 'length:0.50', 'length:.5', 'length:+0.5', 'length: 0.5', 'length:5e-1', 'length:０.5', 'length:NaN', 'length:Infinity', 'length:none', 'length:true', 'decay:null', 'decay:None', 'at:0x10', '__proto__:1', 'toString:1']
      .map((set) => [`v=1&e=string-1&set=${set}`, 'unreadable'] as const),
    // 太さと硬さ（8.5）。もとの定義と同じ値、1・0 でない硬さ、弦 2 本と管に書いたもの
    ...['diameter:0.4', 'diameter:none', 'stiff:0', 'stiff:2', 'stiff:true', 'stiff:none', 'stiffness:207', 'density:1'].map((set) => [`v=1&e=string-1&set=${set}`, 'unreadable'] as const),
    ...['diameter:1', 'stiff:1'].flatMap((set) => ['stiff-string-1', 'beats-1', 'open-pipe-1', 'blow-open-1'].map((base) => [`v=1&e=${base}&set=${set}`, 'unreadable'] as const)),
    ...['diameter:0.39', 'diameter:1.3', 'diameter:0', 'diameter:1,length:0.1', 'stiff:1,tension:151'].map((set) => [`v=1&e=string-1&set=${set}`, 'out-of-range'] as const),
    ...['tension:80', 'at:10', 'correction:true', 'correction:0', 'correction:2', 'temperature:-0', 'temperature:1e-31', 'temperature:-1e-30', 'temperature:1e-300'].map((set) => [`v=1&e=open-pipe-1&set=${set}`, 'unreadable'] as const),
    ['v=1&e=string-1&from=string-1&fset=length:0.65', 'unreadable'],
    ['v=1&e=string-1&set=length:9,x:1', 'unreadable'], // 書き方が先
    // 5. 値の範囲
    ...['length:0.19', 'length:1.5000000000000002', 'length:-0.5', 'length:0', 'length:1e+21', 'tension:0', 'at:4.9', 'at:50.1', 'decay:0.9', 'decay:0', 'decay:1e-7'].map((set) => [`v=1&e=string-1&set=${set}`, 'out-of-range'] as const),
    ['v=1&e=string-1&from=open-pipe-1&fset=decay:0.1', 'out-of-range'], ['v=1&e=string-1&set=length:9&t=x', 'out-of-range'],
    // 6. 時刻と見え方
    ...['0', '-1', '+1', '1.0', '01', '.5', '1.', '1e-3', '1E3', '0.00000001', '1.23456789', '0.0000001', 'NaN', 'Infinity', '-Infinity', ' 1', '1 ', '1,5', '１', '0x1', '1_0', '99999999999999999999999'].map((t) => [`v=1&e=string-1&t=${t}`, 'unreadable'] as const),
    ...['side=after', 'side=both'].map((each) => [`v=1&e=string-1&from=string-1&${each}`, 'unreadable'] as const),
    ...['fig=body', 'fig=Wave', 'only=0', 'only=6', 'only=null', 'only=1.0', 'wave=short', 'wave=1', 'tab=values', 'tab=x', 'len=eighth', 'len=1/8'].map((each) => [`v=1&e=string-1&${each}`, 'unreadable'] as const),
  ] as const)('%s → %s', (text, wanted) => {
    expect(problem(text)).toBe(wanted);
  });
  it('範囲の端の値と、「減らない」は開ける', () => {
    for (const id of ['string-1', 'beats-1', 'open-pipe-1', 'closed-pipe-1', 'thick-string-1', 'stiff-string-1'] as const) {
      const { definition } = plain(id);
      const usual = settingsOf(definition);
      for (const key of SETTING_KEYS.filter((each) => !isSwitch(each) && usual[each] !== undefined)) {
        const { min, max } = limitOf(definition, key as 'length');
        for (const value of [min, max]) expect([key, value, problem(`v=1&e=${id}&set=${key}:${value}`)]).toEqual([key, value, usual[key] === value ? 'unreadable' : 'ok']);
      }
      expect(problem(`v=1&e=${id}&set=decay:none`)).toBe('ok');
    }
  });
  it('数の欄で決められない長い数は、URL でも開かない（1S-02）', () => {
    const { temperature } = LIMITS.pipe;
    let long = 0;
    for (let power = 0; power < 45; power += 1) for (const digits of [1, 1.5, 2 / 3, 1.2345678901234567, 9.007199254740993]) for (const sign of [1, -1]) {
      const value = sign * digits * 10 ** -power;
      const isWritable = typeof readNumber(writeNumber(value), temperature) === 'number';
      if (!isWritable) long += 1;
      expect([value, problem(`v=1&e=open-pipe-1&set=temperature:${value}`)]).toEqual([value, isWritable ? 'ok' : 'unreadable']);
    }
    expect(long).toBeGreaterThan(50);
    expect(long).toBeLessThan(350);
  });
  it('数の欄で決められる気温は、どう書いても、URL で開ける。頭の 0 を省いても（1F-01）', () => {
    const { temperature } = LIMITS.pipe;
    const counts = { opened: 0, long: 0 };
    for (let zeros = 0; zeros < 34; zeros += 1) for (const digits of ['1', '15', '12345678901234567']) for (const sign of ['', '-', '−']) for (const head of ['', '0', '00']) {
      const written = `${sign}${head}.${'0'.repeat(zeros)}${digits}`;
      const value = readNumber(written, temperature);
      if (typeof value === 'number') expect([written, problem(`v=1&e=open-pipe-1&set=temperature:${value}`), writeNumber(value).length <= LONGEST]).toEqual([written, 'ok', true]);
      counts[typeof value === 'number' ? 'opened' : 'long'] += 1;
    }
    expect(Math.min(counts.opened, counts.long)).toBeGreaterThan(200);
    // 見つかった例。書いたのは 32 文字でも、書き直すと 33 文字になる
    expect([`.${'0'.repeat(30)}1`, `-.${'0'.repeat(29)}1`, `.${'0'.repeat(29)}1`].map((written) => [written.length, readNumber(written, temperature)])).toEqual([[32, 'long'], [32, 'long'], [31, 1e-30]]);
  });
  it('2,000 文字を超えるものは、読まない', () => {
    const text = `v=1&e=string-1&t=${'1'.repeat(MAX_LENGTH)}`;
    expect([problem(text), problem('v=2&'.padEnd(MAX_LENGTH + 1, 'x')), problem('v=2&'.padEnd(MAX_LENGTH, 'x'))]).toEqual(['unreadable', 'unreadable', 'newer']);
  });
  it('どう壊しても、例外を出さない。開けたものは、書き直すと、同じものを指す', () => {
    const random = randomFrom(7);
    const LETTERS = '0123456789.-+eE:,&=#%abcdefghijklmnopqrstuvwxyz_ \u0000日';
    let opened = 0;
    for (let i = 0; i < 20_000; i += 1) {
      let text = GOOD;
      for (let count = 1 + random(3); count > 0; count -= 1) {
        const at = random(text.length + 1);
        const letter = LETTERS[random(LETTERS.length)]!;
        text = [text.slice(0, at) + letter + text.slice(at), text.slice(0, at) + text.slice(at + 1 + random(5)), text.slice(0, at) + letter + text.slice(at + 1), text.slice(0, at)][random(4)]!;
      }
      const result = decodeShare(text);
      if (!result.ok) continue;
      opened += 1;
      const again = encodeShare(result.shared);
      expect(read(again)).toEqual(result.shared);
      expect(() => openedFrom(result.shared)).not.toThrow();
    }
    expect(opened).toBeGreaterThan(100);
  });
});

describe('再生とのつなぎ（5.5・5.11・5.12）', () => {
  it('どの場面から開いても、止まって、URL の時刻と側を見せる。音は止める', () => {
    const [after, before] = [sample('closed-pipe-1'), adjusted(sample('open-pipe-1'), { length: 0.5 })];
    for (const [side, viewed] of [['before', before], ['after', after]] as const) {
      const stage = studio();
      const { player } = stage;
      player.begin();
      stage.pass(300);
      expect(stage.after(() => player.open(after, before, { side, tick: 1234 }))).toEqual(['stop']);
      expect([player.motion, player.isGoing, player.source, player.state.tick, player.shown, player.pair]).toEqual(['still', false, viewed, 1234, player.state, { after, before, side, last: null }]);
      expect(shapeOf(player.state, 0)).toEqual(shapeOf(stateOf(viewed.run, 1234), 0));
    }
  });
  it('開いた直後の組み替えは、続けての変更にしない。見ている側が「前」になる', () => {
    const { player } = studio();
    const [after, before] = [adjusted(sample('string-1'), { length: 0.5 }), sample('string-1')];
    player.set('length', 0.6);
    player.open(after, before, { side: 'after', tick: 99 });
    player.set('length', 0.4);
    expect(player.pair.before).toBe(after);
  });
  it('`settle()` は、どのスライダーの組み替えも、押さえていても、待たずに決める。無ければ、何もしない', () => {
    for (const key of ['length', 'at'] as const) for (const isHeld of [true, false]) {
      const stage = studio();
      const { player } = stage;
      expect(stage.after(() => player.settle())).toEqual([]);
      player.begin();
      stage.pass(200);
      player.adjust(key, key === 'at' ? 30 : 0.6, isHeld);
      expect(stage.after(() => player.settle())).toEqual(['play 0']);
      expect([player.motion, stage.after(() => player.settle())]).toEqual(['move', []]);
      player.pause();
      const { tick } = player.state;
      expect([stage.after(() => player.settle()), player.state.tick]).toEqual([[], tick]);
    }
  });
  it('`Step` の途中では、着く先の時刻を書く', () => {
    const stage = studio();
    const { player } = stage;
    player.seek(1003);
    const units: readonly StepUnit[] = ['eighth', 'round-trip'];
    for (const unit of units) {
      player.setUnit(unit);
      const goal = nextMark(player.source.run, player.state.tick, unit);
      player.step();
      stage.pass(100);
      expect(player.shown.tick).toBeLessThan(goal);
      expect(openedFrom(read(encodeShare(sharedFrom(player, FIRST_LOOK)))).tick).toBe(goal);
    }
  });
});
