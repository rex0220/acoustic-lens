// 設計レビュー 3A-03・3A-07 の確かめ: 揺れの幅の誤差（1 周期のすべての刻みの形との比）と、打ち切った倍音のエネルギー・初めの高さの不足。硬さ有りと、太いだけ（B = 0）
// 動かし方: cd prototypes/phase3/review && node --import ../../phase1/hooks.mjs band.mjs
import { fastRun } from './fast.mjs';
const { stateAt, shapeOf, rangeOf } = await import('../../../src/engine/index.ts');
const { wavesOf } = await import('../../../src/engine/shape.ts'), { voicesIn } = await import('../../../src/engine/run.ts');
/** いまの rangeOf と同じ求め方で、区切りの数だけを変えたもの（弦だけ） */
function finer(run, last, parts) {
  const { body, ring } = voicesIn(run)[0], N = body.cells, size = 2 * N, low = new Float64Array(N + 1).fill(Infinity), high = new Float64Array(N + 1).fill(-Infinity), first = Math.max(0, last - size + 1), step = Math.ceil(size / parts);
  const include = (time, from = 0, count = 1) => { const { forward, backward } = wavesOf(body, time, ring.valuesAt(time)), laps = new Float64Array(3 * size); for (let p = 0; p < size; p += 1) laps[p] = laps[size + p] = laps[2 * size + p] = p <= N ? forward[p] : -backward[size - p]; for (let i = 0; i <= N; i += 1) for (let k = from; k < from + count; k += 1) { const y = laps[size + i + k] - laps[2 * size - i + k]; if (y < low[i]) low[i] = y; if (y > high[i]) high[i] = y; } };
  for (let newest = last; newest >= first; newest -= step) { const count = Math.min(step, newest - first + 1), middle = newest - (count >> 1); include(middle, middle - newest, count); }
  include(last); include(first); return { low, high };
}
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
let worst = [0, ''], energy = [0, ''], low = [9, ''];
const rows = [];
for (const young of [2.07e11, 1e-3]) for (const length of [0.2, 0.65, 1.5]) for (const tension of [20, 150]) for (const diameter of [0.4, 1.2]) for (const at of [5, 23, 50]) for (const decay of [1, null]) {
  if (young < 1 && diameter === 0.4) continue;
  const { run, v } = fastRun({ length, tension, diameter: diameter * 1e-3, at, decay, young }), now = run.roundTrip * 3, name = `${young > 1 ? '硬さ有り' : '硬さ無し'} ${length} m ${tension} N ${diameter} mm ${at}% ${decay ?? '減らない'} N=${v.cells}`;
  const band = rangeOf(run, now, 0), lo = new Float64Array(v.cells + 1).fill(Infinity), hi = new Float64Array(v.cells + 1).fill(-Infinity);
  for (let t = now - run.roundTrip + 1; t <= now; t += 1) shapeOf(stateAt(run, t).state, 0).total.forEach((y, i) => { lo[i] = Math.min(lo[i], y); hi[i] = Math.max(hi[i], y); });
  let off = 0, short = 0; for (let i = 0; i <= v.cells; i += 1) { off = Math.max(off, Math.abs(lo[i] - band.low[i]), Math.abs(hi[i] - band.high[i])); short = Math.max(short, band.low[i] - lo[i], hi[i] - band.high[i]); }
  const size = Math.max(top(lo), top(hi)), by = [32, 64, 128].map((parts) => { const b = finer(run, now, parts); let m = 0; for (let i = 0; i <= v.cells; i += 1) m = Math.max(m, Math.abs(lo[i] - b.low[i]), Math.abs(hi[i] - b.high[i])); return (m / size) * 100; }); rows.push([(off / size) * 100, (short / size) * 100, name, by]); if (decay === null) { const h = shapeOf(stateAt(run, 0).state, 0).total; let made = 0; for (let n = v.cells - 1; n > 0; n -= 1) made += v.size(n) * Math.sin((n * Math.PI * at) / 100); const gap = (1 - made / 3e-3) * 100; if (gap > energy[0]) energy = [gap, name]; const peak = top(h) * 1e3; if (peak < low[0]) low = [peak, name]; }
}
rows.sort((a, b) => b[0] - a[0]); console.log('揺れの幅の誤差（外れ %、狭い側 %）'); for (const r of rows.slice(0, 6)) console.log(`  ${r[0].toFixed(2)} ${r[1].toFixed(2)} ${r[2]}、区切り 32・64・128 で ${r[3].map((x) => x.toFixed(2)).join('・')}`); for (const key of ['硬さ有り', '硬さ無し']) console.log(`  ${key} の最大 ${Math.max(...rows.filter((r) => r[2].startsWith(key)).map((r) => r[0])).toFixed(2)}%、真ん中 ${rows.filter((r) => r[2].startsWith(key)).map((r) => r[0]).sort((a, b) => a - b)[Math.floor(rows.filter((r) => r[2].startsWith(key)).length / 2)].toFixed(2)}%`);
console.log(`  区切り 32・64・128 の最大 ${[0, 1, 2].map((i) => Math.max(...rows.map((r) => r[3][i])).toFixed(2)).join('・')}%`);
console.log(`倍音の打ち切りの不足（高さ・エネルギー） 最大 ${energy[0].toFixed(3)}% ${energy[1]}、画面の形のいちばん低い頂点 ${low[0].toFixed(4)} mm ${low[1]}`);
