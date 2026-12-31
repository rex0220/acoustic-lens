// breath.mjs(息の散らばり方は three)と同じ式を、Safari でも速い形に組み直したもの。値がビットまで同じかを、下で確かめる
import { AIR, kernel } from '../phase0/model.mjs';
import { blow, body, MOUTH } from './breath.mjs';
const G = AIR.gamma * AIR.p, smooth = x => .5 - .5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
function mirrored(X, w, last, p) { let s = 0; for (let k = last; k > 0; k--) s += w[k] * (X[p - k] + X[p + k]); return s + w[0] * X[p]; }
function returned(K, q, t, from, to) { let s = 0; for (let a = from; a <= to; a++) s += K[a] * q[t - a]; return s; }
function spread(Y, w, last, p, z) { for (let k = last; k > 0; k--) { const x = z * w[k]; Y[p + k] += x; Y[p - k] += x; } Y[p] += z * w[0]; }
function past(S1, S2, v, d) { if (d <= 0) return 0; const f = Math.floor(d), g = d - f; return S2[f] + g * S1[f] + g * (g + 1) / 2 * v[f]; }
function upTo(W1, u, d) { if (d <= 0) return 0; const f = Math.floor(d); return W1[f] + (d - f) * u[f]; }
const threeTimes = (rings, at, L, R, X) => { for (let i = 0; i < L; i++) { const w = rings[at + i]; X[i] = X[2 * L + i] = R * w; X[L + i] = w; } };
/** 1 往復ぶん、口に戻る波と、息の足す音圧から、口の流れを求める。戻り値は、最後の息の力 */
function lapAtMouth(o, m, old) {
  const { L, R, dt, c, rho, aw, k0, gain, near, far, h, X, K, q, v, S1, S2, W1, u, stop, U, T, ramp, rise, long, offset, half } = o, t0 = m * L;
  for (let i = 0; i < L; i++) {
    const t = t0 + i, w = h[i + 1], A = R * mirrored(X, w, w.length - 1, 2 * L - 1 - i) + returned(K, q, t, 1, Math.min(near, i)) + returned(K, q, t, far, i);
    if (t < stop) {
      const E = t < ramp ? smooth(t * dt / rise) : stop - t < ramp ? smooth((long - t * dt) / rise) : 1;
      u[t] = (past(S1, S2, v, t) - past(S1, S2, v, t - T) - past(S1, S2, v, t - T * 2 / 3) + past(S1, S2, v, t - T * 5 / 3)) / (T * T * 2 / 3);
      const y = (upTo(W1, u, t) - upTo(W1, u, t - T / 3)) / (T / 3), now = E * U * Math.tanh((gain / U * y - offset) / half), src = k0 * (now - old); old = now;
      const D = src + 2 * G * A, x = 2 * Math.abs(D) / rho / (c + Math.sqrt(c * c + 2 * Math.abs(D) * E / (rho * aw))); v[t] = D < 0 ? -x : x; q[t] = v[t] / c - 2 * A;
    } else v[t] = 2 * c * A;
    W1[t + 1] = W1[t] + u[t]; S1[t + 1] = S1[t] + v[t]; S2[t + 1] = S2[t] + S1[t + 1];
  }
  return old;
}
function lapInPipe({ L, R, h, X, Y, q, rings }, m) {
  const w = h[L], t0 = m * L; Y.fill(0); for (let i = 0; i < L; i++) Y[L + i] = R * mirrored(X, w, w.length - 1, L + i);
  for (let i = 0; i < L; i++) { const u = h[L - 1 - i]; spread(Y, u, u.length - 1, 2 * L - 1 - i, q[t0 + i]); }
  for (let i = 0; i < L; i++) rings[t0 + L + i] = Y[L + i] + R * (Y[i] + Y[2 * L + i]);
}
/** 吹く管のマスの数。1 秒に 72,000 回を目安に、64〜256 */
export const cellsOf = ({ length }) => Math.min(256, Math.max(64, 8 * Math.round(length / 343.2 * 72000 / 8)));
export function fast(pipe, P, cells = cellsOf(pipe)) {
  const j = MOUTH, b = body(pipe, cells, true), { L, R, dt, c, V, lng } = b, rho = G / c ** 2, stop = Math.round(j.blow / dt), laps = Math.ceil(stop / L), n = laps * L;
  const h = [], K = new Float64Array(L); for (let a = 0; a <= L; a++) { const g = Math.exp(lng * a / L); h.push(Float64Array.from(kernel(V * a / L), x => x * g)); }
  for (let a = 1; a < L; a++) K[a] = (h[a][a] ?? 0) + R * (h[a][L - a] ?? 0);
  let near = 0; while (near + 1 < L / 2 && Math.abs(K[near + 1]) > 1e-15) near++; let far = L; while (far - 1 > near && Math.abs(K[far - 1]) > 1e-15) far--;
  const dd = 4 / Math.PI * Math.sqrt(2 * j.height * j.window), F = k => new Float64Array(k), o = { L, R, dt, c, rho, aw: (j.vena / j.ratio) ** 2, k0: rho * dd * j.half / j.window / dt, gain: Math.exp(j.grow * j.window / j.height) * j.height * j.ratio, near, far, h, K, q: F(n), v: F(n), S1: F(n + 1), S2: F(n + 1), W1: F(n + 1), u: F(n), X: F(3 * L), Y: F(3 * L), rings: F((laps + 1) * L), stop, P, U: Math.sqrt(2 * P / rho), T: j.window / (j.slow * Math.sqrt(2 * P / rho)) / dt, ramp: Math.ceil(j.rise / dt) + 1, rise: j.rise, long: j.blow, offset: j.offset, half: j.half };
  let old = 0; for (let m = 0; m < laps; m++) { threeTimes(o.rings, m * L, L, R, o.X); old = lapAtMouth(o, m, old); lapInPipe(o, m); }
  return { b, j, ...o, laps, n };
}
export function same() { let bad = 0, n = 0; for (const [left, length, decay, P] of [['open', .39, .5, 100], ['closed', .39, .5, 500], ['open', .2, 2, 80], ['open', 1.5, .2, 300], ['closed', 1.5, null, 1200]]) { const a = blow({ left, length, decay }, P), b = fast({ left, length, decay }, P, 256); for (const key of ['v', 'q', 'rings']) for (let i = 0; i < a[key].length; i++) { n++; if (!Object.is(a[key][i] + 0, b[key][i] + 0)) bad++; } } return `値 ${n} 個のうち、違うもの ${bad}`; }
export function times(run, now, say) { for (const [length, decay] of [[.39, .5], [.2, .5], [.65, .5], [1, .5], [1.5, .2], [1.5, null]]) { const t = Array.from({ length: 7 }, () => { const a = now(); run({ left: 'open', length, decay }, 300); return now() - a; }); say(`  ${length} m ${decay} 秒: 初回 ${t[0].toFixed(0)}、最小 ${Math.min(...t).toFixed(0)} ms`); } }
if (globalThis.process?.argv[1]?.endsWith('fast.mjs')) { console.log(same()); times(fast, () => performance.now(), console.log); }
