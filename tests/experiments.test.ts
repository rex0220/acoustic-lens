import { describe, expect, it } from 'vitest';
import { createRun, harmonicsOf, nextMark, parseInstrument, peakOf, renderSound, type Run, SAMPLE_RATE, shapeOf, steadyOf } from '../src/engine';
import { isSilent } from '../src/explain';
import { type Experiment, EXPERIMENTS, SAMPLES } from '../src/samples';
import { experimentWith, type Guide, type Lack, openingOf, untouchedIn } from '../src/share/experiments';
import { FIRST_LOOK, type Look } from '../src/share/look';
import { applied, isSameInstrument, turned } from '../src/share/settings';
import { decodeShare, encodeShare } from '../src/share/url';
import { type Language, tellGuide, TEXTS } from '../src/text';
import { guideOf, leapOf, shiftOf } from '../src/ui/model/guide';
import { openedFrom, openIn } from '../src/ui/model/opened';
import type { Player } from '../src/ui/model/player';
import { blown, runOf as runIn, stateOf, string, wire } from './helpers';
import { studio } from './studio';

// 実験の初めの見え方と、見どころ（UI-16・UI-17、TST-06。設計書 6.3・7.6・7.9・8.8）。画面を通した確かめは tests/ui/experiments.test.tsx。

const IDS = EXPERIMENTS.map(({ id }) => id);
/** 要件 8.2〜8.4 の表。製品を通さずに、ここに書く */
const VIEWS: Readonly<Record<Experiment['id'], Pick<Look, 'figure' | 'span' | 'overtone' | 'tab'> & { readonly unit: string }>> = {
  string: { figure: 'body', span: 'short', overtone: null, tab: 'values', unit: 'eighth' },
  'open-closed': { figure: 'body', span: 'short', overtone: null, tab: 'compare', unit: 'eighth' },
  pluck: { figure: 'bars', span: 'short', overtone: null, tab: 'compare', unit: 'eighth' },
  beats: { figure: 'wave', span: 'long', overtone: null, tab: 'values', unit: 'tenth' },
  blow: { figure: 'wave', span: 'long', overtone: null, tab: 'compare', unit: 'tenth' },
  'overblow-open': { figure: 'bars', span: 'short', overtone: null, tab: 'compare', unit: 'eighth' },
  'overblow-closed': { figure: 'bars', span: 'short', overtone: null, tab: 'compare', unit: 'eighth' },
  stiff: { figure: 'body', span: 'short', overtone: null, tab: 'compare', unit: 'eighth' },
  'stiff-length': { figure: 'bars', span: 'short', overtone: null, tab: 'compare', unit: 'eighth' },
};

describe('実験を選んだときに開くもの（UI-17、要件 8.2〜8.4）', () => {
  it.each(IDS)('%s: 見え方と 1 区間は、表のとおり。「後」を見て、鳴り始めから', (id) => {
    const { after, before, side, seconds, look, unit } = openingOf(id);
    const experiment = EXPERIMENTS.find((each) => each.id === id)!;
    expect({ ...look, unit }).toEqual(VIEWS[id]);
    expect([after.base, before?.base ?? null, side, seconds]).toEqual([experiment.after, experiment.before, 'after', 0]);
    expect(after.definition).toEqual(SAMPLES[experiment.after]);
  });
  it.each(IDS)('%s: 共有 URL に書いて読み戻しても、同じもの（SHR-03）', (id) => {
    const opening = openingOf(id);
    const result = decodeShare(encodeShare(opening));
    if (!result.ok) throw new Error(result.problem);
    const { after, before, ...rest } = result.shared;
    const { after: own, before: its, ...others } = opening;
    expect(rest).toEqual(others);
    expect([after.base, before?.base]).toEqual([own.base, its?.base]);
    expect(isSameInstrument(after.definition, own.definition) && (before === null) === (its === null) && (before === null || isSameInstrument(before.definition, its!.definition))).toBe(true);
  });
  it('呼ぶたびに新しく作る。もとの見え方の表は、書き換わらない', () => {
    for (const id of IDS) {
      const [one, other] = [openingOf(id), openingOf(id)];
      expect(one).toEqual(other);
      expect([one.after === other.after, one.look === other.look, one.before !== null && one.before === other.before]).toEqual([false, false, false]);
      expect(openedFrom(one).after).not.toBe(openedFrom(other).after);
    }
    expect(FIRST_LOOK).toEqual({ figure: 'body', span: 'short', overtone: null, tab: 'values' });
  });
  it('定義の名前から、使う実験が 1 つに決まる。2 つの実験が使う定義は、「後」に使うほう', () => {
    expect(Object.keys(SAMPLES).map((name) => experimentWith(name as keyof typeof SAMPLES).id)).toEqual(['string', 'open-closed', 'open-closed', 'pluck', 'pluck', 'beats', 'blow', 'overblow-open', 'overblow-closed', 'overblow-closed', 'stiff', 'stiff', 'stiff-length', 'stiff-length']);
  });
});

describe('実験の定義のままか（UI-16、6.3 の 2・3）', () => {
  it.each(IDS)('%s: 開いたままなら、その実験。どれか 1 つでも違えば、違う', (id) => {
    const { after, before } = openingOf(id);
    expect(untouchedIn({ after, before })).toBe(id);
    const other = { ...after, definition: applied(after.definition, { decay: 1.5 }) };
    expect(untouchedIn({ after: other, before })).toBeNull(); // 「後」の値
    expect(untouchedIn({ after, before: before === null ? after : null })).toBeNull(); // 「前」の有る無し
    expect(untouchedIn({ after, before: other })).toBeNull(); // 「前」の値
    if (before !== null) expect(untouchedIn({ after: before, before: after })).toBeNull(); // 前と後の取り違え
  });
  it('値が同じでも、もとの名前が違えば、違う', () => {
    const { after, before } = openingOf('open-closed');
    expect(untouchedIn({ after: { base: 'open-pipe-1', definition: after.definition }, before })).toBeNull();
    // 開管を、画面で閉じたもの。種類を替えると、名前も替わるので、「前」がそろえば、実験と同じになる
    expect(untouchedIn({ after: { base: 'closed-pipe-1', definition: turned(before!.definition, 'closed') }, before })).toBe('open-closed');
  });
});

/** 実験を選んだところの再生と、そこでの見どころ */
function opened(id: Experiment['id']) {
  const stage = studio();
  const opening = openedFrom(openingOf(id));
  openIn(stage.player, opening);
  const look = (changes: Partial<Look> = {}): Look => ({ ...opening.look, ...changes });
  const lacks = (changes: Partial<Look> = {}, isMuted = false): readonly Lack[] => guideOf(stage.player, 'pulled', look(changes), isMuted)!.lacks;
  return { ...stage, look, lacks };
}

describe('見どころ（UI-16）', () => {
  it('出すのは、鳴り始めの場面だけ。ほかの場面では、定義が同じでも出さない', () => {
    for (const id of IDS) {
      const { player, look } = opened(id);
      for (const scene of ['pulled', 'tap', 'blow'] as const) expect(guideOf(player, scene, look(), false)?.id).toBe(id);
      for (const scene of ['playing', 'slow', 'end', 'blown', 'silent', 'mouth'] as const) expect(guideOf(player, scene, look(), false)).toBeNull();
    }
  });

  describe('足りないもの（P34・P37）', () => {
    it.each(IDS)('%s: 選んだときの設定では、何も足さない', (id) => {
      expect(opened(id).lacks()).toEqual([]);
    });
    it('1 区間が 1/8 でないことは、`Step` で見る、標準の弦と硬い弦だけに書く。ほかの実験では、どの長さでも書かない', () => {
      for (const id of IDS) for (const unit of ['eighth', 'round-trip', 'tenth'] as const) {
        const { player, lacks } = opened(id);
        player.setUnit(unit);
        expect([id, unit, lacks()]).toEqual([id, unit, (id === 'string' || id === 'stiff') && unit !== 'eighth' ? ['unit'] : []]);
      }
    });
    it('大きく見る図が足りないことは、うなり（1 秒の波形。P37）、標準の弦と硬い弦（「弦と管」。P39）、長い弦と短い弦（「倍音」）だけに書く', () => {
      for (const id of IDS) for (const figure of ['body', 'wave', 'bars'] as const) for (const span of ['short', 'long'] as const) {
        const wants = id === 'beats' && !(figure === 'wave' && span === 'long') ? ['wave'] : (id === 'string' || id === 'stiff') && figure !== 'body' ? ['body'] : id === 'stiff-length' && figure !== 'bars' ? ['bars'] : [];
        expect([id, figure, span, opened(id).lacks({ figure, span })]).toEqual([id, figure, span, wants]);
      }
    });
    it('音の出ない速さは、弾いて聴く 2 つにだけ。消音は、どれも。両方なら、1 つの文にまとめる', () => {
      for (const id of IDS) for (const speed of [1, 200, 1000] as const) for (const isMuted of [false, true]) {
        const { player, lacks } = opened(id);
        player.setSpeed(speed);
        const isSlow = speed !== 1 && (id === 'string' || id === 'beats');
        expect([id, speed, isMuted, lacks({}, isMuted)]).toEqual([id, speed, isMuted, isSlow ? [isMuted ? 'silent' : 'slow'] : isMuted ? ['muted'] : []]);
      }
    });
    it('すべて重なったら、見え方のこと、音のことの順に書く', () => {
      const string = opened('string');
      string.player.setUnit('tenth');
      string.player.setSpeed(200);
      expect(string.lacks({}, true)).toEqual(['unit', 'silent']);
      expect(string.lacks({ figure: 'bars' }, true)).toEqual(['unit', 'body', 'silent']);
      const beats = opened('beats');
      beats.player.setSpeed(1000);
      expect(beats.lacks({ span: 'short' }, true)).toEqual(['wave', 'silent']);
    });
  });
});

const guideFor = (player: Player, id: Experiment['id'], isMuted = false): Guide => guideOf(player, 'pulled', openingOf(id).look, isMuted)!;
/** 「」か “” で囲んだ、画面の名前 */
const quoted = (sentence: string): string[] => [...sentence.matchAll(/「([^」]*)」|“([^”]*)”/g)].map(([, one, other]) => (one ?? other)!);

describe('見どころの文（UI-16、GEN-05）', () => {
  /** 辞書の、すべての文字。関数の返す文は入らない */
  const words = (value: unknown): string[] => (typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? Object.values(value).flatMap(words) : []);
  const LACKS: readonly Lack[] = ['unit', 'body', 'wave', 'bars', 'slow', 'muted', 'silent'];
  const told = (id: Experiment['id'], language: Language, lacks: readonly Lack[] = LACKS): string => tellGuide({ ...guideFor(opened(id).player, id), lacks }, '1/200x', TEXTS[language]);

  it.each(['ja', 'en'] as const)('%s: 文に書いた画面の名前は、画面の字と、一字ずつ同じ。名前の中では、行を折らない', (language) => {
    const { guide: _, ...screen } = TEXTS[language];
    const known = new Set(words(screen));
    for (const id of IDS) {
      const names = quoted(told(id, language));
      expect(names.length).toBeGreaterThan(5);
      for (const name of names) {
        expect(name).not.toContain(' ');
        expect([name, known.has(name.replaceAll('\u00a0', ' '))]).toEqual([name, true]);
      }
    }
  });
  it('英語（設計書 6.3 の表）。足りないものも、表のとおり', () => {
    const plain = (id: Experiment['id'], lacks: readonly Lack[]): string => told(id, 'en', lacks).replaceAll('\u00a0', ' ');
    expect(IDS.map((id) => plain(id, []))).toEqual([
      'Look for: Press “Step ▶”: the triangle splits into a going and a returning wave, and forms again after one round trip. Press “▶ Pluck” to hear it.',
      'Look for: The length is the same, but closing the left end makes the sound one octave lower and removes the even harmonics. “♪ Before” is the open pipe, “♪ After” the closed pipe.',
      'Look for: Plucking the middle removes the even harmonics and gives a softer sound. “♪ Before” is near the end (10%), “♪ After” is the middle (50%).',
      'Look for: Two strings, 3 Hz apart. Press “▶ Pluck”: the sound swells and fades 3 times a second. It is quiet where the waveform is narrow.',
      'Look for: “♪ Before” is the pipe when tapped, and it soon dies away. “♪ After” is the same pipe when blown, and it lasts as long as you blow: the breath makes up for what the wave loses.',
      'Look for: Blowing the same pipe harder makes the sound jump about one octave up, to harmonic 2. Harmonics 1, 3, 5 vanish and 2, 4, 6 stay. “♪ Before” is 100 Pa, “♪ After” is 500 Pa. “Before” is quieter.',
      'Look for: A pipe with its left end closed cannot jump to harmonic 2. Blowing harder makes it jump about an octave and a fifth up, to harmonic 3. “♪ Before” is 100 Pa, “♪ After” is 500 Pa. “Before” is quieter.',
      'Look for: Press “Step ▶” 16 times for one round trip of harmonic 1. Finer waves are faster, so the shape does not quite return. Higher harmonics sit further above whole multiples (harmonic 8 by 147 cents). “♪ Before” has no stiffness, “♪ After” has it.',
      'Look for: Two strings, equally thick and almost equal in pitch. In “Harmonics”, see how far the bars are from the dotted lines: for harmonic 8, 21 cents in the long string (before), 289 cents in the short one (after). “♪ After” is about 5 dB quieter.',
    ]);
    const start = plain('string', []);
    expect(LACKS.map((lack) => plain('string', [lack]).slice(start.length))).toEqual([' Set “Section” to “1/8”.', ' See “String/pipe”.', ' See “Waveform”, “1 second”.', ' See “Harmonics”.', ' No sound at 1/200x: choose “1x” to listen.', ' “Mute” is on: turn it off to listen.', ' No sound now: choose “1x”, turn off “Mute”.']);
    expect(plain('string', ['unit', 'silent'])).toBe(`${start} Set “Section” to “1/8”. No sound now: choose “1x”, turn off “Mute”.`);
  });
  it('日本語の、足りないものの文（設計書 6.3 の表）', () => {
    const plain = (lacks: readonly Lack[]): string => told('string', 'ja', lacks).replaceAll('\u00a0', ' ');
    const start = plain([]);
    expect(LACKS.map((lack) => plain([lack]).slice(start.length))).toEqual(['1 区間は「1/8」にします。', '「弦と管」で見えます。', '「波形」の「1 秒」で見えます。', '「倍音」で見えます。', '1/200x では、音は出ません。「1x」で聴けます。', '消音中です。聴くときは、「消音」を外します。', 'いまは、音は出ません。「1x」を選び、「消音」を外します。']);
  });
});

/** 見どころに書いたことを、計算の結果と比べる（TST-06） */
describe('見どころに書いたことが、計算と合う（UI-16、TST-02・TST-06）', () => {
  const runOf = (name: keyof typeof SAMPLES): Run => {
    const result = parseInstrument(SAMPLES[name]);
    if (!result.ok) throw new Error(name);
    return createRun(result.instrument);
  };
  /** 鳴っている倍音の番号 */
  const sounding = (run: Run, tick = run.tapEnd): number[] => [...harmonicsOf(stateOf(run, tick)).bodies[0]!.levels].flatMap((level, i) => (isSilent(level) ? [] : [i + 1]));
  const ODD = [1, 3, 5, 7, 9, 11];

  it('標準の弦: 途中では 2 つに分かれ、1 往復で、元の三角に戻る。1/8 の `Step` で 16 回', () => {
    const run = runOf('string-1');
    const at = (tick: number) => shapeOf(stateOf(run, tick), 0);
    const apart = (tick: number): number => {
      const { forward, backward } = at(tick);
      return Math.max(...forward.map((value, i) => Math.abs(value - backward[i]!)));
    };
    let tick = 0;
    const gaps = [apart(0)];
    for (let count = 0; count < 16; count += 1) gaps.push(apart((tick = nextMark(run, tick, 'eighth'))));
    expect(tick).toBe(run.roundTrip);
    const top = Math.max(...at(0).total);
    expect(gaps[0]!).toBeLessThan(top * 1e-9);
    expect(gaps[4]!).toBeGreaterThan(top * 0.3);
    const [first, last] = [at(0).total, at(run.roundTrip).total];
    // 高い倍音から減るので、角だけが、少し丸くなる
    expect(Math.max(...first.map((value, i) => Math.abs(value - last[i]!)))).toBeLessThan(top * 0.03);
    // 1 区間が 0.1 秒なら、`Step` 1 回で、ちょうど 22 往復（1bA-04）。だから、1/8 にするように書く
    expect(nextMark(run, 0, 'tenth') / run.roundTrip).toBe(22);
  });
  it('開管と閉管: 長さは同じで、1 オクターブ低い。偶数倍音だけが無くなり、奇数倍音は残る', () => {
    const [open, closed] = [runOf('open-pipe-1'), runOf('closed-pipe-1')];
    expect(open.bodies[0]!.length).toBe(closed.bodies[0]!.length);
    expect(1200 * Math.log2(open.bodies[0]!.fundamental / closed.bodies[0]!.fundamental)).toBeCloseTo(1200, 6);
    expect(sounding(open).filter((n) => n % 2 === 0)).toEqual([2, 4, 6, 8, 10, 12]);
    expect(sounding(closed)).toEqual(ODD);
  });
  it('弾く位置: 真ん中では、偶数倍音が無くなり、奇数倍音は残る。高い成分が減る（柔らかい）。書いた位置は、定義の値', () => {
    const [end, middle] = [runOf('pluck-end-1'), runOf('pluck-middle-1')];
    expect(sounding(middle, 0)).toEqual(ODD);
    expect(sounding(end, 0).filter((n) => n % 2 === 0)).toEqual([2, 4, 6, 8, 12]); // 10 は、弾いた所が節
    const [bright, soft] = [end, middle].map((run) => harmonicsOf(stateOf(run, 0)).centroid);
    expect(soft! / bright!).toBeLessThan(0.6);
    expect(guideFor(opened('pluck').player, 'pluck').plucks).toEqual([SAMPLES['pluck-end-1'].bodies[0]!.pluck.at, SAMPLES['pluck-middle-1'].bodies[0]!.pluck.at]);
  });
  it('うなり: 差は、四捨五入で 3 Hz。1 秒に 3 回、静かになる', () => {
    const { gap } = guideFor(opened('beats').player, 'beats');
    const run = runOf('beats-1');
    expect(gap).toBe(run.bodies[1]!.fundamental - run.bodies[0]!.fundamental);
    expect(Math.abs(gap - 3)).toBeLessThan(0.01);
    // 聴く音を 0.02 秒ごとに分けて、大きさを求める。前後より小さい所が、1 秒の中に 3 つ
    const sound = renderSound(run, 0, SAMPLE_RATE);
    const size = SAMPLE_RATE / 50;
    const levels = Array.from({ length: 50 }, (_, i) => Math.hypot(...sound.subarray(i * size, (i + 1) * size)));
    const quiet = levels.flatMap((level, i) => (i > 0 && i < 49 && level < levels[i - 1]! && level <= levels[i + 1]! ? [i] : []));
    expect(quiet).toHaveLength(3);
    quiet.forEach((i, k) => {
      expect(Math.abs((i + 0.5) / 50 - (k + 0.5) / gap)).toBeLessThan(0.02); // 要件 8.1 の約 0.17・0.5・0.83 秒
      expect(levels[i]! / levels[Math.round((k * 50) / gap)]!).toBeLessThan(0.25); // 静かになる
    });
  });

  /** 続けて作った音の、`from` 秒から 0.1 秒の大きさ */
  const loudAt = (run: Run, from: number): number => Math.hypot(...renderSound(run, Math.round(from * SAMPLE_RATE), SAMPLE_RATE / 10));
  const decibels = (ratio: number): number => 20 * Math.log10(ratio);
  it('吹き続ける: たたいた音は、すぐに消え、同じ管を吹いた音は、吹いている間、同じ大きさで続く。吹き終わると、消える', () => {
    const [tapped, blown] = [runOf('open-pipe-1'), runOf('blow-open-1')];
    const { blow: _, ...pipe } = SAMPLES['blow-open-1'].bodies[0]!;
    const { tap: __, ...same } = SAMPLES['open-pipe-1'].bodies[0]!;
    expect(pipe).toEqual(same); // 違うのは、鳴らし方だけ
    expect(decibels(loudAt(tapped, 0.4) / loudAt(tapped, 0))).toBeLessThan(-40);
    expect(tapped.end * tapped.tickSeconds).toBeCloseTo(0.5, 2);
    expect(Math.abs(decibels(loudAt(blown, 1.8) / loudAt(blown, 1)))).toBeLessThan(0.1);
    expect(blown.blowEnd! * blown.tickSeconds).toBeCloseTo(2, 3);
    expect(decibels(loudAt(blown, 2.4) / loudAt(blown, 1.8))).toBeLessThan(-40);
    expect(guideFor(opened('blow').player, 'blow').leap).toBeNull();
  });
  /** 高さの差（セント） */
  const centsUp = (soft: Run, hard: Run): number => 1200 * Math.log2(steadyOf(hard)!.sound!.pitch / steadyOf(soft)!.sound!.pitch);
  it('強く吹く（開管）: ほぼ 1 オクターブ上の 2 倍音に跳ぶ。1・3・5 倍音が無くなり、2・4・6 倍音は残る。「前」は、小さく聴こえる', () => {
    const [soft, hard] = [runOf('blow-open-1'), runOf('blow-open-strong-1')];
    expect(steadyOf(soft)!.sound!.overtone).toBe(1);
    const guide = guideFor(opened('overblow-open').player, 'overblow-open');
    expect(guide.leap).toEqual({ overtone: 2, interval: 'octave', gone: [1, 3, 5], left: [2, 4, 6] });
    expect(guide.leap).toEqual(leapOf(soft, hard));
    expect(Math.abs(centsUp(soft, hard) - 1200)).toBeLessThan(20);
    // 「無くなる」「残る」を、続いている音の値そのもので（TST-02）
    const [before, after] = [steadyOf(soft)!.sound!.levels, steadyOf(hard)!.sound!.levels];
    for (const n of guide.leap!.gone) expect([n, isSilent(before[n - 1]!), isSilent(after[n - 1]!)]).toEqual([n, false, true]);
    for (const n of guide.leap!.left) expect([n, isSilent(after[n - 1]!)]).toEqual([n, false]);
    expect(guide.pressures).toEqual([SAMPLES['blow-open-1'].bodies[0]!.blow.pressure, SAMPLES['blow-open-strong-1'].bodies[0]!.blow.pressure]);
    expect(decibels(peakOf(hard) / peakOf(soft))).toBeGreaterThan(6);
  });
  it('強く吹く（閉管）: 2 倍音には跳べず、ほぼ 1 オクターブと 5 度上の 3 倍音に跳ぶ。「前」は、小さく聴こえる', () => {
    const [soft, hard] = [runOf('blow-closed-1'), runOf('blow-closed-strong-1')];
    const guide = guideFor(opened('overblow-closed').player, 'overblow-closed');
    expect(guide.leap).toEqual({ overtone: 3, interval: 'twelfth', gone: [1, 5], left: [3] });
    expect(Math.abs(centsUp(soft, hard) - 1200 * Math.log2(3))).toBeLessThan(20);
    // どちらの強さでも、偶数倍音は無い。弱く吹くと、奇数倍音が鳴っている
    const [before, after] = [steadyOf(soft)!.sound!.levels, steadyOf(hard)!.sound!.levels];
    for (const n of [2, 4, 6]) expect([n, isSilent(before[n - 1]!), isSilent(after[n - 1]!)]).toEqual([n, true, true]);
    for (const n of [1, 3, 5]) expect([n, isSilent(before[n - 1]!)]).toEqual([n, false]);
    expect(guide.pressures).toEqual([100, 500]);
    expect(decibels(peakOf(hard) / peakOf(soft))).toBeGreaterThan(6);
    // 開管は、同じ強さで 2 倍音へ跳ぶ
    expect(steadyOf(runOf('blow-open-strong-1'))!.sound!.overtone).toBe(2);
  });
  it('跳び方: 跳ばない組、鳴らない組、名前の無い差では、書かない', () => {
    const at = (pressure: number, left = 'open'): Run => runIn(blown(pressure, { left }));
    expect(leapOf(at(100), at(120))).toBeNull(); // どちらも基音
    expect([leapOf(at(20), at(500)), leapOf(at(500), at(20))]).toEqual([null, null]); // 20 Pa の開管は、鳴らない
    expect(leapOf(runOf('open-pipe-1'), at(500))).toBeNull(); // たたいた管
    expect(leapOf(at(500), at(100))).toBeNull(); // 弱いほうへは、下がる
    expect(leapOf(at(100, 'closed'), at(500))).toBeNull(); // 閉管の基音から、開管の 2 倍音は、2 オクターブ
  });

  /** 聴く音の、`hertz` のあたりの、本当の高さ。1 秒の標本から、大きさが釣り合う真ん中を探す */
  function heardNear(run: Run, hertz: number): number {
    const sound = renderSound(run, 0, SAMPLE_RATE);
    const size = (at: number): number => {
      let [re, im] = [0, 0];
      sound.forEach((value, i) => {
        const angle = (2 * Math.PI * at * i) / SAMPLE_RATE;
        const windowed = value * Math.sin((Math.PI * (i + 0.5)) / sound.length) ** 4;
        re += windowed * Math.cos(angle);
        im += windowed * Math.sin(angle);
      });
      return Math.log(Math.hypot(re, im));
    };
    let center = hertz;
    for (let count = 0; count < 4; count += 1) {
      const [low, middle, high] = [center - 1, center, center + 1].map(size) as [number, number, number];
      center += (0.5 * (low - high)) / (low - 2 * middle + high);
    }
    return center;
  }
  const shiftHeard = (run: Run, n: number): number => 1200 * Math.log2(heardNear(run, harmonicsOf(stateOf(run, 0)).bodies[0]!.frequencies[n - 1]!) / (n * heardNear(run, run.bodies[0]!.fundamental)));
  /** 1 往復した形の、初めの形との違い。引っぱった高さとの比 */
  const changeIn = (run: Run): number => {
    const [first, last] = [0, run.roundTrip].map((tick) => shapeOf(stateOf(run, tick), 0).total) as [Float64Array, Float64Array];
    return Math.max(...first.map((value, i) => Math.abs(value - last[i]!))) / 0.003;
  };
  it('硬い弦: 1/8 の `Step` で 16 回で 1 往復。形は、硬さが無ければほぼ戻り、硬ければ戻らない。8 倍音は 147 セント高い。1〜12 倍音は、どちらも残る', () => {
    const [thick, stiff] = [runOf('thick-string-1'), runOf('stiff-string-1')];
    const { shift, leap } = guideFor(opened('stiff').player, 'stiff');
    expect([shift, leap]).toEqual([shiftOf(thick, stiff), null]);
    expect([shift!.steps, shift!.number, shift!.cents[0], Math.round(shift!.cents[1]), shift!.louder.toFixed(1)]).toEqual([16, 8, 0, 147, '3.2']);
    // 硬さの無い弦の違いは、高い倍音から減った分だけ。減らない設定なら、ちょうど戻る。硬い弦は、減らなくても戻らない
    expect([changeIn(thick) < 0.06, changeIn(stiff) > 0.1]).toEqual([true, true]);
    const [still, moved] = [null, 207].map((stiffness) => changeIn(runIn(wire({ stiffness, decay: null })))) as [number, number];
    expect([still < 1e-9, moved > 0.1]).toEqual([true, true]);
    expect([Math.abs(shiftHeard(thick, 8)), Math.abs(shiftHeard(stiff, 8) - shift!.cents[1])].map((off) => off < 1)).toEqual([true, true]); // 聴く音から
    for (const run of [thick, stiff]) expect(sounding(run, 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const { stiffness: _, ...one } = SAMPLES['thick-string-1'].bodies[0]!;
    const { stiffness: __, ...other } = SAMPLES['stiff-string-1'].bodies[0]!;
    expect(one).toEqual(other); // 違うのは、硬さだけ
  });
  it('長い弦と短い弦: 太さは同じで、高さもほぼ同じ。8 倍音のずれは 21 セントと 289 セント。後の音は、約 5 dB 小さい', () => {
    const [long, short] = [runOf('stiff-long-1'), runOf('stiff-short-1')];
    const { shift } = guideFor(opened('stiff-length').player, 'stiff-length');
    expect(shift!.cents.map(Math.round)).toEqual([21, 289]);
    expect([long, short].map((run, i) => Math.abs(shiftHeard(run, 8) - shift!.cents[i]!) < 1)).toEqual([true, true]);
    expect(Math.abs(1200 * Math.log2(heardNear(short, 60) / heardNear(long, 60)))).toBeLessThan(6);
    expect([shift!.louder, decibels(loudAt(short, 0) / loudAt(long, 0))].map((value) => Math.abs(value + 5) < 0.5)).toEqual([true, true]);
    expect(SAMPLES['stiff-long-1'].bodies[0]!.diameter).toBe(SAMPLES['stiff-short-1'].bodies[0]!.diameter);
    for (const run of [long, short]) expect(sounding(run, 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it('ずれ: どちらも硬くなければ、書かない。片方だけなら、硬くないほうは 0', () => {
    const [plain, thick, stiff] = [runIn(string()), runIn(wire({ stiffness: null })), runIn(wire())];
    expect([shiftOf(plain, thick), shiftOf(plain, plain), shiftOf(runIn(blown(100)), plain)]).toEqual([null, null, null]);
    expect([shiftOf(stiff, plain)!.cents[1], shiftOf(plain, stiff)!.cents[0]]).toEqual([0, 0]);
    for (const id of IDS) expect([id, guideFor(opened(id).player, id).shift === null]).toEqual([id, id !== 'stiff' && id !== 'stiff-length']);
  });
});
