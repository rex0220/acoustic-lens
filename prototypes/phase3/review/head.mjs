// 実装レビュー 3C-01〜04 の測り直し（設計書 付録 B.16・G.13）。音の頭を探す範囲、「減らない」の上限、0.4 mm のつながり。
// 使い方: cd prototypes/phase1; node --import ./hooks.mjs ../phase3/review/head.mjs range|bound|seam
import { ceilingOf, createRun, parseInstrument, peakOf, renderSound } from '../../../src/engine/index.ts';
import { giveOf } from '../../../src/engine/wire.ts';
import { voicesIn } from '../../../src/engine/run.ts';
const RATE = 48_000, [what = 'range'] = process.argv.slice(2);
const runOf = (body) => { const r = parseInstrument({ format: 'acoustic-lens-instrument', version: 1, name: 'x', bodies: [body] }); if (!r.ok) throw new Error(JSON.stringify(r)); return createRun(r.instrument); };
const wire = ({ at = 23, ...rest } = {}) => ({ type: 'string', length: 0.65, tension: 80.65, diameter: 1, stiffness: 207, decay: 4, damping: 0.06, pluck: { at, height: 3 }, ...rest });
const headIn = (samples) => samples.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
const db = (a, b) => 20 * Math.log10(a / b);
function* combine(lists) { const [[key, values], ...rest] = Object.entries(lists); for (const v of values) if (rest.length === 0) yield { [key]: v }; else for (const more of combine(Object.fromEntries(rest))) yield { [key]: v, ...more }; }

if (what === 'range') {
  const planned = (run, body) => (body.stiffness === null ? Math.ceil((2 / run.bodies[0].fundamental) * RATE) : RATE);
  for (const body of [wire({ length: 0.2882, tension: 150, diameter: 0.41, decay: null }), wire({ length: 0.2, tension: 150, diameter: 0.41, stiffness: null, decay: null, at: 6.75 })]) {
    const run = runOf(body), head = headIn(renderSound(run, 0, planned(run, body)));
    console.log('Codex の例', body.length, body.stiffness, '決めた範囲の頭', head, 'peakOf', peakOf(run), `${db(peakOf(run), head).toFixed(3)} dB`);
  }
  let [count, off, worst] = [0, 0, 0];
  for (const c of combine({ stiffness: [207, null], diameter: [0.41, 0.6, 1, 1.2], length: [0.2, 0.3, 0.65, 1.5], tension: [20, 80.65, 150], decay: [null, 4], at: [5, 23, 50] })) {
    if (c.stiffness !== null && c.decay !== null) continue;
    const body = wire(c), run = runOf(body), head = headIn(renderSound(run, 0, planned(run, body))), d = db(peakOf(run), head);
    count++; if (d !== 0) off++; if (d > worst) { worst = d; console.log('  違い', JSON.stringify(c), d.toFixed(3)); }
  }
  console.log(`${count} とおりのうち、違うもの ${off}、いちばん大きい違い ${worst.toFixed(3)} dB`);
}
if (what === 'bound') {
  let [count, over, most] = [0, 0, 0];
  for (const c of combine({ diameter: [0.4, 1, 1.2], length: [0.2, 0.65, 1.5], tension: [20, 80.65, 150], at: [5, 23, 50] })) {
    const run = runOf(wire({ ...c, decay: null })), top = ceilingOf(run);
    const head = headIn(renderSound(run, 0, 4 * RATE)); count++;
    if (head > top) { over++; most = Math.max(most, head / top - 1); console.log('  越える', JSON.stringify(c), head / top - 1); }
  }
  console.log(`${count} とおりのうち、越えるもの ${over}、いちばん多くて ${most}`);
}
if (what === 'seam') {
  const spectrumAt = (samples, hertz) => { let [re, im] = [0, 0]; const m = samples.length; for (let i = 0; i < m; i++) { const w = 0.35875 - 0.48829 * Math.cos((2 * Math.PI * i) / (m - 1)) + 0.14128 * Math.cos((4 * Math.PI * i) / (m - 1)) - 0.01168 * Math.cos((6 * Math.PI * i) / (m - 1)), a = (2 * Math.PI * hertz * i) / RATE; re += w * samples[i] * Math.cos(a); im += w * samples[i] * Math.sin(a); } return Math.hypot(re, im); };
  for (const [decay, at] of [[null, 5], [4, 5], [4, 23]]) for (const [length, tension] of [[1.5, 20], [0.65, 80.65], [0.2, 150]]) {
    const old = runOf({ type: 'string', length, tension, density: 0.986, decay, damping: 0.06, pluck: { at, height: 3 } }), body = voicesIn(old)[0].body, f = body.fundamental;
    const fresh = createRun({ name: 'x', bodies: [{ ...body, start: [], wire: { bend: 0, ideal: f, at: at / 100, height: 0.003, give: giveOf(0, at / 100) } }] });
    const [a, b] = [old, fresh].map((run) => renderSound(run, 4800, Math.ceil((24 / f) * RATE)));
    const sizes = []; for (let n = 1; n * f < 10_000; n++) if (Math.abs(Math.sin(n * Math.PI * at / 100)) >= 0.6) sizes.push([n, spectrumAt(a, n * f), spectrumAt(b, n * f)]);
    const first = sizes[0][2], strong = sizes.filter(([, , y]) => db(y, first) > -60).map(([n, x, y]) => [n, db(x, y)]);
    const [n, d] = strong.reduce((w, e) => (Math.abs(e[1]) > Math.abs(w[1]) ? e : w));
    console.log(`減り方 ${decay} 位置 ${at}% 長さ ${length} 張力 ${tension}: 強い倍音 ${strong.length} 個（${strong.at(-1)[0]} まで）、いちばんの差 ${n} 倍音 ${d.toFixed(4)} dB`);
  }
}
