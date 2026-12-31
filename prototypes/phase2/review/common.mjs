// 設計レビュー 2A・2B の指摘を、確かめるための道具（使い捨て）
import { fast } from '../fast.mjs';
import { pitch, rms, levels, dB, tone, ringAt, cents } from '../breath.mjs';
import { compile, PIPE, AIR } from '../../phase0/model.mjs';
export { fast, pitch, rms, levels, dB, tone, ringAt, cents, compile, PIPE, AIR };
export const G = AIR.gamma * AIR.p;
export const tauOf = p => compile({ ...PIPE, ...p }).tau;
export const cells = (p, rate = 72000, lo = 64, hi = 256) => Math.min(hi, Math.max(lo, 8 * Math.round(tauOf(p) * rate / 8)));
export const run = (p, P, N = cells(p)) => fast({ left: 'open', length: .39, decay: .5, ...p }, P, N);
export const peak = (r, S) => { let p = 0; for (let t = 1; t < r.stop; t++) p = Math.max(p, Math.abs(r.v[t] - r.v[t - 1])); return p / r.dt * r.rho * S / (4 * Math.PI); };
const sinc = x => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
/** 息が、その倍音に足す力の強さ（小さい揺れのとき） */
export const push = (f, T) => { const x = f * T; return x * Math.sin(2 * Math.PI * x) * sinc(x) * sinc(2 * x / 3) * sinc(x / 3); };
export function energy(r, S, laps) {
  const { b, q, v } = r, k = G * S * b.dx, at = m => ringAt(r, m).reduce((s, x) => s + x * x, 0) * k, hi = Math.floor(1.98 / r.dt / b.L), lo = Math.max(1, hi - laps);
  let put = 0, vort = 0; for (let t = lo * b.L; t < hi * b.L; t++) { const A = (v[t] / b.c - q[t]) / 2; put += ((A + q[t]) ** 2 - A * A) * k; vort += .5 * r.rho * (Math.abs(v[t]) ** 3) / r.aw * r.dt * S; }
  const sec = (hi - lo) * b.L * r.dt; return { fed: put / sec, lost: (put - at(hi) + at(lo)) / sec, vort: vort / sec, held: at(hi), rise: (at(hi) - at(lo)) / sec, sec };
}
