// 設計レビュー 3A-02 の測り直し: 太いだけの弦を、(ア) いまの計算で刻みを細かくする、(イ) 硬い弦と同じ計算で B = 0 とする、の 2 つと、硬い弦の「減らない」の時間
// 動かし方: cd prototypes/phase3/review && node --import ../../phase1/hooks.mjs cost.mjs
import { stiffRun } from '../voice.mjs';
import { thickRun } from '../try-thick-run.mjs';
const { stateAt, shapeOf, rangeOf, arrivalsOf } = await import('../../../src/engine/index.ts');
const time = (f) => { const list = []; for (let i = 0; i < 4; i += 1) { const t = performance.now(); f(i); list.push(performance.now() - t); } return `${Math.min(...list).toFixed(1)}〜${Math.max(...list).toFixed(1)}`; };
const row = (name, run) => { const step = run.roundTrip / 16; console.log(`${name} N=${run.roundTrip / 2}: 状態と形 ${time((i) => shapeOf(stateAt(run, (i + 2) * step + 1).state, 0))}、幅 ${time((i) => rangeOf(run, run.roundTrip + i * 7, 0))}、端に着いた波（1/8） ${time((i) => arrivalsOf(run, (i + 1) * step, (i + 2) * step))} ms`); };
for (const decay of [1, null]) { console.log(`減り方 ${decay ?? '減らない'}`);
  for (const o of [{ length: 1.5, tension: 20, diameter: 1.2 }, { length: 0.65, tension: 80.65, diameter: 1 }]) { const m = { ...o, diameter: o.diameter * 1e-3, decay }; row(`  ${o.diameter} mm ${o.length} m 硬さ無し（ア）`, thickRun({ ...o, decay, floor: 48_000 }).run); row(`  ${o.diameter} mm ${o.length} m 硬さ無し（イ）`, stiffRun({ ...m, young: 1e-3 }).run); row(`  ${o.diameter} mm ${o.length} m 硬さ有り`, stiffRun(m).run); }
  row('  0.4 mm 1.5 m いまの弦', thickRun({ length: 1.5, tension: 20, diameter: 0.4, decay }).run); }
