// 音の出口: 再生の状態、出す順、短い上げ下げ（AUD-04・AUD-08、設計書 5.4）。
import { describe, expect, it } from 'vitest';
import { FADE, READY } from '../../src/audio/queue';
import { BLOCK, createSpeaker, randomFrom } from './helpers';

const level = (k: number): number => Math.fround(k / FADE);

describe('鳴らし始める', () => {
  it('0.1 秒ぶんが届くまで待ち、届いたら、時刻 0 からは上げずに、そのまま出す（AUD-04）', () => {
    const speaker = createSpeaker(1_000);
    speaker.play({ id: 1, end: 48_000 });
    speaker.give(1, 0, READY - 1);
    speaker.run(3);
    expect([speaker.notices, speaker.heard.some((value) => value !== 0)]).toEqual([[], false]);
    speaker.give(1, READY - 1, 100);
    speaker.run(1);
    expect(speaker.notices).toEqual([{ type: 'started', id: 1, frame: 1_000 + 3 * BLOCK }]);
    expect(speaker.heard.slice(3 * BLOCK)).toEqual(Array(BLOCK).fill(1));
  });

  it('途中からは、0/240 から 1 ずつ上げる（1R-08）', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, from: 9_600, end: 48_000 });
    speaker.give(1, 9_600, READY);
    speaker.run(3);
    expect(speaker.heard.slice(0, 260)).toEqual(Array.from({ length: 260 }, (_, k) => level(Math.min(k, FADE))));
  });

  it('倍率を掛ける。弾き直しても、下げている音には、前の倍率を使う（AUD-03）', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 48_000, gain: 0.25 });
    speaker.give(1, 0, 2 * READY);
    speaker.run(1);
    speaker.play({ id: 2, end: 48_000, gain: 0.5 });
    speaker.give(2, 0, READY);
    speaker.run(3);
    expect(speaker.heard[0]).toBe(0.25);
    expect(speaker.heard[BLOCK]).toBe(Math.fround(0.25 * (239 / 240)));
    expect(speaker.heard[BLOCK + FADE]).toBe(0.5);
  });

  it('値が、開始の知らせより先に届いても、初めから鳴る（1R-01）', () => {
    const speaker = createSpeaker();
    speaker.give(1, 0, READY);
    speaker.play({ id: 1, end: 48_000 });
    speaker.give(1, READY, READY);
    speaker.run(10);
    expect(speaker.heard).toEqual(Array(10 * BLOCK).fill(1));
  });

  it('続けて弾き直し、いくつもの再生の値が先に届いても、それぞれが自分の値で鳴る（1R-01）', () => {
    const speaker = createSpeaker();
    for (const id of [1, 2, 3]) speaker.give(id, 0, READY, id);
    speaker.play({ id: 1, end: 9_600 });
    speaker.run(1);
    speaker.play({ id: 2, end: 9_600 });
    speaker.run(3);
    speaker.play({ id: 3, end: READY });
    speaker.run(40);
    expect([1, 2, 3].map((id) => [speaker.started(id).length, speaker.ended(id).length])).toEqual([[1, 1], [1, 1], [1, 1]]);
    expect([1, 2, 3].map((id) => speaker.heard[speaker.started(id)[0]!.frame])).toEqual([1, 2, 3]);
  });

  it('0.1 秒より短い残りは、全部が届いたら鳴らす（1R-01）', () => {
    const speaker = createSpeaker();
    speaker.give(1, 0, 3_000);
    speaker.play({ id: 1, end: 3_000 });
    speaker.run(30);
    expect(speaker.notices).toEqual([{ type: 'started', id: 1, frame: 0 }, { type: 'ended', id: 1, frame: 3_000, played: 3_000, lack: 0 }]);
  });

  it('終わりちょうどと、終わりより後から始めると、始まりを知らせずに終わる（1A-03）', () => {
    for (const from of [5_000, 5_001]) {
      const speaker = createSpeaker();
      speaker.play({ id: 1, from, end: 5_000 });
      speaker.run(2);
      expect(speaker.notices).toEqual([{ type: 'ended', id: 1, frame: 0, played: 0, lack: 0 }]);
    }
  });
});

describe('止める、弾き直す、鳴り終わる', () => {
  it('止めたら、239/240 から 0/240 までの 240 個で下げる（1R-08）', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 48_000 });
    speaker.give(1, 0, 2 * READY);
    speaker.run(2);
    speaker.stop(1);
    speaker.run(3);
    expect(speaker.heard.slice(2 * BLOCK, 2 * BLOCK + 250)).toEqual(Array.from({ length: 250 }, (_, k) => level(Math.max(FADE - 1 - k, 0))));
    expect(speaker.ended(1)).toEqual([{ type: 'ended', id: 1, frame: 2 * BLOCK + FADE, played: 2 * BLOCK + FADE, lack: 0 }]);
  });

  it('鳴り終わりの前の 240 個で下げ、最後の標本を 0 にする（AUD-04）', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 5_000 });
    speaker.give(1, 0, 5_000);
    speaker.run(45);
    expect(speaker.heard.slice(4_750, 5_010)).toEqual(Array.from({ length: 260 }, (_, k) => level(Math.min(Math.max(249 - k, 0), FADE))));
    expect(speaker.ended(1)).toEqual([{ type: 'ended', id: 1, frame: 5_000, played: 5_000, lack: 0 }]);
  });

  it('上げている途中で止めても、急に変わらない', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, from: 100, end: 48_000 });
    speaker.give(1, 100, READY);
    speaker.run(1);
    speaker.stop(1);
    speaker.run(3);
    const steps = speaker.heard.slice(1).map((value, i) => Math.abs(value - speaker.heard[i]!));
    expect(Math.max(...steps)).toBeLessThan(1.01 / FADE);
  });

  it('残りが 240 個より少ない所で止めても、終わりは 1 回だけ（1A-03）', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: READY + 100 });
    speaker.give(1, 0, READY + 100);
    speaker.run(37); // 4,736 個
    speaker.stop(1);
    speaker.run(5);
    expect(speaker.ended(1)).toEqual([{ type: 'ended', id: 1, frame: READY + 100, played: READY + 100, lack: 0 }]);
  });

  it('待っている間に、止めるか次が来たら、鳴らさずに終わる', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 48_000 });
    speaker.stop(1);
    speaker.play({ id: 2, end: 48_000 });
    speaker.play({ id: 3, end: 48_000 });
    for (const id of [1, 2]) speaker.give(id, 0, READY, 9);
    speaker.give(3, 0, READY, 0.5);
    speaker.run(1);
    expect(speaker.notices.map(({ type, id }) => `${type} ${id}`)).toEqual(['ended 1', 'ended 2', 'started 3']);
    expect(Math.max(...speaker.heard)).toBe(0.5);
  });

  it('範囲の端の弦を、1A-01 と同じ所で弾き直しても、1 を超えない（AUD-03）', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 48_000, gain: 0.5 });
    speaker.give(1, 0, 2 * READY, 1);
    speaker.give(2, 0, 2 * READY, 1);
    speaker.run(11); // 1,408 個
    speaker.play({ id: 2, end: 48_000, gain: 0.5 });
    speaker.run(20);
    expect(Math.max(...speaker.heard)).toBe(0.5);
    expect(speaker.started(2)[0]!.frame).toBe(speaker.ended(1)[0]!.frame);
  });
});

describe('値が足りないとき（AUD-08）', () => {
  it('0 を出し、番号を進める。届いたら、過ぎた値を捨てて、0 から上げて戻る。足りない数を、標本 1 つずつ数える', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 48_000 });
    speaker.give(1, 0, READY);
    speaker.run(40); // 5,120 個。320 個足りない
    expect(speaker.heard.slice(READY)).toEqual(Array(320).fill(0));
    // 標本の番号が、そのまま値になるもの。遅れて届く
    speaker.receive({ id: 1, first: READY, values: Float32Array.from({ length: READY }, (_, k) => READY + k) });
    speaker.run(4);
    expect(speaker.heard.slice(5_120, 5_120 + 300)).toEqual(Array.from({ length: 300 }, (_, k) => Math.fround((5_120 + k) * (Math.min(k, FADE) / FADE))));
    speaker.stop(1);
    speaker.run(2);
    expect(speaker.ended(1)[0]).toMatchObject({ lack: 320, played: speaker.ended(1)[0]!.frame });
  });

  it('足りないまま止めたら、すぐに終わる', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, end: 48_000 });
    speaker.give(1, 0, READY);
    speaker.run(40);
    speaker.stop(1);
    speaker.run(1);
    expect(speaker.ended(1)).toEqual([{ type: 'ended', id: 1, frame: 5_121, played: 5_121, lack: 321 }]);
  });

  it('進んだ所を、0.05 秒ごとに知らせる', () => {
    const speaker = createSpeaker();
    speaker.play({ id: 1, from: 1_000, end: 48_000 });
    speaker.give(1, 1_000, 20_000);
    speaker.run(60);
    expect(speaker.asked).toEqual([1, 2, 3].map((k) => ({ id: 1, next: 1_000 + 19 * BLOCK * k }))); // 2,400 個を超えた、初めのまとまりで
  });
});

it('知らせと値の届く順を、でたらめに変えても、重ならず、混ざらず、どの再生も 1 回だけ終わる（1R-01・1R-07）', () => {
  const next = randomFrom(1);
  let lateOrders = 0;
  let sounded = 0;
  for (let round = 0; round < 3_000; round++) {
    const speaker = createSpeaker();
    const plays = Array.from({ length: 1 + next(4) }, (_, i) => {
      const from = next(3) ? 0 : next(3_000);
      return { id: i + 1, from, end: next(8) ? from + 1 + next(12_000) : Math.max(0, from - next(2)) };
    });
    const orders = plays.flatMap((order) => [() => speaker.play(order), ...(next(2) ? [() => speaker.stop(order.id)] : [])]);
    // 値は、再生の番号そのもの。0.1 秒ずつ、作った順に届く
    const parts = plays.flatMap(({ id, from, end }) => Array.from({ length: Math.ceil(Math.max(0, end - from) / READY) }, (_, k) => ({ id, first: from + k * READY, count: Math.min(READY, end - from - k * READY) })));
    const given = new Set<number>();
    let ordered = 0;
    while (orders.length > 0 || parts.length > 0) {
      if (next(2) && orders.length > 0) {
        orders.shift()!();
        const count = plays.length - orders.length;
        if (count > ordered && given.has(count)) lateOrders++;
        ordered = Math.max(ordered, count);
      } else if (parts.length > 0) {
        const { id, first, count } = parts.shift()!;
        given.add(id);
        speaker.give(id, first, count, id);
      }
      if (next(3) === 0) speaker.run(1 + next(12));
    }
    speaker.run(140);

    const spans = plays.flatMap(({ id, from, end }) => {
      const [started, ended] = [speaker.started(id), speaker.ended(id)];
      expect([ended.length, started.length <= 1]).toEqual([1, true]);
      if (started.length === 0) {
        expect(ended[0]!.played).toBe(0);
        return [];
      }
      sounded++;
      expect(end).toBeGreaterThan(from);
      expect(ended[0]!.frame - started[0]!.frame).toBe(ended[0]!.played);
      return [{ id, from: started[0]!.frame, to: ended[0]!.frame }];
    });
    spans.forEach((span, i) => expect(span.from).toBeGreaterThanOrEqual(spans[i - 1]?.to ?? 0));
    // 鳴っている間は、その再生の値だけ。外では 0
    const owner = new Uint8Array(speaker.heard.length);
    for (const { id, from, to } of spans) owner.fill(id, from, to);
    expect(speaker.heard.findIndex((value, frame) => value < 0 || value > owner[frame]!)).toBe(-1);
  }
  expect(lateOrders).toBeGreaterThan(500);
  expect(sounded).toBeGreaterThan(2_000);
});
