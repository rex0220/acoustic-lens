// 倍音ごとのエネルギーの割合。1 往復ぶんの波を倍音に分ける
import { STRING, PIPE, compile, state } from './model.mjs';
export function modes(b, t, count = 8) {
  const { N } = b, { right, left } = state(b, t), w = new Float64Array(2 * N); let all = 0;
  for (let i = 0; i < N; i++) { w[N - 1 - i] = right[i]; w[N + i] = b.rl * left[i]; } for (const v of w) all += v * v;
  const share = n => { let re = 0, im = 0; const k = Math.PI * n / (b.closed ? 2 * N : N); for (let j = 0; j < 2 * N; j++) { re += w[j] * Math.cos(k * (j + .5)); im += w[j] * Math.sin(k * (j + .5)); } return (re * re + im * im) * (n ? 2 : 1) / (2 * N) / all; };
  return { list: Array.from({ length: count }, (_, i) => b.closed && i % 2 ? 0 : share(i + 1)), through: b.string || b.closed ? 0 : share(0), sum: (() => { let s = b.closed ? 0 : share(0); for (let n = 1; n <= (b.closed ? 2 * N : N); n += b.closed ? 2 : 1) s += share(n) * (n === (b.closed ? 2 * N : N) ? .5 : 1); return s; })() };
}
const pc = a => a.map(v => (100 * v).toFixed(1).padStart(5)).join(' ');
const q = compile({ ...STRING, decay: null }), T = Array.from({ length: 4000 }, (_, i) => (Math.sin((i + 1) * Math.PI * .23) / (i + 1)) ** 2), S = T.reduce((a, v) => a + v);
console.log('減らない弦', pc(modes(q, 0).list), '合計', modes(q, 0).sum.toFixed(6)); console.log('理論      ', pc(T.slice(0, 8).map(v => v / S)));
for (const [n, d] of [['弦', STRING], ['弦50%', { ...STRING, at: .5 }], ['開管', PIPE], ['閉管', { ...PIPE, left: 'closed' }]]) { const b = compile(d); for (const k of [d.kind === 'pipe' ? 1 : 0, 20]) { const m = modes(b, 2 * b.N * k); console.log(n, `${k}往復`, pc(m.list), '通り抜け', (100 * m.through).toFixed(1), '合計', m.sum.toFixed(4)); } }
