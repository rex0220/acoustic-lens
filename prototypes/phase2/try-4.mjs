// 仮の値を 20% ずつ増減した組み合わせで、鳴る倍音が変わらないか。引数は 8 つに分けた番号
import { blow, describe, JET } from './blow.mjs';
const part = +process.argv[2], keys = ['height', 'window', 'half', 'offset', 'grow', 'slow', 'ratio', 'vena', 'decay', 'damp'], want = [['open', 100, 1], ['open', 150, 1], ['open', 500, 2], ['open', 600, 2], ['closed', 60, 1], ['closed', 100, 1], ['closed', 300, 3], ['closed', 500, 3]];
const [left, P, n] = want[part], base = { ...JET, decay: .5, damp: .1 }, count = {}; let bad = 0, low = 1e9, high = -1e9; const blame = {};
for (let c = 0; c < 1024; c += 1) {
  const bits = c; let ones = 0; for (let i = 0; i < 10; i++) ones += bits >> i & 1; if (ones % 2) continue; // 半分(偶数個を増やしたもの)だけ
  const v = {}; keys.forEach((k, i) => v[k] = base[k] * (bits >> i & 1 ? 1.2 : .8)); const { decay, damp, ...jet } = v;
  const d = describe(blow({ left, decay, damp }, P, { ...jet, blow: .8 }, .85), .5, .25), key = d.silent ? '鳴らない' : d.n; count[key] = (count[key] ?? 0) + 1;
  if (key !== n) { bad++; keys.forEach((k, i) => blame[k] = (blame[k] ?? 0) + (bits >> i & 1 ? 1 : -1)); } else { low = Math.min(low, d.cents); high = Math.max(high, d.cents); }
}
console.log(left, P, 'Pa 期待', n, JSON.stringify(count), '高さのずれ', low.toFixed(0), '〜', high.toFixed(0), 'c 外れ', bad, bad ? JSON.stringify(blame) : '');
