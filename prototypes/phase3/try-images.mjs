// 刻みの下限（毎秒 4.8 万）を入れた、太いだけの弦の「減らない」音が、倍音を 20 kHz まで直に足した音と、高さの帯ごとに、どれだけ合うか。断面が傾くことの効き目の見積もりも
// 動かし方: node --import ../phase1/hooks.mjs try-images.mjs
import { thickRun } from './try-thick-run.mjs';
const { renderSound } = await import('../../src/engine/index.ts');
const SIZE = 48_000, from = 4800;
/** 48,000 個の、窓を掛けた強さ。基音の整数倍の所だけを、帯ごとに足す（倍音）。ほかは、倍音の真ん中の所（雑音） */
const at = (x, hertz) => { let re = 0, im = 0; const w = (2 * Math.PI * hertz) / 48_000; for (let i = 0; i < SIZE; i += 1) { const y = x[i] * (0.3635819 - 0.4891775 * Math.cos((2 * Math.PI * i) / SIZE) + 0.1365995 * Math.cos((4 * Math.PI * i) / SIZE) - 0.0106411 * Math.cos((6 * Math.PI * i) / SIZE)); re += y * Math.cos(w * i); im -= y * Math.sin(w * i); } return 20 * Math.log10(Math.hypot(re, im) / (0.3635819 * SIZE / 2)); };
for (const [length, tension, diameter] of [[1.5, 20, 1.2], [1.5, 20, 1.0], [1.5, 60, 1.2]]) for (const floor of [0, 48_000]) {
  const { run, body } = thickRun({ length, tension, diameter, decay: null, floor }), x = renderSound(run, from, SIZE), f = body.fundamental, first = at(x, f), rows = [];
  for (const near of [1000, 5000, 9000, 13000, 17000, 19500]) { const n = Math.round(near / f), list = [n, n + 1, n + 2, n + 3], true_ = (k) => 20 * Math.log10(Math.abs(Math.sin(k * Math.PI * 0.23) / k / Math.sin(Math.PI * 0.23))); const pick = list.reduce((a, b) => (true_(b) > true_(a) ? b : a)); rows.push(`${(near / 1000).toFixed(1)} kHz 倍音 ${(at(x, pick * f) - first).toFixed(0)}（答え ${true_(pick).toFixed(0)}）間 ${(at(x, (pick + 0.5) * f) - first).toFixed(0)}`); }
  console.log(`${length} m ${tension} N ${diameter} mm N=${body.cells}: ${rows.join('、')}`);
}
for (const [name, L, d, n] of [['硬い弦の 12 倍音', 0.65, 1e-3, 12], ['範囲の端の 12 倍音', 0.2, 1.2e-3, 12]]) { const k = (n * Math.PI) / L, x = (k * d / 4) ** 2 * (1 + 2.58 / 0.89); console.log(name, '断面の傾きとずれの見積もり', (600 * Math.log2(1 - x)).toFixed(2), 'セント'); }
