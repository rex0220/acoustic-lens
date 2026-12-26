// 刻みごとの聴く音を、48 kHz の音に直す(カイザー窓の sinc。20 kHz まで通し、28 kHz から先を落とす)
import { raw, rawOffset } from './model.mjs';
const FS = 48000, FC = 24000, HALF = 0.32e-3, BETA = 7.86, FINE = 512;
const bessel0 = x => { let s = 1, t = 1; for (let k = 1; k < 40; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; };
export function table(b) {
  const H = HALF / b.dt, n = Math.ceil(H * FINE) + 2, T = new Float64Array(n + 1), r = 2 * FC * b.dt, i0 = bessel0(BETA);
  for (let i = 0; i <= n; i++) { const u = i / FINE, v = u / H; T[i] = v >= 1 ? 0 : r * (u === 0 ? 1 : Math.sin(Math.PI * r * u) / (Math.PI * r * u)) * bessel0(BETA * Math.sqrt(1 - v * v)) / i0; }
  return { T, H };
}
export function sound(bodies, m0, count) {
  const out = new Float64Array(count);
  for (const b of bodies) {
    const { T, H } = b.table ??= table(b), off = rawOffset(b); let lo = -1, cache = null, base = Math.floor(m0 / FS / b.dt - off - H) - 1;
    const len = Math.ceil(count / FS / b.dt + 2 * H) + 4, R = new Float64Array(len); for (let i = 0; i < len; i++) R[i] = base + i < 0 ? 0 : raw(b, base + i);
    for (let m = 0; m < count; m++) {
      const p = (m0 + m) / FS / b.dt - off; let s = 0;
      for (let k = Math.ceil(p - H), z = Math.floor(p + H); k <= z; k++) { const u = Math.abs(k - p) * FINE, i = Math.floor(u), f = u - i; s += R[k - base] * (T[i] + f * (T[i + 1] - T[i])); }
      out[m] += s;
    }
  }
  return out;
}
