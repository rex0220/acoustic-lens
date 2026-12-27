// 音の出口（AudioWorklet）。届いた値を写すだけで、計算はしない。鳴るのは、いつも 1 つだけ（弾き直しは、下げ終わってから次を始める）
declare const registerProcessor: (name: string, kind: unknown) => void;
declare const currentFrame: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
const FADE = 240; // 5 ミリ秒
const READY = 4800; // これだけ届いたら始める
type Part = { first: number; part: Float32Array };
interface Play { id: number; from: number; end: number; next: number; parts: Part[]; started: number; up: number; down: number; lack: number; asked: number }
registerProcessor('speaker', class extends AudioWorkletProcessor {
  private now: Play | null = null; private waiting: Play | null = null; private supply: MessagePort | null = null;
  private newest = 0; // 開始の知らせが届いた、いちばん新しい番号
  private early = new Map<number, Part[]>(); // 開始の知らせより先に届いた値。別の道を通るので、起きうる
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      if (data.port) { this.supply = data.port; this.supply!.onmessage = ({ data: { id, first, part } }) => this.receive(id, { first, part }); return; }
      if (data.stop !== undefined) { if (this.waiting?.id === data.stop) { this.close(this.waiting!, currentFrame); this.waiting = null; } if (this.now?.id === data.stop) this.fade(); return; }
      if (this.waiting) this.close(this.waiting, currentFrame);
      const parts = this.early.get(data.id) ?? []; this.newest = data.id; for (const id of this.early.keys()) if (id <= data.id) this.early.delete(id);
      this.waiting = { id: data.id, from: data.from, end: data.end, next: data.from, parts, started: -1, up: data.from === 0 ? FADE : 0, down: FADE, lack: 0, asked: data.from }; if (this.now) this.fade();
    };
  }
  private receive(id: number, part: Part) {
    if (id > this.newest) { const kept = this.early.get(id); if (kept) kept.push(part); else this.early.set(id, [part]); return; } // まだ始まっていない番号は、番号ごとに控えておく
    for (const play of [this.now, this.waiting]) if (play?.id === id) play!.parts.push(part); // 終わった番号の値は捨てる
  }
  private fade() { if (this.now!.down === FADE) this.now!.down = FADE - 1; }
  private close({ id, started, next, from, lack }: Play, frame: number) { this.port.postMessage({ id, ended: frame, started, played: next - from, lack }); }
  private take(play: Play): number | null { // next 番目の値。過ぎた分は捨てる
    for (let head = play.parts[0]; head; head = play.parts[0]) { if (play.next < head.first + head.part.length) return play.next >= head.first ? head.part[play.next - head.first]! : null; play.parts.shift(); }
    return null;
  }
  process(_: unknown, [[out]]: [[Float32Array]]) {
    for (let i = 0; i < out.length; i += 1) {
      if (!this.now && this.waiting) {
        const { from, end, parts } = this.waiting, got = parts.reduce((sum, { part }) => sum + part.length, 0);
        if (from >= end) { this.close(this.waiting, currentFrame + i); this.waiting = null; break; } // 出すものが無い
        if (got < Math.min(READY, end - from)) break;
        this.now = this.waiting; this.waiting = null; this.now.started = currentFrame + i; this.port.postMessage({ id: this.now.id, started: this.now.started, from });
      }
      const play = this.now; if (!play) break;
      const value = this.take(play);
      if (value === null) { play.lack += 1; play.up = 0; if (play.down < FADE) play.down = 0; } // 足りない間は 0。番号は進めるので、時計とずれない。戻ったら、0 から上げ直す
      else { out[i] = value * Math.min(play.up, play.down, play.end - 1 - play.next) / FADE; if (play.up < FADE) play.up += 1; if (play.down < FADE) play.down -= 1; } // 下げは 239/240 から 0 までの 240 個。終わりの 1 個も 0
      play.next += 1;
      if (play.next >= play.end || play.down < 0 || (play.down === 0 && value === null)) { this.close(play, currentFrame + i + 1); this.now = null; } // 終わりの時刻は、出し終えた次の標本
    }
    if (this.now && this.now.next - this.now.asked >= 2400) { this.now.asked = this.now.next; this.supply!.postMessage({ id: this.now.id, next: this.now.next }); }
    return true;
  }
});
