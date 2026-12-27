// 音をどこまで先に作るか（AUD-08、設計書 5.4）。maker.ts が Worker の中で使う。ブラウザーの API は使わない。

/** 一度に作る標本の数（0.1 秒）。1 つ作るたびに、次の知らせを見る */
export const CHUNK = 4_800;

export interface MakeOrder {
  readonly id: number;
  /** 始めの標本と、終わりの標本（出さない初めの番号） */
  readonly from: number;
  readonly end: number;
  /** 出口がいま出している所より、いくつ先まで作るか */
  readonly ahead: number;
}
/** 次に作る標本 */
export interface Chunk {
  readonly id: number;
  readonly first: number;
  readonly count: number;
}
export interface Supply {
  /** 新しい再生を始める。前の再生の分は、もう作らない */
  start(order: MakeOrder): void;
  cancel(id: number): void;
  /** 出口が、標本 next まで進んだ */
  advance(id: number, next: number): void;
  /** 次に作る分。同じ分は、2 度返さない。いまは要らないなら `null` */
  take(): Chunk | null;
}

export function createSupply(): Supply {
  let order: MakeOrder | null = null;
  let made = 0;
  let wanted = 0;
  return {
    start(next) {
      order = next;
      made = next.from;
      wanted = next.from + next.ahead;
    },
    cancel(id) {
      if (order?.id === id) order = null;
    },
    advance(id, next) {
      if (order?.id === id) wanted = next + order.ahead;
    },
    take() {
      if (!order || made >= Math.min(order.end, wanted)) return null;
      const chunk = { id: order.id, first: made, count: Math.min(CHUNK, order.end - made) };
      made += chunk.count;
      return chunk;
    },
  };
}
