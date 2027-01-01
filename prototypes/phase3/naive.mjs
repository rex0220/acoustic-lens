// 別の計算との突き合わせ: 運動の式 T·y'' − EI·y'''' = μ·y.. を、細かい格子で、そのまま時間に進める。両端は動かず、曲げの力も無い
import { countTo, forcesOf, startOf, stringOf, wavesAt } from './stiff.mjs';
for (const o of [{ diameter: 0.4e-3 }, { diameter: 1e-3 }, { diameter: 1e-3, length: 1.3, tension: 150 }, { diameter: 1e-3, tension: 37.5 }]) {
  const s = stringOf({ ...o, decay: null }), many = 300, start = startOf(s, many), M = 400, h = s.length / M, k = Math.min(0.2 * h * h / Math.sqrt(s.bend / s.density), 0.3 * h / s.speed), a = s.tension / s.density, b = s.bend / s.density;
  const shape = (t) => Float64Array.from({ length: M + 1 }, (_, i) => { const [p, q] = wavesAt(s, start, t, i * h); return p + q; });
  let now = shape(0), last = Float64Array.from(now); // 止まった所から離す
  const force = (y) => { const out = new Float64Array(M + 1); const at = (i) => (i < 0 ? -y[-i] : i > M ? -y[2 * M - i] : y[i]); for (let i = 1; i < M; i += 1) out[i] = (a * (at(i - 1) - 2 * at(i) + at(i + 1))) / h ** 2 - (b * (at(i - 2) - 4 * at(i - 1) + 6 * at(i) - 4 * at(i + 1) + at(i + 2))) / h ** 4; return out; };
  { const f = force(now); last = now.map((v, i) => v + (k * k / 2) * f[i]); }
  const T = 1 / s.frequency(1), marks = [0.25, 0.5, 1, 2, 3]; let step = 0; const result = [];
  while (marks.length) { const f = force(now), next = now.map((v, i) => 2 * v - last[i] + k * k * f[i]); last = now; now = next; step += 1;
    if (step * k >= marks[0] * T) { const exact = shape(step * k); let worst = 0; exact.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - now[i])); }); result.push(`${marks.shift()} 往復 ${(worst * 1e6).toFixed(0)} µm`); } }
  console.log(`${s.diameter * 1e3} mm ${s.length} m ${s.tension} N（B ${s.B.toExponential(1)}、${step} 回）｜形の差 最大: ${result.join('、')}`);
}
