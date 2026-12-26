// 範囲の端どうしの組み合わせ
import { STRING, PIPE, compile, extend, energy, displacement } from './model.mjs';
const defs = [];
for (const length of [.2, .65, 1.5]) for (const tension of [20, 150]) for (const decay of [.2, .5, 1, 10, null]) for (const at of [.05, .5]) defs.push({ ...STRING, length, tension, decay, at });
for (const length of [.2, 1.5]) for (const celsius of [-10, 40]) for (const radius of [.005, .02]) for (const correction of [true, false]) for (const left of ['open', 'closed']) for (const decay of [.2, 10, null]) defs.push({ ...PIPE, length, celsius, radius, correction, left, decay });
const st = { n: 0, gMax: 0, mn: [0], pn: [0], Nmin: 1e9, Nmax: 0, rate: [1e9, 0], up: [0], slow: [0], V: 0, f: [1e9, 0], bad: 0 }, endMove = {}; const mx = (k, v, d) => { if (v > st[k][0]) st[k] = [v, JSON.stringify(d)]; };
for (const d of defs) {
  const b = compile(d); st.n++; st.gMax = Math.max(st.gMax, b.g); mx('mn', b.M / b.N, d); mx('pn', b.pulse / b.N, d); st.Nmin = Math.min(st.Nmin, b.N); st.Nmax = Math.max(st.Nmax, b.N); st.V = Math.max(st.V, b.V);
  st.rate = [Math.min(st.rate[0], 1 / b.dt), Math.max(st.rate[1], 1 / b.dt)]; st.f = [Math.min(st.f[0], b.f1), Math.max(st.f[1], b.f1)];
  const t0 = performance.now(); extend(b, b.last + 2 * b.N); mx('slow', performance.now() - t0, d);
  let s = 0; for (const v of b.x) s += v; if (!Number.isFinite(s)) st.bad++;
  const from = b.string ? 0 : b.pulse, E0 = energy(b, from); let p = E0; for (let i = 1; i <= 300; i++) { const e = energy(b, from + i); mx('up', (e - p) / E0, d); p = e; } for (let t = from + 300; t < b.last; t += Math.ceil(b.last / 60)) { const e = energy(b, t); mx('up', (e - p) / E0, d); p = e; }
  if (b.string) { let m = 0; for (let t = 0; t < 6 * b.N; t += Math.ceil(b.N / 24)) { const q = displacement(b, t); m = Math.max(m, Math.abs(q.plus[b.N] + q.minus[b.N]) / d.height); } const k = `${d.decay}秒`; endMove[k] = Math.max(endMove[k] ?? 0, m); }
}
console.log(st); console.log('右の端の動き / 引っぱった高さ の最大', Object.fromEntries(Object.entries(endMove).map(([k, v]) => [k, v.toFixed(4)])));
