import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { END_CORRECTION } from '../src/engine/constants';
import * as engine from '../src/engine';
import { breathOf, harmonicsOf, nextMark, stateAt, steadyOf, stretchOf, tickAt } from '../src/engine';
import { STRINGS } from '../src/engine/definition/limits';
import type { PipeDefinition, StringDefinition, WireDefinition } from '../src/engine/definition/types';
import { explain, gapOf, isSilent } from '../src/explain';
import * as samples from '../src/samples';
import { EXPERIMENTS, type SampleId, SAMPLES } from '../src/samples';
import { FIGURES } from '../src/share/look';
import type { Settings } from '../src/share/settings';
import { LANGUAGES, type Language, TEXTS, tellStory } from '../src/text';
import * as f from '../src/text/format';
import { HELP_TEXTS } from '../src/text/help';
import { leapOf } from '../src/ui/model/guide';
import { adjusted } from '../src/ui/model/rebuild';
import { type Source, sourceOf } from '../src/ui/model/source';
import { stateOf } from './helpers';

// README と LICENSE（REL-02、GEN-04〜06、UI-08・18、HLP-04）。docs/architecture.md 5.13。

const BOTH = Object.keys(LANGUAGES) as Language[];
const README: Readonly<Record<Language, string>> = { ja: 'README.ja.md', en: 'README.md' };
const place = (name: string): string => fileURLToPath(new URL(`../${name}`, import.meta.url));
const readme = (language: Language): string => readFileSync(place(README[language]), 'utf8');
/** リンクと写真の先 */
const links = (text: string): readonly string[] => [...text.matchAll(/\]\(([^)\s]+)\)|<(https:[^>]+)>/g)].map(([, inline, plain]) => (inline ?? plain)!);
/** 文の組み立て。見出しの深さ、引用、箇条書き、表の行、写真が、同じ順に並ぶ */
const shapeOf = (text: string): readonly string[] => text.split('\n').flatMap((line) => /^(?:#+|-|>|\||!)(?= |\[|-)/.exec(line)?.[0] ?? []);
const sectionOf = (language: Language, index: number): string => readme(language).split(/^## /m)[index]!;
/** 画面の文字。関数の文は入れない */
const stringsOf = (value: unknown): readonly string[] => (typeof value === 'string' ? [value] : typeof value === 'object' && value !== null ? Object.values(value).flatMap(stringsOf) : []);

describe('README（GEN-04〜06）', () => {
  it('2 つの言語で、組み立てと、リンクの先がそろう', () => {
    expect(shapeOf(readme('ja'))).toEqual(shapeOf(readme('en')));
    expect(shapeOf(readme('en')).length).toBeGreaterThan(30);
    const shared = (language: Language): readonly string[] => links(readme(language)).filter((link) => !/^README|^docs\/images\//.test(link));
    expect(shared('ja')).toEqual(shared('en'));
    expect(shared('en')).toContain('https://rex0220.github.io/acoustic-lens/');
    expect(BOTH.map((language) => links(readme(language)).filter((link) => link.startsWith('README')))).toEqual([['README.md'], ['README.ja.md']]);
  });

  it('リポジトリの中へのリンクと、その言語の写真 4 枚が、実際にある', () => {
    for (const language of BOTH) {
      const inside = links(readme(language)).filter((link) => !link.startsWith('https:'));
      expect(inside.filter((link) => !existsSync(place(link)))).toEqual([]);
      expect(inside.filter((link) => link.startsWith('docs/images/'))).toEqual(['bounce', 'harmonics', 'blow', 'stiff'].map((name) => `docs/images/${name}-${language}.png`));
    }
  });

  it('音が出ることと、ヘッドホンでは先に音量を下げることを、動かすリンクより前に書く。文は、画面の案内と同じ', () => {
    for (const [language, warning, silent] of [['ja', '音が出ます。ヘッドホンでは、先に、機械の音量を下げてください。', 'ボタンを押すまでは、鳴りません'], ['en', 'If you wear headphones, turn the volume of your device down first.', 'silent until you press a button']] as const) {
      const blocks = readme(language).split('\n\n');
      expect([blocks[0], blocks[2]!.startsWith('Acoustic Lens'), blocks[3]!.startsWith('> **'), blocks[4]!.includes('https://rex0220.github.io/acoustic-lens/')]).toEqual(['# Acoustic Lens', true, true, true]);
      for (const word of [warning, silent]) expect(blocks[3]).toContain(word);
      expect(HELP_TEXTS[language].start.before.replace(/\[[^\]]+\]/g, '')).toContain(warning);
    }
  });

  it('実験と、画面の名前は、画面の文字と同じ。使わない言葉が無い', () => {
    for (const language of BOTH) {
      const text = readme(language).replaceAll(/```[\s\S]*?```/g, '').replaceAll(/`src\/[a-z]+\/`/g, '').replaceAll('src/samples/', '');
      const rows = sectionOf(language, 2).split('\n').filter((line) => /^\| (?!実験 |Experiment )/.test(line));
      expect(rows.map((line) => line.split(' | ')[0]!.slice(2))).toEqual(EXPERIMENTS.map(({ id }) => TEXTS[language].samples[id]));
      const screen = new Set(stringsOf(TEXTS[language]));
      const names = [...text.matchAll(/`([^`]+)`/g)].map(([, name]) => name!).filter((name) => name !== '?');
      expect(names.length).toBeGreaterThan(8);
      expect(names.filter((name) => !screen.has(name))).toEqual([]);
      expect([...text.matchAll(/「([^」]+)」|“([^”]+)”/g)].map(([, ja, en]) => ja ?? en)).toEqual([HELP_TEXTS[language].tabs.about]);
      expect(text).not.toMatch(/モデル|見本|初めて|唯一|\bmodels?\b|\bsamples?\b|for the first time|the only\b/i);
    }
  });

  it('v1.1.0 で足したもの（枠線の棒、見どころ、「実験を初めから」）を書く。写真の説明は、消える倍音と、残る倍音の両方を言う（UI-08・16・18、TST-02）', () => {
    for (const [language, words, photo] of [
      ['ja', ['倍音の図には、見ていない側の倍音を、枠線だけの棒で重ねます', '何を押して、何を見て聴けばよいかが、解説に出ます', '`実験を初めから` で、いつでも、組み替える前の値と見え方に戻れます'], ['塗った棒は閉管で、奇数倍音は残り、偶数倍音の所には棒が無く', '白い枠線だけの棒は開管で、偶数倍音にもある']],
      ['en', ['the side you are not looking at is laid over the bars as outlines', 'tells you what to press and what to look and listen for', '`Restart experiment` always takes you back to its original values and view'], ['the filled bars are the closed pipe, where the odd ones remain and the even ones have no bar', 'the white outlines are the open pipe, which has the even ones too']],
    ] as const) {
      for (const word of words) expect(readme(language)).toContain(word);
      const alt = new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/harmonics-${language}\\.png\\)`).exec(readme(language))![1];
      for (const word of photo) expect(alt).toContain(word);
    }
  });

  it('v1.2.0 で足したもの（吹く管、息の図、鳴らないとき、吹いている間の倍音、境目の強さ）を書く。写真の説明は、息の線と、2 つの高さを言う（UI-19・20、P52・P59）', () => {
    for (const [language, words, photo] of [
      ['ja', ['（管では `▶ たたく` か `▶ 吹く`）', '吹いても鳴らない管では、何を変えると鳴るかも書きます', '口を横切る息が、管の中と外へ曲がる様子も出ます', '管を吹いている間の倍音は、音が続いているときの値です', '管をたたくか吹くか、吹く強さ', '鳴る倍音の替わる境目ちょうどのときだけは、開いた機械やブラウザーによって、違う倍音で鳴ることがあります'], ['右の開いた端を、緑の息の線が上から下へ横切り、管の中へ曲がっている']],
      ['en', ['(or `▶ Tap` or `▶ Blow` for a pipe)', 'it also tells you what to change to make it sound', 'the breath that crosses its mouth bend into and out of the pipe', 'the harmonics are the values while the tone lasts', 'whether the pipe is tapped or blown, the blowing pressure', 'a different harmonic may sound on another device or browser'], ['the green line of the breath crossing the open right end from top to bottom and bending into the pipe']],
    ] as const) {
      for (const word of words) expect(readme(language)).toContain(word);
      const alt = new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/blow-${language}\\.png\\)`).exec(readme(language))![1];
      for (const word of photo) expect(alt).toContain(word);
    }
  });

  it('v1.3.0 で足したもの（太さと硬さ、ずれの図、ピアノより大きくしたこと）を書く。写真の説明は、点線の上の棒と、離れる棒の両方を言う（UI-08・12、P64、TST-02）', () => {
    for (const [language, words, photo] of [
      ['ja', ['弦の太さと硬さ、', '硬い弦では、上の倍音が、整数倍の所からどれだけずれているかを、棒の場所で見られます', '弦の曲げにくさは、`硬さ` を `有` にしたときだけ計算します', '違いが見えるように、ピアノのいちばん低い弦より大きくしてあります', '規格そのものは読んでいない'], ['白い枠線だけの棒は硬さの無い弦で、どれも整数倍の点線の所にある', '塗った棒は硬い弦で、上の倍音ほど点線から右へ離れ']],
      ['en', ['the thickness and stiffness of the string', 'the places of the bars show how far the higher harmonics are from whole multiples', 'is calculated only when `Stiffness` is `On`', 'it was chosen larger than for the lowest string of a piano', 'The standard itself has not been read'], ['the white outlines are the string with no stiffness, all on the dotted lines at whole multiples', 'the filled bars are the stiff string, further right of the lines the higher the harmonic']],
    ] as const) {
      for (const word of words) expect(readme(language)).toContain(word);
      const alt = new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/stiff-${language}\\.png\\)`).exec(readme(language))![1];
      for (const word of photo) expect(alt).toContain(word);
      // 硬さを計算していないと書いたままにしない（HLP-04）。中身を確かめていない文献は出さない（8.9）
      expect(readme(language)).not.toMatch(/弦の硬さ、弦の伸び|stiffness and stretching|Järveläinen|ピアノの低い弦の音/i);
      expect([...links(sectionOf(language, 3)), ...links(sectionOf(language, 4))]).toEqual(expect.arrayContaining(['https://doi.org/10.1051/aacus/2021002', 'https://en.wikipedia.org/wiki/Piano_wire', 'https://arxiv.org/abs/1603.05516', 'https://www.acs.psu.edu/drussell/Demos/Stiffness-Inharmonicity/Stiffness-B.html']));
    }
  });

  it('姉妹作は、公開した順に 6 つ（REL-02）', () => {
    for (const language of BOTH) expect([...readme(language).split('\n\n')[2]!.matchAll(/\[([^\]]+)\]\((https:[^)]+)\)/g)].map(([, name, link]) => [name, link])).toEqual(['Z80', 'Watch', 'Engine', 'Reactor', 'Array', 'Cash Gap'].map((name) => [`${name} Lens`, `https://github.com/rex0220/${name.toLowerCase().replace(' ', '-')}-lens`]));
  });

  it('仮の値があることと、計算しない大事なものを書く（GEN-05）', () => {
    for (const word of ['桁を合わせた**仮の値**', '実在の楽器の音を再現したものではありません', '別に作った音は使っていません', '弦の伸び、縦と横の揺れの違い、弾く指の幅は、計算していません', '曲げで失われる分、線を巻いた弦、ハンマーでたたくことは、計算していません', '楽器の胴と、部屋の響き', '特定の笛に合わせたものではありません', '息の乱れと雑音、唇やリードを震わせて鳴らす楽器、吹いている間の口の動きは、計算していません', '本物のパンパイプでは偶数倍音も鳴り', '実際の速さではありません', 'サーバーに送りません']) expect(sectionOf('ja', 3)).toContain(word);
    for (const word of ['**placeholder values** of the right size', 'do not reproduce the sound of a real instrument', 'No separately made sounds are used', 'The stretching of the string', 'What is lost by bending, strings wound with wire, and striking with a hammer are not calculated', 'swinging up and down and swinging sideways', 'The body of the instrument and the echo of the room', 'not matched to a particular flute', 'The roughness and noise of the breath, instruments that vibrate lips or a reed, and movements of the mouth while blowing are not calculated', 'Real panpipes do have even harmonics', 'not the real speed', 'sent to a server']) expect(sectionOf('en', 3)).toContain(word);
    for (const language of BOTH) expect(readme(language)).not.toMatch(/吹き続ける音は|blowing into it/); // v1.2.0 から計算する（HLP-04）
    // 出典のリンクは、値の表に 8 つと、本物との違いに 2 つ（要件 A.20・A.26）。案内の出典と同じ
    expect(new Set(links(sectionOf('ja', 4)).filter((link) => link.startsWith('https:'))).size).toBe(8);
    for (const language of BOTH) expect([...links(sectionOf(language, 3)), ...links(sectionOf(language, 4))]).toEqual(expect.arrayContaining(['https://doi.org/10.1121/1.1815132', 'https://arxiv.org/abs/1403.7487', 'https://arxiv.org/abs/1601.05545']));
    for (const [language, index, names] of [['ja', 1, ['Fletcher、2005']], ['en', 1, ['Fletcher, 2005']], ['ja', 2, ['Dalmont、2021']], ['en', 2, ['Dalmont, 2021']], ['ja', 5, ['Terrien ほか', 'Gràcia', 'Sanz-Perela', 'ASTM A228', 'Wikipedia']], ['en', 5, ['Terrien and others', 'Gràcia', 'Sanz-Perela', 'ASTM A228', 'Wikipedia']], ['ja', 6, ['Auvray ほか']], ['en', 6, ['Auvray and others']]] as const) for (const name of names) for (const text of [readme(language), stringsOf(HELP_TEXTS[language].about[index]).join()]) expect(text).toContain(name);
    for (const name of ['U.S. Standard Atmosphere, 1976', 'Levine', 'Schwinger', '1948', '0.6133']) for (const language of BOTH) for (const text of [sectionOf(language, 4), stringsOf(HELP_TEXTS[language].about[5]).join()]) expect(text).toContain(name);
  });

  it('ほかの教材を名前とリンクで挙げ、何のための教材かだけを書く。ほかに無いとは書かない（REL-02、要件 A.4）', () => {
    for (const [language, title, purpose] of [['ja', 'ほかの教材', '演奏を楽しむためのものではありません'], ['en', 'Other tools', 'not for playing music']] as const) {
      const section = sectionOf(language, 5);
      expect(section.split('\n')[0]).toBe(title);
      expect([...section.matchAll(/\[([^\]]+)\]\((https:[^)]+)\)/g)].map(([, name, link]) => [name, new URL(link!).host])).toEqual([['Luthier', 'cjros.itch.io'], ['Plucked Strings', 'www.emergentmind.com'], ['Vibration Playground', 'soundscrapers.github.io']]);
      expect(section).toContain(purpose);
      expect(section).not.toMatch(/ほかに(?:は|ない|無い|あり ?ません)|だけにしか|違って|できません|unlike|no other|nothing else|nobody|cannot|can't/i);
    }
  });
});

describe('README に書いた数（HLP-04）', () => {
  const sample = (id: SampleId, changes: Settings = {}): Source => adjusted(sourceOf(SAMPLES[id], id), changes);
  const first = ({ run }: Source, body = 0): number => run.bodies[body]!.fundamental;
  const silent = (id: SampleId): readonly number[] => harmonicsOf(stateOf(sample(id).run, 0)).bodies[0]!.levels.flatMap((level, i) => (isSilent(level) ? [i + 1] : []));
  const EVEN = [2, 4, 6, 8, 10, 12];
  const NUMBER: Readonly<Record<Language, RegExp>> = {
    ja: /[0-9]|[一二三四五六七八九十半倍]/,
    en: /[0-9]|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|half|once|twice|both)\b/i,
  };
  /** 数と関わらない言い回しと、題名や文書の名前 */
  const USUAL: Readonly<Record<Language, RegExp>> = {
    ja: /Z80|1 命令ずつ|1 ビートずつ|1 つずつ戻せ|三角|倍音|整数倍|何倍か|半径|値の一つ一つ|一覧|付録 A\.1/g,
    en: /Z80|one (?:instruction|beat) at a time|one by one|first steps|down first|appendix A\.1|are both in Japanese|it has stronger/g,
  };

  it('どれも、計算と決まりから求めた値と同じで、確かめていない数が無い', () => {
    const [string] = SAMPLES['string-1'].bodies as [StringDefinition];
    const [open] = SAMPLES['open-pipe-1'].bodies as [PipeDefinition];
    const [near] = SAMPLES['pluck-end-1'].bodies as [StringDefinition];
    const [middle] = SAMPLES['pluck-middle-1'].bodies as [StringDefinition];
    expect([FIGURES.length, EXPERIMENTS.length, middle.pluck.at, open.length]).toEqual([3, 9, 50, (SAMPLES['closed-pipe-1'].bodies as [PipeDefinition])[0].length]);
    // 写真 1: 1/8 を 2 つ進めた所。左の端で返ったばかり
    const { run, definition } = sample('string-1');
    const tick = nextMark(run, nextMark(run, 0, 'eighth'), 'eighth');
    const shot = tellStory(explain({ definition, run, state: stateOf(run, tick), unit: 'eighth', speed: null }), TEXTS.ja);
    expect(shot.title).toBe(TEXTS.ja.story.bounced.titles.left);
    const moment = f.fixed(tick * run.tickSeconds * 1000, 2);
    // 開管と閉管、弾く位置、うなり
    const cents = (changes: Settings): number => 1200 * Math.log2(first(sample('open-pipe-1', changes)) / first(sample('closed-pipe-1', changes)));
    expect(cents({})).toBeCloseTo(1200, 0);
    const shrunk = Math.round(cents({ correction: true })).toLocaleString('en-US');
    expect([silent('string-1'), silent('closed-pipe-1'), silent('pluck-middle-1'), silent('open-pipe-1')]).toEqual([[], EVEN, EVEN, []]);
    const beats = sample('beats-1');
    const gap = gapOf(first(beats), first(beats, 1));
    expect(gap.kind).toBe('beat');
    // 吹く 3 つ。跳ぶ先と、無くなる倍音は、experiments.test.ts と同じ値から求める
    const leaps = ([['blow-open-1', 'blow-open-strong-1'], ['blow-closed-1', 'blow-closed-strong-1']] as const).map(([soft, hard]) => leapOf(sample(soft).run, sample(hard).run));
    expect(leaps).toEqual([{ overtone: 2, interval: 'octave', gone: [1, 3, 5], left: [2, 4, 6] }, { overtone: 3, interval: 'twelfth', gone: [1, 5], left: [3] }]);
    expect((['blow-open-1', 'blow-open-strong-1', 'blow-closed-1', 'blow-closed-strong-1'] as const).map((id) => SAMPLES[id].bodies[0]!.blow.pressure)).toEqual([100, 500, 100, 500]);
    const hertz = f.hertz;
    const [softPitch, hardPitch] = (['blow-open-1', 'blow-open-strong-1'] as const).map((id) => hertz(steadyOf(sample(id).run)!.sound!.pitch));
    // 息の図の写真。1 秒から、1/8 を 1 つ進めた所（photos.mjs と同じ）。息は、管の中へ多く向いている
    const blown = sample('blow-open-strong-1').run;
    const later = nextMark(blown, tickAt(blown, 1), 'eighth');
    expect([breathOf(stateOf(blown, later))!.inward > 0.8, f.fixed(later * blown.tickSeconds, 0)]).toEqual([true, '1']);
    // 弱く吹いた閉管の偶数倍音は、ほぼ 0。奇数倍音は残る（TST-02）
    const gentle = steadyOf(sample('blow-closed-1').run)!.sound!.levels;
    expect([EVEN.filter((n) => !isSilent(gentle[n - 1]!)), [1, 3, 5].filter((n) => isSilent(gentle[n - 1]!))]).toEqual([[], []]);
    // 硬い弦の 2 つ。8 倍音の、整数倍からのずれ
    const wireOf = (id: SampleId): WireDefinition => SAMPLES[id].bodies[0] as WireDefinition;
    const [stiff, long, short] = (['stiff-string-1', 'stiff-long-1', 'stiff-short-1'] as const).map((id) => {
      const { frequencies } = harmonicsOf(stateOf(sample(id).run, 0)).bodies[0]!;
      return { length: wireOf(id).length, diameter: wireOf(id).diameter, pitch: hertz(frequencies[0]!, 0), cents: Math.round(1200 * Math.log2(frequencies[7]! / 8 / frequencies[0]!)) };
    });
    expect([long!.diameter, long!.pitch, wireOf('thick-string-1').diameter]).toEqual([short!.diameter, short!.pitch, stiff!.diameter]);
    // 写真 4: 硬い弦の、1 往復した所（photos.mjs と同じ）
    const trip = sample('stiff-string-1').run;
    const turned = f.fixed(trip.roundTrip * trip.tickSeconds * 1000, 2);
    const [plainPitch, stiffPitch] = (['thick-string-1', 'stiff-string-1'] as const).map((id) => hertz(first(sample(id))));
    const b = f.fixed(stretchOf(trip)!.b, 4);
    expect(stretchOf(trip)!.b).toBeGreaterThan(0.001); // ピアノの値（要件 A.26 の出典 4）より大きい
    const [c, e] = BOTH.map((language) => TEXTS[language].controls);

    const words: Readonly<Record<Language, readonly string[]>> = {
      ja: [
        `弾いてから ${moment} ミリ秒後の画面`, `選んだ長さ（${Object.values(c!.units).join('、')}）`, '1/8 は、波が端から端まで進む時間の 8 分の 1', `\`${c!.speeds[200]}\` と \`${c!.speeds[1000]}\``, `${FIGURES.length} つの図`, `1x で動いている間のほかは、${FIGURES.length} つとも同じ時刻`, '倍音 1 つだけ', `${EXPERIMENTS.length} つの実験`,
        `${string.length} m・${hertz(first(sample('string-1')))} の弦の、左の端から ${string.pluck.at}% の所`, '2 つの波に分かれ、1 往復で', '1〜12 倍音が、どれも', '1 オクターブ低く', `差は ${shrunk} セントに`, `端の近く（${near.pluck.at}%）`, `${hertz(first(beats))} と ${hertz(first(beats, 1))} の 2 本の弦が、1 秒に ${f.fixed(gap.hertz, 0)} 回`,
        '吹く強さを 100 Pa から 500 Pa に', 'ほぼ 1 オクターブ上の 2 倍音に', '1・3・5 倍音は無くなり、2・4・6 倍音が残る', '2 倍音には跳べず、ほぼ 1 オクターブと 5 度上の 3 倍音に',
        `太さ ${stiff!.diameter} mm の鋼の弦`, '1 往復しても、ちょうどは戻らない', `8 倍音で ${stiff!.cents} セント`, `どちらも約 ${long!.pitch} の 2 本`, `8 倍音で、${long!.length} m の弦は ${long!.cents} セント、${short!.length} m の弦は ${short!.cents} セント`,
        `開管の ${hertz(first(sample('open-pipe-1')))} と閉管の ${hertz(first(sample('closed-pipe-1')))}`, 'ほぼ 0', '同じ 1 つの計算', '吹き始めから 1 秒後の画面', `100 Pa の ${softPitch} と 500 Pa の ${hardPitch} を`, '偶数倍音は、この計算では、ほぼ 0', 'Terrien ほか（2014）', 'Auvray ほか（2015）', 'Fletcher、2005', `弾いてから ${turned} ミリ秒後の画面。1 倍音の波が、1 往復した所`, 'ちょうど整数倍', `8 倍音のずれは +${stiff!.cents} セント`, `${plainPitch} と ${stiffPitch} を`, '両端が、動かない', `実験では ${b} で`, 'グランドピアノで約 0.0001', 'アップライトピアノでは 0.001 に', 'Dalmont、2021', 'ASTM A228', `${STRINGS.steel} GPa と 7,850 kg/m³`, 'Sanz-Perela（2017）', '両端をピンで', '1x の速さ', '直近の 1 周期', '1948', '0.6133', '2026 年', `${END_CORRECTION} に直した`, 'Atmosphere, 1976', 'TM-X-74335', 'Node.js 22.12 以上（23 と 25 を除く）',
      ],
      en: [
        `The standard string ${moment} ms after`, 'the two waves that make it', `(${Object.values(e!.units).slice(0, -1).join(', ').replace('Round', 'round')} or ${Object.values(e!.units).at(-1)})`, '1/8 is an eighth of the time', `\`${e!.speeds[200]}\` and \`${e!.speeds[1000]}\``, 'Compare three figures', `Except while it moves at 1x, all ${FIGURES.length} show the same moment`, 'Nine experiments',
        `A ${string.length} m string at ${hertz(first(sample('string-1')))} is plucked ${string.pluck.at}% of the way from the left end`, 'splits into 2 waves', 'after one round trip', 'Harmonics 1–12 all', 'by one octave', 'on in both pipes', `shrinks to ${shrunk} cents`, `near the end (${near.pluck.at}%)`, `Two strings at ${hertz(first(beats))} and ${hertz(first(beats, 1))} get louder and quieter ${f.fixed(gap.hertz, 0)} times a second`,
        'from 100 Pa to 500 Pa', 'about one octave up, to harmonic 2', 'Harmonics 1, 3 and 5 vanish, and 2, 4 and 6 stay', 'cannot jump to harmonic 2', 'about an octave and a fifth up, to harmonic 3',
        `a steel string ${stiff!.diameter} mm thick`, 'does not come back exactly after one round trip', `harmonic 8 by ${stiff!.cents} cents`, 'Two strings are equally thick', `both sound at about ${long!.pitch}`, `harmonic 8 is ${long!.cents} cents high at ${long!.length} m, and ${short!.cents} cents high at ${short!.length} m`,
        `the open pipe at ${hertz(first(sample('open-pipe-1')))} with the closed pipe at ${hertz(first(sample('closed-pipe-1')))}`, 'where the odd ones remain and the even ones have no bar and are marked about 0', 'one and the same calculation', '1 s after the start', `comparing ${softPitch} at 100 Pa with ${hardPitch} at 500 Pa`, 'even harmonics of about 0', 'Terrien and others (2014)', 'Auvray and others (2015)', 'One simple part', 'Fletcher, 2005', `Stiff string, ${turned} ms after`, 'harmonic 1 has made one round trip', 'all on the dotted lines', `harmonic 8 shifted by +${stiff!.cents} cents`, 'from the first triangle', `comparing ${plainPitch} with ${stiffPitch}`, `is ${b} in the experiment`, 'about 0.0001 in a large grand piano', 'can reach 0.001 in an upright piano', 'Dalmont, 2021', 'ASTM A228', `${STRINGS.steel} GPa and 7,850 kg/m³`, 'Sanz-Perela (2017)', 'both ends held by pins', 'moves at 1x', '1948', '0.6133', 'preprint of 2026', `corrected to ${END_CORRECTION}`, 'Atmosphere, 1976', 'TM-X-74335', 'Node.js 22.12 or later, except 23 and 25',
      ],
    };
    for (const language of BOTH) {
      const text = readme(language).replaceAll(/```[\s\S]*?```/g, '').replaceAll(/\]\([^)\s]+\)|<https:[^>]+>/g, ']').replace(/\*\*/g, '');
      expect(words[language].filter((word) => !text.includes(word))).toEqual([]);
      const left = text.split('\n').map((line) => words[language].reduce((now, word) => now.replaceAll(word, ''), line).replace(USUAL[language], '')).filter((line) => NUMBER[language].test(line));
      expect(left).toEqual([]);
    }
  });
});

describe('README のコードと、ライセンス（GEN-04、REL-02）', () => {
  it('コードの見本は、2 つの言語で同じで、書いてあるとおりに動く', () => {
    const code = (language: Language): string => /```ts\n([\s\S]*?)```/.exec(readme(language))![1]!;
    const bare = (language: Language): string => code(language).replace(/ *\/\/.*$/gm, '');
    expect(bare('ja')).toBe(bare('en'));
    // 読み込みの行を、同じ部品の受け取りに替えて動かす。最後の 3 つの値を返す
    const body = bare('en').replace(/^import \{(.*)\} from '\.\/src\/(engine|samples)';$/gm, 'const {$1} = $2;').replace(/^ {2}(shapeOf|harmonicsOf)/gm, '  out.$1 = $1').replace(/^renderSound/m, 'out.sound = renderSound');
    const out = new Function('engine', 'samples', `const out = {};\n${body}\nreturn out;`)(engine, samples) as { shapeOf: Float64Array; harmonicsOf: readonly number[]; sound: Float32Array };
    const { run } = sourceOf(SAMPLES['string-1']);
    const result = stateAt(run, nextMark(run, 0, 'eighth'));
    if (!result.ok) throw new Error('計算できない');
    expect([...out.shapeOf]).toEqual([...engine.shapeOf(result.state, 0).total]);
    expect(out.harmonicsOf).toHaveLength(12);
    expect(out.sound).toHaveLength(48_000);
    expect(Math.max(...out.sound)).toBeGreaterThan(0);
  });

  it('Node.js の版と、ライセンス', () => {
    const { engines, license } = JSON.parse(readFileSync(place('package.json'), 'utf8')) as { engines: { node: string }; license: string };
    expect([engines.node, license]).toEqual(['^22.12.0 || ^24.0.0 || >=26.0.0', 'MIT']);
    expect(readFileSync(place('LICENSE'), 'utf8')).toMatch(/^MIT License\n\nCopyright \(c\) 2026 rex0220\n/);
  });
});
