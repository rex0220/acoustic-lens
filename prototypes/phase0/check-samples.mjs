// 4 つの実験の倍音と、両端・元の形・エネルギー
import { STRING, PIPE, compile, harmonics, heard, show, centroid, center, dB, loop, displacement, energy, smoothing } from './model.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o });
console.log('倍音 1〜12。上: 鳴り始めの波から / 下: 鳴り始めの 16 往復の聴く音から');
for (const [n, b] of [['弦23%', S({})], ['弦10%', S({ at: .1 })], ['弦50%', S({ at: .5 })], ['開管', P({})], ['閉管', P({ left: 'closed' })]]) {
  const a = harmonics(b, 0), h = heard([b]);
  console.log(n.padEnd(5), `f1=${b.f1.toFixed(2)} N=${b.N} P=${b.P} 刻み=${(b.dt * 1e6).toFixed(2)}µs V=${b.V.toFixed(2)} M=${smoothing(b, b.L).length - 1} 1往復の残り=${Math.exp(b.lng).toFixed(5)}`);
  console.log('     ', show(a), `重心 ${centroid(a, b.f1).toFixed(0)}`); console.log('     ', show(h), `重心 ${centroid(h, b.f1).toFixed(0)}`);
}
for (const [n, b, per] of [['弦', S({ decay: null }), 1], ['開管', P({ decay: null }), 1], ['閉管', P({ decay: null, left: 'closed' }), 2]]) {
  const same = (t, u) => { const a = loop(b, t), z = loop(b, u); return a.every((v, i) => Object.is(v, z[i])); }, E0 = energy(b, b.P); let back = true, one = true, dE = 0;
  for (let k = 0; k <= b.L; k += 9) { back &&= same(b.P + k, b.P + k + per * b.L); one &&= same(b.P + k, b.P + k + b.L); }
  for (let i = 0; i <= 50; i++) dE = Math.max(dE, Math.abs(energy(b, b.P + Math.round((b.last - b.P) * i / 50)) / E0 - 1));
  console.log(`減らない${n}: 1往復で元に戻る=${one} ${per}往復で=${back}(Object.is) エネルギー=${(E0 * 1e3).toPrecision(4)}mJ 10秒の変化=${dE.toExponential(1)}`);
}
for (const [n, b] of [['減らない弦', S({ decay: null })], ['標準の弦', S({})], ['弦 1.5m 20N 1秒 5%', S({ length: 1.5, tension: 20, decay: 1, at: .05 })]]) {
  let e = 0, m = 0, w = 0; for (let t = 0; t < 4 * b.N; t++) { const d = displacement(b, t); for (let i = 0; i <= b.N; i++) m = Math.max(m, Math.abs(d.plus[i] + d.minus[i])); e = Math.max(e, Math.abs(d.plus[0] + d.minus[0]), Math.abs(d.plus[b.N] + d.minus[b.N])); }
  const p = displacement(b, 0), q = displacement(b, b.L); for (let i = 0; i <= b.N; i++) w = Math.max(w, Math.abs(p.plus[i] + p.minus[i] - q.plus[i] - q.minus[i])); console.log(n, '両端の動き/最大', (e / m).toExponential(1), ' 1往復後の形の違い/高さ', (100 * w / b.d.height).toFixed(2) + '%');
}
const b = S({}); for (const k of [0, 2, 4, 8, 12, 16]) { const d = displacement(b, k * b.N / 8), f = q => [0, .125, .25, .375, .5, .625, .75, .875, 1].map(u => (1e3 * q(Math.round(u * b.N)) + 0).toFixed(2).replace('-0.00', '0.00').padStart(6)).join(''); console.log(`${k}/8`.padEnd(5), '形', f(j => d.plus[j] + d.minus[j]), ' 行き', f(j => d.plus[j]), ' 帰り', f(j => d.minus[j])); }
console.log('弦の残りのエネルギー(往復 0,1,2,10,100)', [0, 1, 2, 10, 100].map(k => (100 * energy(b, b.L * k) / energy(b, 0)).toFixed(1) + '%').join(' '));
// 高さの違う弦 2 本(220 Hz と 440 Hz)。1 本ずつ出すので、順を入れ替えても同じ。0 dB は、2 本の中でいちばん大きい倍音
for (const o of [[.65, .325], [.325, .65]]) { const two = o.map(length => S({ length })), v = dB(two.flatMap(q => harmonics(q, 0))); console.log('弦2本', two.map((q, i) => `${q.f1.toFixed(0)}Hz ${v.slice(12 * i, 12 * i + 4).map(x => x.toFixed(0)).join(' ')}`).join(' / '), `重心 ${center(two).toFixed(1)}`); }
// 早く減る管では、いまの波の成分と、聴く音から測ったものが大きく違う
{ const q = P({ length: 1.5, celsius: -10, radius: .02, correction: true, decay: .2 }), a = harmonics(q, 0), h = heard([q]); console.log('いちばん減る開管', show(a), `重心 ${centroid(a, q.f1).toFixed(0)}`); console.log('      聴く音    ', show(h), `重心 ${centroid(h, q.f1).toFixed(0)}`); }
