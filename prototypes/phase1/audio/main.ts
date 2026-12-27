// 実時間で鳴らし、途切れ・時計・値の一致を調べる。結果は window.result と画面に出す
import speaker from './speaker.ts?worker&url';
import { createRun, parseInstrument, renderSound } from '../../../src/engine/index';
import { SAMPLES } from '../../../src/samples/index';
const string = SAMPLES['beats-1'].bodies[0]!;
const heavy = { ...SAMPLES['beats-1'], bodies: [1, 1].map((decay) => ({ ...string, length: 1.5, tension: 80, decay })) };
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function start(context: BaseAudioContext, definition: unknown, from: number, onMessage: (data: any) => void) {
  const node = new AudioWorkletNode(context, 'speaker', { numberOfInputs: 0, outputChannelCount: [1] });
  const maker = new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' }); const { port1, port2 } = new MessageChannel();
  node.port.onmessage = ({ data }) => onMessage(data);
  node.port.postMessage({ port: port2, from }, [port2]); maker.postMessage({ definition, from, port: port1 }, [port1]);
  return { node, maker };
}
async function go() {
  const result: Record<string, unknown> = {}; if (location.search !== '?offline') await play(result); await compare(result);
  (window as any).result = result; document.getElementById('out')!.textContent = JSON.stringify(result, null, 1); await fetch('/result', { method: 'POST', body: JSON.stringify(result) }).catch(() => {});
}
async function play(result: Record<string, unknown>) {
  const plain = new AudioContext(); result.device = plain.sampleRate; await plain.close();
  const context = new AudioContext({ sampleRate: 48_000 }); await context.resume(); await context.audioWorklet.addModule(speaker);
  Object.assign(result, { rate: context.sampleRate, state: context.state, base: context.baseLatency, output: context.outputLatency, isolated: crossOriginIsolated });
  const silent = new GainNode(context, { gain: 0 }); silent.connect(context.destination); // スピーカーに出さない
  for (const [name, definition, from] of [['標準の弦', SAMPLES['string-1'], 0], ['途中から', SAMPLES['string-1'], 24_000], ['重い弦', heavy, 0]] as const) {
    const pressed = performance.now(); let started = -1, ended: any = null, delay = 0;
    const { node, maker } = await start(context, definition, from, (data) => { if ('started' in data) { started = data.started; delay = performance.now() - pressed; } else ended = data; }); node.connect(silent);
    const gaps: number[] = [], behind: number[] = []; const until = performance.now() + 2500; let frames = 0, busy = 0, previous = -1;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame); frames += 1;
      if (started < 0) continue;
      const stamp = context.getOutputTimestamp(); const heard = stamp.contextTime! + (performance.now() - stamp.performanceTime!) / 1000; behind.push(context.currentTime - heard); gaps.push(heard - previous); previous = heard;
      if (frames % 40 === 0) { const t = performance.now(); while (performance.now() - t < 200); busy += 1; } // 画面を 0.2 秒止める
    }
    node.port.postMessage({ stop: true }); await wait(200); maker.terminate();
    const sorted = behind.toSorted((a, b) => a - b);
    result[name] = { delay: +delay.toFixed(1), short: ended?.short, busy, frames, behind: [sorted[0], sorted[sorted.length >> 1], sorted.at(-1)].map((v) => +(v! * 1000).toFixed(1)), backward: gaps.slice(1).filter((v) => v < 0).length, output: +(context.outputLatency * 1000).toFixed(1) };
  }
  await context.close();
}
async function compare(result: Record<string, unknown>) {
  // 値の一致（TST-05）。実時間でない出口で、0.6 秒ぶん
  for (const [name, definition] of [['標準の弦', SAMPLES['string-1']], ['閉管', SAMPLES['closed-pipe-1']], ['重い弦', heavy]] as const) {
    const offline = new OfflineAudioContext(1, 96_000, 48_000); await offline.audioWorklet.addModule(speaker); let first = -1;
    const { node, maker } = await start(offline, definition, 0, (data) => { if ('started' in data) first = data.started; }); node.connect(offline.destination); await wait(300);
    const heard = (await offline.startRendering()).getChannelData(0); await wait(50); const parsed = parseInstrument(definition); if (!parsed.ok) throw new Error('定義');
    const want = Float32Array.from(renderSound(createRun(parsed.instrument), 0, 20_000)); let bad = 0; for (let i = 0; i < want.length; i += 1) if (!Object.is(want[i]! + 0, heard[first + i]! + 0)) bad += 1;
    result[`一致 ${name}`] = { first, bad }; maker.terminate();
  }
}
const begin = () => { go().catch((error) => { (window as any).result = { error: String(error) }; }); };
document.getElementById('go')!.onclick = begin; if (location.search === '?offline') begin();
