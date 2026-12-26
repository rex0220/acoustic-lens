// 理論との比べ。どれも、聴く音そのものから測る。1) 損失 0 の大きさ 2) 高さと減り方
import { STRING, PIPE, compile, heard, measured, harmonics, listen, upto } from './model.mjs';
const S = o => compile({ ...STRING, ...o }), P = o => compile({ ...PIPE, ...o });
let worst = [0], nul = 0, both = 0;
for (const [L, T] of [[1.5, 20], [1.5, 150], [.65, 80.65], [.325, 80.65], [.2, 20], [.2, 150]]) for (const at of [.05, .1, .2, .23, 1 / 3, .5]) {
  const b = S({ length: L, tension: T, decay: null, at }), A = heard([b]), B = harmonics([b], 0), Q = upto(12).map(n => T * 2 * .003 * Math.abs(Math.sin(n * Math.PI * at)) / (n * Math.PI * L * at * (1 - at))), m = Math.max(...Q);
  A.forEach((v, i) => { const e = Math.abs(v - Q[i]) / m; if (e > worst[0]) worst = [e, `L=${L} T=${T} at=${at.toFixed(2)} n=${i + 1}`]; both = Math.max(both, Math.abs(v - B[i]) / m); if (Q[i] / m < 1e-9) nul = Math.max(nul, v / m); });
}
console.log('損失0の弦 1〜12倍音: 理論との差の最大', worst[0].toExponential(1), worst[1], ' 消えるはずの倍音の最大', (20 * Math.log10(nul)).toFixed(0), 'dB  波から求めた値と聴く音から測った値の差', both.toExponential(1));
for (const [n, b] of [['減らない開管', P({ decay: null })], ['減らない閉管', P({ decay: null, left: 'closed' })]]) { const A = listen([b], upto(12).map(k => k * b.f1), b.P * b.dt + 2 * b.tau, 32 * b.tau).map(v => v.size), B = harmonics([b], 0), m = Math.max(...B); console.log(n, '波からと聴く音からの差の最大', Math.max(...A.map((v, i) => Math.abs(v - B[i]) / m)).toExponential(1)); }
for (const [n, b] of [['弦 標準', S({})], ['弦 47Hz 1秒', S({ length: 1.5, tension: 20, decay: 1 })], ['弦 975Hz 1秒', S({ length: .2, tension: 150, decay: 1 })], ['開管 標準', P({})], ['閉管 標準', P({ left: 'closed' })], ['開管 1.5m 0.5秒', P({ length: 1.5 })], ['開管 1.5m 0.2秒', P({ length: 1.5, decay: .2 })], ['閉管 1.5m 0.2秒', P({ length: 1.5, decay: .2, left: 'closed' })]]) {
  const ns = b.closed ? [1, 3, 5, 7, 9, 11] : [1, 2, 3, 5, 7, 9, 11, 12], r = measured(b, ns); console.log(n.padEnd(14), r.map((v, i) => `${ns[i]}:${v.cents.toFixed(3)}(減り${(100 * (v.rate / v.want - 1)).toFixed(1)}%)`).join(' '));
}
