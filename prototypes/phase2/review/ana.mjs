// survey.mjs の値を読んで、レビューの指摘ごとに数える
import { readdirSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; const dir = tmpdir();
const all = readdirSync(dir).filter(f => /^acoustic-lens-survey-.*jsonl$/.test(f)).flatMap(f => readFileSync(`${dir}/${f}`, 'utf8').trim().split('\n').map(l => JSON.parse(l)));
const on = all.filter(x => x.z >= .01), off = all.filter(x => x.z < .01), id = x => `${x.left} ${x.set} ${x.length}m ${x.decay}s ${x.P}Pa n${x.n}`;
console.log('全部', all.length, '鳴る', on.length, '鳴らない', off.length);
const high = on.filter(x => x.n > 12); console.log('13 倍音以上', high.length, '最大', Math.max(...high.map(x => x.n)), '最も短い長さ', Math.min(...high.map(x => x.length)), '減り方', [...new Set(high.map(x => x.decay))], '最も弱い', Math.min(...high.map(x => x.P)), [...new Set(high.map(x => x.left + ' ' + x.length + 'm n' + x.n))].join('、'));
const n89 = on.filter(x => x.n > 8); console.log('9 倍音以上', n89.length, [...new Set(n89.map(x => x.left + ' ' + x.length + ' ' + x.decay))].join('、'));
// 鳴らないもの
const g = x => x.z / x.z0, kinds = { 育つ: off.filter(x => g(x) > 1.02), 減る: off.filter(x => g(x) < .98), どちらでもない: off.filter(x => g(x) >= .98 && g(x) <= 1.02) };
for (const [k, v] of Object.entries(kinds)) console.log(k, v.length, '口の速さ 最大', Math.max(0, ...v.map(x => x.z * 1e3)).toFixed(3), '頭 最大', Math.max(0, ...v.map(x => x.peak)).toFixed(5), 'Pa', 'fed>lost', v.filter(x => x.fed > x.lost).length, 'fed>0', v.filter(x => x.fed > 0).length);
console.log(' 育つの例', kinds.育つ.sort((a, b) => b.z - a.z).slice(0, 14).map(x => id(x) + ` ${(x.z * 1e3).toFixed(3)}mm/s ×${g(x).toFixed(2)} fed/lost ${(x.fed / x.lost).toFixed(2)}`).join('\n   '));
console.log(' 中立の例', kinds.どちらでもない.sort((a, b) => b.z - a.z).slice(0, 8).map(x => id(x) + ` ${(x.z * 1e3).toExponential(1)}mm/s ×${g(x).toFixed(3)} fed/lost ${(x.fed / x.lost).toFixed(2)}`).join('\n   '));
console.log(' 減るの例(大)', kinds.減る.sort((a, b) => b.z - a.z).slice(0, 8).map(x => id(x) + ` ${(x.z * 1e3).toExponential(1)}mm/s ×${g(x).toFixed(3)} fed/lost ${(x.fed / x.lost).toFixed(2)}`).join('\n   '));
// 釣り合い
const steady = on.filter(x => Math.abs(g(x) - 1) < .005); const rel = steady.map(x => [Math.abs(x.fed - x.lost) / x.fed, x]).sort((a, b) => b[0] - a[0]); console.log('続いている', steady.length, '差の最大', rel.slice(0, 6).map(([r, x]) => `${(100 * r).toFixed(2)}% ${id(x)}`).join('、'));
const grow = on.filter(x => Math.abs(g(x) - 1) >= .005); console.log('鳴るが、まだ変わっている', grow.length, grow.sort((a, b) => g(b) - g(a)).slice(0, 10).map(x => `${id(x)} ×${g(x).toFixed(2)} ${(x.z * 1e3).toFixed(0)}mm/s fed/lost ${(x.fed / x.lost).toFixed(2)}`).join('、'));
console.log('鳴るものの最小の速さ', on.sort((a, b) => a.z - b.z).slice(0, 6).map(x => `${id(x)} ${(x.z * 1e3).toFixed(0)} 頭 ${x.peak.toFixed(4)}`).join('、'));
// 跳んだ音: 息の力が、1 倍音より、鳴っている倍音のほうが強いか
const over = on.filter(x => x.n > 1), bad = over.filter(x => x.own <= x.first); console.log('跳んだ', over.length, '息の力が 1 倍音より弱い', bad.length, bad.slice(0, 5).map(x => `${id(x)} own ${x.own.toFixed(3)} first ${x.first.toFixed(3)} x1 ${(x.f1 * x.T).toFixed(2)} xn ${(x.f * x.T).toFixed(2)}`).join('、'));
const r = over.map(x => x.f * x.T), r1 = over.map(x => x.f1 * x.T), b = on.filter(x => x.n === 1).map(x => x.f * x.T); console.log('届く時間÷周期 跳んだ音', Math.min(...r).toFixed(3), Math.max(...r).toFixed(3), ' そのときの 1 倍音', Math.min(...r1).toFixed(3), Math.max(...r1).toFixed(3), ' 1 倍音で鳴る', Math.min(...b).toFixed(3), Math.max(...b).toFixed(3));
for (const lim of [1.005, 1.02, 1.05]) console.log(`鳴るもののうち、0.2 秒で ${lim} 倍より大きくなっている`, on.filter(x => g(x) > lim).length, '小さくなっている', on.filter(x => g(x) < 1 / lim).length);
