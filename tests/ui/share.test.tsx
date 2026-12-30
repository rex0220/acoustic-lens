import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type StepUnit, tickAt } from '../../src/engine';
import { type SampleId, SAMPLES } from '../../src/samples';
import { FIRST_LOOK, type Look } from '../../src/share/look';
import type { Settings } from '../../src/share/settings';
import { encodeShare } from '../../src/share/url';
import { TEXTS } from '../../src/text';
import { adjusted, type Side } from '../../src/ui/model/rebuild';
import { type Source, sourceOf } from '../../src/ui/model/source';
import { button, choose, figureName, hear, isPressed, meters, orders, pass, press, region, restart, settle, show, slide, slider, tick, wait } from './page';
import { isBooked, sound } from './setup';

// 共有 URL の画面（SHR-01〜05、AUD-01。設計書 5.12）。クリップボードは、ここで作ったものに替える。本物は Chrome で見る。

const COPY = 'URL をコピー';
const { share: T } = TEXTS.ja;
const START = 'v=1&e=string-1';

/** コピーしたもの。`answer` で、コピーのでき方を替える */
const copied: string[] = [];
let answer: () => Promise<void>;
const setClipboard = (value: unknown): void => void Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
beforeEach(() => {
  copied.length = 0;
  answer = () => Promise.resolve();
  setClipboard({
    writeText: (text: string): Promise<void> => {
      copied.push(text);
      return answer();
    },
  });
});

const made = (id: SampleId, changes: Settings = {}): Source => adjusted(sourceOf(SAMPLES[id], id), changes);
interface Seen {
  readonly before?: Source;
  readonly side?: Side;
  readonly tick?: number;
  readonly look?: Partial<Look>;
  readonly unit?: StepUnit;
}
/** 画面を通さずに作った、`#` の後ろの文字 */
function textFor(after: Source, { before, side = 'after', tick: at = 0, look, unit = 'eighth' }: Seen = {}): string {
  const { run } = side === 'before' ? before! : after;
  return encodeShare({ after, before: before ?? null, side, seconds: at * run.tickSeconds, look: { ...FIRST_LOOK, ...look }, unit });
}
/** `#` の後ろに書いて、ページを開く */
function showAt(text: string): void {
  history.replaceState(null, '', `/#${text}`);
  show();
}
/** 開いた後に、`#` の後ろを替える */
function goTo(text: string): void {
  history.replaceState(null, '', text === '' ? '/' : `/#${text}`);
  fireEvent(window, new Event('hashchange'));
}
const copy = async (): Promise<void> => {
  press(COPY);
  await wait();
};
/** 音の出口に届いた、鳴らす・止めるの注文 */
const sounds = (): string[] => orders().filter((order) => order !== 'connect');
const last = (): string => copied.at(-1)!.split('#')[1]!;
/** 知らせ。無ければ `null` */
const alert = (): string | null => screen.queryByRole('alert')?.textContent ?? null;
const status = (): string => within(screen.getByRole('banner')).getByRole('status').textContent;
const field = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name });
/** 手でコピーする欄。無ければ `null` */
const address = (): HTMLInputElement | null => screen.queryByRole<HTMLInputElement>('textbox', { name: T.address });
const experiment = (): string => screen.getByRole<HTMLSelectElement>('combobox').value;
const chosen = (group: string): string => within(screen.getByRole('group', { name: group })).getByRole('button', { pressed: true }).textContent;
const heard = (name: '前の音' | '後の音'): boolean => screen.getAllByRole('button', { name: new RegExp(name) })[0]!.getAttribute('aria-pressed') === 'true';
const changes = (): string => region('標準と違う値').textContent;
/** 画面に出ている、URL に入るもの */
const seen = () => ({ experiment: experiment(), tick: tick(), unit: chosen('1 区間'), figure: figureName(), tab: chosen('詳しい値'), changes: changes(), meters: meters() });

describe('共有 URL を開く（SHR-01〜04、AUD-01）', () => {
  it('2 つの定義・見ている側・時刻・見え方・1 区間の長さで、止まって開く。音の出口は作らない', async () => {
    const [after, before] = [made('closed-pipe-1', { length: 0.5 }), made('open-pipe-1', { length: 0.6, correction: true })];
    showAt(textFor(after, { before, side: 'before', tick: 1234, look: { figure: 'wave', overtone: 3, span: 'long', tab: 'compare' }, unit: 'round-trip' }));
    await wait();
    settle(); // 1 秒の図は、描けるまで描き足す
    expect([experiment(), tick(), isBooked(), sound.contexts, sound.makers, alert(), address()]).toEqual(['open-closed', 1234, false, [], [], null, null]);
    expect([chosen('1 区間'), figureName(), chosen('詳しい値')]).toEqual(['1 往復', '波形', '前と後']);
    expect(slider('時刻').max).toBe(String(before.run.end));
    expect(slider('長さ').value).toBe('0.6');
    expect([heard('前の音'), heard('後の音')]).toEqual([true, false]);
    expect(changes()).toContain('0.6 m');
    press('Reset');
    expect([tick(), slider('長さ').value]).toEqual([0, '0.6']); // 開いた定義の、鳴り始めに戻る
    press('▶ たたく');
    await hear();
    expect(sounds()).toEqual(['play 1 0']);
  });
  it('短い URL は、その実験の鳴り始めを、初めの見え方で開く。何も書かれていなければ、標準の弦', () => {
    showAt('v=1&e=beats-1&len=tenth');
    expect([experiment(), tick(), chosen('1 区間'), figureName()]).toEqual(['beats', 0, '0.1 秒', '弦と管']);
    press('倍音');
    goTo('');
    expect([experiment(), tick(), chosen('1 区間'), figureName(), alert()]).toEqual(['string', 0, '1/8', '弦と管', null]);
  });
  it('鳴っている間に開くと、音を止めて、URL の時刻で止まる。速さと言語は変えず、書きかけは捨てる', async () => {
    show();
    press('組み替え');
    fireEvent.change(field('長さ'), { target: { value: '0.77' } });
    press('▶ 弾く');
    await hear();
    pass(30);
    goTo(textFor(made('string-1', { at: 40 }), { tick: 500, look: { tab: 'rebuild' } }));
    expect(sounds()).toEqual(['play 1 0', 'stop 1']);
    expect([tick(), slider('弾く位置').value, field('長さ').value, isPressed('1x')]).toEqual([500, '40', '0.65', true]);
    pass(100);
    await wait();
    expect([tick(), sounds().length, isBooked()]).toEqual([500, 2, false]);
    press('1/200x');
    press('English');
    goTo('v=1&e=open-pipe-1');
    expect(button('1/200x').getAttribute('aria-pressed')).toBe('true');
    expect(button('▶ Tap')).toBeTruthy();
  });
  it('スライダーを押さえている間に開いても、捨てて開く。後から離しても、何も起きない', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(30);
    fireEvent.pointerDown(slider('長さ'));
    slide('長さ', 0.5);
    const text = textFor(made('string-1', { at: 40 }), { tick: 500 });
    goTo(text);
    fireEvent.pointerUp(slider('長さ'));
    pass(100);
    await wait();
    expect([tick(), slider('長さ').value, slider('弾く位置').value, location.hash, sounds()]).toEqual([500, '0.65', '40', `#${text}`, ['play 1 0', 'stop 1']]);
  });
  it('初めから読めなければ、標準の弦を出して知らせる。後から読めなければ、画面も音もそのまま（SHR-02）', async () => {
    showAt('v=1&e=string-9');
    expect([experiment(), tick(), alert()]).toEqual(['string', 0, `${T.problems['unknown-sample']}${T.instead.start}`]);
    choose('open-closed');
    expect([alert(), location.hash]).toEqual([null, '']);
    press('波形');
    press('▶ たたく');
    await hear();
    pass(15);
    /** 鳴っている間は、数字が進む */
    const steady = (): unknown => ({ ...seen(), tick: 0, meters: '' });
    const [before, at] = [steady(), tick()];
    for (const [text, problem] of [['v=2', 'newer'], ['v=1&e=string-1&set=length:9', 'out-of-range'], ['v=1&e=string-1&t=NaN', 'unreadable'], ['v=1&e=x', 'unknown-sample']] as const) {
      goTo(text);
      expect([steady(), alert(), location.hash]).toEqual([before, `${T.problems[problem]}${T.instead.same}`, `#${text}`]);
    }
    expect(sounds()).toEqual(['play 1 0']);
    pass(15);
    expect(tick()).toBeGreaterThan(at);
    expect(button('⏸ Pause')).toBeTruthy();
    press('English');
    expect(alert()).toBe(`${TEXTS.en.share.problems['unknown-sample']} ${TEXTS.en.share.instead.same}`);
    press('Close');
    expect([alert(), document.activeElement]).toEqual([null, button('Copy URL')]);
  });
  it('知らせは、組み替え・実験・読める URL で消える。見え方・時刻・聴き比べでは消えない', async () => {
    showAt('v=9');
    for (const name of ['波形', '前と後', 'Step ▶', '▶ 弾く', '⏸ Pause', 'Reset']) press(name);
    slide('時刻', 100);
    await wait();
    expect(alert()).not.toBeNull();
    const moves = { 組み替え: () => press('開管'), 実験: () => choose('beats'), '同じ実験を選び直す': () => choose('beats'), '実験を初めから': () => restart(), '読める URL': () => goTo(START), '`#` の後ろが無くなる': () => goTo(''), スライダー: () => slide('長さ', 0.5) };
    for (const [name, move] of Object.entries(moves)) {
      goTo('v=9');
      expect([name, alert()]).toEqual([name, `${T.problems.newer}${T.instead.same}`]);
      if (name === '組み替え') press('組み替え');
      expect(alert()).not.toBeNull();
      move();
      expect([name, alert()]).toEqual([name, null]);
    }
  });
});

describe('アドレスの `#` の後ろ（5.12）', () => {
  const text = textFor(made('string-1', { length: 0.6 }), { before: made('string-1'), tick: 100, look: { figure: 'bars', overtone: 2, tab: 'compare' }, unit: 'round-trip' });
  it('時刻・聴き比べ・見え方・言語では消さない', async () => {
    showAt(text);
    for (const name of ['Step ▶', '◀ Step Back', '1 往復めへ移る', 'Reset', '波形', '値', '0.1 秒', '1/200x', '▶ 弾く', '⏸ Pause', 'English', '日本語']) press(name);
    fireEvent.click(screen.getAllByRole('button', { name: /前の音/ })[0]!);
    slide('時刻', 200);
    await wait();
    expect(location.hash).toBe(`#${text}`);
  });
  it.each<[string, () => void, readonly string[]]>([
    ['実験を選ぶ', () => choose('pluck'), ['倍音', '1/8', '前と後']],
    ['同じ実験を選び直す', () => choose('string'), ['弦と管', '1/8', '値']],
    ['「実験を初めから」を押す', () => restart(), ['弦と管', '1/8', '値']],
    ['組み替える', () => void (press('組み替え'), press('開管')), ['倍音', '1 往復', '組み替え']],
    ['スライダーを動かし始める', () => void (fireEvent.pointerDown(slider('長さ')), slide('長さ', 0.5)), ['倍音', '1 往復', '前と後']],
  ])('%sと消す。`?` の後ろと、履歴の数は変えない。見え方と 1 区間の長さは、実験を選んだときだけ、その実験のものになる（UI-17）', (_, move, seen) => {
    history.replaceState(null, '', `/acoustic-lens/?from=note#${text}`);
    show();
    const { length } = history;
    move();
    expect([location.href, history.length]).toEqual([`${location.origin}/acoustic-lens/?from=note`, length]);
    expect([figureName(), chosen('1 区間'), chosen('詳しい値')]).toEqual(seen);
  });
  it('いまと同じ値なら、消さない', () => {
    showAt(text);
    press('組み替え');
    press('弦');
    fireEvent.submit(field('長さ'));
    expect(location.hash).toBe(`#${text}`);
  });
  it('画面を消したら、見張るのをやめる', () => {
    const [added, removed] = [vi.spyOn(window, 'addEventListener'), vi.spyOn(window, 'removeEventListener')];
    show();
    cleanup();
    const listeners = (spy: typeof added | typeof removed): unknown[] => spy.mock.calls.filter(([type]) => type === 'hashchange').map(([, listener]) => listener);
    expect(listeners(added).length).toBeGreaterThan(0);
    expect(listeners(removed)).toEqual(listeners(added));
  });
});

describe('「URL をコピー」（SHR-01・03・05）', () => {
  it('いま見ているものの URL をコピーする。同じページで開くと、同じになる。アドレスは変えない', async () => {
    showAt('v=1&e=closed-pipe-1&from=open-pipe-1');
    slide('長さ', 0.5);
    settle();
    slide('時刻', 1234);
    for (const name of ['波形', '前と後', '1 往復']) press(name);
    const before = seen();
    await copy();
    expect(copied).toEqual([`${location.origin}/#${textFor(made('closed-pipe-1', { length: 0.5 }), { before: made('closed-pipe-1'), tick: 1234, look: { figure: 'wave', tab: 'compare' }, unit: 'round-trip' })}`]);
    expect([status(), alert(), address(), location.hash]).toEqual([T.copied, null, null, '']);
    goTo('');
    expect(seen()).not.toEqual(before);
    goTo(last());
    expect(seen()).toEqual(before);
  });
  it('開いたページの `?` の後ろは付けない（5.12）', async () => {
    history.replaceState(null, '', '/acoustic-lens/?from=note#v=1&e=beats-1');
    show();
    await copy();
    expect(copied).toEqual([`${location.origin}/acoustic-lens/#v=1&e=beats-1`]);
    expect([location.search, location.hash]).toEqual(['?from=note', '#v=1&e=beats-1']);
  });
  it('鳴っている間は、止めずに、押したときの時刻を書く', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(30);
    sound.contexts[0]!.currentTime += 0.1; // 前の描き替えから 0.1 秒たって押す
    const { run } = made('string-1');
    const [shown, start] = [tick(), 30 * 0.016];
    await copy();
    const at = tickAt(run, Number(new URLSearchParams(last()).get('t')));
    expect(at).toBeGreaterThan(shown);
    expect(Math.abs(at * run.tickSeconds - (start + 0.1))).toBeLessThan(0.02);
    expect([sounds(), tick()]).toEqual([['play 1 0'], at]);
    pass(30);
    expect(tick()).toBeGreaterThan(at);
  });
  it('`Step` の途中なら、続けたまま、着く先の時刻を書く', async () => {
    show();
    press('Step ▶');
    pass(3);
    await copy();
    expect([isBooked(), last()]).toEqual([true, textFor(made('string-1'), { tick: tick() })]);
    settle();
    expect([copied.length, last()]).toEqual([1, textFor(made('string-1'), { tick: tick() })]);
  });
  it('決まっていない組み替えは、先に決めて、その時刻 0 を書く。動いていたなら動く', async () => {
    show();
    press('▶ 弾く');
    await hear();
    pass(30);
    slide('弾く位置', 40); // 0.5 秒たつ前に押す
    await copy();
    expect(last()).toBe(textFor(made('string-1', { at: 40 }), { before: made('string-1') }));
    await hear();
    pass(30);
    expect([sounds(), tick() > 0]).toEqual([['play 1 0', 'stop 1', 'play 2 0'], true]);
  });
  it('「コピーしました」は 3 秒で消える。もう一度押すと、そこから 3 秒。ボタンの名前は、いつも同じ（5.6）', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const later = (milliseconds: number): void => act(() => void vi.advanceTimersByTime(milliseconds));
    try {
      show();
      expect(status()).toBe('');
      await copy();
      later(2900);
      expect([status(), button(COPY).textContent]).toEqual([T.copied, `${COPY}${T.copied}`]);
      await copy();
      later(2900);
      expect(status()).toBe(T.copied);
      later(200);
      expect(status()).toBe('');
      expect(button(COPY)).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
  it('自動でコピーできなければ、URL の欄を出し、フォーカスを移して、選んでおく。次にコピーできたら消える', async () => {
    show();
    press('1 往復めへ移る');
    answer = () => Promise.reject(new Error('許されていない'));
    await copy();
    const its = address()!;
    expect([its.value, its.readOnly, status(), alert()]).toEqual([copied[0], true, '', null]);
    expect(document.getElementById(its.getAttribute('aria-describedby')!)!.textContent).toBe(T.manual);
    expect([document.activeElement, its.selectionStart, its.selectionEnd]).toEqual([its, 0, its.value.length]);
    // 欄に戻ったときも、全部を選ぶ
    button(COPY).focus();
    its.setSelectionRange(3, 3);
    act(() => its.focus());
    expect([its.selectionStart, its.selectionEnd]).toEqual([0, its.value.length]);
    button(COPY).focus();
    await copy();
    expect(document.activeElement).toBe(its); // 同じ URL でも、もう一度選ぶ
    its.setSelectionRange(3, 3);
    await copy(); // フォーカスが、欄に残ったまま
    expect([its.selectionStart, its.selectionEnd]).toEqual([0, its.value.length]);
    press('English');
    expect(field(TEXTS.en.share.address).value).toBe(copied[0]);
    press('日本語');
    answer = () => Promise.resolve();
    await copy();
    expect([address(), status()]).toEqual([null, T.copied]);
    // https でないページには、クリップボードが無い
    setClipboard(undefined);
    await copy();
    expect([address() === null, status()]).toEqual([false, '']);
    press('閉じる');
    expect([address(), document.activeElement]).toEqual([null, button(COPY)]);
  });
  it('続けて押したときは、最後に押したものの結果だけを出す', async () => {
    show();
    const waiting: { readonly done: () => void; readonly fail: () => void }[] = [];
    answer = () => new Promise((done, fail) => waiting.push({ done, fail: () => fail(new Error()) }));
    press(COPY);
    press(COPY);
    await act(async () => waiting[0]!.fail());
    expect([status(), address()]).toEqual(['', null]);
    await act(async () => waiting[1]!.done());
    expect([status(), address()]).toEqual([T.copied, null]);
  });

  describe('コピーの許しを待つ間に', () => {
    let waiting: { readonly done: () => void; readonly fail: () => void };
    beforeEach(() => {
      answer = () => new Promise((done, fail) => (waiting = { done, fail: () => fail(new Error()) }));
    });
    const shown = (): readonly unknown[] => [alert(), status(), address()];
    const moves: Readonly<Record<string, () => void>> = {
      実験を選ぶ: () => choose('beats'),
      同じ実験を選び直す: () => choose('open-closed'),
      実験を初めから: () => restart(),
      組み替える: () => void fireEvent.click(within(screen.getByRole('group', { name: '左の端' })).getByRole('button', { name: '開' })),
      スライダーを動かす: () => slide('長さ', 0.5),
      'URL を開く': () => goTo(START),
      '開けない URL にする': () => goTo('v=9'),
      '`#` の後ろを消す': () => goTo(''),
    };
    const cases = Object.keys(moves).flatMap((name) => (['done', 'fail'] as const).map((end) => [name, end] as const));

    it.each(cases)('%sと、前のコピーの結果（%s）は、どこにも出ない', async (name, end) => {
      showAt('v=1&e=closed-pipe-1&from=open-pipe-1');
      press(COPY);
      moves[name]!();
      const before = shown();
      expect(before).toEqual([name === '開けない URL にする' ? `${T.problems.newer}${T.instead.same}` : null, '', null]);
      await act(async () => waiting[end]());
      expect(shown()).toEqual(before);
      // 次のコピーは、ふつうに働く
      press(COPY);
      await act(async () => waiting.done());
      expect(shown()).toEqual([null, T.copied, null]);
    });
    it('時刻や見え方を替えただけなら、押したときの URL の結果を出す', async () => {
      show();
      press(COPY);
      press('波形');
      press('Step ▶');
      settle();
      await act(async () => waiting.fail());
      expect([address()!.value, last()]).toEqual([copied[0], START]);
    });
  });
});
