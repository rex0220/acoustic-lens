// 4 つの実験の倍音と、両端・元の形・エネルギー
import { STRING, PIPE, compile, spectrum, show, state, displacement, energy, dB } from './model.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o });
for (const [n, b] of [['弦23%', S({})], ['弦20%', S({ at: .2 })], ['弦10%', S({ at: .1 })], ['弦50%', S({ at: .5 })], ['開管', P({})], ['閉管', P({ left: 'closed' })]]) {
  const a = spectrum([b]), e = a.map(v => v * v), cen = e.reduce((s, v, i) => s + v * b.f1 * (i + 1), 0) / e.reduce((s, v) => s + v);
  console.log(n.padEnd(5), `f1=${b.f1.toFixed(2)} N=${b.N} 刻み=${(b.dt * 1e6).toFixed(2)}µs V=${b.V.toFixed(2)} M=${b.M} g=${b.g.toFixed(5)}`, show(a), `重心 ${cen.toFixed(0)}`);
}
for (const [n, o, mk, per] of [['弦', { decay: null }, S, 1], ['開管', { decay: null }, P, 1], ['閉管', { decay: null, left: 'closed' }, P, 2]]) {
  const b = mk(o), N = b.N, t0 = b.string ? 0 : b.pulse, a = state(b, t0), z = state(b, t0 + 2 * N * per), h = state(b, t0 + 2 * N);
  const same = (p, q) => p.right.every((v, i) => v === q.right[i]) && p.left.every((v, i) => v === q.left[i]);
  let end = 0, big = 0, E0 = energy(b, t0), dE = 0; for (let t = t0; t < t0 + 4 * N; t += 3) { const d = displacement(b, t); big = Math.max(big, ...d.plus.map((v, i) => Math.abs(v + d.minus[i]))); end = Math.max(end, b.string || b.closed ? Math.abs(d.plus[0] + d.minus[0]) : 0, b.string ? Math.abs(d.plus[N] + d.minus[N]) : 0); }
  for (let t = t0; t <= b.last; t += Math.round(b.last / 50)) dE = Math.max(dE, Math.abs(energy(b, t) / E0 - 1));
  console.log(`減らない${n}: 1往復で同じ=${same(a, h)} ${per}往復で同じ=${same(a, z)} 固定端の動き/最大=${(end / big).toExponential(1)} 最大の変位=${(big * 1e3).toFixed(4)}mm エネルギー=${(E0 * 1e3).toPrecision(4)}mJ 10秒の変化=${dE.toExponential(1)}`);
}
const b = S({}); for (const k of [0, 2, 4, 8, 12, 16]) { const d = displacement(b, k * b.N / 8), f = q => [0, .125, .25, .375, .5, .625, .75, .875, 1].map(u => (1e3 * q(Math.round(u * b.N))).toFixed(2).padStart(6)).join(''); console.log(`${k}/8`.padEnd(5), '形', f(j => d.plus[j] + d.minus[j]), ' 行き', f(j => d.plus[j]), ' 帰り', f(j => d.minus[j])); }
