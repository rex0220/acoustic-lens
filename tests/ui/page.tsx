import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import type { SpeakerOrder } from '../../src/audio/speaker';
import type { Experiment } from '../../src/samples';
import { App } from '../../src/ui/App';
import { frame, isBooked, sound } from './setup';

// 画面全体を描いて、利用者と同じように動かす。名前は、読み上げの名前で探す。

export function show(): void {
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
export const button = (name: string): HTMLButtonElement => screen.getByRole('button', { name });
export const isOff = (name: string): boolean => button(name).getAttribute('aria-disabled') === 'true';
/** 押す。押せないボタンなら、間違いとして止める */
export function press(name: string): void {
  if (isOff(name)) throw new Error(`ボタン「${name}」を押せません`);
  fireEvent.click(button(name));
}
export const isPressed = (name: string): boolean => button(name).getAttribute('aria-pressed') === 'true';
export const slider = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>('slider', { name });
export const slide = (name: string, value: number): void => void fireEvent.change(slider(name), { target: { value: String(value) } });
export const choose = (experiment: Experiment['id']): void => void fireEvent.change(screen.getByRole('combobox'), { target: { value: experiment } });
/** 「実験を初めから」。題名の行と「ほかの操作」の 2 か所にあり、窓の幅で、どちらか 1 つだけが見える（P33）。ここでは、幅を見ないので、2 つとも見つかる */
export const restarts = (name = '実験を初めから'): HTMLButtonElement[] => screen.getAllByRole<HTMLButtonElement>('button', { name });
export const restart = (place: 0 | 1 = 0): void => void fireEvent.click(restarts()[place]!);
/** 動きが終わるまで、描画を進める */
export function settle(): void {
  for (let count = 0; isBooked(); count += 1) {
    if (count > 5000) throw new Error('動きが終わりません');
    frame();
  }
}
export const pass = (frames: number, milliseconds = 16): void => {
  for (let count = 0; count < frames; count += 1) frame(milliseconds);
};
/** 待っている用意（Promise）を進める */
export const wait = (): Promise<void> => act(async () => {});

/** 欄 */
export const region = (name: string): HTMLElement => screen.getByRole('region', { name });
/** 計測の値を、名前から引く */
export const meter = (name: string): string => within(region('計測')).getByText(name, { selector: 'dt' }).nextElementSibling!.textContent;
export const meters = (): string => region('計測').textContent;
/** 時刻。大きい図の上に書いたもの */
export const time = (): string => slider('時刻').getAttribute('aria-valuetext')!;
/** 見ている刻み */
export const tick = (): number => Number(slider('時刻').value);
/** 音を出せないわけ */
export const trouble = (): string => within(region('操作')).getByRole('status').textContent;
/** 大きく見ている図の名前 */
export const figureName = (): string => within(screen.getByRole('group', { name: '大きく見る図' })).getByRole('button', { pressed: true }).textContent;
/** 大きい図の欄と、その図 */
export const large = (name = figureName()): HTMLElement => region(name);
export const figure = (name: string): SVGSVGElement => screen.getAllByRole('img', { name })[0] as unknown as SVGSVGElement;
export const parts = (name: string, kind = 'part'): Element[] => [...large().querySelectorAll(`svg[role=img] [data-${kind}="${name}"]`)];
export const lines = (): string[] => [...large().querySelectorAll('svg[role=img] [data-line]')].map((line) => `${line.getAttribute('data-line')} ${line.getAttribute('d')}`);
/** 図の下の説明。いま見せているほう */
export const note = (): string => [...large(figureName()).querySelectorAll('.figure-note p')].filter((each) => each.getAttribute('aria-hidden') !== 'true').map(({ textContent }) => textContent).join(' ');

/** 出口に届いた注文 */
export const orders = (): string[] => sound.contexts.flatMap(({ orders: sent }) => sent.map((order: SpeakerOrder) => (order.type === 'play' ? `play ${order.order.id} ${order.order.from}` : order.type === 'stop' ? `stop ${order.id}` : order.type)));
/** 用意が済み、最後に頼んだ音が、いま鳴り始めたことにする */
export async function hear(): Promise<void> {
  await wait();
  const context = sound.contexts.at(-1)!;
  const last = context.orders.filter((order) => order.type === 'play').at(-1);
  if (last?.type !== 'play') throw new Error('音を頼んでいません');
  act(() => context.tell({ type: 'started', id: last.order.id, frame: Math.round(context.currentTime * 48_000) }));
}

/** 使い方の案内。開いていなければ null */
export const dialogOrNull = (): HTMLDialogElement | null => document.querySelector('dialog');
export function dialog(): HTMLDialogElement {
  const found = dialogOrNull();
  if (found === null) throw new Error('案内が開いていません');
  return found;
}
/** `?` を押す。クリックではボタンにフォーカスが移らないブラウザーと同じに、フォーカスは動かさない */
export function openHelp(name = '使い方'): HTMLDialogElement {
  press(name);
  return dialog();
}
/** Esc。ブラウザーは cancel を出し、止められなければ閉じる */
export function pressEscape(): void {
  const element = dialog();
  act(() => {
    if (element.dispatchEvent(new Event('cancel', { cancelable: true }))) element.close();
  });
}
/** 案内のほかの画面。自動で付く ID は、案内を開くと番号がずれるので、除く */
export function background(): string {
  const page = document.body.cloneNode(true) as HTMLElement;
  page.querySelector('dialog')?.remove();
  return page.innerHTML.replace(/_r_[0-9a-z]+_/g, 'id');
}
