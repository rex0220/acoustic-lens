import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_LOOK } from '../../src/share/look';
import { type Language, TEXTS } from '../../src/text';
import { type PlayerHandle, usePlayer } from '../../src/ui/hooks/use-player';
import { type Source, sourceOf } from '../../src/ui/model/source';
import { StoryPanel } from '../../src/ui/panels/StoryPanel';
import { blown, instrument, type Json, pipe } from '../helpers';

// 吹いても鳴らないときの、何を変えると鳴るか（UI-20、2B-08、設計書 7.9）。求め方と文は blown-scenes.test.ts で確かめる。

const make = (pressure: number, changes: Json = {}): Source => sourceOf(instrument([blown(pressure, changes)]));
let handle: PlayerHandle;
function open(source: Source, language: Language = 'ja', tick = 320): void {
  cleanup();
  const Shown = () => {
    handle = usePlayer(() => source, (player) => player.open(source, null, { side: 'after', tick }));
    return <StoryPanel {...handle} look={FIRST_LOOK} text={TEXTS[language]} />;
  };
  render(<Shown />);
}
const story = (name = '解説'): string[] => [...within(screen.getByRole('region', { name })).getByRole('heading').parentElement!.parentElement!.querySelectorAll('p')].map(({ textContent }) => textContent.replaceAll('\u00a0', ' '));
const last = (name?: string): string => story(name).at(-1)!;
const later = (milliseconds: number): void => act(() => void vi.advanceTimersByTime(milliseconds));
const act1 = (run: (player: PlayerHandle['player']) => void): void => act(() => handle.act((player) => run(player)));

beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => void vi.useRealTimers());

describe('何を変えると鳴るか（UI-20）', () => {
  it('描いたときは、行を空けておき、後から出す。両方の言語', () => {
    open(make(40));
    expect(story()).toEqual([expect.stringContaining('小さな揺れが育ちません'), ' ']);
    later(100);
    expect(last()).toBe(' ');
    later(200);
    expect(story()).toHaveLength(2);
    expect(last()).toBe('吹く強さを 100 Pa にすると、1 倍音で鳴ります。');
    open(make(40), 'en');
    later(300);
    expect(last('What is happening')).toBe('With the blow pressure at 100 Pa, it sounds at harmonic 1.');
  });
  it('1 つずつ試す。初めのもので鳴らなければ、次へ進む', () => {
    open(make(100, { length: 1.5, decay: 0.2 }));
    later(151);
    expect(last()).toBe(' ');
    later(300);
    expect(last()).toMatch(/^(吹く強さ|長さ|減り方)を .*倍音で鳴ります。$/);
    expect(last()).not.toContain('300 Pa');
  });
  it('途中で組み替えたら、前の結果を出さず、新しい値で求め直す', () => {
    const [weak, long] = [make(40), make(100, { length: 1.5, decay: 0.2 })];
    open(long);
    later(151);
    act1((player) => player.open(weak, null, { side: 'after', tick: 320 }));
    expect(last()).toBe(' ');
    later(149);
    expect(last()).toBe(' ');
    later(100);
    expect(last()).toBe('吹く強さを 100 Pa にすると、1 倍音で鳴ります。');
    act1((player) => player.open(long, null, { side: 'after', tick: 320 }));
    expect(last()).toBe(' ');
  });
  it('組み替えるか、画面が無くなったら、残りを試すのをやめる', () => {
    const long = make(100, { length: 1.5, decay: 0.2 });
    open(long);
    later(151);
    expect(vi.getTimerCount()).toBe(1); // 次の 1 つを待っている
    act1((player) => player.open(make(100), null, { side: 'after', tick: 320 }));
    expect(vi.getTimerCount()).toBe(0); // 鳴る管では、求めない
    open(long);
    later(151);
    expect(vi.getTimerCount()).toBe(1);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('時刻を進めても、消えずに残る。鳴り始めに戻すと出ない', () => {
    open(make(40));
    later(300);
    act1((player) => player.seek(4000));
    expect(last()).toContain('100 Pa にすると');
    act1((player) => player.jump('end'));
    expect(last()).toContain('100 Pa にすると');
    act1((player) => player.jump('start'));
    expect(story().join()).not.toContain('にすると');
  });
  it('鳴る管と、たたく管では、求めず、行も空けない', () => {
    for (const source of [make(100), make(500, { left: 'closed' }), sourceOf(instrument([pipe()]))]) {
      open(source);
      later(1000);
      expect(story().join()).not.toMatch(/鳴ります|^ $/);
      for (const written of story()) expect(written.trim()).not.toBe('');
    }
  });
});
