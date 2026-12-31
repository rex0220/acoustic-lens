// 2 秒ぶんを計算する時間(ミリ秒)。3 回の中央の値
import { blow } from './breath.mjs';
blow({ left: 'open' }, 100); blow({ left: 'closed' }, 100); const mid = f => { const t = [0, 1, 2].map(() => { const a = performance.now(); f(); return performance.now() - a; }).sort((x, y) => x - y); return t[1]; };
for (const [length, decay] of [[.2, .5], [.2, null], [.39, .5], [.39, .2], [.65, .5], [1, .5], [1.5, .2], [1.5, .5], [1.5, null]]) console.log(String(length).padEnd(5), String(decay).padEnd(5), [256, 512].map(cells => { const r = blow({ left: 'open', length, decay }, 300, { cells }); return `${r.b.N} マス M=${r.M}: ${mid(() => blow({ left: 'open', length, decay }, 300, { cells })).toFixed(0)} ms`; }).join('   '));
