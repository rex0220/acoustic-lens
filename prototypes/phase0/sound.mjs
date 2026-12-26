// 刻みごとの聴く音を、48 kHz の音に直す(カイザー窓の sinc。20 kHz まで通し、28 kHz から先を落とす)。鳴り終わりを過ぎた標本は 0
import { raw, rawOffset } from './model.mjs';
export const FS = 48000;
const FC = 24000, HALF = 0.32e-3, BETA = 7.86, FINE = 512;
const bessel0 = x => { let s = 1, t = 1; for (let k = 1; k < 40; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; };
function lookup(b) {
  const H = HALF / b.dt, n = Math.ceil(H * FINE) + 2, T = new Float64Array(n + 1), r = 2 * FC * b.dt, i0 = bessel0(BETA);
  for (let i = 0; i <= n; i++) { const u = i / FINE, v = u / H; T[i] = v >= 1 ? 0 : r * (u === 0 ? 1 : Math.sin(Math.PI * r * u) / (Math.PI * r * u)) * bessel0(BETA * Math.sqrt(1 - v * v)) / i0; }
  return { T, H };
}
/** 鳴り終わり(秒)。いちばん長い減り方を、1 本目の刻みに丸めた時刻。弦 2 本では、そこまで両方を鳴らす */
export const endSeconds = bodies => Math.round(Math.max(...bodies.map(b => b.d.decay ?? 10)) / bodies[0].dt) * bodies[0].dt;
export function sound(bodies, m0, count) {
  const out = new Float64Array(count), stop = endSeconds(bodies);
  for (const b of bodies) {
    const { T, H } = b.lookup ??= lookup(b), off = rawOffset(b), base = Math.floor(m0 / FS / b.dt - off - H) - 1;
    const len = Math.ceil(count / FS / b.dt + 2 * H) + 4, R = new Float64Array(len); for (let i = 0; i < len; i++) R[i] = raw(b, base + i);
    for (let m = 0; m < count; m++) {
      if ((m0 + m) / FS > stop) break;
      const p = (m0 + m) / FS / b.dt - off; let s = 0;
      for (let k = Math.ceil(p - H), z = Math.floor(p + H); k <= z; k++) { const u = Math.abs(k - p) * FINE, i = Math.floor(u), f = u - i; s += R[k - base] * (T[i] + f * (T[i + 1] - T[i])); }
      out[m] += s;
    }
  }
  return out;
}
