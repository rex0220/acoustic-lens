// 前と後の音の大きさの差（dB）。頭は、後の周期まで探したもの。硬さの無い弦は、いまのエンジンの peakOf
// 動かし方: node --import ../phase1/hooks.mjs try-loud.mjs
import { heardOf, valuesOf } from './voice.mjs';
import { thickRun } from './try-thick-run.mjs';
const { peakOf: plain } = await import('../../src/engine/index.ts');
const stiff = (o) => { const v = valuesOf({ ...o, diameter: 1e-3 }), h = heardOf(v); let top = 0; for (const x of h.render(0, 48_000)) top = Math.max(top, Math.abs(x)); const two = h.render(0, Math.ceil(96_000 / v.pitch(1))).reduce((m, x) => Math.max(m, Math.abs(x)), 0); return { top, two, sum: h.tones.reduce((m, { force }) => m + Math.abs(force), 0) }; };
const A0 = plain(thickRun({ length: 0.65, tension: 80.65, diameter: 1 }).run), A1 = stiff({}), B0 = stiff({ length: 1.3, tension: 150 }), B1 = stiff({ tension: 37.5 }), dB = (a, b) => (20 * Math.log10(a / b)).toFixed(1);
const say = ({ top, two, sum }) => `${top.toFixed(3)} N（2 周期の頭 ${two.toFixed(3)}、大きさの合計 ${sum.toFixed(3)}）`;
console.log('A 前', A0.toFixed(3), 'N、後', say(A1), '差', dB(A1.top, A0), 'dB'); console.log('B 前', say(B0), '後', say(B1), '差', dB(B1.top, B0.top), 'dB');
