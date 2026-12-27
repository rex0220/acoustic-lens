// 音の側を通した値と、画面の側の値が同じこと（TST-05、ENG-03、設計書 5.14）。ブラウザーでの確かめは、付録 C.7。
import { describe, expect, it } from 'vitest';
import { endSampleOf } from '../../src/audio/clock';
import { FADE } from '../../src/audio/queue';
import { createSupply } from '../../src/audio/supply';
import { renderSound } from '../../src/engine';
import { SAMPLES } from '../../src/samples';
import { type Json, runOf, string } from '../helpers';
import { createSpeaker, randomFrom } from './helpers';

const heavy = [1, 10].map((decay) => string({ length: 1.5, tension: 80, decay }));
const cases: [string, Json[], number][] = [
  ...Object.entries(SAMPLES).map(([name, { bodies }]): [string, Json[], number] => [name, bodies as unknown as Json[], 0]),
  ['いちばん重い弦 2 本', heavy, 0],
  ['標準の弦の途中から', SAMPLES['string-1'].bodies as unknown as Json[], 100_001],
  ['鳴り終わりの近くから', SAMPLES['closed-pipe-1'].bodies as unknown as Json[], 23_000],
];
/** Float32 でふつうに表せないほど小さい値と −0 を、0 にそろえる（P11） */
const settle = (value: number): number => (Math.abs(value) < 2 ** -126 ? 0 : value) + 0;

describe('見えるものと聴こえるものは、同じ計算の結果（TST-05）', () => {
  it.each(cases)('%s', (_, bodies, from) => {
    const gain = 0.37;
    // 画面の側と、音の側は、別々に計算を作る。長いものは、初めの 1 秒ぶんまで
    const end = endSampleOf(runOf(...bodies));
    const last = Math.min(end, from + 48_000);
    const want = Float32Array.from(renderSound(runOf(...bodies), from, last - from));

    const maker = runOf(...bodies);
    const supply = createSupply();
    const speaker = createSpeaker(777);
    supply.start({ id: 1, from, end, ahead: 24_000 });
    speaker.play({ id: 1, from, end, gain });
    const next = randomFrom(5);
    const sent: number[] = [];
    while (speaker.heard.length < last - from + 1_000) {
      for (const { next: place } of speaker.asked.splice(0)) supply.advance(1, place);
      const chunk = supply.take();
      if (chunk) {
        const values = Float32Array.from(renderSound(maker, chunk.first, chunk.count));
        expect(chunk.first).toBe(from + sent.length); // 続いている
        for (const value of values) sent.push(value);
        speaker.receive({ id: 1, first: chunk.first, values });
      }
      speaker.run(1 + next(6));
    }
    if (last === end) {
      expect(sent).toHaveLength(end - from);
      expect(speaker.ended(1)[0]).toMatchObject({ played: end - from, lack: 0 });
    }

    // 1. 掛ける前の値
    const differs = (a: number, b: number): boolean => !Number.isFinite(a) || !Object.is(settle(a), settle(b));
    expect(want.findIndex((value, k) => differs(value, sent[k]!))).toBe(-1);
    // 2. 出口の値。倍率と上げ下げを掛けたもの。外は 0
    const begin = speaker.started(1)[0]!.frame - 777;
    expect(speaker.heard.slice(0, begin).every((value) => value === 0)).toBe(true);
    const level = (k: number): number => Math.min(from === 0 ? FADE : k, FADE, end - from - 1 - k) / FADE;
    expect(want.findIndex((value, k) => differs(speaker.heard[begin + k]!, Math.fround(value * gain * level(k))))).toBe(-1);
    if (last === end) expect(speaker.heard.slice(begin + end - from).every((value) => value === 0)).toBe(true);
    expect(want.some((value) => value !== 0)).toBe(true);
  });
});
