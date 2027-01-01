// 息を弱めている 20 ミリ秒の間に、大きさがどう変わるか（2D-02、付録 F.8）。使い方（prototypes/phase1 で）: node --import ./hooks.mjs ../phase2/fade-out.mjs
import { createRun, energyOf, parseInstrument, stateAt, steadyOf } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const sample = SAMPLES['blow-open-1'], [body] = sample.bodies, ends = [];
for (const length of [0.2, 0.39, 1, 1.5]) for (const left of ['open', 'closed']) for (const decay of [0.2, 0.5, 10, null]) for (const pressure of [22, 45, 58, 62, 100, 180, 300, 500, 1200]) {
  const run = createRun(parseInstrument({ ...sample, bodies: [{ ...body, length, left, decay, blow: { ...body.blow, pressure } }] }).instrument), { tick, sound } = steadyOf(run);
  if (sound !== null) { const held = (at) => energyOf(stateAt(run, at).state, 0).total; ends.push(Math.sqrt(held(run.blowEnd) / held(tick))); }
}
console.log(`鳴る ${ends.length} とおり。吹き終わりの大きさは、弱め始めたときの ${(100 * Math.min(...ends)).toFixed(0)}〜${(100 * Math.max(...ends)).toFixed(0)}%。小さくならない ${ends.filter((end) => end > 1).length}`);
