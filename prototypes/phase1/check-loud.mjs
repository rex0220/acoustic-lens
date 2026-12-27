// 聴く音の頭の大きさの幅（AUD-02・AUD-03）。倍率をどう決めるかを考えるため。使い方: node --import ./hooks.mjs check-loud.mjs
import { createRun, parseInstrument, renderSound } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const make = (definition) => { const r = parseInstrument(definition); if (!r.ok) throw new Error(JSON.stringify(r.diagnostics)); return createRun(r.instrument); };
/** 初めの `seconds` 秒の、頭と、大きさの 2 乗の平均の平方根 */
export const sizeOf = (definition, seconds = 0.3) => { const s = renderSound(make(definition), 0, 48000 * seconds); let [top, sum] = [0, 0]; for (const v of s) { top = Math.max(top, Math.abs(v)); sum += v * v; } return { top, rms: Math.sqrt(sum / s.length) }; };
const db = (a, b) => (20 * Math.log10(a / b)).toFixed(1);
const one = (id, set) => ({ ...SAMPLES[id], bodies: SAMPLES[id].bodies.map((b) => ({ ...b, ...set, pluck: b.pluck && { ...b.pluck, ...(set?.at ? { at: set.at } : {}) } })).map(({ at, ...b }) => b).map((b) => (b.pluck ? b : (delete b.pluck, b))) });
const base = sizeOf(SAMPLES['string-1']), pipe = sizeOf(SAMPLES['open-pipe-1']);
console.log('実験の音の頭と、標準との差');
for (const [id, d] of Object.entries(SAMPLES)) { const { top, rms } = sizeOf(d), to = d.bodies[0].type === 'string' ? base : pipe; console.log(`  ${id.padEnd(15)} 頭 ${top.toPrecision(3)}（標準と ${db(top, to.top)} dB） 平均 ${rms.toPrecision(3)}（${db(rms, to.rms)} dB）`); }
for (const [id, sets] of [['string-1', { length: [0.2, 0.65, 1.5], tension: [20, 80.65, 150], at: [5, 23, 50], decay: [1, 4, null] }], ['open-pipe-1', { length: [0.2, 0.39, 1.5], temperature: [-10, 20, 40], radius: [5, 10, 20], decay: [0.2, 0.5, 10, null], left: ['open', 'closed'], endCorrection: [false, true] }]]) {
  const to = id === 'string-1' ? base : pipe;
  console.log(`${id}: 1 つだけ変えたとき`);
  for (const [key, list] of Object.entries(sets)) console.log(`  ${key}: ${list.map((v) => { const { top } = sizeOf(one(id, { [key]: v })); return `${v} → ${db(top, to.top)} dB`; }).join('、')}`);
  const all = Object.entries(sets).reduce((acc, [k, l]) => acc.flatMap((a) => l.map((v) => ({ ...a, [k]: v }))), [{}]);
  const tops = all.map((set) => ({ set, top: sizeOf(one(id, set), 0.1).top })).sort((a, b) => a.top - b.top);
  for (const t of [tops[0], tops.at(-1)]) console.log(`  ${all.length} 通りの端: ${db(t.top, to.top)} dB ${t.top.toPrecision(3)} ${JSON.stringify(t.set)}`);
}
