// 範囲の端: 長さ・減り方・半径・気温ごとに、吹く強さと、鳴る倍音
import { blow, describe } from './blow.mjs';
const only = process.argv[2];
const Ps = [5, 10, 20, 40, 80, 120, 200, 300, 450, 700, 1000, 1500];
console.log(' '.repeat(34), Ps.map(p => String(p).padStart(5)).join(''));
let worst = 0, where = '';
for (const left of [only]) for (const length of [0.2, 0.39, 0.65, 1, 1.5]) for (const decay of [0.2, 0.5, 2, 10]) {
  const out = Ps.map(P => { const t = performance.now(), r = blow({ left, length, decay }, P, {}, 2.1); const ms = performance.now() - t; if (ms > worst) { worst = ms; where = `${length} m ${decay} 秒 ${P} Pa M=${r.M} L=${r.b.L} 刻み ${r.total}`; } const d = describe(r); return (d.silent ? '-' : d.n + (Math.abs(d.steady - 1) > .02 ? '~' : '')).padStart(5); });
  console.log(left.padEnd(6), String(length).padEnd(5), 'm 減', String(decay).padEnd(4), '秒 f1', (343.2 / (left === 'open' ? 2 : 4) / length).toFixed(0).padStart(4), ' ', out.join(''));
}
console.log('いちばん長い計算', worst.toFixed(0), 'ms', where);
