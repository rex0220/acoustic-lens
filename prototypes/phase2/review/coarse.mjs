// 2A-09: 決めた N（τ × 7.2 万 ÷ 8 を丸めて 8 倍、64〜256）を、毎秒 19.2 万回と比べる
import { run, cells, pitch, rms, levels, dB, cents } from './common.mjs';
const left = process.argv[2], reg = []; let n = 0, cent = 0, loud = 0, bar = 0;
for (const length of [.2, .3, .39, .65, 1.1, 1.5]) for (const decay of [.5, 2]) for (const P of [60, 100, 160, 300, 600, 1200]) {
  const p = { left, length, decay }, a = run(p, P, cells(p, 192000, 64, 512)), z = rms(a, 1.8, 1.98), g = z / rms(a, 1.5, 1.7); if (z < .01 || g > 1.02) continue; n++;
  const b = run(p, P), h = pitch(a), k = pitch(b); if (h.n !== k.n) { reg.push(`${length}m ${decay}s ${P}Pa ${h.n}→${k.n}`); continue; }
  cent = Math.max(cent, Math.abs(cents(k.f / h.f))); loud = Math.max(loud, Math.abs(20 * Math.log10(rms(b, 1.8, 1.98) / z))); const [la, lb] = [a, b].map((r, i) => dB(levels(r, [h, k][i].f / h.n))); la.forEach((x, i) => { if (x > -40) bar = Math.max(bar, Math.abs(lb[i] - x)); });
}
console.log('2A-09', left, `${n} とおり、倍音が違う ${reg.length}（${reg.join('、')}）高さ ${cent.toFixed(2)} セント 強さ ${loud.toFixed(2)} dB 棒 ${bar} dB`);
