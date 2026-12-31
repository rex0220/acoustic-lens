// 息が足す分と、失われる分(口での渦と、管の減り)が、続いている間は釣り合うか。1 秒あたり、マイクロワット。管の太さは半径 10 mm(標準)。
import { blow, pitch, ringAt } from './breath.mjs'; import { cellsOf } from './fast.mjs';
const S = Math.PI * .01 ** 2, G = 1.402 * 101325;
for (const [left, P] of [['open', 100], ['open', 500], ['closed', 100], ['closed', 500]]) { const r = blow({ left, length: .39, decay: .5 }, P, { cells: cellsOf({ length: .39 }), exact: true }), { b, q, v } = r, at = m => ringAt(r, m).reduce((s, x) => s + x * x, 0) * G * S * b.dx, hi = Math.floor(1.98 / r.dt / b.L), lo = hi - 60; let put = 0;
  // 口に入る波 q が、輪のエネルギーを増やす分: (A + q)^2 − A^2、A は口に着いた波。v = c(2A + q) なので A = (v/c − q)/2
  for (let t = lo * b.L; t < hi * b.L; t++) { const A = (v[t] / b.c - q[t]) / 2; put += ((A + q[t]) ** 2 - A ** 2) * G * S * b.dx; } const sec = (hi - lo) * b.L * r.dt; console.log(left, P, `口で管に入る ${(put / sec * 1e6).toFixed(1)}、管の中で失われる ${((put - (at(hi) - at(lo))) / sec * 1e6).toFixed(1)}、管にたまっている ${(at(hi) * 1e6).toFixed(1)} µJ → 減りの式から ${(at(hi) * 2 * b.sigma * 1e6).toFixed(1)} 以上`); }
