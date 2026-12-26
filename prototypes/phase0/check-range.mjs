// DEF-07 の範囲の端どうしの組み合わせ
import { STRING, PIPE, compile, loop, energy, displacement, smoothing, measured, part, cents, harmonics, evens, AIR } from './model.mjs';
const defs = [];
for (const length of [.2, 1.5]) for (const tension of [20, 150]) for (const decay of [1, 10, null]) for (const at of [.05, .5]) defs.push({ ...STRING, length, tension, decay, at });
for (const length of [.2, 1.5]) for (const celsius of [-10, 40]) for (const radius of [.005, .02]) for (const correction of [true, false]) for (const left of ['open', 'closed']) for (const decay of [.2, 10, null]) defs.push({ ...PIPE, length, celsius, radius, correction, left, decay });
const st = { N: [1e9, 0], rate: [1e9, 0], hz: [1e9, 0], V: [0], M: [0], ML: [0], P: [0], G: [-9], up: [-9], end: [0], wave: [0], one: [0], high: [0], closedEven: [-999], jump: [0], bad: 0 };
const name = d => `${d.kind} ${d.left ?? ''} ${d.length}m ${d.tension ?? d.celsius} ${d.decay}秒 ${d.at ?? `r${d.radius * 1e3} ${d.correction}`}`, mx = (k, v, d) => { if (v > st[k][0]) st[k] = [v, name(d)]; }, mm = (k, v) => { st[k] = [Math.min(st[k][0], v), Math.max(st[k][1], v)]; };
for (const d of defs) {
  const b = compile(d), M = smoothing(b, b.L).length - 1; mm('N', b.N); mm('rate', 1 / b.dt); mm('hz', b.f1); mx('V', b.V, d); mx('M', M, d); mx('ML', M / b.L, d); mx('P', b.P / b.N, d); mx('G', b.lng, d);
  const t0 = performance.now(), last = loop(b, b.last); mx('jump', performance.now() - t0, d); if (!last.every(Number.isFinite)) st.bad++;
  const E0 = energy(b, b.P); let p = E0; for (let i = 1; i <= 60; i++) { const e = energy(b, b.P + i * 7); mx('up', (e - p) / E0, d); p = e; } for (let i = 1; i <= 20; i++) { const u = loop(b, Math.round(b.P + 420 + (b.last - b.P - 420) * i / 20)); if (!u.every(Number.isFinite)) st.bad++; const e = energy(b, 0, u); mx('up', (e - p) / E0, d); p = e; }
  if (b.string) for (let t = 0; t < 2 * b.L; t += 37) { const q = displacement(b, t); mx('end', Math.max(Math.abs(q.plus[0] + q.minus[0]), Math.abs(q.plus[b.N] + q.minus[b.N])) / d.height, d); }
  if (d.decay && d.at !== .5) { // 高さ: 波の位相の進みから(1〜12 倍音)と、聴く音から(基音)
    const ns = b.closed ? [1, 3, 5, 7, 9, 11] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], ph = t => { const u = loop(b, t); return ns.map(n => { const q = part(b, u, n); return Math.atan2(q.im, q.re); }); }, D = 13, A = ph(b.P + 5), B = ph(b.P + 5 + D);
    ns.forEach((n, i) => { const w = part(b, new Float64Array(b.L), n).w; let h = B[i] - A[i]; h += 2 * Math.PI * Math.round((w * D - h) / 2 / Math.PI); mx('wave', Math.abs(cents(h / (w * D))), d); });
    const r = measured(b, [1, ...(b.closed ? [3] : [2])]); mx('one', Math.abs(r[0].cents), d); mx('high', Math.abs(r[1].cents), d);
  }
  if (b.closed) mx('closedEven', evens(harmonics([b], 0)), d);
}
console.log(defs.length + '通り'); const L = { N: 'N', rate: '1 秒あたりの刻み', hz: '基音(Hz)', V: 'V', M: 'M', ML: 'M/2N', P: 'P/N', G: '1往復の残りの対数(0 以下なら増えない)', up: 'エネルギーの増加/初め', end: '弦の両端の動き/高さ', wave: '高さのずれ 波から 1〜12 倍音(セント)', one: '高さのずれ 聴く音から 基音', high: '同 2 倍音(閉管は 3)', closedEven: '閉管の偶数倍音(dB)', jump: '鳴り終わりへ初めて移る時間(ms)', bad: '有限でないもの' };
for (const k in L) console.log(L[k].padEnd(28), st[k]);
