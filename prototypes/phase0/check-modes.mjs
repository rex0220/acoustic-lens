// 倍音ごとのエネルギーの割合。J に戻した合計を、残っているエネルギーと比べる
import { STRING, PIPE, compile, shares, energy, loop, part } from './model.mjs';
const pc = a => a.map(v => (100 * v).toFixed(1).padStart(5)).join(' '), T = Array.from({ length: 4000 }, (_, i) => (Math.sin((i + 1) * Math.PI * .23) / (i + 1)) ** 2), S = T.reduce((a, v) => a + v);
console.log('減らない弦 ', pc(shares(compile({ ...STRING, decay: null }), 0).list)); console.log('理論       ', pc(T.slice(0, 8).map(v => v / S)));
for (const [n, d] of [['弦', STRING], ['弦50%', { ...STRING, at: .5 }], ['開管', PIPE], ['閉管', { ...PIPE, left: 'closed' }]]) { const b = compile(d); for (const k of [0, 20]) { const m = shares(b, b.P + k * b.L); console.log(n.padEnd(5), `${k}往復`.padEnd(4), pc(m.list), '通り抜け', (100 * m.through).toFixed(1), '残り', (100 * m.rest).toFixed(1)); } }
console.log('時刻 0 の管', shares(compile(PIPE), 0));
let w = 0; for (const d of [STRING, PIPE, { ...PIPE, left: 'closed' }, { ...PIPE, length: 1.5, celsius: -10, radius: .02, correction: true, decay: .2 }]) { const b = compile(d); for (const t of [b.P, b.P + 7, b.P + b.N - 3, b.P + b.N + 24, b.P + 3 * b.L + 11]) { const u = loop(b, t); let s = 0; const n0 = b.closed ? 1 : 0, st = b.closed ? 2 : 1, top = b.closed ? b.L : b.N; for (let n = n0; n <= top; n += st) { const { re, im } = part(b, u, n); s += (re * re + im * im) * (n === 0 || n === top ? (n ? .25 : 1) : .5) * b.L; } w = Math.max(w, Math.abs(b.stiff * b.dx * s / energy(b, t) - 1)); } }
console.log('全部の成分を J で足したものと、残っているエネルギーの差/全体', w.toExponential(1));
