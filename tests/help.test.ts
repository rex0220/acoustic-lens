import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { gainOf, VOLUME } from '../src/audio/level';
import { AIR_GAS_CONSTANT, AIR_HEAT_RATIO, AIR_STIFFNESS, BREATH_FADE, END_CORRECTION, ENDLESS_SECONDS } from '../src/engine/constants';
import { breathOf, ceilingOf, harmonicsOf, peakOf, type SteadySound, steadyOf, type StepUnit, stretchOf } from '../src/engine';
import { STRINGS } from '../src/engine/definition/limits';
import type { PipeDefinition, StringDefinition, WireDefinition } from '../src/engine/definition/types';
import { explain, gapOf, isSilent, noteOf, SILENT } from '../src/explain';
import { EXPERIMENTS, type SampleId, SAMPLES } from '../src/samples';
import { FIGURES, OVERTONES } from '../src/share/look';
import { type Settings, settingsOf } from '../src/share/settings';
import { LANGUAGES, type Language, TEXTS, tellStory } from '../src/text';
import * as f from '../src/text/format';
import { HELP_TABS, HELP_TEXTS, helpParts, type HelpSection, type HelpTexts, README_URLS } from '../src/text/help';
import { comparisonOf } from '../src/ui/model/compare';
import { shiftOf } from '../src/ui/model/guide';
import type { Player } from '../src/ui/model/player';
import { adjusted } from '../src/ui/model/rebuild';
import { type Source, sourceOf } from '../src/ui/model/source';
import { STRENGTHS, strengthFor } from '../src/ui/model/strength';
import { blown, readingsOf, runOf, stateOf } from './helpers';
import { studio } from './studio';

// 使い方の案内の文と決まり（HLP-02・04、GEN-05・06）。docs/architecture.md 5.13。ダイアログは tests/ui/help.test.tsx、README は tests/readme.test.ts。

const BOTH = Object.keys(LANGUAGES) as Language[];

/** 文字だけを、鍵の道と組にして並べる。関数の文は、画面の名前ではないので入れない */
function stringsOf(value: unknown, path = ''): (readonly [path: string, text: string])[] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => stringsOf(inner, `${path}.${key}`));
}
const namesIn = (text: string): readonly string[] => helpParts(text).filter(({ kind }) => kind === 'name').map((part) => part.text);

/** 画面の名前と、その鍵の道 */
function screenNames(language: Language): ReadonlyMap<string, ReadonlySet<string>> {
  const names = new Map<string, Set<string>>();
  for (const [path, text] of stringsOf(TEXTS[language])) names.set(text, (names.get(text) ?? new Set()).add(path));
  return names;
}
const NAMES: Readonly<Record<Language, ReadonlyMap<string, ReadonlySet<string>>>> = { ja: screenNames('ja'), en: screenNames('en') };

describe('案内の文（HLP-04）', () => {
  it('日本語と英語で、鍵と、行と手順の数がそろう。空の文と、使わない言葉が無い', () => {
    const [ja, en] = BOTH.map((language) => stringsOf(HELP_TEXTS[language]));
    expect(en!.map(([path]) => path)).toEqual(ja!.map(([path]) => path));
    expect(ja!.length).toBeGreaterThan(180);
    for (const [path, text] of [...ja!, ...en!]) {
      expect(text.trim(), path).not.toBe('');
      expect(text, path).not.toMatch(/モデル|見本|初めて(?!開)|唯一|\bmodels?\b|\bsamples?\b|for the first time/i);
    }
    for (const [path, text] of en!) expect(text, path).not.toMatch(/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/);
  });

  it.each(BOTH)('%s: [名前] は、どれも画面の文字と、記号も含めて一字ずつ同じ', (language) => {
    const names = stringsOf(HELP_TEXTS[language]).flatMap(([path, text]) => namesIn(text).map((name) => ({ path, name })));
    expect(names.length).toBeGreaterThan(130);
    expect(names.filter(({ name }) => !NAMES[language].has(name))).toEqual([]);
  });

  it('対になる文は、画面の同じ項目を、漏れなく指す', () => {
    const [ja, en] = BOTH.map((language) => stringsOf(HELP_TEXTS[language]).map(([path, text]) => ({ path, marks: namesIn(text).map((name) => ({ name, keys: NAMES[language].get(name)! })) })));
    type Mark = (typeof ja & object)[number]['marks'][number];
    const alone = (from: readonly Mark[], others: readonly Mark[]): readonly string[] => from.filter(({ keys }) => !others.some((other) => [...keys].some((key) => other.keys.has(key)))).map(({ name }) => name);
    expect(ja!.flatMap(({ path, marks }, i) => [...alone(marks, en![i]!.marks), ...alone(en![i]!.marks, marks)].map((name) => `${path}: ${name}`))).toEqual([]);
  });

  it('印は閉じていて、見出しと題には無い', () => {
    for (const language of BOTH) {
      const all = stringsOf(HELP_TEXTS[language]);
      expect(all.filter(([, text]) => helpParts(text).some(({ kind, text: part }) => kind === 'text' && /[[\]]/.test(part)))).toEqual([]);
      const plain = all.filter(([path]) => /^\.(?:open|title|close|tabList|tabs|readme|newTab)\b|\.heading$/.test(path));
      expect(plain.length).toBeGreaterThan(20);
      expect(plain.filter(([, text]) => helpParts(text).some(({ kind }) => kind !== 'text'))).toEqual([]);
    }
  });

  it('並べて描くときに見分ける文が、重ならない', () => {
    for (const language of BOTH) {
      const { start, screen, moving, words, about } = HELP_TEXTS[language];
      const lists: readonly (readonly string[])[] = [
        start.steps.map(([action]) => action),
        start.notes,
        ...[[start.experiments], screen, moving, words, about].flatMap((sections) => [sections.map(({ heading }) => heading), ...sections.map(({ rows }) => rows.map(([name]) => name))]),
      ];
      for (const list of lists) expect(new Set(list).size).toBe(list.length);
    }
  });

  it('文を、印で部品に分ける。閉じていない印と、HTML の形は、ただの文字', () => {
    expect(helpParts('まず [Step ▶]、次に [Reset]。')).toEqual([
      { kind: 'text', text: 'まず ' },
      { kind: 'name', text: 'Step ▶' },
      { kind: 'text', text: '、次に ' },
      { kind: 'name', text: 'Reset' },
      { kind: 'text', text: '。' },
    ]);
    expect(['[名前', '<b>&amp;</b>', ''].map(helpParts)).toEqual([[{ kind: 'text', text: '[名前' }], [{ kind: 'text', text: '<b>&amp;</b>' }], []]);
  });

  it('くわしい説明は、画面の言語の README', () => {
    expect(BOTH.map((language) => README_URLS[language].replace('https://github.com/rex0220/acoustic-lens/blob/main/', ''))).toEqual(['README.ja.md', 'README.md']);
  });
});

describe('案内の中身（HLP-02）', () => {
  it('タブは 5 つ。すべての実験の見どころが、選ぶ欄と同じ順にある', () => {
    expect(HELP_TABS).toHaveLength(5);
    for (const language of BOTH) {
      const { rows } = HELP_TEXTS[language].start.experiments;
      expect(rows.map(([name]) => name)).toEqual(EXPERIMENTS.map(({ id }) => `[${TEXTS[language].samples[id]}]`));
      expect(rows.filter(([, , look]) => look === undefined)).toEqual([]);
    }
  });

  it('画面の欄と操作を、すべて説明している', () => {
    for (const language of BOTH) {
      const t = TEXTS[language];
      const told = (sections: readonly HelpSection[]): ReadonlySet<string> => new Set(sections.flatMap(({ rows }) => rows.flatMap(([name]) => namesIn(name))));
      const shown = [t.story.title, ...Object.values(t.figures.names), t.body.breath, t.overtone.title, t.changes.title, t.meters.title, ...Object.values(t.values.tabs)];
      expect(shown.filter((name) => !told(HELP_TEXTS[language].screen).has(name))).toEqual([]);
      const c = t.controls;
      const controls = [...Object.values(c.begin), c.pause, c.resume, c.speed, c.volume, c.mute, c.step, c.stepBack, c.unit, c.jump, c.moment, c.reset, t.restart, t.settings.names.length, t.settings.names.at, t.settings.names.blow, t.settings.left, t.values.tabs.rebuild, ...Object.values(t.changes.listens), t.changes.restore, t.share.copy];
      expect(controls.filter((name) => !told(HELP_TEXTS[language].moving).has(name))).toEqual([]);
      const row = (name: string, sections: readonly HelpSection[]) => sections.flatMap(({ rows }) => rows).find(([first]) => namesIn(first).includes(name))!;
      expect(namesIn(row(c.unit, HELP_TEXTS[language].moving)[1])).toEqual(Object.values(c.units));
      expect(namesIn(row(c.speed, HELP_TEXTS[language].moving)[1])).toEqual(Object.values(c.speeds));
      expect(namesIn(row(c.jump, HELP_TEXTS[language].moving)[1])).toEqual(Object.values(c.jumps).map(([name]) => name));
      // 計測の 6 つ
      const { fundamental, note, speed, wavelength, centroid, energy } = t.meters;
      expect(namesIn(row(t.meters.title, HELP_TEXTS[language].screen)[1]).slice(0, 6)).toEqual([fundamental, note, speed, wavelength, centroid, energy]);
      // 狭い窓で畳む操作
      expect(namesIn(HELP_TEXTS[language].start.notes[1]!).filter((name) => name !== c.more).sort()).toEqual([c.reset, t.restart, c.unit, c.speed, c.jump, c.moment].sort());
    }
  });

  it('音が出ることと、ヘッドホンでは先に音量を下げること、理想の弦と管であることを、初めに書く', () => {
    const { ja, en } = HELP_TEXTS;
    expect([ja.start.intro, ja.start.before]).toEqual([expect.stringContaining('弦には硬さが無く、管では波が長さの方向だけに進む、理想の計算'), expect.stringMatching(/音が出ます。ヘッドホンでは、先に、機械の音量を下げてください/)]);
    expect([en.start.intro, en.start.before]).toEqual([expect.stringContaining('ideal string with no stiffness and an ideal pipe where waves travel only along its length'), expect.stringMatching(/make a sound\. If you wear headphones, turn the volume of your device down first/)]);
  });

  it('「実験を初めから」と Reset の違いを書く。実験を選ぶと、図と欄も替わることを書く（UI-17・18）', () => {
    // 画面が書いたとおりに動くことは、tests/ui/experiments.test.tsx で見る
    const { ja, en } = HELP_TEXTS;
    const row = (texts: HelpTexts, name: string) => texts.moving[1]!.rows.find(([first]) => first === `[${name}]`)![1];
    expect([row(ja, 'Reset'), row(ja, TEXTS.ja.restart)]).toEqual([expect.stringMatching(/組み替えた値も、図の見え方も、そのままです/), expect.stringMatching(/\[Reset\] と違い、組み替えた値も、大きく見る図も、値の欄も、\[1 区間\] も、その実験の初めに戻ります。\[速さ\] と \[音量\] は変わりません/)]);
    expect([row(en, 'Reset'), row(en, TEXTS.en.restart)]).toEqual([expect.stringMatching(/values you have changed and the view stay as they are/), expect.stringMatching(/Unlike \[Reset\], it also puts back the values you have changed, the large figure, the values panel and \[Section\]\. \[Speed\] and \[Volume\] do not change/)]);
    // 手順の前に、押す順のとおりに書く（1G-01）。狭い窓での場所は、その後
    expect(namesIn(ja.start.before).slice(3)).toEqual([TEXTS.ja.controls.mute, TEXTS.ja.sample, TEXTS.ja.samples.string, TEXTS.ja.restart, TEXTS.ja.restart, TEXTS.ja.controls.more]);
    expect(namesIn(en.start.before).slice(3)).toEqual([TEXTS.en.controls.mute, TEXTS.en.samples.string, TEXTS.en.sample, TEXTS.en.restart, TEXTS.en.restart, TEXTS.en.controls.more]);
    expect([ja.start.experiments.note, en.start.experiments.note]).toEqual([expect.stringMatching(/大きく見る図も、値の欄も、\[1 区間\] も、その実験に合ったもの/), expect.stringMatching(/large figure, the values panel and \[Section\] are set to suit it/)]);
  });

  it('図の新しい 3 つを説明する。動く壁と、動かない音圧の曲線（UI-03）、節の所も動くこと（1bA-03）、枠線の棒（UI-08）', () => {
    const at = (texts: HelpTexts, index: number): string => texts.screen[0]!.rows[index]!.join('\n');
    const { ja, en } = HELP_TEXTS;
    for (const word of ['[閉じた端] は、たたくと、空気を押し込んだ分だけ右へ動き、そこで止まります', '下の音圧の曲線は、静かなときの空気の場所で書いているので、壁と一緒には動きません']) expect(at(ja, 1)).toContain(word);
    for (const word of ['the [closed end] moves right by as much as it pushes the air in, and stays there', 'drawn where the air is at rest, so it does not move with the wall']) expect(at(en, 1)).toContain(word);
    expect([at(ja, 3), at(en, 3)]).toEqual([expect.stringMatching(/その倍音だけを取り出したときの場所です。ほかの倍音も一緒に鳴っているので、節の所でも、弦や空気が動くことがあります/), expect.stringMatching(/for that harmonic taken alone\. The other harmonics sound at the same time, so the string or the air may move even at a node/)]);
    for (const word of ['見ていない側の倍音を、白い枠線だけの棒で重ねます', '音の大きさの差は出ません', '前と後が同じ設定のとき、弦が 2 本の側があるとき、もう一方が鳴り終わった後は、重ねません']) expect(at(ja, 5)).toContain(word);
    for (const word of ['the side you are not looking at is laid over the bars as white outlines', 'do not show which is louder', 'no outlines when “before” and “after” have the same settings, when either side has 2 strings, or after the other side has ended']) expect(at(en, 5)).toContain(word);
  });

  it('管に太さが無いとは書かない。半径は、開口端補正と、残りのエネルギーの計算に使う（1G-03）', () => {
    for (const texts of [HELP_TEXTS, TEXTS]) for (const [, text] of [...stringsOf(texts.ja), ...stringsOf(texts.en)]) expect(text).not.toMatch(/太さ(?:も|の)無い|no width/);
  });

  it('Step Back は、前の目盛りまで戻ると書く。目盛りの間から進めたときは、進める前の所には戻らない（1G-02、STP-03）', () => {
    const bench = studio();
    const { player } = bench;
    player.open(sourceOf(SAMPLES['string-1']), null);
    const ends = [0, 1].map((from) => {
      player.seek(from);
      player.step();
      finish(bench);
      const there = player.state.tick;
      player.stepBack();
      finish(bench);
      return [there, player.state.tick];
    });
    expect(ends).toEqual([[27, 0], [27, 0]]);
    for (const text of [HELP_TEXTS.ja.moving, HELP_TEXTS.en.moving].map((part) => stringsOf(part).map(([, each]) => each).join('\n'))) expect(text).toMatch(/前の目盛りまで戻ります。同じ時刻なら、進んで着いても、戻って着いても、すべての値が同じです|back to the previous one\. Every value at a given moment is the same, whether you reach it going forward or back/);
  });

  it('音が聴こえないときに見る所を、この画面・アドレス・機械・ヘッドホン・離れたときの順に書く（AUD-06、1G-05）', () => {
    const find = (language: Language) => HELP_TEXTS[language].moving.find(({ heading }) => heading === { ja: '音が聴こえないとき', en: 'When you hear nothing' }[language])!;
    expect(find('ja').rows.map(([name]) => name)).toEqual(['この画面', 'ページのアドレス', '機械の音量', 'ヘッドホン', '別のタブやアプリに移ったとき']);
    const all = (language: Language): string => stringsOf(find(language)).map(([, text]) => text).join('\n');
    for (const word of ['http:// で始まるページを、別の機械から開いていると、音は出ません', 'iPhone では、消音の設定', 'つなぎ先', '止めた時刻が、聴こえた所とずれる', '図と値と解説は、同じように動きます']) expect(all('ja')).toContain(word);
    for (const word of ['starts with http:// makes no sound when you open it from another device', 'iPhone may make no sound in silent mode', 'which device they are connected to', 'may differ from what you heard', 'figures, values and explanation work in the same way']) expect(all('en')).toContain(word);
  });

  it('計算していないもの（設計書 4 章）を、漏れなく書く', () => {
    const all = (language: Language): string => HELP_TEXTS[language].about[3]!.rows.flat().join('\n');
    for (const word of ['[硬さ] が [無] の弦の、曲げにくさ', '曲がるたびに弦の中で失われる分', '弦の断面が傾くこと', '弦の長さの向きに伝わる波', '弦を支える所の曲がり', '巻き線とハンマー', '弦の伸び', '胴と部屋の響き', '指やつめの幅', '縦と横の揺れの違い', '音が減る場所の違い', '高い音ほど変わる開口端補正', '開いた端どうしの影響', '左の端から出る音', '息の乱れと雑音', '唇とリード', '口の開き方の変化']) expect(all('ja')).toContain(word);
    for (const word of ['Bending of a string with [Stiffness] set to [Off]', 'What is lost inside the string each time it bends', 'Tilting of the cross-section', 'waves that squeeze the string along its length', 'bending of the supports', 'Wound strings and hammers', 'Stretching', 'The body and the room', 'The width of a finger or nail', 'swinging up and down and swinging sideways', 'Where the sound is lost', 'The end correction changing for higher sounds', 'the effect of open ends on each other', 'the sound from the left end', 'Roughness and noise of the breath', 'Lips and reeds', 'Changes at the mouth']) expect(all('en')).toContain(word);
    // v1.2.0・v1.3.0 から計算するものを、計算していないと書いたままにしない（HLP-04）
    for (const language of BOTH) for (const [path, text] of stringsOf(HELP_TEXTS[language])) expect(text, path).not.toMatch(/吹き続ける音は|入れ続ける音|blowing into it|硬さと太さ|Stiffness and thickness/);
  });

  it('吹いた音の、続くわけ・跳ぶわけ・本物との違い・実物の偶数倍音と、出典を書く（HLP-04、P41、8.3）', () => {
    const [ja, en] = BOTH.map((language) => HELP_TEXTS[language].about.map(({ rows }) => rows.flat().join('\n')));
    for (const [texts, words] of [
      [ja!, ['往復する間に失われる分を足します', '口の渦で失われる分が、足す分より早く増えます', '閉管は、奇数倍の高さでしか響かないので', '特定の笛に合わせたものではありません', '本物のパンパイプでは、偶数倍音も鳴り', '（Fletcher、2005）']],
      [en!, ['makes up for what it loses on each round trip', 'grows faster than what the breath adds', 'A closed pipe resonates only at odd multiples', 'not matched to a particular flute', 'Real panpipes do have even harmonics', '(Fletcher, 2005)']],
    ] as const) for (const word of words) expect(texts[1]).toContain(word);
    // 息の式は出典のある表に、口の寸法は仮の値の表に（GEN-05）
    for (const texts of [ja!, en!]) expect([texts[5]!.includes('Terrien'), texts[6]!.includes('Auvray'), texts[5]!.includes('Auvray')]).toEqual([true, true, false]);
    // 管は「無い」とは書かず、「響かない」と書く（付録 C.24）。吹く管を、金管や尺八のしくみとは書かない（P41）
    for (const language of BOTH) expect(stringsOf(HELP_TEXTS[language]).map(([, text]) => text).join()).not.toMatch(/尺八|トランペット|金管|shakuhachi|trumpet|brass/i);
  });

  it('硬い弦の、ずれるわけ・効くもの・端の留め方・本物のピアノとの違いと、出典を書く（HLP-04、PHY-17・18、P62・P64・P70）', () => {
    const [ja, en] = BOTH.map((language) => HELP_TEXTS[language].about.map(({ rows }) => rows.flat().join('\n')));
    for (const [texts, words] of [
      [ja!, ['[硬さ] を [有] にしたときだけ、弦の曲げにくさを計算に入れます', '細かく曲がった波ほど、曲げにくさが強く効くので、速く進みます', '弦が太いほど、短いほど、張り方がゆるいほど、ずれは大きくなります', '動かないが、傾くことはできる', 'どの波も、正負が逆になって返ります', '違いが見えるように、ピアノのいちばん低い弦より、大きくしました', '（Dalmont、2021）']],
      [en!, ['included only when [Stiffness] is [On]', 'The finer a wave is, the more the resistance to bending matters, so the faster it travels', 'The thicker, shorter or slacker the string, the larger the shift', 'cannot move, but they can tilt', 'Every wave returns with its sign reversed', 'it was chosen larger than for the lowest string of a piano', '(Dalmont, 2021)']],
    ] as const) for (const word of words) expect(texts[2]).toContain(word);
    // ヤング率と式は出典のある表に、減り方は仮の値の表に（GEN-05、P70）。読んでいない規格は、そう書く
    for (const [texts, words, unread, decay] of [[ja!, ['ASTM A228', 'Wikipedia', 'Gràcia', 'Sanz-Perela'], '規格そのものは読んでいません', '硬い弦にも、弦の値を、そのまま使います'], [en!, ['ASTM A228', 'Wikipedia', 'Gràcia', 'Sanz-Perela'], 'The standard itself has not been read', 'A stiff string uses the values for the string as they are']] as const) {
      for (const word of [...words, unread]) expect([texts[5]!.includes(word), texts[6]!.includes(word)], word).toEqual([true, false]);
      expect(texts[6]).toContain(decay);
    }
    for (const [texts, word] of [[ja!, '減り方は、硬さの無い弦と同じです'], [en!, 'A stiff string fades in the same way as a string with no stiffness']] as const) expect(texts[3]).toContain(word);
    for (const language of BOTH) {
      const all = stringsOf(HELP_TEXTS[language]).map(([, text]) => text).join();
      // 聴き分けられるずれの大きさの文献は、中身を確かめていないので出さない。「ピアノの低い弦の音」とは書かない（8.9）
      expect(all).not.toMatch(/Järveläinen|ピアノの低い弦の音|ふつうのピアノ|ordinary piano|typical piano|sound of a (?:low )?piano/i);
      // 1 往復で同じ形に戻る、ちょうど整数倍になる、と書く所は、硬さの無い弦のことだと書く（8.9 の表）
      const { words } = HELP_TEXTS[language];
      expect([words[0]!.rows[2]![1], words[1]!.rows[1]![1]]).toEqual(language === 'ja' ? [expect.stringContaining('硬さの無い弦と開管では 1 往復'), expect.stringContaining('硬い弦では、上の倍音ほど、整数倍より高くなります')] : [expect.stringContaining('1 round trip for a string with no stiffness or an open pipe'), expect.stringContaining('In a stiff string, the higher the harmonic, the further it is above its whole multiple')]);
    }
  });
});

/** 動きが終わるまで進める */
const finish = ({ player, pass }: ReturnType<typeof studio>): void => {
  for (let count = 0; player.isBusy; count += 1) {
    if (count > 1000) throw new Error('終わらない');
    pass(16);
  }
};
const sample = (id: SampleId, changes: Settings = {}): Source => adjusted(sourceOf(SAMPLES[id], id), changes);
/** いま見せている解説 */
const storyAt = ({ source: { definition, run }, state, unit }: Player, language: Language, speed: number | null = null) => {
  const story = explain({ definition, run, state, unit, speed });
  const { title, paragraphs } = tellStory(story, TEXTS[language]);
  return { scene: story.scene, text: [title, ...paragraphs].join('\n') };
};
const milliseconds = (seconds: number): string => f.moment(seconds, TEXTS.en.time);
const pitchOf = ({ run }: Source): string => f.hertz(run.bodies[0]!.fundamental);
const nameOf = ({ run }: Source): string => f.letterOf(noteOf(run.bodies[0]!.fundamental));
/** 1〜12 倍音の、整数倍からのずれ（セント） */
const centsOf = ({ run }: Source): readonly number[] => harmonicsOf(stateOf(run, 0)).bodies[0]!.frequencies.map((hertz, i, [one]) => 1200 * Math.log2(hertz / (i + 1) / one!));
/** 鋼の線の密度（kg/m³。要件 A.26 の出典 1） */
const STEEL_DENSITY = 7850;
const levelsOf = ({ run }: Source, tick = 0, body = 0): readonly number[] => harmonicsOf(stateOf(run, tick)).bodies[body]!.levels;
const EVEN = [2, 4, 6, 8, 10, 12];
const ODD = [1, 3, 5, 7, 9, 11];

/** 文に書いた事実。どれも、製品の計算から求める */
interface Facts {
  /** 「硬い弦」で、1 倍音の波が 1 往復するまでに押す `Step` の回数 */
  readonly stiffSteps: number;
  /** 「吹き続ける」を、100 Pa から 500 Pa にした前と後。`stop` は、息を止めた時刻（秒） */
  readonly blown: { readonly stop: string; readonly soft: SteadySound; readonly hard: SteadySound };
  readonly seconds: number;
  readonly toLeft: number;
  readonly toRight: number;
  readonly tripTime: string;
  readonly toCount: number;
  readonly open: number;
  readonly flipped: number;
  readonly closed: number;
}
let facts: Facts;

beforeAll(() => {
  // 案内の手順の 1〜6 と同じに動かす
  const room = studio();
  const { player, pass, clock } = room;
  const step = (): void => {
    player.step();
    finish(room);
  };
  const began = clock.now;
  player.begin();
  pass(100);
  expect(room.isPlaying()).toBe(true);
  while (player.isGoing) pass(16);
  const seconds = (clock.now - began) / 1000;
  expect(player.state.tick).toBe(player.source.run.end);
  player.begin();
  pass(700);
  player.pause();
  const { tick } = player.state;
  expect([tick > 0, player.isGoing, room.isPlaying()]).toEqual([true, false, false]);
  expect(room.after(() => player.resume())).toEqual([`play ${tick}`]);
  player.jump('start');
  player.setUnit('eighth');
  const until = (kind: string, check: () => boolean = () => true): number => {
    for (let count = 1; count <= 40; count += 1) {
      step();
      if (storyAt(player, 'ja').scene.kind === kind && check()) return count;
    }
    throw new Error(`${kind} にならない`);
  };
  const toLeft = until('bounced');
  expect(storyAt(player, 'ja').text).toMatch(/左の端で返りました[\s\S]*帰りの波の山（.*）が左の端に着き、谷（.*）になって返りました/);
  const toRight = until('bounced');
  expect(storyAt(player, 'ja').text).toMatch(/右の端で返りました[\s\S]*行きの波の山（.*）が右の端に着き、谷（.*）になって返りました/);
  player.jump('trip');
  finish(room);
  expect(storyAt(player, 'ja').scene.kind).toBe('triangle');
  const tripTime = milliseconds(player.state.seconds);
  const there = readingsOf(player.state);
  player.stepBack();
  finish(room);
  expect(player.state.tick).toBeLessThan(there.tick);
  step();
  expect(readingsOf(player.state)).toEqual(there);

  // 7〜10。開管と閉管
  const [open, closed] = [sample('open-pipe-1'), sample('closed-pipe-1')];
  player.open(closed, open);
  for (const [side, source] of [['before', open], ['after', closed]] as const) {
    player.listen(side);
    pass(100);
    expect([room.heard(), room.isPlaying(), player.speed]).toEqual([source, true, 1]);
  }
  const count = (side: 'before' | 'after') => {
    player.listen(side);
    player.jump('start');
    const toCount = until('counting');
    for (const [language, words] of [['ja', 'ここから数えます'], ['en', 'Count from here']] as const) expect(storyAt(player, language).text).toContain(words);
    return toCount;
  };
  const isFlipped = (): boolean => storyAt(player, 'ja').text.includes('正負が逆の形になりました');
  const toCount = count('before');
  const openSteps = until('counted');
  expect(storyAt(player, 'ja').text).toMatch(/元の形に戻りました（1 回め）[\s\S]*小さく、少し丸くなっています/);
  expect(count('after')).toBe(toCount);
  const flipped = until('counted', isFlipped);
  const closedSteps = flipped + until('counted', () => !isFlipped());
  expect(storyAt(player, 'ja').text).toContain('元の形に戻りました（1 回め）');
  // そのときの「前と後」と、倍音の棒
  const { before, after } = comparisonOf(player)!;
  const levels = [before, after].map(({ state }) => harmonicsOf(state as Exclude<typeof state, string>).bodies[0]!.levels);
  expect(levels[0]!.filter(isSilent)).toEqual([]);
  expect(EVEN.map((n) => isSilent(levels[1]![n - 1]!))).toEqual(EVEN.map(() => true));
  expect(ODD.map((n) => isSilent(levels[1]![n - 1]!))).toEqual(ODD.map(() => false));

  // 11。弦の長さを半分に
  player.open(sample('string-1'), null);
  player.adjust('length', 0.325, true);
  player.settle('length');
  expect([pitchOf(player.source), nameOf(player.source)]).toEqual(['440.0 Hz', 'A4']);
  player.restore('length');
  expect(pitchOf(player.source)).toBe('220.0 Hz');

  // 12〜13。吹き続ける
  const [tapped, blowing] = [sample('open-pipe-1'), sample('blow-open-1')];
  player.open(blowing, tapped);
  for (const [side, source] of [['before', tapped], ['after', blowing]] as const) {
    player.listen(side);
    pass(100);
    expect([room.heard(), room.isPlaying(), player.speed]).toEqual([source, true, 1]);
  }
  player.pause();
  player.jump('trip');
  finish(room);
  const stop = f.fixed(player.state.seconds, 0);
  player.adjust('blow', 500, true);
  player.settle('blow');
  const [soft, hard] = [blowing, player.source].map(({ run: each }) => steadyOf(each)!.sound!);
  // 左の端の「戻す」と同じに、鳴らし方を戻すと、たたく管になる
  player.turnInto('tap');
  expect((player.source.definition.bodies[0] as PipeDefinition).blow).toBeUndefined();

  // 14〜15。硬い弦。標準の弦は三角に戻り、硬い弦は戻らない
  const [thick, stiff] = [sample('thick-string-1'), sample('stiff-string-1')];
  player.open(stiff, thick);
  player.setUnit('eighth');
  const stiffSteps = until('triangle');
  const returned = [['ja', '1 倍音の波が、1 往復しました', '形は、初めと似ていますが、同じではありません'], ['en', TEXTS.en.story.returned.stiff.title('1'), TEXTS.en.story.returned.stiff.near]] as const;
  for (const [language, ...words] of returned) for (const word of words) expect(storyAt(player, language).text).toContain(word);
  for (const [side, source] of [['before', thick], ['after', stiff]] as const) {
    player.listen(side);
    pass(100);
    expect([room.heard(), room.isPlaying(), player.speed]).toEqual([source, true, 1]);
  }
  player.pause();

  facts = { stiffSteps, blown: { stop, soft: soft!, hard: hard! }, seconds, toLeft, toRight, tripTime, toCount, open: openSteps, flipped, closed: closedSteps };
}, 30_000);

/** 確かめた言葉。文と組にする */
const told: Record<Language, (readonly [text: string, word: string])[]> = { ja: [], en: [] };
type Pick = (texts: HelpTexts) => string;
const expectWords = (pick: Pick, ja: readonly string[], en: readonly string[]): void => {
  for (const [language, words] of [['ja', ja], ['en', en]] as const) {
    const text = pick(HELP_TEXTS[language]);
    for (const word of words) {
      expect(text).toContain(word);
      told[language].push([text, word]);
    }
  }
};
const step = (index: number): Pick => (texts) => texts.start.steps[index]!.join('\n');
const look = (index: number): Pick => (texts) => texts.start.experiments.rows[index]!.join('\n');
type Tab = Exclude<(typeof HELP_TABS)[number], 'start'>;
const rowOf = (tab: Tab, section: number, row: number): Pick => (texts) => texts[tab][section]!.rows[row]!.join('\n');
const noteTextOf = (tab: Tab, section: number): Pick => (texts) => texts[tab][section]!.note!;

const count = (value: number): string => value.toLocaleString('en-US');
const [STRING] = SAMPLES['string-1'].bodies as [StringDefinition];
const [OPEN] = SAMPLES['open-pipe-1'].bodies as [PipeDefinition];
const [CLOSED] = SAMPLES['closed-pipe-1'].bodies as [PipeDefinition];
/** 1 往復で進む、`unit` の目盛りの数 */
const marksPerTrip = (unit: StepUnit): number => {
  const { player } = studio();
  player.setUnit(unit);
  let marks = 0;
  for (; player.state.tick < player.source.run.roundTrip; marks += 1) player.step();
  return marks;
};
/** 鳴り終わりの時刻（秒） */
const lastingOf = ({ run: { end, tickSeconds } }: Source): number => Number((end * tickSeconds).toFixed(2));
const centsBetween = (one: Source, other: Source): number => 1200 * Math.log2(one.run.bodies[0]!.fundamental / other.run.bodies[0]!.fundamental);

/** 文に書いた数の確かめ。最後に、確かめていない数が残らないことを見る */
const CHECKS: Readonly<Record<string, () => void>> = {
  '「はじめに」の手順（HLP-04）': () => {
    const [string, half] = [sample('string-1'), sample('string-1', { length: 0.325 })];
    const [open, closed] = [sample('open-pipe-1'), sample('closed-pipe-1')];
    expect(facts.seconds).toBeCloseTo(4, 0);
    expect(f.fixed(string.run.end * string.run.tickSeconds, 2)).toBe('4.00');
    expectWords(step(0), ['[1x]', `${pitchOf(string)} の音（${nameOf(string)}）が鳴り始め`, '4 秒で鳴り終わります'], ['[1x]', `A tone of ${pitchOf(string)} (${nameOf(string)})`, 'ends after 4 seconds']);
    expectWords(step(1), [], []);
    expect(facts.toLeft).toBe(2);
    expectWords(step(2), ['[1/8]', `[Step ▶] を ${facts.toLeft} 回`, `${facts.toLeft} 回めで、左へ進んだ波の山が左の端に着き、谷になって`], ['[1/8]', '[Step ▶] twice', 'On the second press, the crest going left reaches the left end and comes back as a trough']);
    expectWords(step(3), [`[Step ▶] を ${facts.toRight} 回`, '右へ進んだ波の山が右の端に着き、谷になって'], [`[Step ▶] ${facts.toRight} more times`, 'the crest going right reaches the right end and comes back as a trough', 'at both ends a crest returns as a trough']);
    expectWords(step(4), ['[1 往復め]', '波が 1 往復して', `${facts.tripTime.replace(' ms', '')} ミリ秒しか`, `1 秒に ${pitchOf(string).replace(' Hz', '')} 回くり返す`, `${pitchOf(string)} の音`], ['[1st trip]', 'one round trip', `${facts.tripTime} have passed`, `${pitchOf(string).replace(' Hz', '')} times a second`, `a tone of ${pitchOf(string)}`]);
    expectWords(step(5), ['1 つ前の目盛り', 'どの値も変わりません'], ['back one mark', 'Every value is the same']);
    expect(OPEN.length).toBe(CLOSED.length);
    expect(Math.abs(centsBetween(open, closed) - 1200)).toBeLessThan(1);
    expectWords(step(6), [`両端の開いた管で ${pitchOf(open)}`, `左の端を閉じた管で ${pitchOf(closed)}`, '長さは同じなのに、後のほうが 1 オクターブ低く'], [`open at both ends, at ${pitchOf(open)}`, `left end closed, at ${pitchOf(closed)}`, 'equally long, yet “after” sounds one octave lower']);
    expectWords(step(7), [`[Step ▶] を ${facts.toCount} 回`, `続けて ${facts.open} 回押すと、元の形に、少し小さく、丸くなって`], [`[Step ▶] ${facts.toCount} times`, `Press ${facts.open} more times, and the shape comes back, a little smaller and rounder`]);
    expect(facts.closed / facts.open).toBe(2);
    expectWords(step(8), [`${facts.toCount} 回押した所から数えます`, `${facts.flipped} 回では、正負が逆の形`, `元の形に戻るのは ${facts.closed} 回め`, '2 倍の時間がかかるので、1 オクターブ低く'], [`[Step ▶] ${facts.toCount} times`, `After ${facts.flipped} presses, the shape has its sign reversed`, 'The first shape comes back', `at press ${facts.closed}`, 'takes twice as long to repeat, so the tone is one octave lower']);
    expectWords(step(9), ['塗った棒は、後の閉管です。2・4・6 倍音などの偶数倍音が [ほぼ 0] で、1・3・5 倍音などの奇数倍音は残って', '白い枠線だけの棒は、前の開管で、偶数倍音も', '2 つの管'], ['The filled bars are “after”, the closed pipe. Even harmonics such as 2, 4 and 6 are [about 0], while odd harmonics such as 1, 3 and 5 remain', 'The white outlines are “before”, the open pipe, which has the even harmonics too', 'the two pipes']);
    expect([STRING.length / 2, centsBetween(half, string)]).toEqual([0.325, expect.closeTo(1200, 1)]);
    expectWords(step(10), ['0.325 m まで', `長さが半分になると、高さは 2 倍の ${pitchOf(half)}（${nameOf(half)}）で、1 オクターブ高く`], ['to 0.325 m', `Half the length gives twice the frequency: ${pitchOf(half)} (${nameOf(half)}), one octave higher`]);
    // 12〜13。吹き続ける。動かした結果は、beforeAll の blown
    const [tapped, blown] = [sample('open-pipe-1'), sample('blow-open-1')];
    expectWords(step(11), [`${lastingOf(tapped)} 秒で鳴り終わります`, `${facts.blown.stop} 秒で息を止める`, `吹いている間は ${f.hertz(facts.blown.soft.pitch)}`], [`ends after ${lastingOf(tapped)} s`, `stops at ${facts.blown.stop} s`, `sounds at ${f.hertz(facts.blown.soft.pitch)} while the breath goes on`]);
    expect([steadyOf(blown.run)!.trend, steadyOf(blown.run)!.grownTick! > 0]).toEqual(['steady', true]); // だんだん大きくなり、同じ大きさで続く
    const { soft, hard } = facts.blown;
    expect([soft.overtone, hard.overtone, Math.round(12 * Math.log2(hard.pitch / soft.pitch))]).toEqual([1, 2, 12]);
    expectWords(step(12), ['500 Pa まで', `${f.hertz(soft.pitch)} だった音が、ほぼ 1 オクターブ高い ${f.hertz(hard.pitch)} に`, `${hard.overtone} 倍音のほうを強く`], ['to 500 Pa', `rises from ${f.hertz(soft.pitch)} to ${f.hertz(hard.pitch)}, about one octave`, `feeds harmonic ${hard.overtone} of the pipe more than the fundamental`]);
    // 14〜15。硬い弦。点線は基音の整数倍の所（枠線の側も、自分の基音で割る。8.7）
    const [thick, stiff] = [sample('thick-string-1'), sample('stiff-string-1')].map(centsOf);
    expect(thick!.map((cents) => f.fixed(cents, 3))).toEqual(thick!.map(() => '0.000'));
    expect(stiff!.slice(1).every((cents, i) => cents > stiff![i]!)).toBe(true);
    expect(levelsOf(sample('thick-string-1')).filter(isSilent)).toEqual([]); // 枠線の棒は、12 個とも有る
    expectWords(step(13), [`[Step ▶] を ${facts.stiffSteps} 回`, '1 倍音の波が、1 往復した所です', '初めの三角に戻りました', '初めと似ていますが、同じではありません'], [`[Step ▶] ${facts.stiffSteps} times`, 'harmonic 1 has made one round trip', 'the standard string was back in its triangle', 'is like the first one, but not the same']);
    expectWords(step(14), ['ちょうど整数倍の所', `8 倍音は、${Math.round(stiff![7]!)} セント高く`], ['exact whole multiples', `Harmonic 8 is ${Math.round(stiff![7]!)} cents high`]);
  },
  '9 つの実験の見どころ': () => {
    expect(EXPERIMENTS).toHaveLength(9);
    expectWords((texts) => texts.start.experiments.heading, ['9 つの実験'], ['the 9 experiments']);
    expect(levelsOf(sample('string-1')).filter(isSilent)).toEqual([]);
    expectWords(look(0), [`長さ ${STRING.length} m の弦の、左の端から ${STRING.pluck.at}% の所`, '2 つの波に分かれ、1 往復で、また三角に', '1〜12 倍音が、どれも鳴って'], [`${STRING.length} m long is pulled at a point ${STRING.pluck.at}% from the left end`, 'splits into 2 waves', 'after one round trip', 'Harmonics 1–12 all sound']);
    // 開口端補正
    const corrected = centsBetween(sample('open-pipe-1', { correction: true }), sample('closed-pipe-1', { correction: true }));
    const ends = ({ left }: PipeDefinition): number => (left === 'open' ? 2 : 1);
    const added = (id: SampleId, ownEnds: number): void => expect((OPEN.length + (ownEnds * END_CORRECTION * OPEN.radius) / 1000) / OPEN.length).toBeCloseTo(2 ** (centsBetween(sample(id), sample(id, { correction: true })) / 1200), 9);
    added('open-pipe-1', ends(OPEN));
    added('closed-pipe-1', ends(CLOSED));
    expectWords(look(1), [`長さ ${OPEN.length} m の管の左の端`, '1 オクターブ低くなり、偶数倍音が無く', `差は ${count(Math.round(corrected))} セントに`, `開管には ${ends(OPEN)} つ、閉管には ${ends(CLOSED)} つ`], [`a pipe ${OPEN.length} m long`, 'open at both ends', 'by one octave and takes away the even harmonics', 'on in both pipes', `shrinks to ${count(Math.round(corrected))} cents`, `${ends(OPEN)} ends of the open pipe but only ${ends(CLOSED)} of the closed pipe`]);
    // 弾く位置
    const [near, middle] = [sample('pluck-end-1'), sample('pluck-middle-1')];
    const [nearAt, middleAt] = [near, middle].map(({ definition: { bodies: [body] } }) => (body as StringDefinition).pluck.at);
    expect(EVEN.map((n) => isSilent(levelsOf(middle)[n - 1]!))).toEqual(EVEN.map(() => true));
    expect(ODD.map((n) => isSilent(levelsOf(middle)[n - 1]!))).toEqual(ODD.map(() => false));
    expect(levelsOf(near).flatMap((level, i) => (isSilent(level) ? [i + 1] : []))).toEqual([100 / nearAt!]);
    const centroids = [near, middle].map(({ run }) => f.hertz(harmonicsOf(stateOf(run, 0)).centroid!, 0));
    expectWords(look(2), [`端の近く（${nearAt}%）、後は真ん中（${middleAt}%）`, '偶数倍音が無くなり', `前が ${centroids[0]}、後が ${centroids[1]}`, `前では ${100 / nearAt!} 倍音だけが無くなります`, `${100 / nearAt!} 倍音の節`], [`near the end (${nearAt}%) “before”, and in the middle (${middleAt}%) “after”`, 'no even harmonics', `is ${centroids[0]} “before” and ${centroids[1]} “after”`, `lacks only harmonic ${100 / nearAt!}`, `a node of harmonic ${100 / nearAt!}`]);
    // うなり
    const { run: { bodies: [one, other] } } = sample('beats-1');
    const gap = gapOf(one!.fundamental, other!.fundamental);
    expect(gap.kind).toBe('beat');
    expectWords(look(3), [`${f.hertz(one!.fundamental)} と ${f.hertz(other!.fundamental)} の 2 本の弦`, `1 秒に ${f.fixed(gap.hertz, 0)} 回`, '[1 秒]', 'くびれて見える所が、静かな所', '[2 本目の張力]'], [`Two strings at ${f.hertz(one!.fundamental)} and ${f.hertz(other!.fundamental)}`, `${f.fixed(gap.hertz, 0)} times a second`, 'at [1 second], it is quiet where the shape is narrow', '[Tension 2]']);
    // 吹く。文のとおりになることは experiments.test.ts と outcomes-blown-*.test.ts でも見る
    const [tapped, ...blown] = (['open-pipe-1', 'blow-open-1', 'blow-open-strong-1', 'blow-closed-1', 'blow-closed-strong-1'] as const).map((id) => sample(id));
    const [soft, hard, closedSoft, closedHard] = blown.map(({ run }) => steadyOf(run)!.sound!);
    const [first, strong, closed, closedStrong] = blown.map(({ definition: { bodies: [body] } }) => (body as PipeDefinition).blow!);
    const seconds = (value: number): string => String(Number(value.toFixed(1)));
    const { run } = tapped!;
    expectWords(look(4), [`長さ ${OPEN.length} m の開管`, '左の端を 1 回たたき', `${first!.pressure} Pa の強さで ${first!.duration} 秒`, `${seconds(run.end * run.tickSeconds)} 秒で鳴り終わります`, '[1 秒]'], [`A pipe ${OPEN.length} m long is open at both ends`, 'tapped 1 time', `at ${first!.pressure} Pa for ${first!.duration} s`, `ends after ${seconds(run.end * run.tickSeconds)} s`, 'at [1 second]']);
    const heard = ({ levels }: SteadySound): readonly number[] => [1, 2, 3, 4, 5, 6].filter((n) => !isSilent(levels[n - 1]!));
    const [gone, left] = [heard(soft!).filter((n) => !heard(hard!).includes(n)), heard(hard!)];
    expect([soft!.overtone, Math.round(12 * Math.log2(hard!.pitch / soft!.pitch)), closedSoft!.overtone, Math.round(12 * Math.log2(closedHard!.pitch / closedSoft!.pitch))]).toEqual([1, 12, 1, 12 + 7]);
    expectWords(look(5), [`前は ${first!.pressure} Pa、後は ${strong!.pressure} Pa`, `ほぼ 1 オクターブ上の ${hard!.overtone} 倍音`, `${gone.join('・')} 倍音は無くなり、${left.join('・')} 倍音が残り`, '前の音は、小さく'], [`at ${first!.pressure} Pa “before”, and at ${strong!.pressure} Pa “after”`, `about one octave up, to harmonic ${hard!.overtone}`, `Harmonics ${gone.slice(0, -1).join(', ')} and ${gone.at(-1)} vanish, and ${left.slice(0, -1).join(', ')} and ${left.at(-1)} stay`]);
    expect(closedHard!.overtone).not.toBe(2);
    // 硬い弦の 2 つ。文のとおりになることは experiments.test.ts と outcomes-stiff.test.ts でも見る
    const strings = (['thick-string-1', 'stiff-string-1', 'stiff-long-1', 'stiff-short-1'] as const).map((id) => sample(id));
    const [thick, stiff, long, short] = strings.map(({ definition: { bodies: [body] } }) => body as WireDefinition);
    expect([new Set(strings.map((_, i) => [thick, stiff, long, short][i]!.diameter)).size, thick!.length, thick!.tension, thick!.stiffness, stiff!.stiffness === null, long!.length / short!.length]).toEqual([1, stiff!.length, stiff!.tension, null, false, 2]);
    const shifts = strings.map((each) => centsOf(each).map(Math.round));
    expectWords(look(7), [`太さ ${stiff!.diameter} mm、長さ ${stiff!.length} m の鋼の弦`, '1 往復しても', `8 倍音で ${shifts[1]![7]} セント、12 倍音で ${shifts[1]![11]} セント`], [`A steel string ${stiff!.diameter} mm thick and ${stiff!.length} m long`, 'After one round trip', `harmonic 8 by ${shifts[1]![7]} cents, and harmonic 12 by ${shifts[1]![11]} cents`]);
    const pitches = [strings[2]!, strings[3]!].map(({ run }) => f.hertz(run.bodies[0]!.fundamental, 0));
    expect(pitches[0]).toBe(pitches[1]);
    const { louder } = shiftOf(strings[2]!.run, strings[3]!.run)!;
    const quieter = f.fixed(-louder, 0);
    expectWords(look(8), [`前は ${long!.length} m の弦を ${long!.tension} N で、後は半分の長さの弦を ${short!.tension} N で`, `どちらも約 ${pitches[0]}`, `8 倍音のずれは、前が ${shifts[2]![7]} セント、後が ${shifts[3]![7]} セント`, `約 ${quieter} dB 小さく`], ['Two steel strings', `“Before” is ${long!.length} m long, at a tension of ${long!.tension} N. “After” is half as long, at ${short!.tension} N`, `both sound at about ${pitches[0]}`, `Harmonic 8 is ${shifts[2]![7]} cents high “before”, and ${shifts[3]![7]} cents high “after”`, `about ${quieter} dB quieter`]);
    expectWords(look(6), [`前は ${closed!.pressure} Pa、後は ${closedStrong!.pressure} Pa`, '2 倍音には跳べず', `ほぼ 1 オクターブと 5 度上の、${closedHard!.overtone} 倍音`], [`at ${closed!.pressure} Pa “before”, and at ${closedStrong!.pressure} Pa “after”`, 'cannot jump to harmonic 2', `about an octave and a fifth up, to harmonic ${closedHard!.overtone}`]);
  },
  '画面の見かたと、動かし方': () => {
    const [first, last] = [OVERTONES[0], OVERTONES.at(-1)!];
    expectWords((texts) => texts.start.notes[2]!, ['[1x]'], ['[1x]']);
    expectWords(rowOf('screen', 0, 0), ['[1x]'], ['[1x]']);
    expectWords(rowOf('screen', 0, 1), ['2 つの [足し算]'], []);
    const [red, green, blue] = readFileSync(new URL('../src/ui/theme.css', import.meta.url), 'utf8').match(/--color-breath: #(..)(..)(..);/)!.slice(1).map((part) => parseInt(part, 16)) as [number, number, number];
    expect(green > 200 && green > red + 60 && green > blue + 60).toBe(true); // 明るい緑
    expectWords(rowOf('screen', 0, 2), ['明るい緑の線', '[開いた端] を、上から下へ', '中と外に分かれ', 'いま何 % が中へ向いているか', '[1x]'], ['bright green line', '[open end] on the right from top to bottom', 'what % is going in now', '[1x]']);
    expectWords(rowOf('screen', 0, 3), [`${first}〜${last} 倍音から`], [`harmonics ${first}–${last}`]);
    expectWords(rowOf('screen', 0, 4), ['[3 周期]', '1 回ごとの揺れ', '[1 秒]'], ['[3 periods]', '[1 second]']);
    const { length } = levelsOf(sample('string-1'));
    expectWords(rowOf('screen', 0, 5), [`1〜${length} 倍音の大きさ`, 'いちばん大きいものを 0 dB', `−${-SILENT} dB より小さい`, '[ほぼ 0]', 'いちばん強い倍音が 0 dB', '弦が 2 本の側'], [`harmonics 1–${length}, with the largest as 0 dB`, `below −${-SILENT} dB`, '[about 0]', 'strongest harmonic of each side is 0 dB', 'either side has 2 strings']);
    for (const word of ['横が、基音の何倍かになります', '縦の点線が、ちょうど整数倍の所', '[ずれ] の行']) expect(rowOf('screen', 0, 5)(HELP_TEXTS.ja)).toContain(word);
    for (const word of ['the position across is how many times the fundamental', 'The dotted upright lines are at exact whole multiples', 'the [Shift] row']) expect(rowOf('screen', 0, 5)(HELP_TEXTS.en)).toContain(word);
    expect(FIGURES).toHaveLength(3);
    expectWords(noteTextOf('screen', 0), ['1 つ選びます。ほかの 2 つは', '[1x]', '直近の 1 周期', '1 秒に 1 回の揺れ'], ['Choose one figure to see large. The other two', '[1x]', '1 swing a second']);
    expectWords(rowOf('screen', 1, 0), ['1 つずつ標準に'], ['one at a time']);
    expectWords(rowOf('screen', 1, 1), ['（A4=440 Hz）', '弦が 2 本のとき', '[1 秒のうなり]', '2 本の高さ', '[波の速さ（1 倍音）]'], ['(A4=440 Hz)', 'With 2 strings', 'the two pitches', '[Beats per second]', '[Speed (harmonic 1)]']);
    // 太さと硬さは、弦が 1 本のときだけ変えられる（UI-12、8.5）
    expect([settingsOf(sample('string-1').definition), settingsOf(sample('beats-1').definition)].map((each) => 'stiff' in each && 'diameter' in each)).toEqual([true, false]);
    expectWords(rowOf('screen', 1, 3), ['弦が 2 本のときは、[太さ] と [硬さ] は変えられません'], ['With 2 strings, you cannot change [Thickness] or [Stiffness]']);

    expectWords(rowOf('moving', 0, 2), ['[1x] は実際の速さ', '[1/200x] と [1/1000x]'], ['[1x] is the real speed', '[1/200x] and [1/1000x]']);
    expectWords(rowOf('moving', 0, 3), [`−${-VOLUME.initial} dB です`], [`−${-VOLUME.initial} dB when the page opens`]);
    const lasting = (id: SampleId, changes: Settings = {}): number => lastingOf(sample(id, changes));
    const { run: blown } = sample('blow-open-1');
    expect([lasting('blow-open-1'), lasting('blow-open-1', { decay: null }), lasting('blow-closed-1')]).toEqual([2.5, ENDLESS_SECONDS, 2.5]);
    expect([lasting('string-1', { decay: null }), lasting('open-pipe-1', { decay: null })]).toEqual([ENDLESS_SECONDS, ENDLESS_SECONDS]);
    expectWords(rowOf('moving', 0, 4), ['基音が 60 dB 小さく', `標準の弦は ${lasting('string-1')} 秒、標準の管は ${lasting('open-pipe-1')} 秒`, `${f.fixed(blown.blowEnd! * blown.tickSeconds, 0)} 秒で息を止め`, `標準の減り方なら ${lasting('blow-open-1')} 秒`, `${ENDLESS_SECONDS} 秒で終わり`], ['dropped by 60 dB', `${lasting('string-1')} s for the standard string and ${lasting('open-pipe-1')} s for the standard pipe`, `stops at ${f.fixed(blown.blowEnd! * blown.tickSeconds, 0)} s`, `ends at ${lasting('blow-open-1')} s with the standard decay time`, `ends at ${ENDLESS_SECONDS} s`]);
    const marks = marksPerTrip('eighth');
    expect(marks / 2).toBe(8);
    expectWords(rowOf('moving', 1, 1), ['[1/8] は、波が端から端まで進む時間の 8 分の 1', `${marks} 回で 1 往復`, '[1 往復] と [0.1 秒]', '1 倍音の波で数えます'], ['[1/8] is an eighth of the time', `${marks} of them make one round trip`, '[0.1 s]', 'the wave of harmonic 1 is used']);
    expect(sample('stiff-string-1').run.bodies[0]!.fundamental * sample('stiff-string-1').run.roundTrip * sample('stiff-string-1').run.tickSeconds).toBeCloseTo(1, 9); // 硬い弦の 1 往復は、1 倍音の波のもの（P67）
    expect([marksPerTrip('round-trip'), sample('string-1').run.roundTrip]).toEqual([1, 432]);
    expectWords(rowOf('moving', 1, 2), ['[1 往復め]'], ['[1st trip]']);
    // つまみの刻み（7.8）。100 Pa を境に、1 Pa と 10 Pa
    const gaps = STRENGTHS.slice(1).map((each, i) => [STRENGTHS[i]! < 100, each - STRENGTHS[i]!] as const);
    expect([new Set(gaps.filter(([low]) => low).map(([, by]) => by)), new Set(gaps.filter(([low]) => !low).map(([, by]) => by))]).toEqual([new Set([1]), new Set([10])]);
    expect([strengthFor('ArrowRight', 100), strengthFor('ArrowLeft', 100), strengthFor('ArrowRight', 57.1)]).toEqual([110, 99, 58]);
    expectWords(rowOf('moving', 2, 0), ['100 Pa までは 1 Pa ずつ、そこから上は 10 Pa ずつ'], ['by 1 Pa up to 100 Pa, and by 10 Pa above that']);
    expectWords(rowOf('moving', 2, 3), ['[1x]'], ['[1x]']);
    expectWords(rowOf('moving', 2, 4), ['[標準と違う値] の 1 つを'], ['one of the [Changed values]']);
    expectWords(rowOf('moving', 3, 0), ['[1x] で'], ['[1x]']);
  },
  '音のことば': () => {
    expectWords(rowOf('words', 0, 0), ['この 2 つの足し算'], ['the sum of these 2']);
    // 同じ形に戻るまでの往復の数
    const trips = (source: Source): number => Math.round(source.run.bodies[0]!.waveSpeed / source.run.bodies[0]!.fundamental / (2 * OPEN.length));
    expect([trips(sample('open-pipe-1')), trips(sample('closed-pipe-1'))]).toEqual([1, 2]);
    expectWords(rowOf('words', 0, 2), ['硬さの無い弦と開管では 1 往復、閉管では 2 往復', '1 倍音の波の 1 往復'], ['1 round trip for a string with no stiffness or an open pipe, and 2 for a closed pipe', '1 round trip of the wave of harmonic 1']);
    expectWords(rowOf('words', 0, 4), ['1 つの倍音だけ'], ['For one harmonic alone']);
    expectWords(rowOf('words', 0, 5), ['両端が開いた管と、片方の端だけ'], ['A pipe open at both ends, and a pipe closed at one end']);
    expectWords(rowOf('words', 1, 0), ['1 秒にくり返す回数'], ['in 1 second']);
    expectWords(rowOf('words', 1, 1), ['その 2 倍、3 倍と続く周波数の成分を、2 倍音、3 倍音と', '基音は 1 倍音とも'], ['The parts at 2 times, 3 times that frequency and so on are harmonic 2, harmonic 3', 'counts as harmonic 1']);
    expectWords(rowOf('words', 1, 2), ['ちょうど 2 倍、3 倍より'], ['exactly 2 times, 3 times']);
    expect(f.letterOf(noteOf(440))).toBe('A4');
    expectWords(rowOf('words', 1, 4), ['A4 が 440 Hz'], ['A4 is 440 Hz']);
    const [note, octave] = [noteOf(220), noteOf(440)];
    expect([octave.step, octave.octave]).toEqual([note.step, note.octave + 1]);
    expectWords(rowOf('words', 1, 5), ['周波数が 2 倍になると、1 オクターブ', '半音が 100 セント、1 オクターブが 1,200 セント'], ['Doubling the frequency raises the pitch by one octave', '100 cents make a semitone, and 1,200 cents make one octave']);
    expectWords(rowOf('words', 1, 6), ['2 つの音が重なって', '1 秒の回数は、周波数の差と同じ'], ['Two sounds of slightly different pitch', 'in 1 second is the difference between their frequencies']);
    expectWords(rowOf('words', 2, 0), [], ['two sounds of the same pitch']);
    // 吹く音。息の速さは、標準の強さのもの。強く吹くほど、早く届く
    const [gentle, strong] = [sample('blow-open-1'), sample('blow-open-strong-1')].map(({ run }) => breathOf(stateOf(run, 0))!);
    expect(strong!.delay).toBeLessThan(gentle!.delay);
    expectWords(rowOf('words', 3, 0), [`標準の 100 Pa では、1 秒に ${f.fixed(gentle!.speed, 1)} m`], ['At the standard 100 Pa', `at ${f.fixed(gentle!.speed, 1)} m/s`]);
    expect([10 ** (-20 / 20), 10 ** (-60 / 20)]).toEqual([1 / 10, 1 / 1000]);
    expectWords(rowOf('words', 2, 2), ['−20 dB で 10 分の 1、−60 dB で 1,000 分の 1'], ['−20 dB is 1/10, and −60 dB is 1/1,000']);
    expectWords(rowOf('words', 2, 3), ['基音が 60 dB 小さく'], ['to drop by 60 dB']);
  },
  '計算していることと、していないこと': () => {
    expectWords(rowOf('about', 0, 0), ['2 つの波', '1 マスずつ'], ['Two waves', '1 cell at a time']);
    expectWords(rowOf('about', 0, 1), ['1 つの計算から'], ['One calculation']);
    expectWords(rowOf('about', 0, 2), ['長さ 1 m あたりの重さ'], ['the weight of 1 m of string']);
    expectWords(rowOf('about', 3, 4), ['1 点を引っぱって', '一瞬で'], []);
    expectWords(rowOf('about', 3, 0), ['2 本の弦では'], ['with 2 strings']);
    // 硬い弦（8.3・8.9）。B の式の数と、効く向き。B は、エンジンの値から
    const bOf = (id: SampleId, changes: Settings = {}): number => stretchOf(sample(id, changes).run)!.b;
    const { length, tension, diameter, stiffness } = SAMPLES['stiff-string-1'].bodies[0]!;
    const [b, metres] = [bOf('stiff-string-1'), diameter / 1000];
    expect((Math.PI ** 3 * stiffness * 1e9 * metres ** 4) / (64 * tension * length ** 2)).toBeCloseTo(b, 12);
    const cents = centsOf(sample('stiff-string-1'));
    const { frequencies } = harmonicsOf(stateOf(sample('stiff-string-1').run, 0)).bodies[0]!;
    const { fundamental } = sample('thick-string-1').run.bodies[0]!; // 同じ太さの、曲げにくさの無い弦
    for (const n of [1, 8, 12]) expect(frequencies[n - 1]! / fundamental).toBeCloseTo(n * Math.sqrt(1 + b * n ** 2), 9);
    // 太さ・長さ・張力を、同じ 1.2 倍にしたとき。太さがいちばん大きく効く
    const grown = ([{ diameter: diameter * 1.2 }, { length: length * 1.2 }, { tension: tension * 1.2 }] as const).map((changes) => bOf('stiff-string-1', changes) / b);
    expect(grown).toEqual([1.2 ** 4, 1.2 ** -2, 1 / 1.2].map((ratio) => expect.closeTo(ratio, 9)));
    expectWords(rowOf('about', 2, 0), [`12 倍音で ${Math.round(centsOf(sample('string-1', { stiff: true }))[11]!)} セントだけ`], ['an ideal one', `only ${Math.round(centsOf(sample('string-1', { stiff: true }))[11]!)} cents at harmonic 12`]);
    expectWords(rowOf('about', 2, 1), [], ['Both the tension and the resistance to bending']);
    expectWords(rowOf('about', 2, 2), ['n√(1 + B·n²) 倍', 'B = π³ × ヤング率 × 太さ⁴ ÷（64 × 張力 × 長さ²）', '4 乗で効く太さが'], ['n√(1 + B·n²) times', 'B = π³ × Young’s modulus × thickness⁴ ÷ (64 × tension × length²)', '4th power']);
    // ピアノの値は、要件 A.26 の出典 4。実験の弦のほうが大きい
    expect([f.fixed(b, 4), b > 0.001, cents[7]! > 0]).toEqual(['0.0029', true, true]);
    expectWords(rowOf('about', 2, 4), [`B は ${f.fixed(b, 4)} です`, 'グランドピアノで約 0.0001', 'アップライトピアノでは 0.001 に', 'Dalmont、2021'], [`B is ${f.fixed(b, 4)} for`, 'about 0.0001 in a large grand piano', 'can reach 0.001 in an upright piano', 'Dalmont, 2021']);
    // 吹いた音。息が波を押す強さが、いちばん大きくなる、周期との比（7.9）
    const sinc = (x: number): number => Math.sin(Math.PI * x) / (Math.PI * x);
    const push = (x: number): number => x * Math.sin(2 * Math.PI * x) * sinc(x) * sinc((2 * x) / 3) * sinc(x / 3);
    const best = Array.from({ length: 499 }, (_, i) => (i + 1) / 500).reduce((top, x) => (push(x) > push(top) ? x : top));
    const leaps = [100, 500, 1200].map((pressure) => steadyOf(runOf(blown(pressure, { left: 'closed' })))!.sound!.overtone);
    expect([leaps, steadyOf(sample('blow-closed-strong-1').run)!.sound!.overtone]).toEqual([[1, 3, 5], 3]);
    expectWords(rowOf('about', 1, 0), [], []);
    expectWords(rowOf('about', 1, 2), [`周期の ${f.fixed(best, 1)} 倍くらいの時間`, `${leaps[1]} 倍音、${leaps[2]} 倍音と、奇数倍だけを跳びます`], [`about ${f.fixed(best, 1)} of a period`, `jumps only to odd harmonics: ${leaps[1]}, then ${leaps[2]}`]);
    const gentle = steadyOf(sample('blow-closed-1').run)!.sound!.levels;
    expect([EVEN.filter((n) => !isSilent(gentle[n - 1]!)), isSilent(gentle[2]!)]).toEqual([[], false]);
    expectWords(rowOf('about', 1, 4), ['偶数倍音は、ほぼ 0', 'Fletcher、2005'], ['even harmonics of about 0', 'Fletcher, 2005']);
    // 倍率。いちばん大きい所が 0.5（level.test.ts でも確かめている）
    for (const id of ['string-1', 'closed-pipe-1'] as const) {
      const [{ definition: { bodies: [{ type }] }, run }] = [sample(id)];
      expect(gainOf({ type, isBlown: false, peak: peakOf(run) }) * peakOf(run)).toBeCloseTo(1 / 2, 12);
    }
    expect(VOLUME.max).toBe(0);
    // 「減らない」の硬い弦だけ、越えない上限から決める（P73、8.6）
    const rooms = ([['stiff-string-1', null], ['stiff-string-1', 4], ['thick-string-1', null], ['string-1', null]] as const).map(([id, decay]) => sample(id, { decay }).run).map((run) => ceilingOf(run) / peakOf(run));
    expect([rooms[0]! > 1.1, ...rooms.slice(1)]).toEqual([true, 1, 1, 1]);
    for (const [language, word] of [['ja', '[減らない] にした硬い弦だけは'], ['en', 'Only for a stiff string set to [No decay]']] as const) expect(rowOf('about', 4, 0)(HELP_TEXTS[language])).toContain(word);
    expectWords(rowOf('about', 4, 0), [`[音量] ${VOLUME.max} dB で、機械が出せる上限の半分`], [`[Volume] at ${VOLUME.max} dB`, 'half of the most the device can put out']);
    expectWords(rowOf('about', 4, 1), ['両方に使います'], ['is used for both']);
    const gainAt = (peak: number): number => gainOf({ type: 'pipe', isBlown: true, peak });
    expect([gainAt(0.001) === gainAt(0.01), gainAt(0.011) < gainAt(0.01)]).toEqual([true, true]);
    expectWords(rowOf('about', 4, 2), ['頭が 0.01 Pa より小さいときは、0.01 Pa とみなして', 'もう少しで鳴る強さでは、吹き終わりの近くで育ってきた音が、聴こえることがあります'], ['peaks below 0.01 Pa, the scale is set as if it peaked at 0.01 Pa', 'you may hear a tone growing just before the breath ends']);
  },
  '出典のある値と、仮の値（GEN-05）': () => {
    const pressure = Math.round(AIR_STIFFNESS / AIR_HEAT_RATIO);
    expectWords(rowOf('about', 5, 0), [`比熱比 ${AIR_HEAT_RATIO}、気体定数 ${AIR_GAS_CONSTANT} J/(kg·K)、気圧 ${count(pressure)} Pa`, 'U.S. Standard Atmosphere, 1976'], [`specific heats ${AIR_HEAT_RATIO}, the gas constant ${AIR_GAS_CONSTANT} J/(kg·K) and the pressure ${count(pressure)} Pa`, 'U.S. Standard Atmosphere, 1976']);
    expectWords(rowOf('about', 5, 1), [`開いた端 1 つにつき、管の半径の ${END_CORRECTION} 倍`, 'Levine と Schwinger（1948）', '論文の 0.6133', '2026 年'], [`${END_CORRECTION} times the radius`, 'Levine and Schwinger (1948)', 'gave 0.6133', 'a preprint of 2026']);
    // 鋼の線（要件 A.26 の出典 1）。密度から、標準の太さの弦の重さになる
    expectWords(rowOf('about', 5, 2), [`ヤング率 ${STRINGS.steel} GPa と、密度 ${count(STEEL_DENSITY)} kg/m³`, 'ASTM A228'], [`modulus ${STRINGS.steel} GPa and the density ${count(STEEL_DENSITY)} kg/m³`, 'ASTM A228']);
    expectWords(rowOf('about', 5, 3), ['両端をピンで', 'Sanz-Perela、2017'], ['both ends held', 'Sanz-Perela, 2017']);
    expectWords(rowOf('about', 5, 4), ['Terrien ほか、2014'], ['Terrien and others, 2014', 'One simple part']);
    const { blow } = SAMPLES['blow-open-1'].bodies[0]!;
    for (const id of ['blow-open-strong-1', 'blow-closed-1', 'blow-closed-strong-1'] as const) expect({ ...SAMPLES[id].bodies[0]!.blow, pressure: 100 }).toEqual(blow);
    const smooth = BREATH_FADE * 1000;
    expectWords(rowOf('about', 6, 3), [`縁までの ${blow.distance} mm、息の厚さ ${blow.thickness} mm、息の真ん中と縁のずれ ${blow.offset} mm`, 'Auvray ほか、2015', `口の ${blow.ratio} 倍の広さ`, `${smooth} ミリ秒`], [`The ${blow.distance} mm from`, `the breath ${blow.thickness} mm thick, and the edge ${blow.offset} mm off`, 'Auvray and others, 2015', `${blow.ratio} times as large as its mouth`, `${smooth} ms to start and stop`]);
    // 標準の太さで、密度 7,850 kg/m³ の鋼の線（設計書 付録 A.1）。太さの 2 乗で重くなるので、2 倍の太さでは、曲げの無い基音が半分になる
    expect(f.fixed((Math.PI / 4) * STRINGS.plainDiameter ** 2 * (STEEL_DENSITY / 1000), 3)).toBe(String(STRING.density));
    expect(sample('string-1', { diameter: 2 * STRINGS.plainDiameter }).run.bodies[0]!.fundamental / sample('string-1').run.bodies[0]!.fundamental).toBeCloseTo(1 / 2, 3);
    expectWords(rowOf('about', 6, 0), [`標準の太さ ${STRINGS.plainDiameter} mm`, `1 m あたりの重さ ${STRING.density} g（太さの 2 乗で`, `張力 ${STRING.tension} N（${f.hertz(sample('string-1').run.bodies[0]!.fundamental, 0)} に`, `高さ ${STRING.pluck.height} mm`], [`standard thickness of ${STRINGS.plainDiameter} mm`, 'the weight of 1 m of that steel wire', `${STRING.density} g (which grows with the square`, `${STRING.tension} N (which gives ${f.hertz(sample('string-1').run.bodies[0]!.fundamental, 0)})`, `the ${STRING.pluck.height} mm it is pulled`]);
    expect(CLOSED.tap).toEqual(OPEN.tap);
    expectWords(rowOf('about', 6, 1), [`長さ ${OPEN.tap!.duration} ミリ秒と、頭の音圧 ${OPEN.tap!.pressure} Pa`], [`lasts ${OPEN.tap!.duration} ms and peaks at a pressure of ${OPEN.tap!.pressure} Pa`]);
    expect([CLOSED.decay, CLOSED.damping]).toEqual([OPEN.decay, OPEN.damping]);
    expectWords(rowOf('about', 6, 2), [`弦の ${STRING.decay} 秒と、管の ${OPEN.decay} 秒`, `弦の ${STRING.damping} と、管の ${OPEN.damping}`], [`${STRING.decay} s for the string and ${OPEN.decay} s for the pipe`, `${STRING.damping} for the string and ${OPEN.damping} for the pipe`]);
    // 見どころが変わらないことは、outcomes.test.ts と outcomes-blown-*.test.tsと outcomes-stiff.test.ts（TST-03・TST-07・TST-08）で確かめている
    expectWords(noteTextOf('about', 6), ['どれも 20% ずつ増減', `${EXPERIMENTS.length} つの実験`], ['raised or lowered by 20%', `the ${EXPERIMENTS.length} experiments`]);
  },
};

/** 計算や決まりと関わらない、数の入った言い回し */
const USUAL: Readonly<Record<Language, RegExp>> = {
  ja: /三角|倍音|倍率|\[1 区間\]|整数倍|奇数倍|何倍か|もう一度|もう一方|一度|一緒|一字|半径|1 つずつ/g,
  en: /from the first screen|down first|one at a time|\bone you play|change one while|Press one|the louder one|the previous one|\bboth of|second press/gi,
};
const NUMBER: Readonly<Record<Language, RegExp>> = {
  ja: /[0-9]|[一二三四五六七八九十半倍]/,
  en: /[0-9]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|half|halve|once|twice|both)\b/i,
};
const restOf = (language: Language, text: string, words: readonly string[]): string => words.reduce((now, word) => now.replaceAll(word, ''), text).replace(USUAL[language], '');

describe('案内に書いた数（HLP-04）', () => {
  /** 済んだ確かめ。1 つだけ選んで動かしても、最後の確かめが成り立つようにする */
  const done = new Set<string>();
  const run = (name: string): void => {
    if (!done.has(name)) CHECKS[name]!();
    done.add(name);
  };
  it.each(Object.keys(CHECKS))('%s は、計算と決まりから求めた値と同じ', run);

  it('確かめていない数と、数の言葉が、文に残っていない', () => {
    Object.keys(CHECKS).forEach(run);
    for (const language of BOTH) {
      const left = stringsOf(HELP_TEXTS[language]).flatMap(([path, text]) => {
        const rest = restOf(language, text, told[language].filter(([whole]) => whole.includes(text)).map(([, word]) => word));
        return NUMBER[language].test(rest) ? [`${path}: ${rest}`] : [];
      });
      expect(left).toEqual([]);
    }
  });
});
