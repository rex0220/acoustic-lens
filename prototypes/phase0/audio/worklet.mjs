// 音を作る側。画面の側と同じ src/engine/ を読み込む（AD-15）
import { createRun, parseInstrument, renderSound } from '../../../src/engine/index.ts';
registerProcessor('acoustic-lens', class extends AudioWorkletProcessor {
  constructor({ processorOptions }) { super(); this.run = createRun(parseInstrument(processorOptions.definition).instrument); this.next = 0; }
  process(_, [[out]]) { out.set(renderSound(this.run, this.next, out.length)); this.next += out.length; return true; }
});
