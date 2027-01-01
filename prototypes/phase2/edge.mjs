// 鳴る境目のすぐ下の音の頭と、鳴らない管の育ち方・収支を、660 とおりの管で調べる（付録 F.8）。1 分ほど。
// 使い方（prototypes/phase1 で、5 つを同時に）: for i in 0 1 2 3 4; do node --import ./hooks.mjs ../phase2/edge.mjs $i 5 > 置き場所/edge-$i.jsonl & done; wait; node ../phase2/edge-sum.mjs 置き場所
import { createRun, parseInstrument, peakOf, steadyOf } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { STRENGTHS } from '../../src/ui/model/strength.ts';
const [part, parts] = process.argv.slice(2).map(Number), sample = SAMPLES['blow-open-1'], [body] = sample.bodies;
const product = (choices) => Object.entries(choices).reduce((list, [key, values]) => list.flatMap((x) => values.map((value) => ({ ...x, [key]: value }))), [{}]);
const all = product({ length: [0.2, 0.3, 0.39, 0.65, 1, 1.5], left: ['open', 'closed'], decay: [0.2, 0.5, 2, 10, null], radius: [5, 10, 20], temperature: [-10, 20, 40], endCorrection: [false, true] })
  .filter((o) => !(o.endCorrection && o.radius === 5) && !(o.temperature !== 20 && o.radius === 10));
/** 1 回吹いて、値を書き出す。鳴ったかを返す */
const blow = (o, pressure) => {
  const run = createRun(parseInstrument({ ...sample, bodies: [{ ...body, ...o, blow: { ...body.blow, pressure } }] }).instrument);
  const { speed, trend, isGaining, sound, fed, lost } = steadyOf(run);
  console.log(JSON.stringify({ o, p: pressure, speed, trend, isGaining, sounds: sound !== null, number: sound?.overtone, fed, lost: lost.vortex + lost.pipe, peak: peakOf(run) }));
  return sound !== null;
};
for (const o of all.filter((_, i) => i % parts === part)) {
  // つまみの 7 段おきに強くし、初めて鳴ったら、つまみの 1 段まで、さらに 0.001 Pa まで追い込む
  let low = null;
  for (const high of STRENGTHS.filter((_, i) => i % 7 === 0)) {
    if (!blow(o, high)) { low = high; continue; }
    if (low === null) break;
    let [a, b] = [low, high];
    for (;;) { const between = STRENGTHS.filter((x) => x > a && x < b); if (between.length === 0) break; const middle = between[between.length >> 1]; if (blow(o, middle)) b = middle; else a = middle; }
    for (let i = 0; i < 9; i++) { const middle = Math.round(500 * (a + b)) / 1000; if (middle === a || middle === b) break; if (blow(o, middle)) b = middle; else a = middle; }
    break;
  }
}
