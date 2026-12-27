// 音の出口で、どの値をいつ出すか（AUD-04・AUD-08、設計書 5.4）。speaker.ts が AudioWorklet の中で使う。ブラウザーの API は使わない。
//
// 鳴るのは、いつも 1 つだけ。次の音は、前の音を下げ終えてから始める。計算はせず、届いた値に、倍率と短い上げ下げを掛けて写す。

/** 上げ下げの長さ（標本の数。5 ミリ秒） */
export const FADE = 240;
/** これだけ届いたら鳴らし始める（0.1 秒）。残りがこれより短ければ、残り全部 */
export const READY = 4_800;
/** これだけ出すたびに、進んだ所を知らせて、続きを作ってもらう */
const REPORT_EVERY = 2_400;

export interface PlayOrder {
  /** 再生の番号。鳴らすたびに大きくなる */
  readonly id: number;
  /** 始めの標本と、終わりの標本（出さない初めの番号） */
  readonly from: number;
  readonly end: number;
  readonly gain: number;
}
/** 届いた値。first は、初めの値の標本の番号 */
export interface Part {
  readonly id: number;
  readonly first: number;
  readonly values: Float32Array;
}
/** 画面への知らせ。frame は、出口の標本の番号。`ended` の frame は、最後に出した標本の次 */
export type Notice =
  | { readonly type: 'started'; readonly id: number; readonly frame: number }
  | { readonly type: 'ended'; readonly id: number; readonly frame: number; readonly played: number; readonly lack: number };

export interface Queue {
  play(order: PlayOrder): void;
  stop(id: number): void;
  receive(part: Part): void;
  /** 出口の標本 frame からの out を埋める。out は、0 で渡される */
  fill(out: Float32Array, frame: number): void;
}

interface Play extends PlayOrder {
  /** 次に出す標本 */
  next: number;
  readonly parts: Part[];
  /** 届いた標本の数 */
  arrived: number;
  /** 上げ下げの係数（0〜240）。下げ始めるまで、fall は 240 */
  rise: number;
  fall: number;
  /** 値が足りなくて、0 を出した標本の数 */
  lack: number;
  reported: number;
}

export function createQueue(notify: (notice: Notice) => void, advance: (id: number, next: number) => void): Queue {
  let sounding: Play | null = null;
  let waiting: Play | null = null;
  /** 開始の知らせが届いた、いちばん新しい番号 */
  let newest = 0;
  /** 開始の知らせより先に届いた値。値と知らせは別の道を来るので、起きうる。捨てると、作り直されない（1R-01） */
  const early = new Map<number, Part[]>();
  /** 次に出す、出口の標本 */
  let position = 0;

  const finish = ({ id, next, from, lack }: Play, frame: number): void => notify({ type: 'ended', id, frame, played: next - from, lack });
  const fadeOut = (play: Play): void => {
    play.fall = Math.min(play.fall, FADE - 1);
  };
  function add(play: Play, part: Part): void {
    play.parts.push(part);
    play.arrived += part.values.length;
  }

  /** 待っている再生を、始められるなら始める */
  function begin(frame: number): void {
    if (!waiting) return;
    const { id, from, end, arrived } = waiting;
    if (from >= end) {
      finish(waiting, frame); // 出すものが無い
      waiting = null;
    } else if (arrived >= Math.min(READY, end - from)) {
      sounding = waiting;
      waiting = null;
      notify({ type: 'started', id, frame });
    }
  }
  /** 次に出す標本の値。まだ届いていなければ `null`。過ぎた値は捨てる */
  function take({ parts, next }: Play): number | null {
    for (let head = parts[0]; head; head = parts[0]) {
      if (next < head.first + head.values.length) return next >= head.first ? head.values[next - head.first]! : null;
      parts.shift();
    }
    return null;
  }
  /** 標本を 1 つ出す */
  function sound(play: Play, frame: number): number {
    const value = take(play);
    let out = 0;
    if (value === null) {
      // 足りない間も番号は進め、時計とずれないようにする。戻ったら、0 から上げ直す
      play.lack++;
      play.rise = 0;
      if (play.fall < FADE) play.fall = 0;
    } else {
      const level = Math.min(play.rise, play.fall, play.end - 1 - play.next);
      out = value * play.gain * (level / FADE);
      if (play.rise < FADE) play.rise++;
      if (play.fall < FADE) play.fall--;
    }
    play.next++;
    if (play.next >= play.end || play.fall < 0 || (value === null && play.fall === 0)) {
      finish(play, frame + 1);
      sounding = null;
    }
    return out;
  }

  return {
    play(order) {
      if (waiting) finish(waiting, position);
      newest = order.id;
      waiting = { ...order, next: order.from, parts: [], arrived: 0, rise: order.from === 0 ? FADE : 0, fall: FADE, lack: 0, reported: order.from }; // 弦を離した瞬間の段は、計算した音の一部なので、上げずに出す
      for (const part of early.get(order.id) ?? []) add(waiting, part);
      for (const id of early.keys()) if (id <= newest) early.delete(id);
      if (sounding) fadeOut(sounding);
    },
    stop(id) {
      if (waiting?.id === id) {
        finish(waiting, position);
        waiting = null;
      }
      if (sounding?.id === id) fadeOut(sounding);
    },
    receive(part) {
      if (part.id > newest) {
        const kept = early.get(part.id);
        if (kept) kept.push(part);
        else early.set(part.id, [part]);
      } else if (sounding?.id === part.id) add(sounding, part);
      else if (waiting?.id === part.id) add(waiting, part);
      // ほかは、もう終わった再生の値
    },
    fill(out, frame) {
      for (let i = 0; i < out.length; i++) {
        if (!sounding) begin(frame + i);
        if (sounding) out[i] = sound(sounding, frame + i);
      }
      position = frame + out.length;
      if (sounding && sounding.next - sounding.reported >= REPORT_EVERY) {
        sounding.reported = sounding.next;
        advance(sounding.id, sounding.next);
      }
    },
  };
}
