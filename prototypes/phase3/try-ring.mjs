// 輪の試作: 形が合うか、頭の高さ、時間、音の頭がどこに来るか、1 往復した後の形の違い、揺れの幅、端に着いた波
import { stringOf, startOf, wavesAt } from './stiff.mjs';
import { heardOf, stiffRun, valuesOf, ringOf } from './voice.mjs';
const { stateAt, shapeOf, rangeOf, arrivalsOf } = await import('../../src/engine/index.ts');
const { returnedOf } = await import('../../src/explain/compare.ts');
const CASES = { '0.4': {}, 'A 1.0': { diameter: 1e-3 }, 'B 長': { diameter: 1e-3, length: 1.3, tension: 150 }, 'B 短': { diameter: 1e-3, tension: 37.5 }, '硬い端': { diameter: 1.2e-3, length: 0.2, tension: 20 }, '低い端': { diameter: 1.2e-3, length: 1.5, tension: 20 } };
for (const [name, o] of Object.entries(CASES)) {
  const { run, v } = stiffRun(o), s = stringOf({ ...o, young: 2.07e11 }), start = startOf(s, v.cells - 1);
  let worst = 0; for (const turns of [0, 0.3, 1, 7.7]) { const tick = Math.round(turns * run.roundTrip), { positions, forward, backward } = shapeOf(stateAt(run, tick).state, 0); for (let i = 0; i < positions.length; i += 7) { const [p, q] = wavesAt({ ...s, loss: v.loss }, start, tick * run.tickSeconds, positions[i]); worst = Math.max(worst, Math.abs(p - forward[i]), Math.abs(q - backward[i])); } }
  const shapeAt = (tick) => shapeOf(stateAt(run, tick).state, 0).total, first = shapeAt(0), top = Math.max(...first);
  const back = [1, 2, 5, 10, 50].map((k) => { const now = shapeAt(k * run.roundTrip), [a, b] = [first, now].map((x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0)); return `${k}: ${first.reduce((m, y, i) => Math.max(m, Math.abs(y / a - now[i] / b)), 0).toFixed(2)}`; });
  // 直近の 1 周期の範囲: いまの作り方（32 に分けて、間は波をずらす）と、すべての刻み
  const errors = [1, 10, 100].map((k) => { const at = Math.min(k * run.roundTrip, run.end), { low, high } = rangeOf(run, at, 0), [l, h] = [low.map(() => Infinity), high.map(() => -Infinity)]; for (let t = at - run.roundTrip + 1; t <= at; t += 1) shapeAt(t).forEach((y, i) => { l[i] = Math.min(l[i], y); h[i] = Math.max(h[i], y); }); const all = Math.max(...h); return `${k} 往復 ${((100 * Math.max(...low.map((y, i) => Math.abs(y - l[i])), ...high.map((y, i) => Math.abs(y - h[i])))) / all).toFixed(1)}%`; });
  const time = (f, count = 5) => { let best = Infinity; for (let k = 0; k < count; k += 1) { const t = performance.now(); f(k); best = Math.min(best, performance.now() - t); } return best.toFixed(1); };
  const heads = arrivalsOf(run, 0, 2 * run.roundTrip).map(({ tick, end, incoming }) => `${end === 'left' ? '左' : '右'}${(tick / run.roundTrip).toFixed(3)}(${(incoming * 1e3).toFixed(2)})`);
  console.log(`${name}｜N ${v.cells}、B ${v.B.toExponential(2)}｜形の差 ${(worst * 1e6).toFixed(2)} µm、頂点 ${(top * 1e3).toFixed(3)} mm｜往復の後の違い ${back.join(' ')}｜範囲の差 ${errors.join('、')}｜端に着いた頭 ${heads.join(' ')}｜時間: 1 つの時刻 ${time((k) => stateAt(run, 1000 + k))} ms（時刻 0: ${time(() => stateAt(run, 0))}）、範囲 ${time((k) => rangeOf(run, 5000 + k, 0), 3)} ms、1/8 の端の波 ${time((k) => arrivalsOf(run, 5000 + k, 5000 + k + run.roundTrip / 16), 3)} ms`);
}
