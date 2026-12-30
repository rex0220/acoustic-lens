import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type Experiment, EXPERIMENTS } from '../../src/samples';
import { TEXTS } from '../../src/text';
import { button, choose, hear, isPressed, orders, parts, pass, press, region, restart, restarts, settle, show, slide, slider, tick, wait } from './page';
import { isBooked, rewind, setCalm } from './setup';

// 実験を選んだ画面、「実験を初めから」、見どころ（UI-16〜18、TST-06。設計書 6.3・6.4）。並びは、本物のブラウザーで確かめる。

const T = TEXTS.ja;
const IDS = EXPERIMENTS.map(({ id }) => id);
/**
 * 画面の全部。自動で付く ID は、描くたびに番号がずれるので除く。入力欄の値は、HTML に出ないので足す。
 * 属性は、名前の順に並べる。付け外しのたびに、書かれる順だけが替わるため
 */
function whole(): string {
  const written = (node: Node): string => {
    if (!(node instanceof Element)) return node.textContent ?? '';
    const attributes = [...node.attributes].map(({ name, value }) => `${name}="${value}"`).sort();
    const value = node instanceof HTMLInputElement || node instanceof HTMLSelectElement ? `=${node.value}` : '';
    return `\n<${node.localName} ${attributes.join(' ')}>${value}${[...node.childNodes].map(written).join('')}`;
  };
  return written(document.body).replace(/_r_[0-9a-z]+_/g, 'id');
}
/** 音の出口に届いた、鳴らす・止めるの注文 */
const sounds = (): string[] => orders().filter((order) => order !== 'connect');
const group = (name: string) => within(screen.getByRole('group', { name }));
/** ページを開き直す */
function reopen(address = '/'): void {
  cleanup();
  rewind();
  history.replaceState(null, '', address);
  show();
}
/** 解説の段落。見どころが出ていれば、その全文。無ければ `null` */
const guide = (name = '解説', head = '見どころ: '): string | null => {
  const first = region(name).querySelector('p')!.textContent.replaceAll('\u00a0', ' ');
  return first.startsWith(head) ? first : null;
};

describe('何も書いていない URL（UI-17）', () => {
  it('開いた画面と、「標準の弦」を選んだ画面が、すべて同じ。ほかの実験から選び直しても同じ', () => {
    reopen();
    const first = whole();
    choose('string');
    expect(whole()).toBe(first);
    for (const id of IDS) {
      choose(id);
      settle();
    }
    choose('string');
    expect(whole()).toBe(first);
  });
  it.each(IDS)('%s を選ぶと、大きい図・波形の長さ・倍音・欄・1 区間が、表のとおり（要件 8.2）', (id) => {
    show();
    for (const name of ['5', '倍音', '組み替え', '1 往復']) press(name); // 前の見え方は、残らない
    choose(id);
    const on = (name: string): string => group(name).getByRole('button', { pressed: true }).textContent;
    const seen = ['大きく見る図', '詳しい値', '1 区間'].map(on);
    expect(seen).toEqual({ string: ['弦と管', '値', '1/8'], 'open-closed': ['弦と管', '前と後', '1/8'], pluck: ['倍音', '前と後', '1/8'], beats: ['波形', '値', '0.1 秒'] }[id]);
    press('波形');
    expect(on('波形の長さ')).toBe(id === 'beats' ? '1 秒' : '3 周期');
    press('弦と管');
    expect(on('重ねる倍音')).toBe('なし');
  });
});

describe('「実験を初めから」（UI-18）', () => {
  /** 5.5 の表の場面。入り方と、鳴っているか */
  const SCENES: Readonly<Record<string, () => void | Promise<void>>> = {
    鳴り始め: () => {},
    途中で止まっている: () => slide('時刻', 1234),
    '`Step` の途中': () => (press('1 往復'), press('Step ▶'), pass(5)),
    音の開始を待っている: () => press(begin()),
    '1x で鳴っている': async () => (press(begin()), await hear(), pass(12)),
    遅い速さで動いている: () => (press('1/200x'), press(begin()), pass(12)),
    鳴り終わり: () => press('鳴り終わりへ移る'),
    スライダーを押さえている: () => (fireEvent.pointerDown(slider('長さ')), slide('長さ', 0.5)),
    '鳴っている間に、スライダーをキーで動かした': async () => (press(begin()), await hear(), pass(12), fireEvent.keyDown(slider('長さ')), slide('長さ', 0.5), pass(3)),
  };
  const begin = (): string => (screen.queryByRole('button', { name: '▶ 弾く' }) ? '▶ 弾く' : '▶ たたく');
  /** 先にしておく、組み替えと見え方 */
  const CHANGES: Readonly<Record<string, () => void>> = {
    そのまま: () => {},
    見え方だけ: () => ['0.1 秒', '弦と管', '3', '波形', '1 秒', '組み替え'].forEach(press),
    '長さと減り方、書きかけ': () => {
      press('組み替え');
      press('減らない');
      slide('長さ', 0.7);
      settle();
      fireEvent.change(screen.getByRole('textbox', { name: '長さ' }), { target: { value: '0.9' } });
    },
    '種類を 2 回替えて、「前の音」を見ている': () => {
      press('組み替え');
      press('閉管');
      press('開管');
      fireEvent.click(group('聴き比べる').getAllByRole('button')[0]!);
      press('⏸ Pause');
    },
  };

  /** 開いたばかりのページで、その実験を選んだ画面。同じものは、控えを使う */
  const kept = new Map<string, string>();
  function fresh(id: Experiment['id'], isSlowed: boolean): string {
    const key = `${id} ${isSlowed}`;
    if (!kept.has(key)) {
      reopen();
      if (isSlowed) press('1/200x');
      choose(id);
      settle();
      kept.set(key, whole());
    }
    return kept.get(key)!;
  }

  for (const [scene, enter] of Object.entries(SCENES)) for (const [name, change] of Object.entries(CHANGES)) {
    it(`${scene}・${name}: 実験を選び直した画面と、すべて同じ。音は、鳴っていれば 1 回だけ止め、始めない`, async () => {
      for (const [index, id] of IDS.entries()) {
        reopen();
        choose(id);
        change();
        await enter();
        const isSlowed = isPressed('1/200x');
        const sent = sounds().length;
        const wasPlaying = sounds().at(-1)?.startsWith('play') ?? false;
        // 種類を替えると、実験の欄も替わる。やり直すのは、いま欄に出ている実験
        const current = screen.getByRole<HTMLSelectElement>('combobox').value as Experiment['id'];
        restart((index % 2) as 0 | 1);
        await wait();
        settle();
        const again = whole();
        expect(sounds().slice(sent).map((order) => order.split(' ')[0])).toEqual(wasPlaying ? ['stop'] : []);
        expect([tick(), isBooked(), guide() === null]).toEqual([0, false, false]);
        expect(isPressed(isSlowed ? '1/200x' : '1x')).toBe(true); // 速さは残る（P24）
        choose(current);
        settle();
        expect(whole()).toBe(again);
        expect(fresh(current, isSlowed)).toBe(again);
      }
    });
  }

  it('速さ・音量・消音・言語は変えない', () => {
    reopen();
    choose('beats');
    press('消音');
    slide('音量', -20);
    press('1/1000x');
    press('English');
    fireEvent.click(restarts('Restart experiment')[0]!);
    expect([isPressed('Mute'), slider('Volume').value, isPressed('1/1000x'), document.documentElement.lang]).toEqual([true, '-20', true, 'en']);
    expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('beats');
  });
  it.each([
    ['組み替えた弦', '#v=1&e=string-1&set=length:0.325&from=string-1&t=0.01&fig=bars&tab=compare&len=round-trip'],
    ['「前」を見ている管', '#v=1&e=closed-pipe-1&from=open-pipe-1&side=before&t=0.002&only=3'],
    ['値は実験と同じ弦', '#v=1&e=string-1'],
    ['値は実験と同じ、うなり', '#v=1&e=beats-1'],
  ])('共有 URL（%s）で開いた後に押すと、`#` の後ろが消え、実験を選んだ画面と同じになる', (_, hash) => {
    reopen(`/${hash}`);
    expect(location.hash).toBe(hash);
    const id = screen.getByRole<HTMLSelectElement>('combobox').value as Experiment['id'];
    restart();
    expect(location.hash).toBe('');
    const again = whole();
    reopen();
    choose(id);
    expect(whole()).toBe(again);
  });
  it('2 か所のボタンは、同じ名前と説明。いつも押せる', () => {
    show();
    for (const name of ['1x', '鳴り終わりへ移る', 'Reset']) {
      press(name);
      expect(restarts().map((each) => [each.title, each.disabled, each.getAttribute('aria-disabled')])).toEqual(Array(2).fill([T.restartNote, false, null]));
    }
    expect([screen.getByRole('banner').contains(restarts()[0]!), region('操作').contains(restarts()[1]!)]).toEqual([true, true]);
    expect(restarts()[1]!.previousElementSibling).toBe(button('Reset'));
  });
  it('`Reset` は、いまの定義と見え方のまま、時刻 0 へ戻るだけ（STP-07）', () => {
    show();
    slide('長さ', 0.5);
    settle();
    press('倍音');
    press('Step ▶');
    settle();
    press('Reset');
    expect([tick(), slider('長さ').value, isPressed('倍音')]).toEqual([0, '0.5', true]);
  });
});

describe('見どころが出るとき（UI-16、6.3）', () => {
  it.each(IDS)('%s: 選ぶと出る。進める・動かすと消え、`Step Back`・`Reset` で鳴り始めに戻ると出る', (id) => {
    show();
    choose(id);
    const first = guide();
    expect(first).not.toBeNull();
    press('Step ▶');
    expect(guide()).toBeNull(); // 途中を見せている間も
    settle();
    expect(guide()).toBeNull();
    press('◀ Step Back');
    expect(guide()).toBe(first);
    press('1/200x');
    press(id === 'open-closed' ? '▶ たたく' : '▶ 弾く');
    expect(guide()).toBeNull();
    pass(3);
    press('Reset');
    expect(guide()).not.toBeNull();
    press('鳴り終わりへ移る');
    expect(guide()).toBeNull();
  });
  it('値や種類を変えると出ない。同じ値に戻しても、「前」が残るので出ない。「実験を初めから」で出る', () => {
    show();
    const first = guide();
    slide('弾く位置', 30);
    settle();
    expect([tick(), guide()]).toEqual([0, null]);
    restart();
    expect(guide()).toBe(first);
    press('組み替え');
    press('開管'); // 実験の欄は「開管と閉管」に替わるが、「前」が弦なので出ない
    expect([tick(), guide()]).toEqual([0, null]);
    restart();
    expect(guide()).toContain('長さは同じなのに');
    choose('string');
    slide('長さ', 0.5);
    expect(guide()).toBeNull(); // 決まる前から
    settle();
    slide('長さ', 0.65);
    settle();
    expect([slider('長さ').value, region('標準と違う値').textContent.includes('長さ'), guide()]).toEqual(['0.65', false, null]);
    restart();
    expect(guide()).toBe(first);
  });
  it('「前」だけが違う URL では出ない。同じ組の URL では出る（AD-24）', () => {
    const shown = (hash: string): boolean => (reopen(`/#v=1&${hash}`), guide() !== null);
    expect(shown('e=closed-pipe-1&from=open-pipe-1')).toBe(true);
    expect(shown('e=closed-pipe-1&from=open-pipe-1&side=before')).toBe(true); // 「前の音」を見ていても
    expect(shown('e=closed-pipe-1&from=open-pipe-1&fset=length:0.5')).toBe(false);
    expect(shown('e=closed-pipe-1')).toBe(false);
    expect(shown('e=closed-pipe-1&from=open-pipe-1&t=0.001')).toBe(false);
    expect(shown('e=string-1&from=string-1&fset=length:0.5')).toBe(false);
  });
  it('v1.0.0 の短い URL の「うなり」は、図を替えずに開き、波形の選び方を足す（SHR-03、1bA-04）', () => {
    reopen('/#v=1&e=beats-1');
    expect([isPressed('弦と管'), parts('string').length, guide()!.endsWith('静かな所です。「波形」の「1 秒」で見えます。')]).toEqual([true, 2, true]);
    press('波形');
    expect(guide()).toMatch(/「波形」の「1 秒」で見えます。$/);
    press('1 秒');
    expect(guide()).toMatch(/静かな所です。$/);
  });
  it('標準の弦を、倍音の図で開く URL でも、図は URL のまま。「弦と管」で見えると足す（1bB-03、P39）', () => {
    show();
    reopen('/#v=1&e=string-1&fig=bars');
    expect([isPressed('倍音'), parts('overlap').length, guide()!.endsWith('「▶ 弾く」で聴きます。「弦と管」で見えます。')]).toEqual([true, 0, true]);
    press('波形');
    expect(guide()).toMatch(/「弦と管」で見えます。$/);
    press('弦と管');
    expect([guide()!.endsWith('「▶ 弾く」で聴きます。'), parts('overlap').length]).toEqual([true, 1]);
  });
  it('消音・速さ・1 区間を替えると、足りないものの文が、すぐに替わる。動きを減らす設定でも同じ', () => {
    show();
    setCalm(true);
    const rest = (): string => guide()!.split('「▶ 弾く」で聴きます。')[1]!;
    expect(rest()).toBe('');
    press('消音');
    expect(rest()).toBe('消音中です。聴くときは、「消音」を外します。');
    press('1/1000x');
    expect(rest()).toBe('いまは、音は出ません。「1x」を選び、「消音」を外します。');
    press('消音');
    expect(rest()).toBe('1/1000x では、音は出ません。「1x」で聴けます。');
    press('0.1 秒');
    expect(rest()).toBe('1 区間は「1/8」にします。1/1000x では、音は出ません。「1x」で聴けます。');
    press('1x');
    press('1 往復');
    expect(rest()).toBe('1 区間は「1/8」にします。');
    press('1/8');
    expect(rest()).toBe('');
  });
  it('言語を替えると、英語の見どころになる', () => {
    show();
    choose('beats');
    press('English');
    expect(guide('What is happening', 'Look for: ')).toBe('Look for: Two strings, 3 Hz apart. Press “▶ Pluck”: the sound swells and fades 3 times a second. It is quiet where the waveform is narrow.');
  });
  it('見どころを読むために送った欄は、実験を替えると、初めに戻る', () => {
    show();
    const pane = region('解説').querySelector('p')!.parentElement!.parentElement!;
    const title = within(region('解説')).getByRole('heading').textContent;
    pane.scrollTop = 40;
    choose('pluck');
    expect([within(region('解説')).getByRole('heading').textContent, pane.scrollTop]).toEqual([title, 0]); // 題は、同じでも
  });
});
