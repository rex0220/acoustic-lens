// 変位が、離す前の頂点より高くなるか。0.05 秒ごとに求め直す揺れの幅から、線がはみ出すか
import { stiffRun } from './voice.mjs';
const { stateAt, shapeOf, rangeOf, tickAt } = await import('../../src/engine/index.ts');
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
const out = []; for (const [length, tension] of [[0.2, 20], [0.2, 150], [0.65, 37.5], [0.65, 80.65], [1.3, 150], [1.5, 20]]) for (const diameter of [0.4e-3, 1e-3, 1.2e-3]) for (const at of [5, 23, 50]) {
  const { run, v } = stiffRun({ length, tension, diameter, at, decay: null }), first = top(shapeOf(stateAt(run, 0).state, 0).total); let [total, single] = [0, 0];
  for (let k = 0; k < 800; k += 1) { const { forward, backward, total: whole } = shapeOf(stateAt(run, Math.round(k * run.roundTrip * 0.0937)).state, 0); total = Math.max(total, top(whole)); single = Math.max(single, top(forward), top(backward)); }
  let sum = 0; for (let n = 1; n < v.cells; n += 1) sum += Math.abs(v.size(n)); out.push({ name: `${length} m ${tension} N ${diameter * 1e3} mm ${at}%`, total: total / first, single: single / first, sum: sum / first }); }
for (const key of ['total', 'single', 'sum']) { out.sort((a, b) => b[key] - a[key]); console.log(key, '÷ 離す前の頂点: 最大', out.slice(0, 3).map((x) => `${x[key].toFixed(2)}（${x.name}）`).join('、'), '中央', out[out.length >> 1][key].toFixed(2)); }
for (const [name, o] of [['A', { diameter: 1e-3 }], ['B 短', { diameter: 1e-3, tension: 37.5 }], ['硬い端', { diameter: 1.2e-3, length: 0.2, tension: 20 }]]) { const { run } = stiffRun(o); let most = 0; for (const from of [0.05, 0.1, 0.25, 0.5, 1]) { const { low, high } = rangeOf(run, tickAt(run, from), 0), all = Math.max(...high); for (let k = 0; k < 60; k += 1) { const { total } = shapeOf(stateAt(run, tickAt(run, from + (0.05 * k) / 60)).state, 0); total.forEach((y, i) => { most = Math.max(most, (y - high[i]) / all, (low[i] - y) / all); }); } } console.log(name, `0.05 秒の間に、線が幅からはみ出す量 最大 ${(100 * most).toFixed(1)}%（揺れの頭との比）`); }
