// 音を作る側。画面の側と同じ model.mjs・sound.mjs を読み込む
import { compile } from '../model.mjs';
import { sound } from '../sound.mjs';
registerProcessor('acoustic-lens', class extends AudioWorkletProcessor {
  constructor(o) { super(); this.bodies = o.processorOptions.defs.map(compile); this.m = 0; }
  process(_, [[out]]) { out.set(sound(this.bodies, this.m, out.length)); this.m += out.length; return true; }
});
