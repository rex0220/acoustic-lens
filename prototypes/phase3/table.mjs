// 太さ・長さ・張力と、整数倍からのずれ（要件 付録 A.26）。使い方: node table.mjs
import { cents, countTo, stringOf } from './stiff.mjs';
const show = (name, o) => { const s = stringOf(o); const at = [1, 2, 4, 6, 8, 12].map((n) => `${n}: ${cents(s.frequency(n) / (n * s.frequency(1))).toFixed(n < 4 ? 1 : 0)}`); console.log(`${name}｜基音 ${s.frequency(1).toFixed(2)} Hz（硬さ無し ${s.ideal.toFixed(2)}、差 ${cents(s.frequency(1) / s.ideal).toFixed(2)} セント）｜B ${s.B.toExponential(2)}｜整数倍とのずれ（セント） ${at.join('、')}｜12 倍音 ${s.frequency(12).toFixed(0)} Hz｜20 kHz までの数 ${countTo(s)}`); };
console.log('── 0.65 m、80.65 N で、太さを替える'); for (const d of [0.4, 0.6, 0.8, 1.0, 1.2]) show(`${d} mm`, { diameter: d / 1000 });
console.log('── 150 N で、長さを替える（1.0 mm）'); for (const length of [0.325, 0.65, 1.0, 1.3, 1.5]) show(`${length} m`, { diameter: 1e-3, tension: 150, length });
console.log('── 同じ高さの、長い弦と短い弦（1.0 mm）'); for (const [length, tension] of [[1.3, 150], [0.65, 37.5]]) show(`${length} m ${tension} N`, { diameter: 1e-3, tension, length });
console.log('── 同じ高さの、長い弦と短い弦（0.8 mm）'); for (const [length, tension] of [[1.3, 150], [0.65, 37.5]]) show(`${length} m ${tension} N`, { diameter: 0.8e-3, tension, length });
console.log('── 同じ長さで、同じ高さの、細い弦と太い弦'); for (const [d, tension] of [[0.5, 37.5], [1.0, 150]]) show(`${d} mm ${tension} N`, { diameter: d / 1000, tension, length: 1 });
console.log('── 範囲の端'); for (const o of [{ length: 0.2, tension: 20, diameter: 1.2e-3 }, { length: 1.5, tension: 20, diameter: 1.2e-3 }, { length: 0.2, tension: 150, diameter: 1.2e-3 }, { length: 1.5, tension: 150, diameter: 0.4e-3 }, { length: 0.2, tension: 20, diameter: 0.4e-3 }]) show(JSON.stringify(o), o);
