// 開管を息が通り抜ける分(流れの片寄り)が、粒の動きに比べてどれだけか
import { blow, ringAt } from './breath.mjs';
for (const [left, P, own] of [['open', 60], ['open', 100], ['open', 200], ['open', 500], ['open', 1200], ['closed', 100], ['closed', 1200], ['open', 1200, { length: 1.5, decay: null }], ['open', 200, { length: .2, decay: .5 }]]) {
  const r = blow({ left, length: .39, decay: .5, ...own }, P), a = Math.round(1.5 / r.dt), b = Math.round(1.98 / r.dt); let m = 0, top = 0, q = 0; for (let t = a; t < b; t++) { m += r.v[t]; top = Math.max(top, Math.abs(r.v[t])); q += r.q[t]; } m /= b - a;
  const lap = Math.floor(1.9 / r.dt / r.b.L), w = ringAt(r, lap); let s = 0, big = 0; for (const x of w) { s += x; big = Math.max(big, Math.abs(x)); }
  console.log(left, P, JSON.stringify(own ?? {}), `口の流れの頭 ${top.toFixed(3)} m/s、片寄り ${m.toExponential(2)} m/s (${(m / top * 100).toFixed(2)}%)、2 秒で ${(m * 2000).toFixed(1)} mm、管の中の音圧の頭(片道) ${(big * 1.402 * 101325).toFixed(0)} Pa、輪の平均から ${(s / w.length * 2 * 343.2).toExponential(2)} m/s`);
}
