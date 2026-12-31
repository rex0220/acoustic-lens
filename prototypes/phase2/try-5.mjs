// 計算の時間。blow.mjs と同じ式を、控えを 1 本の配列にまとめ、内側のくり返しから場合分けを除いたもの。値が同じかも見る
import { AIR, compile, kernel, PIPE } from '../phase0/model.mjs';
import { blow, JET } from './blow.mjs';
const G = AIR.gamma * AIR.p;
function fast(pipe, P) {
  const j = JET, b = compile({ ...PIPE, ...pipe }), { N, L, R, dt, c, V, lng } = b, rho = G / c ** 2, stop = Math.ceil((j.blow + j.rise) / dt), laps = Math.ceil(stop / L);
  const h = [], K = new Float64Array(L); for (let a = 0; a <= L; a++) { const g = Math.exp(lng * a / L); h.push(kernel(V * a / L).map(v => v * g)); }
  for (let a = 1; a < L; a++) K[a] = (h[a][a] ?? 0) + R * (h[a][L - a] ?? 0);
  let near = 0; while (near + 1 < L / 2 && Math.abs(K[near + 1]) > 1e-15) near++; let far = L; while (far - 1 > near && Math.abs(K[far - 1]) > 1e-15) far--;
  const n = laps * L, q = new Float64Array(n), v = new Float64Array(n), S1 = new Float64Array(n + 1), S2 = new Float64Array(n + 1), rings = new Float64Array((laps + 1) * L), X = new Float64Array(3 * L), Y = new Float64Array(3 * L);
  const dd = 4 / Math.PI * Math.sqrt(2 * j.height * j.window), gain = Math.exp(j.grow * j.window / j.height) * j.height * j.ratio, aw = (j.vena / j.ratio) ** 2, k0 = rho * dd * j.half / j.window / dt, s = x => .5 - .5 * Math.cos(Math.PI * x);
  const at = d => { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return S2[f] + g * S1[f] + g * (g + 1) / 2 * v[f]; };
  let old = 0;
  for (let m = 0; m < laps; m++) {
    const t0 = m * L, W = rings.subarray(t0, t0 + L);
    for (let i = 0; i < L; i++) { X[i] = X[2 * L + i] = R * W[i]; X[L + i] = W[i]; }
    for (let i = 0; i < L; i++) {
      const t = t0 + i, w = h[i + 1], p = 2 * L - 1 - i; let A = 0;
      for (let k = w.length - 1; k > 0; k--) A += w[k] * (X[p - k] + X[p + k]);
      A = R * (A + w[0] * X[p]);
      for (let a = Math.min(near, i); a > 0; a--) A += K[a] * q[t - a];
      for (let a = far; a <= i; a++) A += K[a] * q[t - a];
      let src = 0; const time = t * dt;
      if (t < stop) { const up = Math.min(1, time / j.rise), down = Math.min(1, Math.max(0, (j.blow + j.rise - time) / j.rise)), U = Math.sqrt(2 * P * s(up) * s(down) / rho); if (U > 0) { const T = j.window / (j.slow * U) / dt, past = (at(t) - 2 * at(t - T) + at(t - 2 * T)) / (T * T), now = U * Math.tanh((gain / U * past - j.offset) / j.half); src = k0 * (now - old); old = now; } }
      const D = src + 2 * G * A, x = aw * (Math.sqrt(c * c + 2 * Math.abs(D) / (rho * aw)) - c), y = D < 0 ? -x : x;
      v[t] = y; q[t] = y / c - 2 * A; S1[t + 1] = S1[t] + y; S2[t + 1] = S2[t] + S1[t + 1];
    }
    const w = h[L], M = w.length - 1;
    for (let i = 0; i < L; i++) { const p = L + i; let r = 0; for (let k = M; k > 0; k--) r += w[k] * (X[p - k] + X[p + k]); Y[L + i] = R * (r + w[0] * X[p]); Y[i] = 0; Y[2 * L + i] = 0; }
    for (let i = 0; i < L; i++) { const u = h[L - 1 - i], z = q[t0 + i], p = 2 * L - 1 - i; for (let k = u.length - 1; k > 0; k--) { const e = z * u[k]; Y[p + k] += e; Y[p - k] += e; } Y[p] += z * u[0]; }
    const O = rings.subarray(t0 + L, t0 + 2 * L); for (let i = 0; i < L; i++) O[i] = Y[L + i] + R * (Y[i] + Y[2 * L + i]);
  }
  return { q, v, M: h[L].length - 1, L, n };
}
fast({}, 100); fast({ length: 1 }, 100); // 温める
for (const [name, pipe, P] of [['標準の開管', {}, 100], ['標準の閉管', { left: 'closed' }, 100], ['0.2 m 0.2 秒', { length: .2, decay: .2 }, 300], ['0.2 m 10 秒', { length: .2, decay: 10 }, 300], ['1 m 0.2 秒', { length: 1, decay: .2 }, 300], ['1.5 m 0.2 秒', { length: 1.5, decay: .2 }, 1200], ['1.5 m 0.5 秒', { length: 1.5, decay: .5 }, 1200], ['1.5 m 2 秒', { length: 1.5, decay: 2 }, 1200], ['1.5 m 10 秒', { length: 1.5, decay: 10 }, 1200]]) {
  const ms = [], r0 = blow(pipe, P); let r; for (let i = 0; i < 5; i++) { const t = performance.now(); r = fast(pipe, P); ms.push(performance.now() - t); }
  let gap = 0, top = 0; for (let t = 0; t < r0.stop; t++) { gap = Math.max(gap, Math.abs(r.v[t] - r0.v[t])); top = Math.max(top, Math.abs(r.v[t])); }
  console.log(name.padEnd(12), '刻み', r.n, 'M', r.M, '時間', ms.sort((a, b) => a - b).map(v => v.toFixed(0)).join(' '), 'ms  もとの式との差', gap.toExponential(1), '/', top.toFixed(3));
}
