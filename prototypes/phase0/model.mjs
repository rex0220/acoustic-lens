// Phase 0 の試作(使い捨て)。長さを N 等分し、波が 1 マス進む時間を 1 刻みとする。
// 弦・管の中の波を、行き N 個と帰り N 個をつないだ「輪」(2N 個)で持つ。波は輪を 1 刻みに 1 マス回り、進む間に、どこでも一様に少しずつならされる。
// 時刻 t の状態は、鳴り始めの輪から直に求める。順に進めた記録は持たない。
export const AIR = { gamma: 1.4, R: 287.053, p: 101325 }; // 乾いた空気(U.S. Standard Atmosphere 1976 の値)
export const END = 0.6127; // 開口端補正(半径の倍数)。check-end.mjs で求め直した値
const RATE = 96000, N_MIN = 96, N_MAX = 512, TAIL = 1e-12, KEEP = 4;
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
  const N = Math.min(N_MAX, Math.max(N_MIN, 8 * Math.round(tau * RATE / 8))), L = 2 * N, dt = tau / N, dx = Leff / N;
  const R = closed ? -1 : 1; // 1 往復で、正負が変わるか(左の端 × 右の端)
  const f1 = 1 / ((closed ? 4 : 2) * tau), sigma = d.decay === null ? 0 : LN1000 / d.decay;
  const V = 2 * sigma * d.damp * 2 * tau * N * N / Math.PI ** 2, w1 = Math.PI / (closed ? L : N);
  const lng = -2 * sigma * tau + V * (1 - Math.cos(w1)); // 1 往復の残り方 G(w) = exp(lng - V(1-cos w))
  const S = Math.PI * (d.radius ?? 0) ** 2, stiff = string ? d.tension : S * AIR.gamma * AIR.p;
  const b = { d, string, closed, c, Leff, over, tau, N, L, R, dt, dx, f1, sigma, V, lng, stiff, S, last: Math.round((d.decay ?? 10) / dt), P: 0, tap: null, table: new Array(L), blocks: new Map(), W0: new Float64Array(L) };
  if (string) {
    const a = d.height / Leff / d.at, z = -d.height / Leff / (1 - d.at);
    for (let i = 0; i < N; i++) { const w = Math.max(0, Math.min(1, d.at * N - i)), e = (w * a + (1 - w) * z) / 2; b.W0[i] = e; b.W0[L - 1 - i] = e; }
  } else {
    b.P = Math.round(d.tap / dt);
    b.tap = Float64Array.from({ length: b.P }, (_, j) => d.pressure / (AIR.gamma * AIR.p) * 0.5 * (1 - Math.cos(2 * Math.PI * (j + 0.5) / b.P)));
    b.W0 = Float64Array.from({ length: L }, (_, s) => entering(b, b.P, s));
  }
  return b;
}

/** a 刻み(0〜2N)ぶんの、ならし方。残る割合も掛けてある */
export const smoothing = (b, a) => b.table[a] ??= kernel(b.V * a / b.L).map(h => h * Math.exp(b.lng * a / b.L));
/** たたく波が入り終わる前(t ≦ P)の、輪の s 番目。入った順に、入ってからの時間ぶんだけならして足す */
function entering(b, t, s) {
  let r = 0;
  for (let j = 0; j < t && j < b.P; j++) { const a = t - 1 - j, h = smoothing(b, a), M = h.length - 1; for (let n = -1; n <= 1; n++) { const k = Math.abs(s - a + n * b.L); if (k <= M) r += (n ? b.R : 1) * b.tap[j] * h[k]; } }
  return r + 0;
}
/** m 往復した後の輪。鳴り始めの輪から直に求める。前後に 1 周ぶんずつ足して返す(長さ 6N) */
export function ring(b, m) {
  let X = b.blocks.get(m); if (X) return X;
  const { N, L, R } = b; let W = b.W0;
  if (m && b.sigma) {
    const h = kernel(b.V * m), G = Math.exp(b.lng * m), c = new Float64Array(N + 1); // 輪の長さに折りたたむ。c[k] は前後 k マスの重み
    for (let k = h.length - 1; k >= 0; k--) { const q = k % L, n = Math.floor(k / L); if (q <= N) c[q] += (n % 2 ? R : 1) * h[k]; if (q >= N || (q === 0 && k)) c[L - q === L ? 0 : L - q] += ((q ? n + 1 : n) % 2 ? R : 1) * h[k]; }
    const Y = triple(b, W), o = new Float64Array(L);
    for (let i = 0; i < L; i++) { const p = i + L; let s = c[N] * Y[p - N]; for (let k = N - 1; k > 0; k--) s += c[k] * (Y[p - k] + Y[p + k]); o[i] = G * (s + c[0] * Y[p]); }
    W = o;
  }
  X = triple(b, m % 2 ? W.map(v => R * v) : W);
  if (b.blocks.size >= KEEP) b.blocks.delete(b.blocks.keys().next().value); b.blocks.set(m, X); return X; // 控えは速さのためだけ。値は変わらない
}
function triple({ L, R }, W) { const X = new Float64Array(3 * L); for (let i = 0; i < L; i++) { X[i] = R * W[i] + 0; X[L + i] = W[i] + 0; X[2 * L + i] = R * W[i] + 0; } return X; }
/** 時刻 t(刻み)の、輪の s 番目。図・倍音・音は、どれもこの値から作る */
export function cell(b, t, s) {
  if (t < b.P) return entering(b, t, s);
  const q = t - b.P, m = Math.floor(q / b.L), j = q - m * b.L, X = ring(b, m), h = smoothing(b, j), back = s < j, p = b.L + s - j + (back ? b.L : 0); let r = 0;
  for (let k = h.length - 1; k > 0; k--) r += h[k] * (X[p - k] + X[p + k]);
  return (back ? b.R : 1) * (r + h[0] * X[p]) + 0; // 輪の端を越えて回ってきた分は、正負を合わせる
}
export const loop = (b, t) => Float64Array.from({ length: b.L }, (_, s) => cell(b, t, s));

/** 行きの波・帰りの波(弦は傾き、管は音圧 / γp)。帰りの波は、輪の後ろ半分を裏返したもの。開いた右の端で正負が変わる */
export function state(b, t, u = loop(b, t)) { const { N, L } = b, r = b.string ? 1 : -1; return { right: u.slice(0, N), left: Float64Array.from({ length: N }, (_, i) => r * u[L - 1 - i] + 0) }; }
/** 変位(N+1 か所)。弦は y、管は空気の粒の動き。through は、管を通り抜けた分(m)と速さ(m/s)で、動きには入れない */
export function displacement(b, t, u = loop(b, t)) {
  const { N, L, dx } = b; let mean = 0; for (const v of u) mean += v; mean = b.closed ? 0 : mean / L;
  const X = new Float64Array(L + 1), g = b.string ? 1 : -1; for (let q = 0; q < L; q++) X[q + 1] = X[q] + g * (u[q] - mean) * dx;
  let z = 0; if (b.closed) z = -X[L] / 2; else { for (let q = 0; q < L; q++) z -= (X[q] + X[q + 1]) / 2; z /= L; } // 積分の定数: 1 往復の平均が 0。閉管は 1 往復で正負が逆
  let push = 0, shift = 0; const l = -b.lng / L;
  if (!b.string) for (let j = 0; j < Math.min(t, b.P); j++) { const a = t - j - .5; if (b.closed) push += b.tap[j] * dx; else shift += 2 * dx / L * b.tap[j] * (l ? (1 - Math.exp(-l * a)) / l : a); }
  const plus = new Float64Array(N + 1), minus = new Float64Array(N + 1); // 閉管では、たたいた分だけ押し込んだ所(push)が、端の止まる位置
  for (let i = 0; i <= N; i++) { plus[i] = X[i] + z + push / 2; minus[i] = (b.string ? -1 : 1) * (X[L - i] + z) + push / 2; }
  return { plus, minus, push, through: { shift, speed: b.string ? 0 : 2 * b.c * mean } };
}
/** 残っているエネルギー(J) */
export const energy = (b, t, u = loop(b, t)) => { let s = 0; for (const v of u) s += v * v; return b.stiff * b.dx * s; };
/** 輪を、1 周期(閉管は 2 往復)ぶんの波として分けた、n 番目の成分。n=0 は通り抜ける流れ */
export function part(b, u, n) {
  const { L } = b, turns = b.closed ? 2 : 1, w = 2 * Math.PI * n / (L * turns); let re = 0, im = 0;
  for (let q = 0; q < turns; q++) for (let s = 0; s < L; s++) { const v = (q ? b.R : 1) * u[s], p = w * (s + q * L + .5); re += v * Math.cos(p); im += v * Math.sin(p); }
  const k = (n ? 2 : 1) / (L * turns); return { re: k * re, im: k * im, w };
}
/** 倍音ごとのエネルギーの割合。波がまだ入っていなければ null */
export function shares(b, t, count = 8) {
  const u = loop(b, t); let all = 0; for (const v of u) all += v * v; if (all === 0) return null;
  const e = n => { const { re, im } = part(b, u, n); return (re * re + im * im) * (n ? .5 : 1) * b.L / all; };
  const list = Array.from({ length: count }, (_, i) => e(i + 1)), through = b.string || b.closed ? 0 : e(0); return { list, through, rest: 1 - through - list.reduce((a, v) => a + v, 0), joule: b.stiff * b.dx * all };
}
/** 聴く音の倍音の大きさ。その時刻に、弦・管の中にある波から求める。管は、たたき終わりより前なら、たたき終わりの値 */
export function harmonics(bodies, t, count = 12) {
  const T = Math.max(t * bodies[0].dt, ...bodies.map(b => b.P * b.dt)), at = bodies.map(b => { const k = Math.max(b.P, Math.round(T / b.dt)); return { b, k, u: loop(b, k) }; });
  return Array.from({ length: count }, (_, i) => { let re = 0, im = 0; for (const { b, k, u } of at) { const p = part(b, u, i + 1), g = b.string ? 2 * b.stiff : air(b) * 2 * Math.sin(p.w / 2), f = p.w * (T / b.dt - k), C = Math.cos(f), Z = Math.sin(f); re += g * (p.re * C - p.im * Z); im += g * (p.re * Z + p.im * C); } return Math.hypot(re, im); });
}
const air = b => b.S * (AIR.gamma * AIR.p / b.c ** 2) / (4 * Math.PI) * 2 * b.c / b.dt;
/** 聴く音(刻みごと)。弦は左の端の力(N)、管は 1 m 離れた所の音圧(Pa)。時刻は (t + off) 刻み */
export function raw(b, t) { if (t < 0) return 0; if (b.string) return 2 * b.stiff * cell(b, t, b.L - 1); return air(b) * (cell(b, t, b.N - 1) - (t ? cell(b, t - 1, b.N - 1) : 0)); }
export const rawOffset = b => b.string ? 0.5 : 0;

// ---- ここから下は、確かめるための道具。上の harmonics を使わず、聴く音そのものから測る ----
/** 時刻 from から W 秒の聴く音の、周波数 fs の大きさと位相(ハン窓) */
export function listen(bodies, fs, from, W) {
  const re = fs.map(() => 0), im = fs.map(() => 0);
  for (const b of bodies) { const o = rawOffset(b); for (let k = Math.ceil(from / b.dt - o), z = Math.floor((from + W) / b.dt - o); k <= z; k++) { const s = (k + o) * b.dt, v = (1 - Math.cos(2 * Math.PI * (s - from) / W)) * raw(b, k) * b.dt; fs.forEach((f, i) => { const p = 2 * Math.PI * f * s; re[i] += v * Math.cos(p); im[i] -= v * Math.sin(p); }); } }
  return fs.map((_, i) => ({ size: 2 / W * Math.hypot(re[i], im[i]), phase: Math.atan2(im[i], re[i]) }));
}
export const upto = n => Array.from({ length: n }, (_, i) => i + 1);
/** 鳴り始めの 16 往復の聴く音から測った、1〜12 倍音 */
export const heard = (bodies, from = 0) => listen(bodies, upto(12).map(n => n * bodies[0].f1), from, 32 * bodies[0].tau).map(v => v.size);
/** 聴く音から測った高さと減り方。1 往復(閉管は 2 往復)ずらした 2 つの窓を比べる */
export function measured(b, ns, from = b.P * b.dt + 2 * b.tau, turns = 16) {
  const W = 2 * turns * b.tau, D = 1 / b.f1, fs = ns.map(n => n * b.f1), p = listen([b], fs, from, W), q = listen([b], fs, from + D, W);
  return ns.map((n, i) => { let h = q[i].phase - p[i].phase; h -= 2 * Math.PI * Math.round(h / 2 / Math.PI); const f = fs[i]; return { hz: f * (1 + h / (2 * Math.PI * f * D)), cents: cents(1 + h / (2 * Math.PI * f * D)), rate: -Math.log(q[i].size / p[i].size) / D, want: b.sigma * (1 + b.d.damp * (f * f - b.f1 ** 2) * (2 * b.tau) ** 2) }; });
}
export const dB = a => { const m = Math.max(...a); return a.map(v => 20 * Math.log10(Math.max(v / m, 1e-9))); };
export const show = a => dB(a).map(v => v.toFixed(0).padStart(5)).join('');
export const cents = r => 1200 * Math.log2(r);
export const evens = a => Math.max(...dB(a).filter((_, i) => i % 2));
export const centroid = (a, f) => a.reduce((s, v, i) => s + v * v * f * (i + 1), 0) / a.reduce((s, v) => s + v * v, 0);
