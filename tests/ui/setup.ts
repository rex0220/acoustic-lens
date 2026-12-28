import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { createBrowser, stubGains } from '../audio/browser';

// 画面を動かすテストの準備（docs/architecture.md 5.14）。時刻と音の出口は、テストが進める。
// 並び・見た目・フォーカスの動き・本当の音は、ここでは分からないので、本物のブラウザーで確かめる。

/** 時刻（ミリ秒）。音の出口の時計も、これに合わせて進む */
const clock = { now: 0 };
/** 予約された描画。取り消しても残し、前の描画が何もしないことも確かめる */
let frames: FrameRequestCallback[] = [];
/** ブラウザーと OS の設定 */
const settings = { isCalm: false, isCoarse: false };
const calmWatchers = new Set<() => void>();
let audio = createBrowser();
let gains: ReturnType<typeof stubGains> = [];

/** 音の出口。作られたものと、断り方（`plan`） */
export const sound = {
  get plan() { return audio.plan; },
  get contexts() { return audio.contexts; },
  get makers() { return audio.makers; },
  get gains() { return gains; },
};
export const setCoarse = (isCoarse: boolean): void => void (settings.isCoarse = isCoarse);
/** OS の「視差効果を減らす」を切り替える */
export function setCalm(isCalm: boolean): void {
  settings.isCalm = isCalm;
  act(() => {
    for (const tell of calmWatchers) tell();
  });
}

/** 描画を 1 回進める */
export function frame(milliseconds = 16): void {
  clock.now += milliseconds;
  for (const context of audio.contexts) if (context.state === 'running') context.currentTime = clock.now / 1000;
  const due = frames;
  frames = [];
  act(() => {
    for (const draw of due) draw(clock.now);
  });
}
export const isBooked = (): boolean => frames.length > 0;
/** 時刻を 0 に戻す。1 つのテストの中で、同じ操作を 2 回行って比べるときに使う */
export function rewind(): void {
  clock.now = 0;
  frames = [];
}
/** 本物のブラウザーは、`<dialog>` の close の出来事を、閉じた後の別の仕事として届ける。ためておき、`deliverClose` で届ける */
const closing: HTMLDialogElement[] = [];
export function deliverClose(): void {
  act(() => {
    for (const element of closing.splice(0)) element.dispatchEvent(new Event('close'));
  });
}

// happy-dom は、`history.replaceState()` の後にも、遅れて `hashchange` を出す。本物のブラウザーは出さないので、止める。
// テストが出すのは、ふつうの `Event`
addEventListener('hashchange', (event) => {
  if (event instanceof HashChangeEvent) event.stopImmediatePropagation();
});

beforeEach(() => {
  rewind();
  Object.assign(settings, { isCalm: false, isCoarse: false });
  localStorage.clear();
  history.replaceState(null, '', '/');
  audio = createBrowser();
  gains = stubGains();
  vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja-JP');
  vi.spyOn(performance, 'now').mockImplementation(() => clock.now);
  vi.stubGlobal('requestAnimationFrame', (draw: FrameRequestCallback): number => frames.push(draw));
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return (query === '(prefers-reduced-motion: reduce)' && settings.isCalm) || (query === '(pointer: coarse)' && settings.isCoarse);
    },
    addEventListener: (_: string, tell: () => void) => void calmWatchers.add(tell),
    removeEventListener: (_: string, tell: () => void) => void calmWatchers.delete(tell),
  }));
  // `new` で作っても、まねた部品が返る。遅れは 0 にして、出口の時計と聴こえる時刻をそろえる
  vi.stubGlobal('AudioContext', class {
    constructor({ sampleRate }: AudioContextOptions) {
      expect(sampleRate).toBe(48_000);
      return Object.assign(audio.devices.context(), { baseLatency: 0, outputLatency: 0 });
    }
  });
  vi.stubGlobal('AudioWorkletNode', class {
    constructor(context: AudioContext) {
      return audio.devices.speaker(context);
    }
  });
  vi.stubGlobal('Worker', class {
    constructor() {
      return audio.devices.maker();
    }
  });
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute('open');
    closing.push(this);
  });
  vi.spyOn(console, 'error');
});

afterEach(() => {
  // 遅れて届いても、案内が開いているかも、フォーカスも変わらない
  const now = (): readonly unknown[] => [document.querySelector('dialog'), document.activeElement];
  const before = now();
  deliverClose();
  expect(now()).toEqual(before);
  cleanup();
  expect(calmWatchers.size).toBe(0);
  // React の知らせ（鍵の重なりや、誤った入れ子など）が、1 つも無い
  expect(vi.mocked(console.error).mock.calls).toEqual([]);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
