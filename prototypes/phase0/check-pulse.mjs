// 管: たたいた波の返り方、開いた端の音圧、粒の動き、補正
import { STRING, PIPE, compile, state, loop, displacement, AIR, cents } from './model.mjs';
const P = o => compile({ ...PIPE, ...o }), K = AIR.gamma * AIR.p, HARD = { length: 1.5, celsius: -10, radius: .02, correction: true, decay: .2 };
for (const [n, o] of [['開管', {}], ['閉管', { left: 'closed' }]]) { const b = P(o), head = t => { const s = state(b, t), v = s.right.map((r, i) => r + s.left[i]); return (v.reduce((a, x) => Math.abs(x) > Math.abs(a) ? x : a, 0) * K).toFixed(0).padStart(4); }; console.log(n, '1/4 往復ごとの音圧の頭(Pa)', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => head(k * b.N / 2)).join(' ')); }
// 波が着く前に、右の端から出ていく波があるか(ならしで前へにじむ分)。入れた波の頭を 1 とする
for (const [n, o] of [['標準の開管', {}], ['いちばん減る開管', HARD]]) { const b = P(o); let a = 0, front = b.N - 1; for (let t = 0; t < b.N; t++) a = Math.max(a, Math.abs(loop(b, t)[b.N]) * K / (b.d.pressure)); console.log(n, '波の先が着く前に、右の端から返る波/頭', (100 * a).toFixed(2) + '%  波の頭が着く時の高さ', (100 * Math.max(...loop(b, b.N + Math.round(b.P / 2))) * K / b.d.pressure).toFixed(0) + '%'); }
// 粒の動き + 通り抜けた分 = 粒の速さを時間で足したもの(刻みの前後の平均で足す)
for (const [n, o] of [['減らない開管', { decay: null }], ['減らない閉管', { decay: null, left: 'closed' }], ['標準の開管', {}], ['標準の閉管', { left: 'closed' }], ['いちばん減る開管', HARD], ['いちばん減る閉管', { ...HARD, left: 'closed' }]]) {
  const b = P(o), { N } = b, vel = t => { const { right: r, left: l } = state(b, t), v = new Float64Array(N + 1); for (let i = 1; i < N; i++) v[i] = b.c * (r[i] - l[i] + r[i - 1] - l[i - 1]) / 2; return v; };
  const I = new Float64Array(N + 1); let p = vel(0), w = 0, left = 0, amp = 0, d, still = 0; for (let t = 1; t <= b.P + 4 * b.L; t++) { const v = vel(t); d = displacement(b, t); for (let i = 1; i < N; i++) I[i] += (v[i] + p[i]) / 2 * b.dt; p = v; for (let i = 1; i < N; i++) { const y = d.plus[i] + d.minus[i], e = Math.abs(I[i] - y - d.through.shift); amp = Math.max(amp, Math.abs(y)); if (i === 1) left = Math.max(left, e); else w = Math.max(w, e); } if (t <= b.P) still = Math.max(still, Math.abs(d.plus[N] + d.minus[N] + d.through.shift)); }
  const e = displacement(b, b.P + 3); console.log(n.padEnd(9), '速さを足したものとの差/振れ 左端の1マス', (100 * left / amp).toFixed(2) + '% ほか', (100 * w / amp).toFixed(2) + '%', '振れ', (amp * 1e6).toFixed(1) + 'µm', '左の端の位置', ((e.plus[0] + e.minus[0]) * 1e6).toFixed(2) + 'µm', '4往復で通り抜けた分', (d.through.shift * 1e6).toFixed(0) + 'µm', 'たたく間の右の端の動き', (still * 1e6).toFixed(2) + 'µm');
}
{ const b = P({}); console.log('標準の開管 通り抜ける流れ(鳴り始め)', displacement(b, b.P).through.speed.toExponential(2), 'm/s、鳴り終わりまでに', (displacement(b, b.last).through.shift * 1e3).toFixed(2), 'mm'); }
for (const r of [.005, .01, .02]) { const o = P({ correction: true, radius: r }), c = P({ correction: true, radius: r, left: 'closed' }); console.log(`補正あり r=${r * 1e3}mm 開 ${o.f1.toFixed(1)} 閉 ${c.f1.toFixed(1)} 差 ${cents(o.f1 / c.f1).toFixed(2)} セント`); }
// 1 刻みを「進む(と、波が入る)」と「ならす」に分け、進む分の動きを、境目を通る波の速さ × 時間と比べる。全部の位置、たたいている間も含む
for (const [n, d] of [['標準の弦', STRING], ['標準の開管', PIPE], ['標準の閉管', { ...PIPE, left: 'closed' }], ['いちばん減る開管', { ...PIPE, ...HARD }], ['いちばん減る閉管', { ...PIPE, ...HARD, left: 'closed' }]]) {
  const b = compile(d), { N, L, R, dx } = b, r = b.string ? 1 : -1, g = b.string ? -1 : 1, open = !b.string && !b.closed; let e = 0, amp = 0;
  for (let t = 0; t < b.P + 2 * L; t++) {
    const u = loop(b, t), a = t < b.P ? b.tap[t] : 0, v = Float64Array.from({ length: L }, (_, s) => s ? u[s - 1] : R * u[L - 1] + a), A = displacement(b, t, u), Z = displacement(b, t + 1, v), mean = open ? u.reduce((x, y) => x + y, 0) / L : 0;
    for (let i = 0; i <= N; i++) { const y = A.plus[i] + A.minus[i] - A.push, z = Z.plus[i] + Z.minus[i] - Z.push, move = g * ((i ? u[i - 1] : v[0]) - r * u[i < N ? L - 1 - i : N - 1]) * dx, rest = open ? (2 * mean + a / L) * dx : b.closed ? a * dx : 0; e = Math.max(e, Math.abs(z - y + rest - move)); amp = Math.max(amp, Math.abs(y + A.push)); }
  }
  console.log(n.padEnd(9), '進む分だけの差/振れ', (e / amp).toExponential(1));
}
{ const b = P({ decay: null }), x = displacement(b, b.P).through, y = displacement(b, b.P + b.L).through; console.log('減らない開管 通り抜けた距離 たたき終わり', (x.shift * 1e6).toFixed(2), '1往復後', (y.shift * 1e6).toFixed(2), 'µm 1往復ぶん(速さ×時間)', (x.speed * b.L * b.dt * 1e6).toFixed(2)); }
