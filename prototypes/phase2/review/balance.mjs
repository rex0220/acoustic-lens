// 2A-05: 測る区間を「鳴っている音の 8 周期」（刻みに丸める）にして、区間の両端の輪を求め、息が押す分・口の渦・管の中の損失を別々に求める
import { run, pitch, rms, ringAt, G } from './common.mjs';
import { kernel } from '../../phase0/model.mjs';
const left = process.argv[2], S = Math.PI * 1e-4;
export function ringOf(r, t) { const { b, q } = r, L = b.L, m = Math.floor(t / L), i = t - m * L, w = ringAt(r, m), h = a => { const g = Math.exp(b.lng * a / L); return kernel(b.V * a / L).map(x => x * g); }, out = new Float64Array(L), put = (p, x) => { const laps = Math.floor(p / L); out[p - laps * L] += (laps % 2 ? b.R : 1) * x; };
  const hi = h(i); for (let s = 0; s < L; s++) { put(s + i, w[s] * hi[0]); for (let k = 1; k < hi.length; k++) { put(s + i + k, w[s] * hi[k]); put(s + i - k, w[s] * hi[k]); } }
  for (let a = 0; a < i; a++) { const u = h(i - 1 - a), z = q[m * L + a]; put(i - 1 - a, z * u[0]); for (let k = 1; k < u.length; k++) { put(i - 1 - a + k, z * u[k]); put(i - 1 - a - k, z * u[k]); } } return out; }
let check = 0, rows = [];
for (const length of [.2, .39, .65, 1]) for (const decay of [.2, .5, 2, 10, null]) for (const P of [100, 200, 500, 1200]) {
  const r = run({ left, length, decay }, P), h = pitch(r), base = h.f / h.n, end = Math.round(1.98 / r.dt), from = end - Math.round(8 / base / r.dt), z = rms(r, from * r.dt, 1.98), z0 = rms(r, from * r.dt - .2, 1.78); if (z < .01) continue;
  const { b } = r, k = G * S * b.dx, E = w => w.reduce((s, x) => s + x * x, 0) * k, [w1, w2] = [ringOf(r, from), ringOf(r, end)];
  if (!check++) { const m = 5, t = m * b.L; console.log('輪の求め方の確かめ', Math.max(...ringOf(r, t + b.L - 0).map((x, i) => Math.abs(x - ringAt(r, m + 1)[i]))).toExponential(1)); }
  let net = 0, vort = 0; for (let t = from; t < end; t++) { const A = (r.v[t] / b.c - r.q[t]) / 2; net += ((A + r.q[t]) ** 2 - A * A) * k; vort += .5 * r.rho * Math.abs(r.v[t]) ** 3 / r.aw * r.dt * S; }
  // 管の中の損失を、倍音ごとのエネルギーと減る速さから（足す分とは別の道）。1 周期の中の 8 か所の平均
  let pipe = 0; for (let j = 0; j < 8; j++) { const w = ringOf(r, end - Math.round(j / 8 / base / r.dt)), L = b.L; for (let q = 0; q < L; q++) { const g = (b.closed ? Math.PI * (2 * q + 1) : 2 * Math.PI * q) / L, x = -2 * (b.lng - b.V * (1 - Math.cos(g))) / (L * r.dt); let re = 0, im = 0; for (let i = 0; i < L; i++) { re += w[i] * Math.cos(g * i); im -= w[i] * Math.sin(g * i); } pipe += (re * re + im * im) / L * k * x / 8; } }
  const sec = (end - from) * r.dt, fed = (net + vort) / sec, lost = vort / sec + pipe; rows.push({ id: `${length}m ${decay}s ${P}Pa n${h.n}`, g: z / z0, fed, lost, vort: vort / sec, pipe, rise: (E(w2) - E(w1)) / sec });
}
const f = x => (x * 1e6).toFixed(1); const std = rows.filter(x => x.id.startsWith('0.39m 0.5s')); for (const x of std) console.log(left, x.id, `息が押す ${f(x.fed)} = 口の渦 ${f(x.vort)} + 管の中 ${f(x.pipe)}（差 ${(100 * (x.fed - x.lost) / x.fed).toFixed(2)}%）`);
const s = rows.filter(x => Math.abs(x.g - 1) < .005); console.log(left, `続いている ${s.length} とおり、差の最大 ${(100 * Math.max(...s.map(x => Math.abs(x.fed - x.lost) / x.fed))).toFixed(2)}%`, s.sort((a, b) => Math.abs(b.fed - b.lost) / b.fed - Math.abs(a.fed - a.lost) / a.fed).slice(0, 4).map(x => `${x.id} ${(100 * (x.fed - x.lost) / x.fed).toFixed(2)}%`).join('、'));
const o = rows.filter(x => Math.abs(x.g - 1) >= .005); console.log(' 変わっている途中', o.map(x => `${x.id} ×${x.g.toFixed(3)} 差 ${(100 * (x.fed - x.lost) / x.fed).toFixed(1)}%`).join('、'));
