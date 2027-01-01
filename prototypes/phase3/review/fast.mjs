// 設計レビュー 3A の後の形: 輪の足し算を、対称な 4 か所をまとめて求める。聴く音の倍音は、周波数だけで打ち切る。B = 0 なら、太いだけの弦にもなる
// 動かし方: cd prototypes/phase3/review && node --import ../../phase1/hooks.mjs fast.mjs
import { pathToFileURL } from 'node:url';
import { BLOCK, ringOf, stiffRun, valuesOf } from '../voice.mjs';
import { thickRun } from '../try-thick-run.mjs';
const engine = await import('../../../src/engine/index.ts'), { voicesIn } = await import('../../../src/engine/run.ts');
const { stateAt, shapeOf, rangeOf, arrivalsOf, renderSound, peakOf, harmonicsOf } = engine;
export function fastRing(v) {
  const { cells: N, length, crossing } = v, half = N / 2, whole = 4 * N, dt = crossing / N, table = Float64Array.from({ length: whole }, (_, j) => Math.cos((Math.PI * j) / (2 * N)));
  const slopes = Float64Array.from({ length: N }, (_, n) => (n === 0 ? 0 : (v.size(n) * Math.sin((Math.PI * n) / (2 * N)) * N) / length)), most = slopes.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const turns = Float64Array.from({ length: N }, (_, n) => 2 * Math.PI * v.pitch(n) * dt), losses = Float64Array.from({ length: N }, (_, n) => v.loss(n) * dt);
  const valuesAt = (tick) => {
    const sums = [0, 1].map(() => [new Float64Array(half), new Float64Array(half)]); // 偶数・奇数の番号ごとの、cos の和と sin の和
    for (let n = N - 1; n > 0; n -= 1) { const now = slopes[n] * Math.exp(-losses[n] * tick); if (Math.abs(now) < most * 1e-15) continue; const c = now * Math.cos(turns[n] * tick), s = now * Math.sin(turns[n] * tick), [cosines, sines] = sums[n % 2]; let j = n; for (let i = 0; i < half; i += 1) { cosines[i] += c * table[j]; sines[i] += s * table[j >= N ? j - N : j + 3 * N]; j += 2 * n; if (j >= whole) j -= whole; } }
    const out = new Float64Array(2 * N), [[ce, se], [co, so]] = sums;
    for (let i = 0; i < half; i += 1) { const C = ce[i] + co[i], S = se[i] + so[i], c = ce[i] - co[i], s = se[i] - so[i]; out[i] = C + S; out[2 * N - 1 - i] = C - S; out[N - 1 - i] = c - s; out[N + i] = c + s; }
    return out;
  };
  return { valuesAt, valueAt: (tick, place) => valuesAt(tick)[place] };
}
export function fastRun(o) { const made = stiffRun(o), ring = fastRing(made.v); voicesIn(made.run)[0] = { ...voicesIn(made.run)[0], ring }; return { ...made, ring }; }
export function soundOf(v, limit = 20_000) {
  const list = []; for (let n = 1; v.pitch(n) < limit; n += 1) list.push(n); const w = Float64Array.from(list, (n) => (2 * Math.PI * v.pitch(n)) / 48_000), d = Float64Array.from(list, (n) => v.exactLoss ? v.exactLoss(n) / 48_000 : v.loss(n) / 48_000), force = Float64Array.from(list, (n) => (v.size(n) * n * Math.PI * v.tension * (1 + v.B * n * n)) / v.length), c = w.map((x, i) => Math.exp(-d[i]) * Math.cos(x)), s = w.map((x, i) => Math.exp(-d[i]) * Math.sin(x)), loud = force.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  const block = (k) => { const out = new Float64Array(BLOCK), from = k * BLOCK; for (let j = list.length - 1; j >= 0; j -= 1) { const size = force[j] * Math.exp(-d[j] * from); if (Math.abs(size) < loud * 1e-12) continue; let re = size * Math.cos(w[j] * from), im = size * Math.sin(w[j] * from); const [cj, sj] = [c[j], s[j]]; for (let i = 0; i < BLOCK; i += 1) { out[i] += re; const next = re * cj - im * sj; im = re * sj + im * cj; re = next; } } return out; };
  return { count: list.length, force, d, render: (first, count) => { const out = new Float64Array(count); for (let k = Math.floor(first / BLOCK); k * BLOCK < first + count; k += 1) { const b = block(k); for (let i = Math.max(0, first - k * BLOCK); i < BLOCK && k * BLOCK + i < first + count; i += 1) out[k * BLOCK + i - first] = b[i]; } return out; } };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const time = (f) => { const list = []; for (let i = 0; i < 4; i += 1) { const t = performance.now(); f(i); list.push(performance.now() - t); } return `${Math.min(...list).toFixed(1)}〜${Math.max(...list).toFixed(1)}`; }, top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
  { let worst = 0; for (const o of [{}, { diameter: 1.2e-3, length: 0.2, tension: 20 }, { length: 0.25, tension: 150 }]) { const v = valuesOf(o), [a, b] = [ringOf(v), fastRing(v)]; for (const t of [0, 77, 5000]) { const [x, y] = [a.valuesAt(t), b.valuesAt(t)]; worst = Math.max(worst, x.reduce((m, p, i) => Math.max(m, Math.abs(p - y[i])), 0) / top(x)); } } console.log('まとめて求めた輪と、元の輪の差（いちばん大きい値との比）', worst.toExponential(1)); }
  for (const decay of [1, null]) for (const o of [{ length: 1.5, tension: 20, diameter: 1.2 }, { length: 0.65, tension: 80.65, diameter: 1 }]) for (const young of [1e-3, 2.07e11]) { const { run, v } = fastRun({ ...o, diameter: o.diameter * 1e-3, decay, young }), step = run.roundTrip / 16, h = soundOf(v); console.log(`${o.diameter} mm ${o.length} m ${decay ?? '減らない'} ${young > 1 ? '硬さ有り' : '硬さ無し'} N=${v.cells}: 状態と形 ${time((i) => shapeOf(stateAt(run, (i + 2) * step + 1).state, 0))}、幅 ${time((i) => rangeOf(run, run.roundTrip + i * 7, 0))}、端（1/8） ${time((i) => arrivalsOf(run, (i + 1) * step, (i + 2) * step))}、音 0.5 秒（倍音 ${h.count}） ${time((i) => h.render(i * 24_000, 24_000))}、初めの 2 周期 ${time(() => h.render(0, Math.ceil(96_000 / v.pitch(1))))} ms`); }
  console.log('太いだけの弦（B = 0 の新しい計算）と、いまの計算（刻みの下限あり）の違い。0.4 mm は、いまの計算のまま');
  for (const o of [{ length: 0.65, tension: 80.65, diameter: 0.4 }, { length: 0.65, tension: 80.65, diameter: 1 }, { length: 1.5, tension: 20, diameter: 1.2 }, { length: 0.2, tension: 150, diameter: 0.4, at: 5 }]) for (const decay of [4, null]) { const a = thickRun({ ...o, decay, floor: 48_000 }).run, { run: b, v } = fastRun({ ...o, diameter: o.diameter * 1e-3, decay, young: 1e-3 }), h = soundOf(v); let far = 0; for (const turns of [0, 0.3, 1, 2.6, 7.5]) { const [p, q] = [a, b].map((run) => shapeOf(stateAt(run, Math.round(turns * run.roundTrip)).state, 0)), at = (s, x) => { const u = x * (s.total.length - 1), i = Math.min(Math.floor(u), s.total.length - 2); return s.total[i] + (u - i) * (s.total[i + 1] - s.total[i]); }; for (let k = 0; k <= 128; k += 1) far = Math.max(far, Math.abs(at(p, k / 128) - at(q, k / 128))); } const [p, q] = [a, b].map((run) => harmonicsOf(stateAt(run, 0).state).bodies[0].levels); const size = Math.ceil(96_000 / v.pitch(1)); console.log(`  ${o.diameter} mm ${o.length} m ${o.at ?? 23}% ${decay ?? '減らない'}: 形 ${(far * 1e6).toFixed(1)} µm、1〜12 倍音 ${Math.max(...p.map((x, i) => (x > -60 ? Math.abs(x - q[i]) : 0))).toFixed(3)} dB、頭 ${peakOf(a).toFixed(3)} と ${top(h.render(0, size)).toFixed(3)} N、10 秒までの頭 ÷ 2 周期の頭 ${(top(h.render(0, decay === null ? 96_000 : 48_000)) / top(h.render(0, size))).toFixed(3)}`); }
}
