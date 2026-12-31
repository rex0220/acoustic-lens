// 設計のための試作(使い捨て)。blow.mjs と同じ式を、設計の候補の形にしたもの。
// 違い: 息の散らばり方を選べる(shape)、立ち上がりと吹き終わりは、息の速さでなく効き目を 0 とつなぐ(ramp: true で、前の形)、マスの数の上限を下げられる(cells)、息は 0〜2 秒の中で立ち上がって止まる、読み出しは輪と口の流れから。
import { AIR, compile, kernel, PIPE, part } from '../phase0/model.mjs';
const G = AIR.gamma * AIR.p;
export const MOUTH = { height: 1e-3, window: 4e-3, half: 0.4e-3, offset: 0.1e-3, grow: 0.3, slow: 0.4, vena: 0.6, ratio: 5, rise: 0.02, blow: 2 };
const smooth = x => .5 - .5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));

export function body(pipe, cells = 256, exact = false) {
  const b = compile({ ...PIPE, ...pipe }); if (b.N <= cells && !exact) return b;
  const N = cells, V = b.V * (N / b.N) ** 2, w1 = Math.PI / (b.closed ? 2 * N : N);
  return { ...b, N, L: 2 * N, dt: b.tau / N, dx: b.Leff / N, V, lng: -2 * b.sigma * b.tau + V * (1 - Math.cos(w1)) };
}

// よく回る所は、小さな関数に分ける。1 つの大きな関数の中に置くと、Safari(JavaScriptCore)では 6〜9 倍遅かった
/** 前後に対称な重みを掛けて足す */
function mirrored(X, w, p) { let s = 0; for (let k = w.length - 1; k > 0; k--) s += w[k] * (X[p - k] + X[p + k]); return s + w[0] * X[p]; }
/** これまでに息が入れた波のうち、a = from〜to 刻み前のものが、いま口へ戻ってくる分。W は、K を逆に並べたもの */
function returned(K, q, t, from, to) { let s = 0; for (let a = from; a <= to; a++) s += K[a] * q[t - a]; return s; }
function spread(Y, w, p, z) { for (let k = w.length - 1; k > 0; k--) { const x = z * w[k]; Y[p + k] += x; Y[p - k] += x; } Y[p] += z * w[0]; }
export function blow(pipe, P, { shape = 'three', cells = 256, exact = false, ...own } = {}) {
  const j = { ...MOUTH, ...own }, b = body(pipe, cells, exact), { L, R, dt, c, V, lng } = b, rho = G / c ** 2, stop = Math.round(j.blow / dt), laps = Math.ceil(stop / L);
  const h = [], K = new Float64Array(L); for (let a = 0; a <= L; a++) { const g = Math.exp(lng * a / L); h.push(kernel(V * a / L).map(v => v * g)); }
  for (let a = 1; a < L; a++) K[a] = (h[a][a] ?? 0) + R * (h[a][L - a] ?? 0);
  let near = 0; while (near + 1 < L / 2 && Math.abs(K[near + 1]) > 1e-15) near++; let far = L; while (far - 1 > near && Math.abs(K[far - 1]) > 1e-15) far--;
  const n = laps * L, q = new Float64Array(n), v = new Float64Array(n), S1 = new Float64Array(n + 1), S2 = new Float64Array(n + 1), rings = new Float64Array((laps + 1) * L), X = new Float64Array(3 * L), Y = new Float64Array(3 * L);
  const dd = 4 / Math.PI * Math.sqrt(2 * j.height * j.window), gain = Math.exp(j.grow * j.window / j.height) * j.height * j.ratio, aw = (j.vena / j.ratio) ** 2, k0 = rho * dd * j.half / j.window / dt;
  const at = d => { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return S2[f] + g * S1[f] + g * (g + 1) / 2 * v[f]; };
  const three = shape === 'three', bell = shape === 'bell' || three, W1 = new Float64Array(bell ? n + 1 : 0), W2 = new Float64Array(bell ? n + 1 : 0), u1 = new Float64Array(bell ? n : 0);
  const wt = d => { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return W2[f] + g * W1[f] + g * (g + 1) / 2 * u1[f]; };
  const w1t = d => { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return W1[f] + g * u1[f]; };
  let old = 0;
  for (let m = 0; m < laps; m++) {
    const t0 = m * L; for (let i = 0; i < L; i++) { const w = rings[t0 + i]; X[i] = X[2 * L + i] = R * w; X[L + i] = w; }
    for (let i = 0; i < L; i++) {
      const t = t0 + i, A = R * mirrored(X, h[i + 1], 2 * L - 1 - i) + returned(K, q, t, 1, Math.min(near, i)) + returned(K, q, t, far, i);
      if (t < stop) {
        const s = t * dt, E = smooth(s / j.rise) * smooth((j.blow - s) / j.rise), U = own.ramp ? Math.sqrt(2 * P * E / rho) : Math.sqrt(2 * P / rho), F = own.ramp ? 1 : E; let src = 0;
        if (U > 0) { const T = j.window / (j.slow * U) / dt; if (three) u1[t] = (at(t) - at(t - T) - at(t - T * 2 / 3) + at(t - T * 5 / 3)) / (T * T * 2 / 3); else if (bell) { const a = T * 2 / 3; u1[t] = (at(t) - 2 * at(t - a) + at(t - 2 * a)) / (a * a); } const past = three ? (w1t(t) - w1t(t - T / 3)) / (T / 3) : bell ? (wt(t) - 2 * wt(t - T / 3) + wt(t - T * 2 / 3)) / (T * T / 9) : shape === 'trapezoid' ? (at(t - T / 6) - at(t - T * 5 / 6) - at(t - T * 7 / 6) + at(t - T * 11 / 6)) / (T * T * 2 / 3) : (at(t) - 2 * at(t - T) + at(t - 2 * T)) / (T * T); const now = F * U * Math.tanh((gain / U * past - j.offset) / j.half); src = k0 * (now - old); old = now; }
        const D = src + 2 * G * A, x = 2 * Math.abs(D) / rho / (c + Math.sqrt(c * c + 2 * Math.abs(D) * (own.step ? 1 : E) / (rho * aw))); v[t] = D < 0 ? -x : x; q[t] = v[t] / c - 2 * A;
      } else v[t] = 2 * c * A;
      if (bell) { W1[t + 1] = W1[t] + u1[t]; W2[t + 1] = W2[t] + W1[t + 1]; }
      S1[t + 1] = S1[t] + v[t]; S2[t + 1] = S2[t] + S1[t + 1];
    }
    const w = h[L]; Y.fill(0);
    for (let i = 0; i < L; i++) { const p = L + i; Y[p] = R * mirrored(X, w, p); }
    for (let i = 0; i < L; i++) spread(Y, h[L - 1 - i], 2 * L - 1 - i, q[t0 + i]);
    for (let i = 0; i < L; i++) rings[t0 + L + i] = Y[L + i] + R * (Y[i] + Y[2 * L + i]);
  }
  return { b, j, q, v, S1, rings, laps, stop, n, rho, dt, P, M: h[L].length - 1 };
}
export const ringAt = (r, m) => r.rings.subarray(m * r.b.L, (m + 1) * r.b.L);
export const cents = x => 1200 * Math.log2(x);
/** 続いているときの高さ: 息が弱まり始める前の輪から、いちばん強い倍音 n を選び、離れた 2 つの往復の位相の進みから、高さを求める */
export function pitch(r, last = Math.floor((r.j.blow - r.j.rise) / r.dt / r.b.L)) {
  const { b } = r, w = ringAt(r, last), flow = (u, n) => { const { re, im, w: a } = part(b, u, n); return Math.hypot(re, im); }; // 口の流れの大きさで選ぶ。聴く音の大きさ(× n)で選ぶと、2 倍音の音を、その 3 倍の 6 倍音と取り違えることがある
  let n = 1, top = 0; for (let k = 1; k <= 40 && k < b.N / 2; k++) { const s = flow(w, k); if (s > top) { top = s; n = k; } }
  const phase = m => { const { re, im } = part(b, ringAt(r, m), n); return Math.atan2(im, re); }, lap = b.closed ? n * Math.PI : 0; // 閉管は 1 往復で半周期
  let slip = 0; for (const D of [1, 4, 16, 64]) { if (last - D < 0) break; let d = phase(last) - phase(last - D) + lap * D - slip * D; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); slip += d / D; }
  return { n, f: (n * b.f1) + slip / (2 * Math.PI) / (b.L * r.dt), top };
}
/** 口の流れの、W 秒間のハン窓での成分 */
export function tone(r, f, end, W) { const { v, dt } = r, b = Math.round(end / dt), a = Math.max(0, Math.round((end - W) / dt)), N = b - a; let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = 1 - Math.cos(2 * Math.PI * (i + .5) / N), p = 2 * Math.PI * f * i * dt; re += w * v[a + i] * Math.cos(p); im -= w * v[a + i] * Math.sin(p); } return 2 * Math.hypot(re, im) / N; }
/** 聴く音の倍音。音圧は流れの変化なので、周波数を掛ける */
export function levels(r, base, end = r.j.blow - r.j.rise, turns = 8, count = 12) { const W = turns / base; return Array.from({ length: count }, (_, i) => tone(r, base * (i + 1), end, W) * (i + 1)); }
export const dB = a => { const m = Math.max(...a); return a.map(x => Math.round(20 * Math.log10(Math.max(x / m, 1e-7)))); };
export const rms = (r, from, to) => { let s = 0; const a = Math.round(from / r.dt), b = Math.round(to / r.dt); for (let t = a; t < b; t++) s += r.v[t] ** 2; return Math.sqrt(s / (b - a)); };
