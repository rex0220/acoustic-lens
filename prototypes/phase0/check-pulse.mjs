// 1 往復ごとの大きさ、2 つの波の足し算の決まり、管の動きの確かめ
import { STRING, PIPE, compile, state, displacement, energy, AIR, cents } from './model.mjs';
for (const left of ['open', 'closed']) {
  const b = compile({ ...PIPE, left }), N = b.N, p = (t) => { const s = state(b, t), v = s.right.map((r, i) => r + s.left[i]); const m = v.reduce((a, x) => Math.abs(x) > Math.abs(a) ? x : a, 0) * AIR.gamma * AIR.p; return m.toFixed(0).padStart(5); };
  console.log(left, 'たたいてから 1/4 往復ごとの音圧の頭(Pa)', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => p(k * N / 2)).join(' '), ' 端の補正なしの比', cents(compile({ ...PIPE }).f1 / compile({ ...PIPE, left: 'closed' }).f1).toFixed(2));
  // 粒の動きの差分が、2 つの波から求めた速さと合うか(粒は 1 刻みずつ、別に足す)
  let e = 0, m = 0; for (let t = 300; t < 900; t++) { const a = displacement(b, t), z = displacement(b, t + 1), s = state(b, t); for (let i = 4; i < N - 30; i += 9) { const v = (z.plus[i] + z.minus[i] - a.plus[i] - a.minus[i]) / b.dt, w = b.c * (s.right[i - 1] - s.left[i] - 2 * a.mean); e = Math.max(e, Math.abs(v - w)); m = Math.max(m, Math.abs(w)); } }
  console.log('  粒の速さの違い/最大', (e / m).toExponential(1), '最大の速さ', m.toFixed(3), 'm/s', '通り抜ける流れ', (2 * b.c * displacement(b, 300).mean).toExponential(1), 'm/s');
}
for (const r of [.005, .01, .02]) console.log(`補正あり r=${r * 1e3}mm 開`, compile({ ...PIPE, correction: true, radius: r }).f1.toFixed(1), '閉', compile({ ...PIPE, correction: true, radius: r, left: 'closed' }).f1.toFixed(1), cents(compile({ ...PIPE, correction: true, radius: r }).f1 / compile({ ...PIPE, correction: true, radius: r, left: 'closed' }).f1).toFixed(0));
const b = compile(STRING); console.log('弦の残りのエネルギー(往復 0,1,2,10,100)', [0, 1, 2, 10, 100].map(k => (100 * energy(b, 2 * b.N * k) / energy(b, 0)).toFixed(1) + '%').join(' '));
