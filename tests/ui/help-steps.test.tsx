import { fireEvent, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, type Language, TEXTS } from '../../src/text';
import { HELP_TEXTS } from '../../src/text/help';
import { background, button, choose, hear, isPressed, pass, press, region, restarts, settle, show, slide, slider } from './page';
import { isBooked } from './setup';

// 使い方の案内の手順を、書いたとおりに押す（HLP-04、docs/architecture.md 5.13）。ダイアログは help.test.tsx。

const BOTH = Object.keys(LANGUAGES) as Language[];
const plain = (text: string): string => text.replace(/[[\]]/g, '');
/** 英語に替える。言語のボタンの名前は、その言語で書いてある */
const speak = (language: Language): void => {
  if (language === 'en') press('English');
};

describe('手順（HLP-04）', () => {
  const starts: Readonly<Record<string, (language: Language) => void>> = {
    開いたばかり: () => {},
    '組み替えて動かし、図・速さ・1 区間・消音も変えた後': (language) => {
      const t = TEXTS[language];
      slide(t.settings.names.length, 0.5);
      settle();
      for (const name of [t.figures.names.wave, t.controls.speeds[1000], t.controls.units.tenth, t.values.tabs.rebuild, t.controls.mute]) press(name);
      slide(t.controls.moment, 5000);
    },
    '倍音の図を選んだ、共有 URL から開いた': () => {
      window.history.replaceState(null, '', '/#v=1&e=string-1&set=length:0.4&fig=bars&tab=compare&len=tenth');
      fireEvent(window, new Event('hashchange'));
    },
  };
  // 始め方は、言語によらない。英語は、開いたばかりから通す
  const cases = BOTH.flatMap((language) => Object.entries(starts).slice(0, language === 'ja' ? undefined : 1).map(([name, reach]) => [language, name, reach] as const));

  it.each(cases)('%s、%s: 書いたとおりに押すと、書いたとおりになる', async (language, _, reach) => {
    const T = TEXTS[language];
    const c = T.controls;
    const { before: ready, steps } = HELP_TEXTS[language].start;
    show();
    speak(language);
    reach(language);
    // もう何かを変えてあるときは、手順の前に書いてあるとおりにする（1G-01）
    if (reach !== starts['開いたばかり']) {
      if (isPressed(c.mute)) press(c.mute);
      choose('string');
      fireEvent.click(restarts(T.restart)[0]!); // 2 か所にあり、CSS で片方だけが見える
      // 弦と管の図に戻り、「前」も、変えた値も残らない
      expect([isPressed(T.figures.names.body), isPressed(c.units.eighth), region(T.changes.title).querySelectorAll('[data-change]').length, slider(c.moment).value]).toEqual([true, true, 0, '0']);
    }
    for (const word of [c.mute, T.sample, T.samples.string, T.restart, c.more]) expect(ready).toContain(`[${word}]`);
    /** 手順の結果を見る図が、大きく出ている。狭い窓では、ほかの図は出ない */
    const seesBody = (): void => expect(isPressed(T.figures.names.body)).toBe(true);

    const story = (): string => region(T.story.title).textContent.replaceAll('\u00a0', ' ');
    const values = (): string => region(T.meters.title).textContent;
    const at = (): number => Number(slider(c.moment).value);
    const go = (name: string, count = 1): void => {
      const pushed = button(name); // 名前で探すのは遅いので、1 回だけ探す
      for (let i = 0; i < count; i += 1) {
        expect(pushed.getAttribute('aria-disabled')).not.toBe('true');
        fireEvent.click(pushed);
        settle();
      }
    };
    /** 手順 n の文に、押すものと、画面に出たものが、書いてある */
    const says = (n: number, ...words: readonly string[]): void => {
      for (const word of words) expect(plain(steps[n - 1]!.join(' ')), `手順 ${n}`).toContain(word);
    };
    /** 手順 n の文の、`Step` を押す回数 */
    const presses = (n: number): number => {
      const text = steps[n - 1]![0];
      return / twice/.test(text) ? 2 : Number(/ (\d+) (?:回|more times|times)/.exec(text)![1]);
    };
    /** 鳴り始めたことにする。前の手順の音は、もう止まっている */
    const listen = async (name: string): Promise<void> => {
      press(name);
      await hear();
      pass(20);
      expect([at() > 0, isPressed(c.mute)]).toEqual([true, false]);
    };

    // 1〜2。鳴り終わるまで聴く。もう一度鳴らして、止める
    choose('string');
    press(c.speeds[1]);
    await listen(c.begin.string);
    expect(values()).toMatch(/220\.0 Hz.*A3/);
    says(1, T.samples.string, c.speeds[1], c.begin.string, '220.0 Hz', 'A3');
    pass(260);
    expect([at(), isBooked()]).toEqual([Number(slider(c.moment).max), false]);
    await listen(c.begin.string);
    press(c.pause);
    const paused = at();
    expect(story()).not.toBe('');
    await listen(c.resume);
    expect(at()).toBeGreaterThan(paused);
    says(2, c.begin.string, c.pause, c.resume);

    // 3〜6。端で返る、1 往復、戻す
    press(c.reset);
    press(c.units.eighth);
    expect(at()).toBe(0);
    go(c.step, presses(3));
    says(3, c.reset, c.unit, c.units.eighth, c.step);
    seesBody();
    expect(story()).toContain(T.story.bounced.titles.left);
    go(c.step, presses(4));
    expect(story()).toContain(T.story.bounced.titles.right);
    go(c.jumps.trip[1]!);
    says(5, c.jump, c.jumps.trip[0]!, slider(c.moment).getAttribute('aria-valuetext')!, '220.0 Hz');
    const [there, triangle] = [at(), background()];
    go(c.stepBack);
    expect(at()).toBeLessThan(there);
    go(c.step);
    expect([at(), background() === triangle]).toEqual([there, true]);
    says(6, c.stepBack, c.step);

    // 7〜9。開管と閉管を聴き比べ、たたき終わりから、元の形に戻るまでを数える
    choose('open-closed');
    const { before, after } = T.changes.listens;
    for (const [name, pitch] of [[before, '440.0 Hz'], [after, '220.0 Hz']] as const) {
      await listen(name);
      expect(values()).toContain(pitch);
      says(7, name, pitch);
    }
    says(7, T.samples['open-closed']);
    const counted = async (n: number, name: string): Promise<void> => {
      await listen(name);
      press(c.reset);
      expect(at()).toBe(0);
      go(c.step, presses(n));
      says(n, name, c.reset, c.step);
      seesBody();
      expect(region(T.figures.names.body).querySelectorAll('svg[role=img] [data-line]').length).toBeGreaterThan(0); // 覚えておく、音圧の曲線
      expect(story()).toContain(language === 'ja' ? 'ここから数えます' : 'Count from here');
    };
    const back = language === 'ja' ? '元の形に戻りました（1 回め）' : /back in its first shape|first shape/i;
    await counted(8, before);
    go(c.step, 16);
    expect(story()).toMatch(back);
    await counted(9, after);
    go(c.step, 16);
    expect(story()).toMatch(language === 'ja' ? '正負が逆の形になりました' : /reversed/);
    go(c.step, 16);
    expect(story()).toMatch(back);

    // 10。塗った棒（後）は、偶数倍音が、ほぼ 0。枠線（前）は、12 個とも残っている。値の欄は、実験を選んだときから「前と後」
    press(T.figures.names.bars);
    says(10, T.figures.names.bars, T.bars.silent);
    expect(region(T.values.title).textContent).toMatch(/440\.0 Hz.*220\.0 Hz/);
    const bars = [...region(T.figures.names.bars).querySelectorAll('[data-harmonic]')].map((each) => [each.querySelector('[data-bar]') !== null, each.querySelector('[data-part=silent]')?.textContent, each.querySelector('[data-part=outline]') !== null]);
    expect(bars).toEqual(Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? [true, undefined, true] : [false, expect.stringMatching(new RegExp(`^(?:0|${T.bars.silent})$`)), true])));
    expect(region(T.figures.names.bars).textContent.replaceAll('\u00a0', ' ')).toContain(T.bars.other.key(T.bars.other.sides.before, '440.0 Hz'));

    // 11。長さを半分にして鳴らし、標準に戻す
    choose('string');
    slide(T.settings.names.length, 0.325);
    settle();
    await listen(c.begin.string);
    expect(values()).toMatch(/440\.0 Hz.*A4/);
    says(11, T.samples.string, T.settings.names.length, c.begin.string, '0.325 m', '440.0 Hz', 'A4', T.changes.title, T.changes.restore);
    fireEvent.click(within(region(T.changes.title)).getAllByRole('button')[0]!);
    await hear(); // 鳴っていたので、元の長さで鳴らし直す
    expect([values().includes('220.0 Hz'), region(T.changes.title).querySelectorAll('[data-change]')]).toEqual([true, expect.objectContaining({ length: 0 })]);

    // 14〜15。硬い弦を 1 往復させる。形は戻りきらない。倍音の図で、枠線（前）は点線の上、塗った棒（後）は離れる
    choose('stiff');
    seesBody();
    expect(isPressed(c.units.eighth)).toBe(true); // 前の手順で何を選んでいても、1/8 になる
    const first = background();
    go(c.step, presses(14));
    says(14, T.samples.stiff, c.step);
    const { title, near } = T.story.returned.stiff;
    for (const word of [title('1'), near]) expect(story()).toContain(word);
    expect(background() === first).toBe(false);
    expect(steps[14]![0]).toContain(`[${T.figures.names.bars}]`);
    press(T.figures.names.bars);
    // 棒も枠線も、12 個とも残っている（TST-02）。数字は、幅に入る分だけが出る
    const drawn = (part: string): readonly (string | null)[] => [...region(T.figures.names.bars).querySelectorAll(part)].map((each) => each.textContent);
    expect([drawn('[data-bar]').length, drawn('[data-part=outline]').length]).toEqual([12, 12]);
    expect([drawn('[data-part=shift]')[0], drawn('[data-part=shift]')[7]]).toEqual(['0', '+147']);
    for (const name of [before, after]) {
      await listen(name);
      says(15, name);
    }
    says(15, T.figures.names.bars, '147');
  });
});
