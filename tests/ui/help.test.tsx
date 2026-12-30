import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Experiment } from '../../src/samples';
import { LANGUAGES, type Language, TEXTS } from '../../src/text';
import * as help from '../../src/text/help';
import { HELP_TABS, HELP_TEXTS, helpParts, type HelpSection, type HelpTab, README_URLS } from '../../src/text/help';
import { HelpDialog } from '../../src/ui/panels/HelpDialog';
import { background, button, choose, dialog, dialogOrNull, hear, isPressed, meter, openHelp, orders, pass, press, pressEscape, region, restarts, settle, show, slide, slider, time, wait } from './page';
import { deliverClose, frame, isBooked, rewind } from './setup';

// 使い方の案内のボタンとダイアログ（HLP-01〜04、docs/architecture.md 5.13）。文は tests/help.test.ts。

// 描き直した回数を数えるために、印を読む関数に見張りを付ける
vi.mock('../../src/text/help', async (original) => {
  const actual = await original<typeof help>();
  return { ...actual, helpParts: vi.fn(actual.helpParts) };
});

const BOTH = Object.keys(LANGUAGES) as Language[];
/** 案内の文の、印の付いた名前 */
const NAME = /\[[^[\]"]+\]/g;
const plain = (text: string): string => text.replace(/[[\]]/g, '');
const content = (): HTMLElement => within(dialog()).getByRole('tabpanel');
const tab = (id: HelpTab, language: Language = 'ja'): HTMLElement => within(dialog()).getByRole('tab', { name: HELP_TEXTS[language].tabs[id] });
const chosen = (): string => within(dialog()).getByRole('tab', { selected: true }).textContent;
function scrollTo(top: number): void {
  content().scrollTop = top;
  fireEvent.scroll(content());
}
/** 選んだタブと、送った量 */
const reading = (): readonly [string, number] => [chosen(), content().scrollTop];
/** 案内の「閉じる」のボタン。× と、下の「閉じる」 */
const closers = (): readonly HTMLElement[] => within(dialog()).getAllByRole('button', { name: '閉じる' });
const J = HELP_TEXTS.ja.tabs;

const RECT = new DOMRect(100, 50, 400, 300);
beforeEach(() => {
  vi.spyOn(HTMLDialogElement.prototype, 'getBoundingClientRect').mockReturnValue(RECT);
  vi.spyOn(HTMLDialogElement.prototype, 'showModal');
});

const write = (name: string, value: string): void => void fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
/** 英語に替える。言語のボタンの名前は、その言語で書いてある */
const speak = (language: Language): void => {
  if (language === 'en') press('English');
};

describe('`?` のボタンと中身（HLP-01・02）', () => {
  it.each(BOTH)('%s: 題名の行の最後にあり、初めは閉じている。押すと、辞書の文が、漏れなく順に出る', (language) => {
    show();
    speak(language);
    const texts = HELP_TEXTS[language];
    const mark = button(texts.open);
    expect([mark.textContent, mark.title, mark.getAttribute('aria-haspopup'), mark.closest('header') !== null, mark.nextElementSibling, mark.parentElement?.nextElementSibling]).toEqual(['?', texts.open, 'dialog', true, null, null]);
    expect(dialogOrNull()).toBeNull();

    openHelp(texts.open);
    // 後ろを操作できない開き方で、1 回だけ（StrictMode が、処理を 2 回行っても）
    expect(vi.mocked(HTMLDialogElement.prototype.showModal).mock.contexts).toEqual([dialog()]);
    expect(within(dialog()).getByRole('heading', { level: 2 }).id).toBe(dialog().getAttribute('aria-labelledby'));
    expect(within(dialog()).getAllByRole('tab').map(({ textContent }) => textContent)).toEqual(HELP_TABS.map((id) => texts.tabs[id]));
    expect(document.activeElement).toBe(tab('start', language));
    expect(within(dialog()).getByRole('tablist').getAttribute('aria-label')).toBe(texts.tabList);
    // 手順は、印を消しても並びとして読まれるように役割を書き、番号は二重に読ませない
    const steps = content().querySelector('ol')!;
    expect([steps.getAttribute('role'), [...steps.querySelectorAll('li > span')].map((each) => each.getAttribute('aria-hidden'))]).toEqual(['list', texts.start.steps.map(() => 'true')]);

    const told = (sections: readonly HelpSection[]): readonly string[] => sections.flatMap(({ heading, rows, note = '' }) => [heading, ...rows.flatMap(([name, text, look = '']) => [name, text, look]), note]);
    const { start } = texts;
    for (const id of HELP_TABS) {
      fireEvent.click(tab(id, language));
      const written = id === 'start' ? [start.intro, start.before, ...start.steps.flatMap(([action, result], i) => [`${i + 1}`, action, result]), ...start.notes, ...told([start.experiments])] : told(texts[id]);
      expect(content().textContent).toBe(written.map(plain).join(''));
      expect(content().textContent).not.toMatch(/[[\]]/);
    }
    // 印の付いた名前だけが、目立つ
    fireEvent.click(tab('screen', language));
    expect([...content().querySelectorAll('strong')].map(({ textContent }) => textContent)).toContain(TEXTS[language].meters.centroid);
    const link = within(dialog()).getByRole('link');
    expect(link).toMatchObject({ href: README_URLS[language], target: '_blank', rel: 'noopener noreferrer', textContent: `${texts.readme} ${texts.newTab}` });
  });

  it.each(BOTH)('%s: 案内に書いた名前が、どれも、本当に画面に出る（HLP-04）', async (language) => {
    const t = TEXTS[language];
    const seen = new Set<string>();
    const look = (): void => {
      for (const each of document.querySelectorAll('body *')) {
        for (const text of [each.textContent, each.getAttribute('aria-label') ?? '', ...[...each.childNodes].map(({ textContent }) => textContent ?? '')]) seen.add(text.trim().replace(/:$/, ''));
      }
    };
    show();
    speak(language);
    press(t.controls.begin.string);
    await wait();
    look();
    press(t.controls.pause);
    for (const { id } of [{ id: 'open-closed' }, { id: 'pluck' }, { id: 'beats' }, { id: 'string' }] satisfies { id: Experiment['id'] }[]) {
      choose(id);
      for (const figure of Object.values(t.figures.names)) {
        press(figure);
        look();
      }
      // 節と腹は、倍音を重ねると出る。通り抜ける流れは、開管だけに出る
      press(t.figures.names.body);
      fireEvent.click(within(screen.getByRole('group', { name: t.overtone.title })).getByRole('button', { name: '2' }));
      look();
      if (id === 'open-closed') {
        press(t.values.tabs.values);
        press(t.settings.ends.open);
        settle();
        look();
      }
      for (const name of Object.values(t.values.tabs)) {
        press(name);
        look();
      }
    }
    slide(t.settings.names.length, 0.5);
    settle();
    look();
    const names = new Set(JSON.stringify(HELP_TEXTS[language]).match(NAME)!.map((name) => name.slice(1, -1)));
    expect(names.size).toBeGreaterThan(50);
    expect([...names].filter((name) => !seen.has(name))).toEqual([]);
  });
});

describe('閉じる（HLP-03）', () => {
  type Point = readonly [x: number, y: number];
  const OUTSIDE: Point = [RECT.left - 10, 200];
  const INSIDE: Point = [300, 200];
  const at = ([x]: Point): Element => (x < RECT.left ? dialog() : content());
  /** 押して、離す。クリックは、押した所と離した所の、両方を含む要素に届く。captured は、指とペン: 離した出来事が、押した所の要素に届く */
  const drag = (from: Point, to: Point, captured = false, isPrimary = true): void => {
    const [down, up] = [at(from), at(to)];
    fireEvent.pointerDown(down, { isPrimary, clientX: from[0], clientY: from[1] });
    fireEvent.pointerUp(captured ? down : up, { isPrimary, clientX: to[0], clientY: to[1] });
    fireEvent.click(down === up ? down : dialog(), { clientX: to[0], clientY: to[1] });
  };
  const ways: readonly (readonly [string, () => void])[] = [
    ['×', () => fireEvent.click(closers()[0]!)],
    ['「閉じる」', () => fireEvent.click(closers()[1]!)],
    ['案内の外を押すこと', () => drag(OUTSIDE, OUTSIDE)],
    ['Esc', pressEscape],
    [
      'cancel の無い閉じ方',
      () => {
        dialog().close();
        deliverClose();
      },
    ],
  ];

  it.each(ways)('%s で閉じ、`?` にフォーカスが戻る。もう一度開ける', (_, close) => {
    show();
    openHelp();
    expect(closers().map(({ textContent }) => textContent)).toEqual(['×', '閉じる']);
    // 開いている間、後ろにはフォーカスを移せない。閉じてから、画面を送らずに戻す
    const mark = button('使い方');
    const seen: boolean[] = [];
    mark.addEventListener('focus', () => seen.push(dialogOrNull()?.open === true));
    const focus = vi.spyOn(mark, 'focus');
    for (let count = 0; count < 2; count += 1) {
      close();
      expect(dialogOrNull()).toBeNull();
      expect(document.activeElement).toBe(button('使い方'));
      expect(openHelp().open).toBe(true);
      deliverClose(); // 前のダイアログの close が後から届いても、いまの案内は開いたまま
      expect(dialogOrNull()).not.toBeNull();
    }
    expect([seen, focus.mock.calls]).toEqual([[false, false], [[{ preventScroll: true }], [{ preventScroll: true }]]]);
  });

  it('中で押して外で離しても、外で押して中で離しても、中のクリックでも、閉じない（指でも）', () => {
    show();
    const element = openHelp();
    for (const captured of [false, true]) {
      for (const [from, to] of [[INSIDE, OUTSIDE], [OUTSIDE, INSIDE], [INSIDE, INSIDE]] as const) drag(from, to, captured);
      expect([captured, element.open, dialogOrNull()]).toEqual([captured, true, element]);
    }
    // 中を押している間に、2 本目の指が外に触れても、初めの指だけで決める
    fireEvent.pointerDown(content(), { isPrimary: true, clientX: INSIDE[0], clientY: INSIDE[1] });
    drag(OUTSIDE, OUTSIDE, false, false);
    expect(dialogOrNull()).toBe(element);
    // クリックにならない押し方（右のボタンなど）を外でした後に、キーでタブを選んでも、閉じない
    fireEvent.pointerDown(element, { isPrimary: true, button: 2, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.pointerUp(element, { isPrimary: true, button: 2, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.click(tab('about'), { detail: 0 });
    expect([dialogOrNull(), chosen()]).toEqual([element, J.about]);
    // 外を押している間に、2 本目の指が中に触れても、初めの指だけで決める
    fireEvent.pointerDown(element, { isPrimary: true, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.pointerDown(content(), { isPrimary: false, clientX: INSIDE[0], clientY: INSIDE[1] });
    fireEvent.pointerUp(content(), { isPrimary: false, clientX: INSIDE[0], clientY: INSIDE[1] });
    fireEvent.pointerUp(element, { isPrimary: true, clientX: OUTSIDE[0], clientY: OUTSIDE[1] });
    fireEvent.click(element);
    expect(dialogOrNull()).toBeNull();
    openHelp();
    drag(OUTSIDE, OUTSIDE, true);
    expect(dialogOrNull()).toBeNull();
  });

  it('上・下・左・右のどの外側でも閉じる。四角の端の中では閉じない', () => {
    show();
    openHelp();
    const click = (x: number, y: number): void => {
      fireEvent.pointerDown(dialog(), { isPrimary: true, clientX: x, clientY: y });
      fireEvent.pointerUp(dialog(), { isPrimary: true, clientX: x, clientY: y });
      fireEvent.click(dialog());
    };
    for (const [x, y] of [[100, 50], [499, 349]] as const) click(x, y);
    expect(dialogOrNull()).not.toBeNull();
    for (const [x, y] of [[99, 200], [500, 200], [300, 49], [300, 350]] as const) {
      click(x, y);
      expect([x, y, dialogOrNull()]).toEqual([x, y, null]);
      openHelp();
    }
  });

  it('閉じた知らせは 1 回だけ。送った直後で、scroll がまだ届いていなくても、いまの位置を渡す', () => {
    const onClose = vi.fn();
    render(<StrictMode><HelpDialog language="ja" start={{ tab: 'about', top: 30 }} onClose={onClose} /></StrictMode>);
    expect(reading()).toEqual([J.about, 30]);
    content().scrollTop = 194;
    pressEscape();
    deliverClose();
    expect(onClose.mock.calls).toEqual([[{ tab: 'about', top: 194 }]]);
  });
});

describe('タブと、読んでいた位置（HLP-03）', () => {
  it('← → Home End で替わり、フォーカスも移る。ほかのキーと一緒なら、何もしない', () => {
    show();
    openHelp();
    const names = HELP_TABS.map((id) => J[id]);
    for (const [key, index] of [['ArrowLeft', 4], ['ArrowRight', 0], ['ArrowRight', 1], ['End', 4], ['ArrowLeft', 3], ['Home', 0]] as const) {
      expect([key, fireEvent.keyDown(document.activeElement!, { key })]).toEqual([key, false]);
      expect([key, chosen(), document.activeElement?.textContent]).toEqual([key, names[index], names[index]]);
      expect(within(dialog()).getAllByRole('tab').map(({ tabIndex }) => tabIndex)).toEqual(names.map((_, i) => (i === index ? 0 : -1)));
      const current = tab(HELP_TABS[index]!);
      expect([content().getAttribute('aria-labelledby'), current.getAttribute('aria-controls'), content().tabIndex]).toEqual([current.id, content().id, 0]);
    }
    for (const more of [{ ctrlKey: true }, { altKey: true }, { shiftKey: true }, { metaKey: true }, { key: 'ArrowDown' }]) expect(fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight', ...more })).toBe(true);
    expect(chosen()).toBe(names[0]);
    // クリックではフォーカスが移らないブラウザーでも、続けてキーで替えられる
    fireEvent.click(tab('moving'));
    expect(document.activeElement).toBe(tab('moving'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(chosen()).toBe(J.words);
  });

  it('閉じて開くと、同じタブの同じ位置。タブか言語を替えると頭から', () => {
    show();
    openHelp();
    fireEvent.click(tab('words'));
    scrollTo(120);
    for (let count = 0; count < 2; count += 1) {
      pressEscape();
      openHelp();
      expect(reading()).toEqual([J.words, 120]);
      expect(document.activeElement).toBe(tab('words'));
    }
    fireEvent.click(tab('words')); // 同じタブを押しても、動かない
    expect(reading()).toEqual([J.words, 120]);
    fireEvent.click(tab('about'));
    expect(reading()).toEqual([J.about, 0]);
    // 替えたすぐ後に、cancel の無い閉じ方をしても、前のタブの位置を覚えない
    dialog().close();
    deliverClose();
    openHelp();
    expect(reading()).toEqual([J.about, 0]);
    scrollTo(90);
    pressEscape();
    press('English');
    openHelp(HELP_TEXTS.en.open);
    expect(reading()).toEqual([HELP_TEXTS.en.tabs.about, 0]);
    pressEscape();
    press('日本語');
    openHelp();
    expect(reading()).toEqual([J.about, 0]);
  });

  it('cancel の無い閉じ方でも、送っていた位置を覚える', () => {
    show();
    openHelp();
    scrollTo(90);
    fireEvent.click(tab('start')); // 同じタブを押しても、忘れない
    const panel = content();
    dialog().close();
    panel.scrollTop = 0; // 閉じた後は 0 と読める。送ったことの知らせが、その後に届いても、忘れない
    fireEvent.scroll(panel);
    deliverClose();
    openHelp();
    expect(reading()).toEqual([J.start, 90]);
  });
});

describe('弦と管の状態・動き・音を変えない（HLP-03）', () => {
  /** 案内を開き、読み、閉じ、また開いて閉じる。何回目の描画の前にするか */
  const using: Readonly<Record<number, () => void>> = {
    3: () => void openHelp(),
    5: () => fireEvent.click(tab('moving')),
    7: () => scrollTo(70),
    9: () => void fireEvent.keyDown(document.activeElement!, { key: 'End' }),
    14: pressEscape,
    15: deliverClose,
    18: () => void openHelp(),
    24: () => fireEvent.click(closers()[1]!),
  };
  interface Scene {
    /** 案内を使う前の操作 */
    readonly before: () => void | Promise<void>;
    /** 使った後の操作。1 つごとに、画面を比べる */
    readonly after: readonly (() => void)[];
    /** 案内を使い終わっても、まだ動いているか */
    readonly moving?: boolean;
    /** 少なくともいくつの違う画面が出るか。省けば 4 */
    readonly least?: number;
    /** 届くはずの、音の注文 */
    readonly sounds?: readonly string[];
  }
  const pushed = (name: string) => (): void => {
    press(name);
    settle();
  };
  /** つまみをキーで動かす。決まるのは、最後の操作から 0.5 秒後（32 回目の描画） */
  const turned = (value: number): void => {
    slider('長さ').focus();
    fireEvent.keyDown(slider('長さ'), { key: 'ArrowLeft' });
    slide('長さ', value);
  };
  const scenes: Readonly<Record<string, Scene>> = {
    '止まって、途中の時刻にいる': {
      before: () => {
        choose('open-closed');
        slide('時刻', 1234);
        for (const name of ['倍音', '前と後', '1 往復']) press(name);
      },
      after: ['◀ Step Back', 'Step ▶', 'Step ▶', 'Reset'].map(pushed),
    },
    '1x で鳴っている間': {
      moving: true,
      least: 20,
      sounds: ['connect', 'play 1 0', 'stop 1'],
      before: async () => {
        press('▶ 弾く');
        await hear();
      },
      after: [() => press('⏸ Pause'), pushed('◀ Step Back')],
    },
    '1/200x で動いている間': {
      moving: true,
      least: 20,
      before: () => {
        press('1/200x');
        press('▶ 弾く');
      },
      after: [() => press('⏸ Pause'), pushed('◀ Step Back')],
    },
    '`Step` の図が追いつく途中': { least: 8, before: () => press('Step ▶'), after: [pushed('◀ Step Back')] },
    '鳴っている間に、つまみをキーで動かしたすぐ後': {
      moving: true,
      sounds: ['connect', 'play 1 0', 'stop 1', 'play 2 0', 'stop 2'],
      before: async () => {
        press('▶ 弾く');
        await hear();
        pass(10);
        turned(0.6);
      },
      after: [() => press('⏸ Pause'), pushed('Step ▶')],
    },
    '止まったまま、つまみをキーで動かしたすぐ後': {
      least: 3,
      before: () => turned(0.6),
      after: [pushed('Step ▶'), pushed('◀ Step Back')],
    },
    '組み替えの欄に、書きかけの値がある': {
      least: 3,
      before: () => {
        press('組み替え');
        write('張力', '70');
      },
      after: [() => press('張力: この値にする'), pushed('Step ▶')],
    },
  };
  /** どの描画でも、案内のほかの画面と、届いた音の注文を書き留める */
  const play = async ({ before, after, moving = false, sounds = [] }: Scene, helped: boolean): Promise<readonly string[]> => {
    const already = orders().length; // 前の試しで届いたもの
    const sent = (): string => orders().slice(already).join();
    rewind();
    show();
    await before();
    const seen: string[] = [];
    const look = (): void => void seen.push(`${sent()} ${time()} ${background()}`);
    look();
    for (let count = 0; count < 40; count += 1) {
      if (helped) using[count]?.();
      frame();
      await wait();
      look();
    }
    expect([dialogOrNull(), isBooked()]).toEqual([null, moving]);
    for (const operate of after) {
      operate();
      await wait();
      look();
    }
    expect(sent()).toBe(sounds.join());
    cleanup();
    return seen;
  };

  it.each(Object.entries(scenes))('%s: 案内を使っても、使わないときと、どの描画でも同じ画面と、同じ音になる', async (_, scene) => {
    const without = await play(scene, false);
    const withHelp = await play(scene, true);
    expect(new Set(without).size).toBeGreaterThanOrEqual(scene.least ?? 4);
    // 画面は長いので、違った所の番号だけを出す
    expect(withHelp.flatMap((each, i) => (each === without[i] ? [] : [i]))).toEqual([]);
    expect(withHelp).toHaveLength(without.length);
  });

  it('鳴っている間、後ろは描き直され、案内は描き直されない', async () => {
    show();
    press('▶ 弾く');
    await hear();
    openHelp();
    frame();
    const drawn = vi.mocked(helpParts);
    drawn.mockClear();
    const before = background();
    pass(30);
    expect(background()).not.toBe(before);
    expect(drawn).not.toHaveBeenCalled();
    fireEvent.click(tab('about'));
    expect(drawn).toHaveBeenCalled();
  });

  it('開いたまま、アドレスの `#` の後ろが替わると、後ろの画面だけが替わる', () => {
    show();
    openHelp();
    fireEvent.click(tab('screen'));
    scrollTo(80);
    window.history.replaceState(null, '', '/#v=1&e=closed-pipe-1');
    fireEvent(window, new Event('hashchange'));
    expect(meter('基音の周波数')).toBe('220.0 Hz');
    expect(region('操作').textContent).toContain('▶ たたく');
    expect([dialog().open, ...reading()]).toEqual([true, J.screen, 80]);
  });
});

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
  });
});
