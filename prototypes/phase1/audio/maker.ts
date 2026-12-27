// 音を作る側（Worker）。画面の側と同じ src/engine/ で、先に作って、音の出口へ直に送る。画面が忙しくても、この道は止まらない
import { createRun, parseInstrument, renderSound } from '../../../src/engine/index';
const CHUNK = 4800; // 0.1 秒
/** 何個先まで作っておくか。0.5 秒 */
const AHEAD = 24_000;
self.onmessage = ({ data: { definition, from, port } }) => {
  const parsed = parseInstrument(definition);
  if (!parsed.ok) return;
  const run = createRun(parsed.instrument);
  const end = Math.floor(run.end * run.tickSeconds * 48_000) + 1;
  let made = from; let wanted = from + AHEAD;
  const fill = () => { while (made < end && made < wanted) { const part = Float32Array.from(renderSound(run, made, Math.min(CHUNK, end - made))); made += part.length; port.postMessage({ part, last: made >= end }, [part.buffer]); } };
  port.onmessage = ({ data }) => { wanted = data + AHEAD; fill(); };
  fill();
};
