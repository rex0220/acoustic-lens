// 設計レビュー 3A-01・04・05・06・08 の確かめ。太さを書いた弦を、硬さ無し（B = 0）でも新しい計算にした場合も
// 動かし方: cd prototypes/phase3/review && node --import ../../phase1/hooks.mjs sound.mjs
import { fastRun, soundOf } from './fast.mjs';
import { thickRun } from '../try-thick-run.mjs';
const { stateAt, harmonicsOf, renderSound, peakOf } = await import('../../../src/engine/index.ts');
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0), dB = (x) => 20 * Math.log10(Math.abs(x));
console.log('3A-01: 輪から読んだ 1〜12 倍音と、聴く音の力の大きさの差（dB）。補正 (1+Bn²) だけ → x/sin x も掛けたもの。12 倍音の −100 dB より弱いものは除く');
for (const o of [{ length: 0.2, tension: 150, diameter: 0.4 }, { length: 0.65, tension: 80.65, diameter: 1 }, { length: 0.2, tension: 20, diameter: 1.2, at: 5 }]) for (const turns of [0, 3.37]) {
  const { run, v } = fastRun({ ...o, diameter: o.diameter * 1e-3, decay: 1 }), tick = Math.round(turns * run.roundTrip), t = tick * run.tickSeconds, read = harmonicsOf(stateAt(run, tick).state).bodies[0].levels;
  const force = (n) => dB(v.size(n) * n * (1 + v.B * n * n) * Math.exp(-v.loss(n) * t)), gap = (fix) => { let m = 0; const at = (n) => read[n - 1] + dB(1 + v.B * n * n) + (fix ? dB((n * Math.PI) / (2 * v.cells) / Math.sin((n * Math.PI) / (2 * v.cells))) : 0); for (let n = 2; n <= 12; n += 1) if (force(n) - force(1) > -100) m = Math.max(m, Math.abs(at(n) - at(1) - force(n) + force(1))); return m; };
  console.log(`  ${o.length} m ${o.tension} N ${o.diameter} mm N=${v.cells} ${turns} 往復: ${gap(false).toFixed(5)} → ${gap(true).toExponential(1)}`);
}
const SIZE = 48_000, win = Float64Array.from({ length: SIZE }, (_, i) => 0.3635819 - 0.4891775 * Math.cos((2 * Math.PI * i) / SIZE) + 0.1365995 * Math.cos((4 * Math.PI * i) / SIZE) - 0.0106411 * Math.cos((6 * Math.PI * i) / SIZE));
const at = (x, hertz) => { const w = (2 * Math.PI * hertz) / 48_000; let re = 0, im = 0; for (let i = 0; i < SIZE; i += 1) { const y = x[i] * win[i]; re += y * Math.cos(w * i); im -= y * Math.sin(w * i); } return dB(Math.hypot(re, im) / (0.3635819 * SIZE / 2)); };
console.log('3A-04: 弱い倍音の、答えとの差（dB）。いまの計算（刻みの下限あり）／新しい計算の B = 0');
for (const [length, tension, diameter, n] of [[1.5, 20, 0.4, 187], [1.5, 20, 1.2, 487], [1.5, 150, 1.2, 187], [0.2, 20, 1.2, 87]]) {
  const { run, body } = thickRun({ length, tension, diameter, decay: null, floor: 48_000 }), { v } = fastRun({ length, tension, diameter: diameter * 1e-3, decay: null, young: 1e-3 }), a = renderSound(run, 4800, SIZE), b = soundOf(v).render(4800, SIZE), want = dB(Math.sin(n * Math.PI * 0.23) / n / Math.sin(Math.PI * 0.23));
  console.log(`  ${length} m ${tension} N ${diameter} mm ${n} 倍音（答え ${want.toFixed(1)}）: ${(at(a, n * body.fundamental) - at(a, body.fundamental) - want).toFixed(2)} ／ ${(at(b, n * v.pitch(1)) - at(b, v.pitch(1)) - want).toFixed(2)}`);
}
console.log('3A-05: 1 秒の頭 ÷ 初めの 2 周期の頭。いまの計算の peakOf ／新しい計算の B = 0。3 つ目は、硬い弦の、1 秒の頭 ÷ |力| の合計（上限）');
for (const [length, tension, diameter, place] of [[0.2, 150, 0.4, 5], [1.5, 150, 1.2, 5], [1.5, 20, 1.2, 5], [0.65, 80.65, 1, 23]]) {
  const { run } = thickRun({ length, tension, diameter, at: place, decay: null, floor: 48_000 }), two = (young) => fastRun({ length, tension, diameter: diameter * 1e-3, at: place, decay: null, young }).v, [v, s] = [two(1e-3), two(2.07e11)], [h, k] = [soundOf(v), soundOf(s)];
  console.log(`  ${length} m ${tension} N ${diameter} mm ${place}%: ${(top(renderSound(run, 0, SIZE)) / peakOf(run)).toFixed(4)} ／ ${(top(h.render(0, SIZE)) / top(h.render(0, Math.ceil(96_000 / v.pitch(1))))).toFixed(4)} ／ ${(top(k.render(0, SIZE)) / k.force.reduce((m, x) => m + Math.abs(x), 0)).toFixed(4)}（B = 0 の倍音 ${h.count} 個、輪の N=${v.cells}）`);
}
{ const q = 0.06, lambda = (N, n) => Math.log(1000) * (1 + ((2 * q * N * N) / Math.PI ** 2) * (Math.cos(Math.PI / N) - Math.cos((n * Math.PI) / N))); console.log('3A-08: 12 倍音の λ（減り方 1 秒）', [96, 360, 512, 1520].map((N) => `${N}: ${lambda(N, 12).toFixed(4)}`).join('、'), `512 と 96 の差 ${(dB(Math.E) * (lambda(512, 12) - lambda(96, 12))).toFixed(2)} dB/秒`); }
