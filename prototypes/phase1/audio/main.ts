// 実時間で鳴らし、途切れ・時計・弾き直し・供給不足を調べ、値の位置と数を確かめる。結果は window.result と画面に出す
import speaker from './speaker.ts?worker&url';
import { createRun, parseInstrument, renderSound } from '../../../src/engine/index';
import { SAMPLES } from '../../../src/samples/index';
const string = SAMPLES['string-1'].bodies[0]!; const of = (...bodies: unknown[]) => ({ ...SAMPLES['string-1'], bodies });
const heavy = of(...[1, 1].map((decay) => ({ ...string, length: 1.5, tension: 80, decay }))); const loud = of({ ...string, length: 1.14, tension: 150, decay: null, pluck: { at: 5, height: 3 } });
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const runOf = (definition: unknown) => { const parsed = parseInstrument(definition); if (!parsed.ok) throw new Error('定義'); return createRun(parsed.instrument); };
const endOf = (definition: unknown) => { const run = runOf(definition); return Math.floor(run.end * run.tickSeconds * 48_000) + 1; };
interface Event { id: number; started: number; ended?: number; from?: number; played?: number; lack?: number }
function open(context: BaseAudioContext) {
  const node = new AudioWorkletNode(context, 'speaker', { numberOfInputs: 0, outputChannelCount: [1] }); const maker = new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' });
  const { port1, port2 } = new MessageChannel(); node.port.postMessage({ port: port2 }, [port2]); maker.postMessage({ port: port1 }, [port1]); const events: Event[] = []; let id = 0; const heard: (() => void)[] = [];
  node.port.onmessage = ({ data }) => { events.push(data); heard.splice(0).forEach((f) => f()); };
  return { node, maker, events, play(definition: unknown, from = 0, more = {}) { id += 1; const end = endOf(definition); node.port.postMessage({ id, from, end }); maker.postMessage({ id, definition, from, end, ...more }); return id; }, stop(which: number) { node.port.postMessage({ stop: which }); maker.postMessage({ cancel: which }); },
    async until(test: (e: Event) => boolean, ms = 3000) { const limit = performance.now() + ms; while (!events.some(test) && performance.now() < limit) await Promise.race([new Promise<void>((ok) => heard.push(ok)), wait(50)]); return events.find(test); } };
}
async function play(result: Record<string, unknown>) {
  const context = new AudioContext({ sampleRate: 48_000 }); await context.resume(); await context.audioWorklet.addModule(speaker); const silent = new GainNode(context, { gain: 0 }); silent.connect(context.destination); // スピーカーに出さない
  const side = open(context); side.node.connect(silent); Object.assign(result, { rate: context.sampleRate, base: context.baseLatency });
  const ended = (id: number) => (e: Event) => e.id === id && e.ended !== undefined, started = (id: number) => (e: Event) => e.id === id && e.from !== undefined;
  for (const [name, definition, from] of [['標準の弦', SAMPLES['string-1'], 0], ['途中から', SAMPLES['string-1'], 24_000], ['重い弦', heavy, 0]] as const) {
    const pressed = performance.now(), id = side.play(definition, from); await side.until(started(id)); const delay = performance.now() - pressed; const guess: number[] = []; const until = performance.now() + 2000; let frames = 0;
    while (performance.now() < until) { await new Promise(requestAnimationFrame); frames += 1; const stamp = context.getOutputTimestamp(); const heard = stamp.contextTime! + (performance.now() - stamp.performanceTime!) / 1000; guess.push((context.currentTime - context.baseLatency - (context.outputLatency ?? 0) - heard) * 1000); if (frames % 40 === 0) { const t = performance.now(); while (performance.now() - t < 200); } }
    side.stop(id); const end = await side.until(ended(id)); guess.sort((a, b) => a - b); result[name] = { delay: +delay.toFixed(1), lack: end?.lack, output: context.outputLatency, 見積もりの差: [guess[0], guess[guess.length >> 1], guess.at(-1)].map((v) => +v!.toFixed(1)) };
  }
  { const ids: number[] = []; for (let i = 0; i < 12; i += 1) { ids.push(side.play(loud)); await wait(i % 3 ? 3 : 40); } await wait(150); const list = side.events.filter((e) => ids.includes(e.id)); const spans = ids.map((id) => ({ s: list.find(started(id))?.started ?? -1, e: list.find(ended(id))?.ended ?? Infinity })).filter(({ s }) => s >= 0); let overlap = 0; spans.forEach((a, i) => spans.slice(i + 1).forEach((b) => { if (b.s < a.e) overlap += 1; }));
    const last = ids.at(-1)!; side.stop(last); await side.until(ended(last)); result['12 回の弾き直し'] = { 鳴り始めた: spans.length, '終わりが 1 回ずつ': ids.every((id) => side.events.filter(ended(id)).length === 1), '始まりが 1 回まで': ids.every((id) => side.events.filter(started(id)).length <= 1), 時刻の差と出した数が同じ: ids.every((id) => { const b = side.events.find(started(id)), e = side.events.find(ended(id))!; return b ? e.ended! - b.started === e.played : e.played === 0; }), 重なり: overlap }; }
  { const id = side.play(heavy); side.stop(id); const end = await side.until(ended(id), 500); await wait(300); result['始まる前に止める'] = { 終わり: end !== undefined, 鳴った: side.events.some(started(id)) }; }
  { const id = side.play(SAMPLES['string-1'], 0, { gap: { at: 38_400, wait: 900 } }); const begin = await side.until(started(id)); await wait(1700); side.stop(id); const end = await side.until(ended(id)); result['0.9 秒の供給不足'] = { lack: end?.lack, 時計とのずれ: end!.ended! - begin!.started - end!.played! }; }
  { const definition = SAMPLES['string-1'], end = endOf(definition), id = side.play(definition, end - 200); const done = await side.until(ended(id), 1000); result['終わりの 200 個から'] = { 終わり: done !== undefined, played: done?.played, lack: done?.lack }; const none = side.play(definition, end); const over = await side.until(ended(none), 1000); result['終わりより後から'] = { 終わり: over !== undefined, played: over?.played, 始まりの知らせ: side.events.some(started(none)) }; }
  await context.close(); side.maker.terminate();
}
async function compare(result: Record<string, unknown>) { // 値・位置・数（TST-05）。実時間でない出口で、鳴り終わりまで
  for (const [name, definition, from] of [['標準の弦', SAMPLES['string-1'], 0], ['標準の弦の途中から', SAMPLES['string-1'], 100_001], ['閉管', SAMPLES['closed-pipe-1'], 0], ['重い弦', heavy, 0]] as const) {
    const end = endOf(definition), count = end - from; const offline = new OfflineAudioContext(1, count + 9600, 48_000); await offline.audioWorklet.addModule(speaker); const side = open(offline); side.node.connect(offline.destination);
    side.play(definition, from, { ahead: 1e9 }); await wait(1500); const heard = (await offline.startRendering()).getChannelData(0); await wait(50); const begin = side.events.find((e) => e.from !== undefined)?.started ?? -1, end2 = side.events.find((e) => e.ended !== undefined);
    const run = runOf(definition), want = Float32Array.from(renderSound(run, from, count)); const small = (x: number) => (Math.abs(x) < 2 ** -126 ? 0 : x) + 0; let bad = 0, after = 0;
    for (let i = 0; i < heard.length; i += 1) { const k = i - begin; if (k < 0 || k >= count) { if (heard[i] !== 0) after += 1; continue; } const level = Math.min(from ? k : 240, 240, count - 1 - k); if (!Object.is(small(Math.fround(want[k]! * level / 240)), small(heard[i]!))) bad += 1; }
    const first = heard.findIndex((x) => x !== 0), wanted = want.findIndex((x, k) => x !== 0 && (from === 0 || k > 0)); result[`一致 ${name}`] = { count, played: end2?.played, 終わりの位置: end2!.ended! - begin, bad, 外の値: after, 初めの位置の差: first - begin - wanted, lack: end2?.lack }; side.maker.terminate();
  }
}
async function go() { const result: Record<string, unknown> = {}; if (location.search !== '?offline') await play(result); await compare(result); (window as any).result = result; document.getElementById('out')!.textContent = JSON.stringify(result, null, 1); await fetch('/result', { method: 'POST', body: JSON.stringify(result) }).catch(() => {}); }
const begin = () => { go().catch((error) => { (window as any).result = { error: String(error.stack) }; }); };
document.getElementById('go')!.onclick = begin; if (location.search === '?offline') begin();
