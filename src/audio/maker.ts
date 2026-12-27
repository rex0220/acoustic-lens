// 音を作る側（Worker。AD-15・AD-17）。画面の側と同じエンジンで、先に作って、出口へ直に送る。画面が忙しくても、この道は止まらない。
import { createRun, type InstrumentDefinition, parseInstrument, renderSound, type Run } from '../engine';
import { createSupply, type MakeOrder } from './supply';

export type MakerOrder =
  /** 出口へつながる道 */
  | { readonly type: 'connect'; readonly port: MessagePort }
  | { readonly type: 'play'; readonly definition: InstrumentDefinition; readonly order: MakeOrder }
  | { readonly type: 'stop'; readonly id: number };

const supply = createSupply();
let speaker: MessagePort | null = null;
let run: Run | null = null;
let isBusy = false;

/** 0.1 秒ずつ作る。合間に、届いた知らせを見る */
function make(): void {
  const chunk = supply.take();
  isBusy = chunk !== null;
  if (!chunk || !run) return;
  const values = Float32Array.from(renderSound(run, chunk.first, chunk.count));
  speaker?.postMessage({ id: chunk.id, first: chunk.first, values }, [values.buffer]);
  setTimeout(make, 0);
}
const wake = (): void => {
  if (!isBusy) make();
};

self.onmessage = ({ data }: MessageEvent<MakerOrder>): void => {
  if (data.type === 'connect') {
    speaker = data.port;
    speaker.onmessage = ({ data: { id, next } }: MessageEvent<{ id: number; next: number }>) => {
      supply.advance(id, next);
      wake();
    };
  } else if (data.type === 'stop') supply.cancel(data.id);
  else {
    const parsed = parseInstrument(data.definition);
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics)); // 画面の側で検査した定義なので、起きない
    run = createRun(parsed.instrument);
    supply.start(data.order);
    wake();
  }
};
