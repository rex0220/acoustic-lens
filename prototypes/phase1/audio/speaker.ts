// 音の出口（AudioWorklet）。届いた値を写すだけで、計算はしない。出し始めと止めるときだけ、短く上げ下げする（AUD-04）
declare const registerProcessor: (name: string, kind: unknown) => void;
declare const currentFrame: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
const FADE = 240; // 5 ミリ秒
registerProcessor('speaker', class extends AudioWorkletProcessor {
  private parts: Float32Array[] = []; private at = 0; private from = 0; private played = 0; private started = -1; private stopping = -1; private last = false; private short = 0; private supply: MessagePort | null = null; private asked = 0;
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      if (data.port) { this.supply = data.port; this.from = data.from; this.supply!.onmessage = ({ data: { part, last } }) => { this.parts.push(part); this.last = last; }; }
      if (data.stop) this.stopping = 0;
    };
  }
  process(_: unknown, [[out]]: [[Float32Array]]) {
    if (this.parts.length === 0) { if (this.started >= 0 && !this.last) this.short += 1; return true; }
    if (this.started < 0) { this.started = currentFrame; this.port.postMessage({ started: currentFrame, from: this.from }); }
    for (let i = 0; i < out.length; i += 1) {
      const part = this.parts[0]; if (!part) break;
      const up = this.from === 0 ? 1 : Math.min(1, this.played / FADE); const down = this.stopping < 0 ? 1 : Math.max(0, 1 - this.stopping++ / FADE);
      out[i] = part[this.at++]! * up * down; this.played += 1;
      if (this.at === part.length) { this.parts.shift(); this.at = 0; }
    }
    if (this.played - this.asked > 4800) { this.asked = this.played; this.supply!.postMessage(this.from + this.played); }
    if (this.stopping >= FADE || (this.last && this.parts.length === 0)) { this.port.postMessage({ ended: currentFrame, short: this.short }); return false; }
    return true;
  }
});
