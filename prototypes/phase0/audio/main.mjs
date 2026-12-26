import url from './worklet.mjs?worker&url';
import { compile, STRING, PIPE } from '../model.mjs';
import { sound } from '../sound.mjs';
const say = [], cases = { 標準の弦: [STRING], うなり: [{ ...STRING, length: .325, at: .5 }, { ...STRING, length: .325, at: .5, tension: 81.753 }], 閉管: [{ ...PIPE, left: 'closed' }], '弦2本 95Hz 1秒と10秒': [{ ...STRING, length: 1.5, tension: 80, decay: 1 }, { ...STRING, length: 1.5, tension: 81, decay: 10 }] };
try {
  say.push(`url=${url.slice(0, 60)} crossOriginIsolated=${self.crossOriginIsolated}`);
  for (const [name, defs] of Object.entries(cases)) {
    const n = 48000 * 3, c = new OfflineAudioContext(1, n, 48000); await c.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(c, 'acoustic-lens', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { defs } }); node.connect(c.destination);
    const t = performance.now(), y = (await c.startRendering()).getChannelData(0), ms = performance.now() - t, a = Float32Array.from(sound(defs.map(compile), 0, n));
    let bad = 0; // 音の出口は Float32 なので、画面の側の値も Float32 に直してから比べる
    for (let i = 0; i < n; i++) if (a[i] !== y[i]) bad++;
    say.push(`${name}: 違う値 ${bad}/${n}、最大 ${Math.max(...y.subarray(0, 48000)).toPrecision(3)}、3秒の音を作る時間 ${ms.toFixed(0)}ms`);
  }
} catch (e) { say.push('失敗 ' + e); }
const text = navigator.userAgent.match(/(Firefox|Chrome|Version)\/[\d.]+/)?.[0] + '\n' + say.join('\n');
document.getElementById('out').textContent = text; await fetch('./report', { method: 'POST', body: text }).catch(() => {});
