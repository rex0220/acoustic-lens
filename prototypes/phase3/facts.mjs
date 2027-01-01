// 2 つの実験の見どころの数と、仮の値を ±20% 変えたときの強さ、1 つの時刻の計算の時間、音の長さ
import { cents, countTo, soundOf, startOf, stringOf, wavesAt } from './stiff.mjs';
const off = (s, n) => cents(s.frequency(n) / (n * s.frequency(1)));
const A = { diameter: 1e-3 }, L = { diameter: 1e-3, length: 1.3, tension: 150 }, S = { diameter: 1e-3, tension: 37.5 };
for (const [name, o] of [['A 硬い弦', A], ['B 長い', L], ['B 短い', S]]) { const s = stringOf(o); console.log(`${name}: 基音 ${s.frequency(1).toFixed(2)} Hz（硬さ無し ${s.ideal.toFixed(2)}）、B ${s.B.toExponential(2)}、ずれ ${[2, 3, 4, 5, 6, 8, 10, 12].map((n) => `${n}: ${off(s, n).toFixed(1)}`).join('、')}、12 倍音は ${(s.frequency(12) / s.frequency(1)).toFixed(2)} 倍`); }
const SCALES = [0.8, 1, 1.2]; const spread = {}; const put = (k, v) => { spread[k] = [Math.min(spread[k]?.[0] ?? Infinity, v), Math.max(spread[k]?.[1] ?? -Infinity, v)]; };
let count = 0;
for (const young of SCALES) for (const density of SCALES) for (const tension of SCALES) for (const thick of SCALES) { count += 1;
  const make = (o) => stringOf({ ...o, diameter: o.diameter * thick, tension: (o.tension ?? 80.65) * tension, young: 2.07e11 * young, density: 0.986e-3 * (o.diameter * thick / 0.4e-3) ** 2 * density });
  const [a, l, s] = [make(A), make(L), make(S)]; put('A 4 倍音', off(a, 4)); put('A 8 倍音', off(a, 8)); put('A 12 倍音', off(a, 12)); put('B 長い 8', off(l, 8)); put('B 短い 8', off(s, 8)); put('B 基音の差', cents(s.frequency(1) / l.frequency(1))); put('B の比', s.B / l.B); put('B 8 倍音の差', off(s, 8) - off(l, 8)); }
console.log(`±20%（ヤング率・重さ・張力・太さの ${count} 通り）`, Object.entries(spread).map(([k, [a, b]]) => `${k} ${a.toFixed(1)}〜${b.toFixed(1)}`).join('、'));
for (const [name, o] of [['A', A], ['1.5 m 0.4 mm 150 N', { length: 1.5, tension: 150 }], ['1.5 m 1.2 mm 20 N', { length: 1.5, tension: 20, diameter: 1.2e-3 }]]) { const s = stringOf(o), many = countTo(s), start = startOf(s, many); let best = Infinity; for (let k = 0; k < 20; k += 1) { const before = performance.now(); for (let i = 0; i <= 512; i += 1) wavesAt(s, start, 3.3 + k, (i * s.length) / 512); best = Math.min(best, performance.now() - before); }
  const t = performance.now(); soundOf(stringOf({ ...o, decay: null }), { count: 480_000 }); console.log(`${name}: 倍音 ${many}、1 つの時刻の形（513 か所）${best.toFixed(2)} ms、減らない 10 秒の音 ${(performance.now() - t).toFixed(0)} ms`); }
