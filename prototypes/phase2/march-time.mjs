// いちばん重い 4 つの管で、2 秒ぶんを初めて計算する時間（STP-04、2C-03、付録 F.8）。機械が空いているときに、これだけを動かす。使い方（prototypes/phase1 で）: node --import ./hooks.mjs ../phase2/march-time.mjs
import { loadavg } from 'node:os';
import { createRun, parseInstrument, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const sample = SAMPLES['blow-open-1'], [body] = sample.bodies;
console.log('負荷', loadavg().map((each) => each.toFixed(1)).join(' '));
for (const left of ['open', 'closed']) for (const temperature of [-10, 40]) {
  const times = Array.from({ length: 8 }, () => {
    const run = createRun(parseInstrument({ ...sample, bodies: [{ ...body, length: 1.5, radius: 20, endCorrection: true, decay: 0.2, left, temperature, blow: { ...body.blow, pressure: 1200 } }] }).instrument), from = performance.now();
    stateAt(run, run.end);
    return performance.now() - from;
  });
  console.log(left, temperature, times.map((time) => time.toFixed(0)).join(' '), 'ミリ秒');
}
