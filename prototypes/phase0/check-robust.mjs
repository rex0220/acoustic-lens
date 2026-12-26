// TST-03: 仮の値を 20% ずつ増減した全部の組み合わせ
import { STRING, PIPE, compile, spectrum, dB, displacement, cents } from './model.mjs';
import { sound } from './sound.mjs';
const combos = (d, keys) => Array.from({ length: 2 ** keys.length }, (_, i) => { const r = { ...d }; keys.forEach((k, j) => { r[k] = d[k] * (i >> j & 1 ? 1.2 : .8); }); return r; });
const sk = ['tension', 'density', 'decay', 'damp', 'height'], pk = ['decay', 'damp', 'tap', 'pressure'], ev = a => [1, 3, 5, 7, 9, 11].map(i => a[i]);
const cen = (a, f) => a.reduce((s, v, i) => s + v * v * f * (i + 1), 0) / a.reduce((s, v) => s + v * v, 0), R = {}, put = (k, v) => { R[k] = [Math.min(R[k]?.[0] ?? 1e9, v), Math.max(R[k]?.[1] ?? -1e9, v)]; };
for (const d of [STRING, ...combos(STRING, sk)]) {
  const b = compile(d), a = dB(spectrum([b])); put('標準 1〜12倍音の最小dB', Math.min(...a));
  const p = displacement(b, 0), q = displacement(b, 2 * b.N); put('標準 1往復後の形の違い/高さ', Math.max(...p.plus.map((v, i) => Math.abs(v + p.minus[i] - q.plus[i] - q.minus[i]))) / d.height); put('標準 基音÷(c/2L)', b.f1 / (Math.sqrt(d.tension / d.density) / 2 / d.length));
  let e = 0; for (let t = 0; t < 2 * b.N; t += 4) { const s = displacement(b, t); e = Math.max(e, Math.abs(s.plus[b.N] + s.minus[b.N]) / d.height); } put('標準 右の端の動き/高さ', e);
  const m = compile({ ...d, at: .5 }), t = compile({ ...d, at: .1 }), am = spectrum([m]), at = spectrum([t]); put('50% 偶数倍音の最大dB', Math.max(...ev(dB(am)))); put('10% 2倍音dB', dB(at)[1]); put('重心の比 10%÷50%', cen(at, t.f1) / cen(am, m.f1));
}
for (const d of [PIPE, ...combos(PIPE, pk)]) {
  const o = compile(d), c = compile({ ...d, left: 'closed' }), ao = dB(spectrum([o])), ac = dB(spectrum([c])); put('開管 2倍音dB', ao[1]); put('閉管 偶数倍音の最大dB', Math.max(...ev(ac))); put('閉管 3倍音dB', ac[2]); put('開閉の差 セント', cents(o.f1 / c.f1));
  const e = r => cents(compile({ ...d, correction: true, radius: r }).f1 / compile({ ...d, correction: true, radius: r, left: 'closed' }).f1); put('補正あり r=10mm の差', e(.01));
}
for (const d of [STRING, ...combos(STRING, sk)]) {
  const p = { ...d, length: .325, at: .5 }, k = 81.753 / 80.65, b = [compile(p), compile({ ...p, tension: d.tension * k })], y = sound(b, 0, 72000), w = [], beat = b[1].f1 - b[0].f1; put('うなり 回数÷(基音×3/440)', beat / (b[0].f1 * 3 / 440));
  const T = 1 / b[0].f1; for (let i = 0; i * 480 + 960 < y.length; i++) { let s = 0; for (let j = 0; j < 960; j++) s += y[i * 480 + j] ** 2; w.push(Math.sqrt(s / 960)); }
  const near = f => w[Math.round(f / beat * 100 - 1)]; for (const n of [.5, 1.5, 2.5]) put('うなり 静か÷次の大きさ', near(n) / near(n + .5));
  let mi = 0, lo = 1e9; for (let i = 2; i < 80 / beat; i++) if (w[i] < lo) { lo = w[i]; mi = i; } put('うなり 初めの静かな時刻×回数(0.5)', (mi + 1) / 100 * beat);
}
for (const k in R) console.log(k.padEnd(28), R[k].map(v => +v.toFixed(4)).join(' 〜 '));
