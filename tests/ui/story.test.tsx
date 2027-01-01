import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { tellStory, TEXTS } from '../../src/text';
import { explain } from '../../src/explain';
import type { Experiment } from '../../src/samples';
import { EXPERIMENTS, SAMPLES } from '../../src/samples';
import { sourceOf } from '../../src/ui/model/source';
import { stateAt, type StepUnit } from '../../src/engine';
import { button, choose, hear, orders, pass, press, region, settle, show, slide, slider, tick } from './page';

// 解説の欄（UI-10、設計書 5.9）。何を書くかは explain.test.ts と story.test.ts で確かめる。

/** 画面の字のまま。数の後の空白は、折れない空白になっている */
const written = (name = '解説'): readonly string[] => [within(region(name)).getByRole('heading').textContent, ...[...region(name).querySelectorAll('p')].map(({ textContent }) => textContent)];
const story = (name = '解説'): readonly string[] => written(name).map((sentence) => sentence.replaceAll('\u00a0', ' '));
const heading = (name = '解説'): string => story(name)[0]!;
/** 実験の、ある時刻の解説を、画面とは別に作る */
function wanted(id: Experiment['id'], at: number, { language = 'ja', unit = 'eighth', speed = null }: { language?: 'ja' | 'en'; unit?: StepUnit; speed?: number | null } = {}): readonly string[] {
  const { definition, run } = sourceOf(SAMPLES[EXPERIMENTS.find((experiment) => experiment.id === id)!.after]);
  const result = stateAt(run, at);
  if (!result.ok) throw new Error(result.reason);
  const { title, paragraphs } = tellStory(explain({ definition, run, state: result.state, unit, speed }), TEXTS[language]);
  return [title, ...paragraphs];
}

/** 実験を選んだところの、見どころの全文（設計書 6.3 の表と、7.9・8.8）。製品を通さずに、ここに書く */
const GUIDES: Readonly<Record<Experiment['id'], string>> = {
  string: '見どころ: 「Step ▶」で、三角の形が、行きの波と帰りの波に分かれ、1 往復で、また三角に戻ります。「▶ 弾く」で聴きます。',
  'open-closed': '見どころ: 長さは同じなのに、左の端を閉じると 1 オクターブ低くなり、偶数倍音が無くなります。「♪ 前の音」が開管、「♪ 後の音」が閉管です。',
  pluck: '見どころ: 真ん中を弾くと、偶数倍音が無くなり、柔らかい音になります。「♪ 前の音」が端の近く（10%）、「♪ 後の音」が真ん中（50%）です。',
  beats: '見どころ: 高さが 3 Hz 違う 2 本の弦です。「▶ 弾く」で、1 秒に 3 回、大きくなったり小さくなったりします。波形のくびれが、静かな所です。',
  blow: '見どころ: 「♪ 前の音」は、管をたたいた音で、すぐに消えます。「♪ 後の音」は、同じ管を吹いた音で、吹いている間は続きます。波が失う分を、息が足すからです。',
  'overblow-open': '見どころ: 管は同じでも、強く吹くと、ほぼ 1 オクターブ上の音（2 倍音）に跳びます。1・3・5 倍音は無くなり、2・4・6 倍音が残ります。「♪ 前の音」が 100 Pa、「♪ 後の音」が 500 Pa です。前の音は小さく聴こえます。',
  'overblow-closed': '見どころ: 左の端を閉じた管は、2 倍音には跳べません。強く吹くと、ほぼ 1 オクターブと 5 度上の音（3 倍音）に跳びます。「♪ 前の音」が 100 Pa、「♪ 後の音」が 500 Pa です。前の音は小さく聴こえます。',
  stiff: '見どころ: 「Step ▶」を 16 回押すと、1 倍音の波が 1 往復します。細かい波ほど速く進むので、形は、ちょうどは戻りません。高い倍音ほど、整数倍より高くなります（8 倍音で 147 セント）。「♪ 前の音」が硬さ無し、「♪ 後の音」が硬さ有りです。',
  'stiff-length': '見どころ: 太さが同じで、高さもほぼ同じ 2 本の弦です。「倍音」で、棒が点線から離れる分を比べます。8 倍音のずれは、前の長い弦が 21 セント、後の短い弦が 289 セントです。「♪ 後の音」は、約 5 dB 小さく聴こえます。',
};
/** 鳴り始め。題はそのままで、見どころと、鳴り始めの説明。「次に押すボタン」の段落は出さない（P34） */
function opening(id: Experiment['id']): readonly string[] {
  const [title, about, next] = wanted(id, 0);
  expect(next).toBeTruthy();
  return [title!, GUIDES[id], about!];
}

describe('解説（UI-10）', () => {
  it('開くと鳴り始めの文が出て、Step を押すと、着く先の文に変わる', () => {
    show();
    expect(story()).toEqual(opening('string'));
    expect(heading()).toBe('弦を、三角に引っぱった所です');
    for (const k of [1, 2, 3]) {
      press('Step ▶');
      expect(tick()).toBe(27 * k);
      expect(story(), `${k}`).toEqual(wanted('string', 27 * k)); // 途中を見せている間も
      settle();
      expect(story(), `${k}`).toEqual(wanted('string', 27 * k));
    }
    expect(heading()).toBe('波は、途中を進んでいます');
    press('◀ Step Back');
    expect(story()).toEqual(wanted('string', 54));
    expect(heading()).toBe('左の端で返りました');
  });

  it('数と単位の間で、行を折らせない', () => {
    show();
    press('Step ▶');
    press('Step ▶');
    press('1 往復めへ移る');
    const sentences = written();
    expect(sentences[0]).toMatch(/\d\u00a0/);
    expect(sentences[1]).toMatch(/ミリ秒/);
    for (const sentence of sentences) expect(sentence).not.toMatch(/\d /);
  });

  /** 吹く管の、鳴り始めのほかの文は、まだ無い（設計書 7.12 の 4） */
  const isBlown = (id: Experiment['id']): boolean => id === 'blow' || id.startsWith('overblow-');
  it.each(EXPERIMENTS.map(({ id }) => id).filter(isBlown))('吹く実験「%s」の、鳴り始めと、吹き終わりへ移った所', (id) => {
    show();
    choose(id);
    expect(story()).toEqual(opening(id));
    expect(heading()).toBe('管の右の端を、吹き始める所です');
    press('吹き終わりへ移る');
    const { run } = sourceOf(SAMPLES[EXPERIMENTS.find((each) => each.id === id)!.after]);
    expect([tick(), tick() * run.tickSeconds]).toEqual([run.blowEnd, expect.closeTo(2, 3)]);
    expect(story()).toEqual(wanted(id, tick(), { unit: id === 'blow' ? 'tenth' : 'eighth' }));
  });
  it.each(EXPERIMENTS.map(({ id }) => id).filter((id) => !isBlown(id)))('実験「%s」で、1 往復め・鳴り終わり・0.1 秒の文が出る', (id) => {
    show();
    choose(id);
    expect(story()).toEqual(opening(id));
    press('1/8');
    press('1 往復めへ移る');
    expect(story()).toEqual(wanted(id, tick()));
    press('0.1 秒');
    press('Step ▶');
    expect(story()).toEqual(wanted(id, tick(), { unit: 'tenth' }));
    press('鳴り終わりへ移る');
    expect(story()).toEqual(wanted(id, tick(), { unit: 'tenth' }));
    expect(heading()).toBe('鳴り終わりです');
  });

  it('1x で動いている間は、高さと倍音の文。止めると、その時刻の文になる', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(20);
    expect(story()[0]).toBe('220.0 Hz、A3 の音です');
    press('⏸ Pause');
    expect(story()).toEqual(wanted('string', tick()));
    expect(heading()).not.toBe('220.0 Hz、A3 の音です');
  });

  it('遅い速さでは、往復の節目を越えたときだけ、書き換える', () => {
    show();
    press('1/200x');
    press('▶ 弾く');
    const seen: string[] = [];
    // 1 往復に 0.91 秒。3 往復ぶんを、描き替えの間隔で進める
    for (let count = 0; count < 170; count += 1) {
      pass(1);
      const now = story().join('\n');
      if (seen.at(-1) !== now) seen.push(now);
    }
    expect(seen.map((each) => each.split('\n')[0])).toEqual(['1 往復めです', '2 往復めです', '3 往復めです']);
  });

  it('言語を替えると、同じ場面の英語になる。時刻・動き・音は変わらず、もう一度替えると元の文に戻る', async () => {
    show();
    press('Step ▶');
    settle();
    const before = story();
    press('English');
    expect(story('What is happening')).toEqual(wanted('string', 27, { language: 'en' }));
    expect(slider('Time').value).toBe('27');
    press('日本語');
    expect(story()).toEqual(before);
    // 鳴っている間
    press('▶ 弾く');
    await hear();
    pass(20);
    const sent = orders();
    press('English');
    expect(heading('What is happening')).toBe('This is 220.0 Hz, the note A3');
    expect(orders()).toEqual(sent);
    expect(button('⏸ Pause')).toBeTruthy();
    for (const written of story('What is happening')) expect(written).not.toMatch(/[ぁ-んァ-ヶ一-龠。、]/);
  });

  it('時刻が同じでも、1 区間の長さを替えると、その長さの文に替わる', () => {
    show();
    slide('時刻', 9 * 432 + 81);
    expect(story()).toEqual(wanted('string', 9 * 432 + 81));
    press('0.1 秒');
    expect(story()).toEqual(wanted('string', 9 * 432 + 81, { unit: 'tenth' }));
    expect(heading()).toBe('9.2 往復しました');
    press('1/8');
    expect(heading()).toBe('波は、途中を進んでいます');
  });

  it('題が替わったら、欄の中の送りを初めに戻す。替わらなければ、そのまま', () => {
    show();
    const pane = region('解説').querySelector('.scroll-pane')!;
    slide('時刻', 5 * 27);
    pane.scrollTop = 40;
    slide('時刻', 6 * 27);
    expect([heading(), pane.scrollTop]).toEqual(['波は、途中を進んでいます', 40]);
    slide('時刻', 2 * 27);
    expect([heading(), pane.scrollTop]).toEqual(['左の端で返りました', 0]);
  });

  it('解説は、読み上げの知らせにしない。続けて読まれないように', () => {
    show();
    slide('時刻', 54);
    const inner = region('解説');
    for (const status of within(inner).queryAllByRole('status')) expect(status.textContent).toBe('');
    expect(within(inner).queryAllByRole('alert')).toEqual([]);
    expect(inner.querySelector('[aria-live]')).toBeNull();
    expect(screen.queryByText('この欄は、まだ作っていません。', { selector: '.story p' })).toBeNull();
  });
});
