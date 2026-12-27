// 倍率の決め方: 「1 本ずつの、初めの 2 周期の標本の頭」の和が、全体の頭を超えないこと。と、その時間。「前」と「後」で 1 つの倍率にしたときの、標準の音の大きさ
import { createRun, parseInstrument, renderSound, harmonicShapeOf, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0]; const of = (...bodies) => ({ ...SAMPLES['string-1'], bodies });
const open = (d) => { const p = parseInstrument(d); if (!p.ok) throw new Error(JSON.stringify(p)); return createRun(p.instrument); }; const topOf = (v) => v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
/** 定義から決まる「音の頭」 */
const peakOf = (d) => d.bodies.reduce((sum, body) => { const run = open({ ...d, bodies: [body] }); return sum + topOf(renderSound(run, 0, Math.ceil(2 / run.bodies[0].fundamental * 48_000))); }, 0);
const list = Object.values(SAMPLES);
for (const length of [0.2, 0.41, 0.65, 1.5]) for (const tension of [20, 77, 150]) for (const at of [5, 23, 50]) for (const decay of [1, 10, null]) list.push(of({ ...S, length, tension, decay, pluck: { ...S.pluck, at } }));
for (const length of [0.2, 0.71, 1.5]) for (const left of ['open', 'closed']) for (const temperature of [-10, 40]) for (const radius of [5, 20]) for (const endCorrection of [false, true]) for (const decay of [0.2, 10]) list.push(of({ ...P, length, left, temperature, radius, endCorrection, decay }));
for (const tension of [20, 60, 80, 149]) for (const ratio of [0.5, 0.9, 0.99, 1.0067, 1.5]) for (const at of [5, 50]) for (const length of [0.2, 1.5]) if (tension * ratio >= 20 && tension * ratio <= 150) list.push(of({ ...S, length, tension, pluck: { ...S.pluck, at } }, { ...S, length, tension: tension * ratio, pluck: { ...S.pluck, at } }));
let low = 9, high = 0, slow = 0; peakOf(SAMPLES['string-1']);
for (const d of list) { const t = performance.now(); const peak = peakOf(d); slow = Math.max(slow, performance.now() - t); const ratio = topOf(renderSound(open(d), 0, 24_000)) / peak; low = Math.min(low, ratio); high = Math.max(high, ratio); }
console.log(`${list.length} 件: 初めの 0.5 秒の頭 ÷ 決めた頭 = ${low.toFixed(4)}〜${high.toFixed(6)}、求める時間の最大 ${slow.toFixed(1)} ms`);
const db = (r) => (20 * Math.log10(r)).toFixed(1); const pair = (a, b) => { const m = Math.max(peakOf(a), peakOf(b)); return `前 ${db(peakOf(a) / m)} dB、後 ${db(peakOf(b) / m)} dB`; };
console.log('開管と閉管', pair(SAMPLES['open-pipe-1'], SAMPLES['closed-pipe-1']), '| 弾く位置', pair(SAMPLES['pluck-end-1'], SAMPLES['pluck-middle-1']), '| 標準と、いちばん大きい弦', pair(SAMPLES['string-1'], of({ ...S, length: 0.2, tension: 150, pluck: { ...S.pluck, at: 5 } })), '| 標準と、いちばん小さい弦', pair(SAMPLES['string-1'], of({ ...S, length: 1.5, tension: 20, pluck: { ...S.pluck, at: 50 } })));
console.log('倍音 1 つだけの変位の頭（1 周期の間、µm）');
for (const id of ['string-1', 'pluck-end-1', 'open-pipe-1', 'closed-pipe-1']) { const run = open(SAMPLES[id]); console.log(' ', id, [1, 2, 3, 4, 5].map((n) => { let top = 0; for (let i = 0; i < 2 * run.roundTrip; i += 7) { const s = harmonicShapeOf(stateAt(run, run.tapEnd + i).state, 0, n); if (s) top = Math.max(top, topOf(s.shape)); } return (top * 1e6).toFixed(1); }).join(' ')); }
