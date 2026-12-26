// TST-03: 仮の値を 20% ずつ増減した全部の組み合わせ。高さとうなりは、聴く音から測る
import { STRING, PIPE, compile, harmonics, dB, displacement, cents, measured, evens, centroid } from './model.mjs';
import { sound, FS } from './sound.mjs';
const combos = (d, keys) => [d, ...Array.from({ length: 2 ** keys.length }, (_, i) => { const r = { ...d }; keys.forEach((k, j) => { r[k] = d[k] * (i >> j & 1 ? 1.2 : .8); }); return r; })];
const sk = ['tension', 'density', 'decay', 'damp', 'height'], pk = ['decay', 'damp', 'tap', 'pressure'], R = {}, put = (k, v) => { R[k] = [Math.min(R[k]?.[0] ?? 1e9, v), Math.max(R[k]?.[1] ?? -1e9, v)]; }, hz = b => measured(b, [1])[0].hz;
for (const d of combos(STRING, sk)) {
  const b = compile(d); put('標準 1〜12倍音の最小dB', Math.min(...dB(harmonics([b], 0)))); const p = displacement(b, 0), q = displacement(b, b.L); put('標準 1往復後の形の違い/高さ', Math.max(...p.plus.map((v, i) => Math.abs(v + p.minus[i] - q.plus[i] - q.minus[i]))) / d.height);
  const m = compile({ ...d, at: .5 }), t = compile({ ...d, at: .1 }), am = harmonics([m], 0), at = harmonics([t], 0); put('50% 偶数倍音の最大dB', evens(am)); put('50% 3倍音dB', dB(am)[2]); put('10% 2倍音dB', dB(at)[1]); put('重心の比 10%÷50%', centroid(at, t.f1) / centroid(am, m.f1));
}
for (const d of combos(PIPE, pk)) {
  const o = compile(d), c = compile({ ...d, left: 'closed' }), ao = dB(harmonics([o], 0)), ac = harmonics([c], 0); put('開管 2倍音dB', ao[1]); put('閉管 偶数倍音の最大dB', evens(ac)); put('閉管 3倍音dB', dB(ac)[2]); put('開閉の差 セント', cents(hz(o) / hz(c)));
  put('補正あり r=10mm の差', cents(hz(compile({ ...d, correction: true })) / hz(compile({ ...d, correction: true, left: 'closed' }))));
}
for (const d of combos(STRING, sk)) {
  const p = { ...d, length: .325, at: .5 }, b = [compile(p), compile({ ...p, tension: d.tension * 81.753 / 80.65 })], beat = b[1].f1 - b[0].f1, y = sound(b, 0, Math.ceil(FS * 2.8 / beat)), w = [], H = 480, W = 960; // 20 ミリ秒ごとの大きさを、10 ミリ秒おきに
  for (let i = 0; i + W <= y.length; i += H) { let s = 0; for (let j = 0; j < W; j++) s += y[i + j] ** 2; w.push([(i + W / 2) / FS, s / W]); }
  const pick = (from, to, best) => { let k = -1; w.forEach(([t], i) => { if (t > from / beat && t < to / beat && (k < 0 || best(w[i][1], w[k][1]))) k = i; }); return k; }, low = (a, z) => { const k = pick(a, z, (x, y) => x < y), [A, B, C] = [w[k - 1][1], w[k][1], w[k + 1][1]]; return { t: w[k][0] + H / FS * (A - C) / (2 * (A - 2 * B + C)), v: Math.sqrt(B) }; }, q = [low(.1, .9), low(1.1, 1.9), low(2.1, 2.7)];
  const count = 2 / (q[2].t - q[0].t); if (d === STRING) console.log('標準のうなり 1 秒あたり', count.toFixed(4), '回 静かになる時刻', q.map(v => v.t.toFixed(3)).join(' '), '秒'); put('うなり 回数÷(基音×3/440)', count / (hz(b[0]) * 3 / 440)); put('うなり 初めの静かな時刻×回数(0.5)', q[0].t * count);
  for (let i = 0; i < 2; i++) put('うなり 静か÷次の大きさ', q[i].v / Math.sqrt(w[pick(i + .6, i + 1.4, (x, y) => x > y)][1]));
}
for (const k in R) console.log(k.padEnd(28), R[k].map(v => +v.toFixed(4)).join(' 〜 '));
