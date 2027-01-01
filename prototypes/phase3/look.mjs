// 1 往復ごとに、形がどれだけもどるか。音の大きさ、計算の時間
import { countTo, forcesOf, soundOf, startOf, stringOf, wavesAt } from './stiff.mjs';
const CASES = { '0.4 mm 0.65 m': { diameter: 0.4e-3 }, '1.0 mm 0.65 m 80.65 N': { diameter: 1e-3 }, '1.0 mm 1.3 m 150 N': { diameter: 1e-3, length: 1.3, tension: 150 }, '1.0 mm 0.65 m 37.5 N': { diameter: 1e-3, tension: 37.5 }, '硬さ無し': { diameter: 1e-3, isStiff: false } };
for (const [name, o] of Object.entries(CASES)) {
  const s = stringOf({ ...o, decay: null }), start = startOf(s, 300), T = 1 / s.frequency(1);
  const shape = (t) => Array.from({ length: 129 }, (_, i) => { const [p, q] = wavesAt(s, start, t, (i * s.length) / 128); return p + q; });
  const first = shape(0), size = Math.hypot(...first), top = Math.max(...first);
  console.log(`${name}｜離す前の形と、いまの形の差（rms の比 %）: ${[1, 2, 3, 5, 10, 20, 50, 100].map((k) => `${k} 往復 ${((100 * Math.hypot(...shape(k * T).map((v, i) => v - first[i]))) / size).toFixed(1)}`).join('、')}｜いちばん高い所 ${(top * 1e3).toFixed(3)} mm`);
}
for (const [name, o] of Object.entries(CASES)) { const s = stringOf(o); const before = performance.now(), sound = soundOf(s, { count: 480_000 }), spent = performance.now() - before; let top = 0; for (const v of sound) top = Math.max(top, Math.abs(v)); const f = forcesOf(s, startOf(s, countTo(s))); console.log(`${name}｜10 秒の音 ${spent.toFixed(0)} ms｜力の最大 ${top.toFixed(3)} N｜倍音ごとの力 1〜12（1 倍音との比 dB） ${Array.from({ length: 12 }, (_, k) => (20 * Math.log10(Math.abs(f[k + 1] / f[1]))).toFixed(0)).join(' ')}`); }
