// 図のための計算の時間と、1 回の描き替えで動く幅
import { createRun, energyOf, harmonicsOf, parseInstrument, pressureOf, renderSound, shapeOf, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0];
const open = (d) => { const p = parseInstrument(d); if (!p.ok) throw new Error(JSON.stringify(p)); return createRun(p.instrument); };
const cases = { ...SAMPLES, '重い弦 2 本': { ...SAMPLES['beats-1'], bodies: [{ ...S, length: 1.5, decay: 10 }, { ...S, length: 1.5, tension: 82, decay: 10 }] }, '長い閉管': { ...SAMPLES['closed-pipe-1'], bodies: [{ ...P, left: 'closed', length: 1.5, decay: 10 }] } };
const time = (f, n = 40) => { const all = []; for (let i = 0; i < n; i++) { const t = performance.now(); f(i); all.push(performance.now() - t); } all.sort((a, b) => a - b); return `${all[n >> 1].toFixed(2)}(${all.at(-1).toFixed(1)})`; };
console.log('ミリ秒、中央値（最大）。1 コマ=状態+形、範囲=直近 1 周期の全刻み / 32 コマ、波形=3 周期・1 秒');
for (const [name, definition] of Object.entries(cases)) {
  const run = open(definition); const body = definition.bodies[0]; const closed = body.left === 'closed'; const period = run.roundTrip * (closed ? 2 : 1);
  const at = (i) => Math.min(run.end, period + Math.round((run.end - period) * ((i * 0.618) % 1)));
  const frame = (tick) => { const { state } = stateAt(run, tick); return definition.bodies.map((_, k) => { const s = shapeOf(state, k); if (body.type === 'pipe') pressureOf(state, k); return s; }); };
  const range = (tick, every) => { const found = definition.bodies.map(() => ({ low: null, high: null })); for (let k = 0; k < period; k += every) frame(tick - k).forEach(({ total }, j) => { const f = found[j]; if (!f.low) { f.low = total.slice(); f.high = total.slice(); } else for (let i = 0; i < total.length; i++) { if (total[i] < f.low[i]) f.low[i] = total[i]; if (total[i] > f.high[i]) f.high[i] = total[i]; } }); return found; };
  const full = range(at(3), 1), thin = range(at(3), Math.ceil(period / 32)); let miss = 0, top = 0; full.forEach((f, j) => f.high.forEach((v, i) => { top = Math.max(top, v - f.low[i]); miss = Math.max(miss, v - thin[j].high[i], thin[j].low[i] - f.low[i]); }));
  const seconds = run.bodies[0].fundamental; const px = (share) => (600 * share).toFixed(1);
  console.log(name.padEnd(14), `N=${run.roundTrip / 2} 刻み=${(run.tickSeconds * 1e6).toFixed(1)}µs`, '1 コマ', time((i) => frame(at(i))), '倍音+残り', time((i) => { const { state } = stateAt(run, at(i)); harmonicsOf(state); energyOf(state, 0); }), '範囲', time((i) => range(at(i), 1), 8), '32 コマ', time((i) => range(at(i), Math.ceil(period / 32)), 20), `欠け ${(miss / top * 100).toFixed(1)}%`,
    '波形 3 周期', time((i) => renderSound(run, i * 100, Math.ceil(3 / seconds * 48_000))), '1 秒', time((i) => renderSound(run, i * 1000, 48_000), 5),
    `| 60 回/秒の 1 回: 1/200 = ${(1 / 60 / 200 / run.tickSeconds).toFixed(1)} 刻み ${px(1 / 60 / 200 / run.tickSeconds / (run.roundTrip / 2))}px、1/1000 = ${(1 / 60 / 1000 / run.tickSeconds).toFixed(2)} 刻み ${px(1 / 60 / 1000 / run.tickSeconds / (run.roundTrip / 2))}px、1 刻み ${px(1 / (run.roundTrip / 2))}px、端から端 ${(run.roundTrip / 2 * run.tickSeconds * 1000).toFixed(1)}秒@1/1000`);
}
