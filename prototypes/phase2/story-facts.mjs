// 解説に書く数を、まとめて出す（設計書 7.9、付録 C.24）。
// 動かし方: cd prototypes/phase1; node --import ./hooks.mjs ../phase2/story-facts.mjs
import { arrivalsOf, breathOf, createRun, energyOf, harmonicsOf, parseInstrument, stateAt, steadyOf, tickAt } from '../../src/engine/index.ts';

const pipe = (left, pressure, length = 0.39, decay = 0.5) => ({
  format: 'acoustic-lens-instrument', version: 1, name: '吹く管',
  bodies: [{ type: 'pipe', length, left, temperature: 20, radius: 10, endCorrection: false, decay, damping: 0.1, blow: { pressure, duration: 2, distance: 4, thickness: 1, offset: 0.1, ratio: 5 } }],
});
const at = (run, tick) => {
  const result = stateAt(run, tick);
  if (!result.ok) throw new Error(`${tick} を計算できません`);
  return result.state;
};
const CASES = { 'open 100': ['open', 100], 'open 400': ['open', 400], 'open 500': ['open', 500], 'closed 100': ['closed', 100], 'closed 500': ['closed', 500], 'closed 1200': ['closed', 1200], 'open 57': ['open', 57], 'open 40': ['open', 40], 'open 1 m 80': ['open', 80, 1] };

for (const [name, values] of Object.entries(CASES)) {
  const { instrument } = parseInstrument(pipe(...values));
  const began = performance.now();
  const run = createRun(instrument);
  const steady = steadyOf(run);
  const took = performance.now() - began;
  const end = at(run, steady.tick);
  const seconds = (tick) => (tick === null ? null : +(tick * run.tickSeconds).toFixed(4));
  console.log(`\n${name}: 計算 ${took.toFixed(0)} ms、${steady.trend}`, steady.sound && [+steady.sound.pitch.toFixed(1), steady.sound.overtone], { speed: steady.speed, fed: steady.fed, ...steady.lost, grown: seconds(steady.grownTick), end: seconds(run.end), blowEnd: seconds(run.blowEnd), trip: run.roundTrip });
  console.log('  倍音', Array.from(harmonicsOf(end).bodies[0].levels, (level) => level.toFixed(0)).join(' '));
  const held = energyOf(end, 0).total;
  console.log('  大きさ', [0.1, 0.2, 0.3, 0.4, 0.5, 0.8, 1.2, 1.9].map((t) => `${t}: ${(100 * Math.sqrt(energyOf(at(run, tickAt(run, t)), 0).total / held)).toFixed(1)}%`).join('  '));
  const from = Math.round(steady.tick / run.roundTrip) * run.roundTrip;
  for (const { end: side, tick, incoming, outgoing } of arrivalsOf(run, from - run.roundTrip, from)) console.log(`  ${side} ${tick - from}: ${incoming.toFixed(3)} → ${outgoing.toFixed(3)}、足した分 ${(outgoing + incoming).toFixed(3)} Pa`);
  for (let k = 0; k < 16; k += 2) {
    const { flow, inward, added, speed, delay } = breathOf(at(run, from + Math.round((k * run.roundTrip) / 16)));
    console.log(`  ${k}/16: 口 ${flow.toFixed(4)} m/s、中へ ${(100 * inward).toFixed(0)}%、押す ${added.toFixed(2)} Pa、息 ${speed.toFixed(1)} m/s、${(delay * 1000).toFixed(3)} ms`);
  }
}
