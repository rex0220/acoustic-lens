// 変位の上限（場所ごとに、倍音の大きさを絶対値で足したもの）が、離す前の頂点の何倍か。実験の弦と、範囲の端。求める時間も
import { stiffRun, valuesOf } from './voice.mjs';
const { stateAt, shapeOf } = await import('../../src/engine/index.ts');
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
export function boundOf(v, places = 64) { let most = 0; const sizes = []; for (let n = 1; n < v.cells; n += 1) { const s = Math.abs(v.size(n)); if (s < 1e-9) continue; sizes.push([n, s]); } for (let i = 1; i < places; i += 1) { let sum = 0; for (const [n, s] of sizes) sum += s * Math.abs(Math.sin((n * Math.PI * i) / places)); most = Math.max(most, sum); } return most; }
const rows = []; for (const [length, tension, diameter] of [[0.65, 80.65, 1e-3], [1.3, 150, 1e-3], [0.65, 37.5, 1e-3], [0.65, 80.65, 0.4e-3], [0.2, 20, 1.2e-3], [1.5, 20, 1.2e-3]]) for (const at of [5, 10, 23, 35, 50]) { const o = { length, tension, diameter, at }, { run, v } = stiffRun({ ...o, decay: null }), first = top(shapeOf(stateAt(run, 0).state, 0).total); let most = 0; for (let k = 0; k < 300; k += 1) most = Math.max(most, top(shapeOf(stateAt(run, Math.round(k * run.roundTrip * 0.137)).state, 0).total)); const t = performance.now(), bound = boundOf(v); rows.push(`${length} m ${tension} N ${diameter * 1e3} mm ${at}%: 本当 ${(most / first).toFixed(2)}、上限 ${(bound / first).toFixed(2)}（${(performance.now() - t).toFixed(1)} ms）`); }
console.log(rows.join('\n'));
