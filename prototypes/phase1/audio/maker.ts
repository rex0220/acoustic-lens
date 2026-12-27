// 音を作る側（Worker）。画面の側と同じ src/engine/ で、先に作って、音の出口へ直に送る。画面が忙しくても、この道は止まらない
import { createRun, parseInstrument, type Run, renderSound } from '../../../src/engine/index';
const CHUNK = 4800; // 0.1 秒
let supply: MessagePort; let now: { id: number; run: Run; made: number; end: number; wanted: number; ahead: number; gap?: { at: number; wait: number } } | null = null; let busy = false;
/** 1 かたまりずつ作り、合間に次の指示を見る。古い音を作り続けない */
function fill() {
  busy = false; if (!now || now.made >= now.end || now.made >= now.wanted) return;
  if (now.gap && now.made >= now.gap.at) { const { wait } = now.gap; now.gap = undefined; busy = true; setTimeout(fill, wait); return; } // 遅い機械のまね
  const part = Float32Array.from(renderSound(now.run, now.made, Math.min(CHUNK, now.end - now.made))); const first = now.made; now.made += part.length; supply.postMessage({ id: now.id, first, part }, [part.buffer]); // 送ると part は空になるので、数は先に足す
  busy = true; setTimeout(fill, 0);
}
self.onmessage = ({ data }) => {
  if (data.port) { supply = data.port; supply.onmessage = ({ data: { id, next } }) => { if (now?.id === id) { now!.wanted = next + now!.ahead; if (!busy) fill(); } }; return; }
  if (data.cancel) { if (now?.id === data.cancel) now = null; return; }
  const parsed = parseInstrument(data.definition); if (!parsed.ok) return; const ahead = data.ahead ?? 24_000;
  now = { id: data.id, run: createRun(parsed.instrument), made: data.from, end: data.end, wanted: data.from + ahead, ahead, gap: data.gap }; if (!busy) fill();
};
