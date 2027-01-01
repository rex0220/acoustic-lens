// 解説の「音の大きさは、鳴り始めより○ dB 小さくなりました」（1 周期ぶんの 2 乗の平均で比べる）を、硬い弦でそのまま使ってよいか。0.1 秒ごとに、前より大きくなることがあるか
// 動かし方: node --import ../phase1/hooks.mjs try-level.mjs
import { heardOf, valuesOf } from './voice.mjs';
let rises = 0, worst = 0, name = '', above = -99, count = 0;
for (const length of [0.2, 0.65, 1.5]) for (const tension of [20, 80.65, 150]) for (const diameter of [0.4e-3, 1e-3, 1.2e-3]) for (const at of [5, 23, 50]) for (const decay of [1, 4, 10]) {
  const v = valuesOf({ length, tension, diameter, at, decay }), h = heardOf(v), size = Math.round(48_000 / v.pitch(1)), rms = (t) => Math.sqrt(h.render(Math.round(t * 48_000), size).reduce((s, x) => s + x * x, 0) / size), first = rms(0); let last = 0;
  for (let k = 1; k <= 9; k += 1) { const now = 20 * Math.log10(rms(k / 10) / first); count += 1; above = Math.max(above, now); if (now > last) { rises += 1; if (now - last > worst) { worst = now - last; name = JSON.stringify({ length, tension, diameter, at, decay, k }); } } last = now; }
}
console.log(`${count} か所のうち、0.1 秒前より大きい所 ${rises}（最大 ${worst.toFixed(2)} dB、${name}）。鳴り始めとの差は、いちばん大きくて ${above.toFixed(2)} dB`);
