// 音の出口（queue.ts）を、AudioWorklet と同じ 128 個ずつで動かす。
import { createQueue, type Notice, type PlayOrder } from '../../src/audio/queue';

export const BLOCK = 128;
export type Started = Extract<Notice, { type: 'started' }>;
export type Ended = Extract<Notice, { type: 'ended' }>;

export function createSpeaker(startFrame = 0) {
  const notices: Notice[] = [];
  const asked: { id: number; next: number }[] = [];
  const queue = createQueue((notice) => notices.push(notice), (id, next) => asked.push({ id, next }));
  const heard: number[] = [];
  return {
    notices, asked, heard,
    started: (id: number) => notices.filter((notice): notice is Started => notice.type === 'started' && notice.id === id),
    ended: (id: number) => notices.filter((notice): notice is Ended => notice.type === 'ended' && notice.id === id),
    play: (order: Partial<PlayOrder> & { id: number; end: number }): void => queue.play({ from: 0, gain: 1, ...order }),
    stop: queue.stop,
    /** 標本 first から count 個。値は、どれも value */
    give: (id: number, first: number, count: number, value = 1): void => queue.receive({ id, first, values: new Float32Array(count).fill(value) }),
    receive: queue.receive,
    /** blocks 回ぶん出す */
    run(blocks: number): void {
      for (let i = 0; i < blocks; i++) {
        const out = new Float32Array(BLOCK);
        queue.fill(out, startFrame + heard.length);
        heard.push(...out);
      }
    },
  };
}
/** 同じ種からは、いつも同じ列になる、でたらめな整数（0〜n−1） */
export function randomFrom(seed: number): (n: number) => number {
  let state = seed;
  return (n) => (state = (state * 48271) % 2147483647) % n;
}
