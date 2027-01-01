// P77 の確かめ: いまの計算と、新しい計算（B = 0）の、聴く音の違い。0.4 mm と 0.5 mm の境で、音が急に変わらないか。減らない、弾く位置 23%、強い倍音（基音の倍音の式で、節から離れたもの）だけ
// 動かし方: cd prototypes/phase3/review && node --import ../../phase1/hooks.mjs seam.mjs
import { fastRun, soundOf } from './fast.mjs';
import { thickRun } from '../try-thick-run.mjs';
const { renderSound } = await import('../../../src/engine/index.ts');
const SIZE = 48_000, win = Float64Array.from({ length: SIZE }, (_, i) => 0.3635819 - 0.4891775 * Math.cos((2 * Math.PI * i) / SIZE) + 0.1365995 * Math.cos((4 * Math.PI * i) / SIZE) - 0.0106411 * Math.cos((6 * Math.PI * i) / SIZE));
const at = (x, hertz) => { const w = (2 * Math.PI * hertz) / 48_000; let re = 0, im = 0; for (let i = 0; i < SIZE; i += 1) { const y = x[i] * win[i]; re += y * Math.cos(w * i); im -= y * Math.sin(w * i); } return 20 * Math.log10(Math.hypot(re, im) / (0.3635819 * SIZE / 2)); };
for (const [length, tension, diameter] of [[0.65, 80.65, 0.4], [0.2, 150, 0.4], [1.5, 20, 0.4], [0.65, 80.65, 1]]) {
  const { run, body } = thickRun({ length, tension, diameter, decay: null, floor: 48_000 }), { v } = fastRun({ length, tension, diameter: diameter * 1e-3, decay: null, young: 1e-3 }), a = renderSound(run, 4800, SIZE), b = soundOf(v).render(4800, SIZE), rows = [];
  for (const near of [0, 2000, 5000, 10_000, 15_000, 19_000]) { let n = Math.max(1, Math.round(near / v.pitch(1))); while (Math.abs(Math.sin(n * Math.PI * 0.23)) < 0.6 && n > 1) n -= 1; rows.push(`${((n * v.pitch(1)) / 1000).toFixed(1)} kHz ${(at(a, n * body.fundamental) - at(b, n * v.pitch(1))).toFixed(2)}`); }
  const rms = (x) => Math.sqrt(x.reduce((s, y) => s + y * y, 0) / SIZE); console.log(`${length} m ${tension} N ${diameter} mm（いまの計算 − 新しい計算、dB）: ${rows.join('、')}、全体 ${(20 * Math.log10(rms(a) / rms(b))).toFixed(3)}`);
}
