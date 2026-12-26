// Phase 0 の試作(使い捨て)。長さを N 等分し、波が 1 マス進む時間を 1 刻みとする。
// 右の端に着く波を 1 本の数の列 x[q] で持つ。時刻 t の状態は、x[t] から 2N 個の切り出し。
export const AIR = { gamma: 1.4, R: 287.053, p: 101325 }; // 乾いた空気(U.S. Standard Atmosphere 1976 の値)
export const END = 0.6127; // 開口端補正(半径の倍数)。check-end.mjs で求め直した値
const RATE = 96000, N_MIN = 96, N_MAX = 512, TAIL = 1e-9;
export const LN1000 = Math.log(1000);

export const STRING = { kind: 'string', length: 0.65, tension: 80.65, density: 0.986e-3, decay: 4, damp: 0.06, at: 0.23, height: 0.003 };
export const PIPE = { kind: 'pipe', left: 'open', length: 0.39, celsius: 20, radius: 0.01, correction: false, decay: 0.5, damp: 0.1, tap: 0.5e-3, pressure: 100 };

/** e^-V I_k(V)。周波数の特性は exp(-V(1-cos w)) で、いつも 0 より大きく 1 以下 */
export function kernel(V) {
  if (V === 0) return new Float64Array([1]);
  const K = Math.ceil(V > 1 ? 12 * Math.sqrt(V) + 24 : 24), v = new Float64Array(K + 2);
  v[K] = 1e-280;
  for (let k = K; k > 0; k--) { v[k - 1] = v[k + 1] + (2 * k / V) * v[k]; if (v[k - 1] > 1e250) for (let j = k - 1; j <= K; j++) v[j] *= 1e-250; }
  let s = 0; for (let k = K; k > 0; k--) s += 2 * v[k]; s += v[0];
  let M = 0; while (M < K && v[M + 1] / s > TAIL) M++;
  const h = v.slice(0, M + 1).map(a => a / s);
  let r = 0; for (let k = M; k > 0; k--) r += 2 * h[k]; h[0] = 1 - r; // 切り落とした分を戻し、足すと 1 にする
  return h;
}

export function compile(d) {
  const string = d.kind === 'string', closed = d.left === 'closed';
  const c = string ? Math.sqrt(d.tension / d.density) : Math.sqrt(AIR.gamma * AIR.R * (d.celsius + 273.15));
  const over = !string && d.correction ? END * d.radius : 0;
  const Leff = d.length + over * (closed ? 1 : 2), tau = Leff / c;
  const N = Math.min(N_MAX, Math.max(N_MIN, 8 * Math.round(tau * RATE / 8))), dt = tau / N, dx = Leff / N;
  const rl = string || closed ? 1 : -1, rr = string ? 1 : -1;
  const f1 = 1 / ((closed ? 4 : 2) * tau), sigma = d.decay === null ? 0 : LN1000 / d.decay;
  const V = 2 * sigma * d.damp * 2 * tau * N * N / Math.PI ** 2, w1 = Math.PI / (closed ? 2 * N : N);
  const g = Math.exp(-2 * sigma * tau + V * (1 - Math.cos(w1)));
  const h = kernel(V), M = h.length - 1, end = d.decay ?? 10, last = Math.round(end / dt);
  const x = new Float64Array(M + last + 6 * N + 8); // 先頭の M 個は、時刻 0 より前に右の端に着いた波
  const S = Math.PI * (d.radius ?? 0) ** 2, stiff = string ? d.tension : S * AIR.gamma * AIR.p;
  let pulse = 0;
  if (string) {
    const a = d.height / Leff / d.at, b = -d.height / Leff / (1 - d.at);
    for (let i = 0; i < N; i++) { const w = Math.max(0, Math.min(1, d.at * N - i)), e = (w * a + (1 - w) * b) / 2; x[M + N - 1 - i] = e; x[M + N + i] = e; }
    x.fill(x[M], 0, M);
  } else {
    pulse = Math.round(d.tap / dt);
    for (let j = 0; j < pulse; j++) x[M + N + j] = d.pressure / (AIR.gamma * AIR.p) * 0.5 * (1 - Math.cos(2 * Math.PI * (j + 0.5) / pulse));
  }
  return { d, string, closed, c, Leff, over, tau, N, dt, dx, rl, rr, f1, sigma, V, g, h, M, x, last, end, stiff, S, pulse, done: 2 * N };
}

/** 列を、番号 q の手前まで計算する。どこで区切っても、1 個ずつの計算の順は同じ */
export function extend(b, q) {
  const { x, h, M, N } = b, k0 = b.rl * b.rr * b.g; q = Math.min(q, x.length - M);
  for (let i = b.done; i < q; i++) {
    const p = i - 2 * N + M; let s = 0;
    for (let k = M; k > 0; k--) s += h[k] * (x[p - k] + x[p + k]);
    x[i + M] = k0 * (s + h[0] * x[p]);
  }
  if (q > b.done) b.done = q;
}
export const at = (b, q) => b.x[q + b.M];

/** 時刻 t(刻み)の状態。右向き・左向きの波(弦は傾き、管は音圧 / γp) */
export function state(b, t) {
  const { N } = b; extend(b, t + 2 * N);
  const right = new Float64Array(N), left = new Float64Array(N);
  for (let i = 0; i < N; i++) { right[i] = at(b, t + N - 1 - i); left[i] = !b.string && t + N + i < 2 * N ? 0 : b.rl * at(b, t + N + i); }
  return { right, left };
}
/** 変位(N+1 か所)。弦は y、管は空気の粒の動き(通り抜ける一定の流れは除く)。plus が行き、minus が帰り */
export function displacement(b, t) {
  const { N, dx } = b, { right, left } = state(b, t), w = new Float64Array(2 * N); // 右の端に着く順に並べた、行きの波としての値
  for (let i = 0; i < N; i++) { w[N - 1 - i] = right[i]; w[N + i] = b.rl * left[i]; }
  const mean = !b.string && !b.closed ? w.reduce((a, v) => a + v, 0) / (2 * N) : 0;
  const P = new Float64Array(2 * N + 1); for (let q = 0; q < 2 * N; q++) P[q + 1] = P[q] + (w[q] - mean) * dx;
  // 積分の定数: 弦と開管は 1 往復の平均が 0、閉管は半周期で符号が逆
  let c0; if (b.closed) c0 = -P[2 * N] / 2; else { c0 = 0; for (let q = 0; q < 2 * N; q++) c0 -= (P[q] + P[q + 1]) / 2; c0 /= 2 * N; }
  const sg = b.string ? -1 : 1, plus = new Float64Array(N + 1), minus = new Float64Array(N + 1);
  for (let j = 0; j <= N; j++) { plus[j] = sg * (P[N - j] + c0); minus[j] = -sg * b.rl * (P[N + j] + c0); }
  return { plus, minus, mean };
}
/** 残っているエネルギー(J)。右の端の近くの波は、返り終えていない割合だけ数える */
export function energy(b, t) {
  const { N, M, h } = b; extend(b, t + 2 * N); let C = 0, s = 0;
  const w = new Float64Array(2 * M + 1); // w[k+M] = 着いてから k 刻みの波の、まだ返っていない割合
  for (let k = -M; k <= M; k++) { w[k + M] = 1 - C; C += h[Math.abs(k)]; }
  for (let j = -M; j < 2 * N; j++) { if (!b.string && j >= N && t + j < 2 * N) continue; const v = at(b, t + j); s += v * v * (j <= M ? w[M - j] : 1); } // 管では、まだ入っていない波を数えない
  return b.stiff * b.dx * s;
}
/** 聴く音(刻みごと)。弦は左の端の力(N)、管は 1 m 離れた所の音圧(Pa)。時刻は (t + off) 刻み */
export function raw(b, t) {
  if (t > b.last) return 0; // 鳴り終わりの後は音を出さない
  extend(b, t + 2 * b.N + 1);
  if (b.string) return 2 * b.stiff * at(b, t + b.N);
  const u = k => k < 0 ? 0 : b.c * (at(b, k) - b.rl * at(b, k + 2 * b.N));
  return b.S * (AIR.gamma * AIR.p / b.c ** 2) / (4 * Math.PI) * (u(t) - u(t - 1)) / b.dt;
}
export const rawOffset = b => b.string ? 0.5 : 0;
/** 時刻 from〜to(秒)の聴く音の、周波数 f の大きさ(ハン窓) */
export function tone(bodies, f, from, to) {
  let re = 0, im = 0;
  for (const b of bodies) {
    const off = rawOffset(b), a = Math.ceil(from / b.dt - off), z = Math.floor(to / b.dt - off); let r = 0, i = 0;
    for (let k = a; k <= z; k++) { const s = (k + off) * b.dt, w = 1 - Math.cos(2 * Math.PI * (s - from) / (to - from)), v = w * raw(b, k), p = 2 * Math.PI * f * s; r += v * Math.cos(p); i -= v * Math.sin(p); }
    re += r * b.dt; im += i * b.dt;
  }
  const m = 2 / (to - from); return { size: m * Math.hypot(re, im), phase: Math.atan2(im, re) };
}
export const spectrum = (bodies, t = 0, n = 12) => { const b = bodies[0], W = 32 * b.tau, from = Math.max(0, t - W); return Array.from({ length: n }, (_, i) => tone(bodies, b.f1 * (i + 1), from, from + W).size); };
export const dB = a => { const m = Math.max(...a); return a.map(v => 20 * Math.log10(Math.max(v / m, 1e-9))); };
export const show = a => dB(a).map(v => v.toFixed(0).padStart(5)).join('');
export const cents = r => 1200 * Math.log2(r);
