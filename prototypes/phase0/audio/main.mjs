// AUD-09・ENG-03: 音の側（AudioWorklet）が作った値と、画面の側が計算した値を比べる。スピーカーには出さない
import url from './worklet.mjs?worker&url';
import { createRun, energyOf, harmonicsOf, parseInstrument, renderSound, shapeOf, stateAt } from '../../../src/engine/index.ts';
import { SAMPLES } from '../../../src/samples/index.ts';
const heavy = { ...SAMPLES['beats-1'], name: 'いちばん重い弦2本', bodies: [1, 10].map((decay) => ({ ...SAMPLES['beats-1'].bodies[0], length: 1.5, tension: 80, decay })) };
const COUNT = 48000 * 3, say = [], kept = [], make = (definition) => createRun(parseInstrument(definition).instrument);
const differ = (a, b, shift = 0) => { let bad = 0; for (let i = 0; i + shift < COUNT; i++) if (!Object.is(a[i], b[i + shift])) bad++; return bad; };
const browser = navigator.userAgent.match(/(Firefox|Chrome|Version)\/[\d.]+/)?.[0];
try {
  say.push(`url=${url} crossOriginIsolated=${self.crossOriginIsolated}`);
  for (const definition of [...Object.values(SAMPLES), heavy]) {
    const context = new OfflineAudioContext(1, COUNT, 48000); await context.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(context, 'acoustic-lens', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { definition } }); node.connect(context.destination);
    const start = performance.now(), heard = (await context.startRendering()).getChannelData(0), ms = performance.now() - start;
    const exact = renderSound(make(definition), 0, COUNT), shown = Float32Array.from(exact); kept.push(exact); // 音の出口は Float32 なので、画面の側の値も Float32 に直してから比べる
    // 違いがあれば、初めの 6 個を並べる
    for (let i = 0, n = 0; i < COUNT && n < 6; i++) if (!Object.is(shown[i], heard[i])) { n++; say.push(`  #${i} 画面 ${Object.is(shown[i], -0) ? '-0' : shown[i]} (${exact[i]}) 音 ${Object.is(heard[i], -0) ? '-0' : heard[i]}`); }
    const jump = performance.now(); for (let i = 0; i < 20; i++) { const run = make(definition), { state } = stateAt(run, run.end); run.bodies.forEach((_, k) => { shapeOf(state, k); energyOf(state, k); }); harmonicsOf(state); }
    // 「1 個ずらすと違う」は、比べ方が違いを見つけられることの確かめ
    say.push(`${definition.name}: 違う値 ${differ(shown, heard)}/${COUNT}（1 個ずらすと ${differ(shown, heard, 1)}）、最大 ${Math.max(...heard.subarray(0, 48000)).toPrecision(3)}、音の側で 3 秒を作る時間 ${ms.toFixed(0)} ms、鳴り終わりへ初めて移る時間 ${((performance.now() - jump) / 20).toFixed(1)} ms`);
  }
  await fetch(`./values?${encodeURIComponent(browser)}`, { method: 'POST', body: new Blob(kept) }).catch(() => {}); // ブラウザーどうしの違いを見るため
} catch (error) { say.push('失敗 ' + error); }
const text = `${browser}\n${navigator.userAgent}\n${say.join('\n')}`;
document.getElementById('out').textContent = text; await fetch('./report', { method: 'POST', body: text }).catch(() => {});
