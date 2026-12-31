// Phase 2 の要件のための試作(使い捨て)。右の開いた端に息を当てる「笛」。
// 息の式は Terrien ほか(2014, arXiv:1403.7487)の (1) 式。管の中の波と損失は phase0/model.mjs と同じ「輪」。
// 輪の 0 番を、息を当てる端(右の端)から出た直後とする。波は左の端で返り、L = 2N 刻みで戻る。
import { AIR, compile, kernel, PIPE } from '../phase0/model.mjs';
export const JET = { height: 1e-3, window: 4e-3, half: 0.4e-3, offset: 0.1e-3, grow: 0.3, slow: 0.4, vena: 0.6, rise: 0.02, blow: 2, ratio: 5 };
const G = AIR.gamma * AIR.p;

/** 息の強さ(Pa)の時間変化。rise 秒で立ち上がり、blow 秒で止める(同じ形で下がる) */
const breath = (j, P) => t => { const up = Math.min(1, t / j.rise), down = Math.min(1, Math.max(0, (j.blow + j.rise - t) / j.rise)); const s = x => 0.5 - 0.5 * Math.cos(Math.PI * x); return P * s(up) * s(down); };

export function blow(pipe, P, jet = {}, seconds) {
  const j = { ...JET, ...jet }, b = compile({ ...PIPE, ...pipe }), { N, L, R, dt, c, V, lng } = b;
  const rho = G / c ** 2, total = Math.round((seconds ?? j.blow + j.rise + (b.d.decay ?? 1)) / dt), stop = Math.ceil((j.blow + j.rise) / dt);
  const h = Array.from({ length: L + 1 }, (_, a) => { const g = Math.exp(lng * a / L); return kernel(V * a / L).map(v => v * g); });
  const M = h[L].length - 1;
  // 入れた波が、同じ往復の中で 0 番へ及ぼす分
  const K = new Float64Array(L); for (let a = 1; a < L; a++) K[a] = (h[a][a] ?? 0) + R * (h[a][L - a] ?? 0);
  let near = 0; while (near + 1 < L && Math.abs(K[near + 1]) > 1e-15 && near < L / 2) near++;
  let far = L; while (far - 1 > near && Math.abs(K[far - 1]) > 1e-15) far--;
  const q = new Float64Array(total + L), v = new Float64Array(total + L), sum = new Float64Array(total + L + 1), twice = new Float64Array(total + L + 1),  power = new Float64Array(total + L), rings = [];
  const pressure = breath(j, P), dd = 4 / Math.PI * Math.sqrt(2 * j.height * j.window), gain = Math.exp(j.grow * j.window / j.height), aw = (j.vena / j.ratio) ** 2; // 口は管より狭いので、口の中の速さは、管の中の ratio 倍
  let W = new Float64Array(L), X = new Float64Array(3 * L), old = 0;
  for (let t0 = 0; t0 < total; t0 += L) {
    for (let i = 0; i < L; i++) { X[i] = X[2 * L + i] = R * W[i]; X[L + i] = W[i]; }
    rings.push(W);
    for (let i = 0; i < L; i++) {
      const t = t0 + i, w = h[i + 1], p = 2 * L - 1 - i; let A = 0;
      for (let k = w.length - 1; k > 0; k--) A += w[k] * (X[p - k] + X[p + k]);
      A += w[0] * X[p]; A *= R;
      for (let a = 1; a <= near && a <= i; a++) A += K[a] * q[t - a];
      for (let a = far; a <= i; a++) A += K[a] * q[t - a];
      let e = 0;
      if (t < stop) {
        const Pm = pressure(t * dt), U = Math.sqrt(2 * Pm / rho);
        let src = 0;
        if (U > 0) {
          // 息の流れは、速い揺れには付いていけない。口の空気が動かした分が、着くまでの時間 T を真ん中に、いまから 2T 前までの山形に散らばって着くとする
          const T = j.window / (j.slow * U) / dt, S2 = d => { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return twice[f] + g * sum[f] + g * (g + 1) / 2 * v[f]; };
          const past = (S2(t) - 2 * S2(t - T) + S2(t - 2 * T)) / (T * T);
          const now = U * Math.tanh((j.height / U * gain * past * j.ratio - j.offset) / j.half); // 流れの差。息の強さが変わる分も、ここに入る
          src = rho * dd * j.half / j.window * (now - old) / dt; old = now;
        }
        const D = src + 2 * G * A, x = aw * (-c + Math.sqrt(c * c + 2 * Math.abs(D) / (rho * aw))), y = Math.sign(D) * x; // 損失を含めて解く
        v[t] = y; e = y / c - 2 * A; q[t] = e; power[t] = b.S * e * G * y;
      } else { v[t] = 2 * c * A; }
      sum[t + 1] = sum[t] + v[t]; twice[t + 1] = twice[t] + sum[t + 1]; // 和と、和の和
    }
    const Y = new Float64Array(L), w = h[L];
    for (let s = 0; s < L; s++) { const p = L + s; let r = 0; for (let k = M; k > 0; k--) r += w[k] * (X[p - k] + X[p + k]); Y[s] = R * (r + w[0] * X[p]); }
    if (t0 < stop) for (let i = 0; i < L; i++) { const a = L - 1 - i, u = h[a], z = q[t0 + i], m = u.length - 1; if (z) for (let k = -m; k <= m; k++) { let s = a + k, g = 1; if (s < 0) { s += L; g = R; } else if (s >= L) { s -= L; g = R; } Y[s] += g * z * u[Math.abs(k)]; } }
    W = Y;
  }
  return { b, q, v, power, rings, total, stop, M, near, far, rho, dt, j, U: Math.sqrt(2 * P / rho) };
}
/** 聴く音(Pa、1 m 離れた所)。右の端の空気の流れの変化 */
export const sound = r => { const k = r.b.S * r.rho / (4 * Math.PI) / r.dt; return Float64Array.from({ length: r.total }, (_, t) => k * (r.v[t] - (t ? r.v[t - 1] : 0))); };
/** from 秒から W 秒の、周波数 f の大きさと位相(ハン窓) */
export function tone(x, dt, f, from, W) { let re = 0, im = 0, s = 0; const a = Math.round(from / dt), n = Math.round(W / dt); for (let i = 0; i < n; i++) { const w = 1 - Math.cos(2 * Math.PI * (i + .5) / n), p = 2 * Math.PI * f * i * dt; re += w * x[a + i] * Math.cos(p); im -= w * x[a + i] * Math.sin(p); s += w; } return { size: 2 * Math.hypot(re, im) / s, phase: Math.atan2(im, re) }; }
/** f のそばで、いちばん合う周波数。2 つの窓の位相の差から求める */
export function refine(x, dt, f, from, W) { for (let i = 0; i < 4; i++) { const D = 1 / f, p = tone(x, dt, f, from, W), q = tone(x, dt, f, from + 8 * D, W); let d = q.phase - p.phase; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); f *= 1 + d / (16 * Math.PI); } return f; }
export const cents = r => 1200 * Math.log2(r);
export const rms = (x, a, n) => { let s = 0; for (let i = a; i < a + n; i++) s += x[i] * x[i]; return Math.sqrt(s / n); };
/** 鳴り方の要約。n は主な倍音の番号(管の高さの何倍か)、base は n で割った高さ。倍音の大きさ dB は、鳴っている高さ(base の整数倍)で測る */
export function describe(r, from = r.j.blow - 0.45, W = 0.4) {
  const x = sound(r), f1 = r.b.f1, at = (y, f) => tone(y, r.dt, f, from, W).size;
  const vv = Array.from({ length: 14 }, (_, i) => Math.max(...[-60, -45, -30, -15, 0, 15, 30, 45, 60].map(c => at(r.v, f1 * (i + 1) * 2 ** (c / 1200)))));
  const n = vv.indexOf(Math.max(...vv)) + 1, f = refine(r.v, r.dt, n * f1, from, W), base = f / n, lv = Array.from({ length: 12 }, (_, i) => at(x, base * (i + 1))), top = Math.max(...lv);
  const k = s => Math.round(s / r.dt), a = rms(x, k(from), k(.1)), z = rms(x, k(from + .3), k(.1));
  // 立ち上がり: 20 ms ごとの大きさが、終わりの 90% に着く時刻
  let start = 0; while (start < from && rms(x, k(start), k(.02)) < .9 * z) start += .01;
  let vmax = 0, peak = 0; for (let i = k(from); i < k(from + .1); i++) { vmax = Math.max(vmax, Math.abs(r.v[i])); peak = Math.max(peak, Math.abs(x[i])); }
  return { n, f, base, cents: cents(f / (n * f1)), dB: lv.map(s => Math.round(20 * Math.log10(Math.max(s / top, 1e-6)))), rms: z, peak, steady: z / a, start, vmax, silent: vmax < 1e-4 };
}
export const line = d => d.silent ? '鳴らない' : `主 ${d.n} ${d.f.toFixed(1)} Hz ${d.cents.toFixed(0)}c 音 ${d.peak.toExponential(1)} v ${d.vmax.toFixed(2)} 揺れ ${(d.steady - 1).toFixed(3)} 立上 ${d.start.toFixed(2)}s | ${d.dB.join(' ')}`;
