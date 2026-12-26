// 理論との比べ。1) 損失 0 の大きさ 2) 高さ 3) 減り方
import { STRING, PIPE, compile, tone, cents, energy } from './model.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o });
let worst = [0], nul = 0;
for (const [L, T] of [[1.5, 20], [1.5, 150], [.65, 80.65], [.325, 80.65], [.2, 20], [.2, 150]]) for (const at of [.05, .1, .2, .23, 1 / 3, .5]) {
  const b = S({ length: L, tension: T, decay: null, at }), W = 32 * b.tau;
  const A = [], Q = []; for (let n = 1; n <= 12; n++) { A.push(tone([b], n * b.f1, 0, W).size); Q.push(T * 2 * .003 * Math.abs(Math.sin(n * Math.PI * at)) / (n * Math.PI * L * at * (1 - at))); }
  const m = Math.max(...Q); A.forEach((v, i) => { const e = Math.abs(v - Q[i]) / m; if (e > worst[0]) worst = [e, `L=${L} T=${T} at=${at.toFixed(2)} n=${i + 1}`]; if (Q[i] / m < 1e-9) nul = Math.max(nul, v / m); });
}
console.log('損失0の弦 1〜12倍音: 理論との差の最大', worst[0].toExponential(1), worst[1], ' 消えるはずの倍音の最大', (20 * Math.log10(nul)).toFixed(0), 'dB');
// 高さと減り方: 16 往復の窓を 1 往復ずらして、位相の進みと小さくなり方を見る
function line(b, n) {
  const W = 32 * b.tau, D = 2 * b.tau * (b.closed ? 2 : 1), a = 4 * b.tau, f = n * b.f1, p = tone([b], f, a, a + W), q = tone([b], f, a + D, a + D + W);
  let ph = q.phase - p.phase; ph -= 2 * Math.PI * Math.round(ph / (2 * Math.PI)); const k = D / (2 * b.tau), w = n * Math.PI / (b.closed ? 2 * b.N : b.N);
  return { cents: cents(1 + ph / (2 * Math.PI * f * D)), gain: q.size / p.size, want: (b.g * Math.exp(-b.V * (1 - Math.cos(w)))) ** k, cycles: 3 * f * D / -Math.log10((b.g * Math.exp(-b.V * (1 - Math.cos(w)))) ** k) };
}
for (const [n, b] of [['弦 標準', S({})], ['弦 47Hz 4秒', S({ length: 1.5, tension: 20 })], ['弦 47Hz 1秒', S({ length: 1.5, tension: 20, decay: 1 })], ['弦 47Hz 0.2秒', S({ length: 1.5, tension: 20, decay: .2 })], ['弦 975Hz 1秒', S({ length: .2, tension: 150, decay: 1 })], ['開管 標準', P({})], ['閉管 標準', P({ left: 'closed' })], ['開管1.5m 0.5秒', P({ length: 1.5 })], ['開管1.5m 0.2秒', P({ length: 1.5, decay: .2 })], ['閉管1.5m 0.2秒', P({ length: 1.5, decay: .2, left: 'closed' })], ['開管0.2m 0.2秒', P({ length: .2, decay: .2 })]]) {
  const r = [1, 2, 3, 5, 7, 9, 11, 12].filter(k => (!b.closed || k % 2) && (b.closed || !b.string || k !== 13)).map(k => { const l = line(b, k); return `${k}:${l.cents.toFixed(2)}(${l.cycles.toFixed(0)}回,減り${(100 * (Math.log(l.gain) / Math.log(l.want) - 1)).toFixed(1)}%)`; });
  console.log(n.padEnd(14), `V=${b.V.toFixed(1)}`, r.join(' '));
}
