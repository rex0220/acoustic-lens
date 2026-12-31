// 届く時間を決める 2 つの仮の値(window と slow)を 20% 増減し、強さを (window ÷ slow)² に合わせて変えたとき、同じ倍音が鳴るか
import { blow, describe, JET } from './blow.mjs';
for (const [left, P, n] of [['open', 100, 1], ['open', 500, 2], ['closed', 100, 1], ['closed', 500, 3]]) { const out = []; for (const a of [.8, 1.2]) for (const b of [.8, 1.2]) { const p = P * (a / b) ** 2, d = describe(blow({ left }, p, { window: JET.window * a, slow: JET.slow * b, blow: 1 }, 1.03)); out.push(`${p.toFixed(0)} Pa→${d.silent ? '鳴らない' : d.n}`); } console.log(left, P, '期待', n, out.join('、')); }
