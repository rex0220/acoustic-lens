import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Experiment } from '../../src/samples';
import { choose, hear, isPressed, orders, pass, press, region, restart, settle, show, slide, slider, tick, wait } from './page';
import { isBooked, rewind } from './setup';

// 「実験を初めから」（UI-18、設計書 6.4）の確かめと、実験の画面を比べる道具。

/**
 * 画面の全部。自動で付く ID は、描くたびに番号がずれるので除く。入力欄の値は、HTML に出ないので足す。
 * 属性は、名前の順に並べる。付け外しのたびに、書かれる順だけが替わるため
 */
export function whole(): string {
  const written = (node: Node): string => {
    if (!(node instanceof Element)) return node.textContent ?? '';
    const attributes = [...node.attributes].map(({ name, value }) => `${name}="${value}"`).sort();
    const value = node instanceof HTMLInputElement || node instanceof HTMLSelectElement ? `=${node.value}` : '';
    return `\n<${node.localName} ${attributes.join(' ')}>${value}${[...node.childNodes].map(written).join('')}`;
  };
  return written(document.body).replace(/_r_[0-9a-z]+_/g, 'id');
}
/** 音の出口に届いた、鳴らす・止めるの注文 */
export const sounds = (): string[] => orders().filter((order) => order !== 'connect');
export const group = (name: string) => within(screen.getByRole('group', { name }));
/** いま出ている、鳴らすボタンの名前 */
export const begin = (): string => ['▶ 弾く', '▶ たたく', '▶ 吹く'].find((name) => screen.queryByRole('button', { name }) !== null)!;
/** ページを開き直す */
export function reopen(address = '/'): void {
  cleanup();
  rewind();
  history.replaceState(null, '', address);
  show();
}
/** 解説の段落。見どころが出ていれば、その全文。無ければ `null` */
export const guide = (name = '解説', head = '見どころ: '): string | null => {
  const first = region(name).querySelector('p')!.textContent.replaceAll('\u00a0', ' ');
  return first.startsWith(head) ? first : null;
};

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

/** どの場面で、どう組み替えていても、実験を選び直した画面と同じになる。実験ごとに 36 とおりを描くので、テストのファイルを分けて同時に動かす */
export function checkRestarts(ids: readonly Experiment['id'][]): void {
  for (const [scene, enter] of Object.entries(SCENES)) for (const [name, change] of Object.entries(CHANGES)) {
    it(`${scene}・${name}: 実験を選び直した画面と、すべて同じ。音は、鳴っていれば 1 回だけ止め、始めない`, async () => {
      for (const [index, id] of ids.entries()) {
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
}
