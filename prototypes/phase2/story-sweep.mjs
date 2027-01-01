// 解説の文の前提を、広い範囲の定義で調べる（設計書 7.9、付録 C.24）。
// 動かし方: cd prototypes/phase1; node --import ./hooks.mjs ../phase2/story-sweep.mjs <分けた番号> <分ける数>
import { arrivalsOf, createRun, energyOf, harmonicsOf, parseInstrument, stateAt, steadyOf, tickAt } from '../../src/engine/index.ts';
import { explain, findRemedy } from '../../src/explain/index.ts';

const [part = 0, parts = 1] = process.argv.slice(2).map(Number);
const defs = [];
for (const left of ['open', 'closed']) for (const length of [0.2, 0.3, 0.39, 0.6, 1, 1.5]) for (const decay of [0.2, 0.5, 2, 10, null]) for (const pressure of [20, 40, 60, 80, 100, 160, 250, 400, 600, 900, 1200]) for (const radius of [5, 10, 20]) for (const endCorrection of [false, true])
  defs.push({ format: 'acoustic-lens-instrument', version: 1, name: '吹く管', bodies: [{ type: 'pipe', length, left, temperature: 20, radius, endCorrection, decay, damping: 0.1, blow: { pressure, duration: 2, distance: 4, thickness: 1, offset: 0.1, ratio: 5 } }] });
const at = (run, tick) => stateAt(run, tick).state;
const label = ({ bodies: [b] }) => `${b.left} ${b.length} m ${b.decay} s ${b.blow.pressure} Pa r${b.radius} ${b.endCorrection}`;
const out = { count: 0, silent: {}, evens: [], lasting: [], risingHigh: [], over12: [], next: [], heads: {}, falling: [], noRemedy: [], numbers: {}, push: [], balance: [], speed: [] };
const keep = (list, value, name, n = 4) => { list.push([+value.toPrecision(3), name]); list.sort((a, b) => b[0] - a[0]); list.length = Math.min(list.length, n); };
const sinc = (x) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const push = (x) => x * Math.sin(2 * Math.PI * x) * sinc(x) * sinc((2 * x) / 3) * sinc(x / 3);
for (const definition of defs.filter((_, i) => i % parts === part)) {
  const run = createRun(parseInstrument(definition).instrument);
  const steady = steadyOf(run);
  const name = label(definition);
  out.count++;
  if (!steady.sound) {
    out.silent[steady.trend] = (out.silent[steady.trend] ?? 0) + 1;
    if (steady.trend === 'steady') keep(out.balance, steady.fed - steady.lost.vortex - steady.lost.pipe, name);
    const search = findRemedy(definition);
    let found;
    do found = search.next(); while (!found.done);
    if (found.value.change === null) out.noRemedy.push(name);
    continue;
  }
  const { overtone } = steady.sound;
  out.numbers[overtone] = (out.numbers[overtone] ?? 0) + 1;
  if (overtone > 12) out.over12.push(`${name}: ${overtone}`);
  const levels = harmonicsOf(at(run, steady.tick)).bodies[0].levels;
  if (definition.bodies[0].left === 'closed') keep(out.evens, Math.max(...[2, 4, 6, 8, 10, 12].map((n) => levels[n - 1])), name);
  const held = energyOf(at(run, steady.tick), 0).total;
  let before = null;
  for (let t = 1; t < 20; t++) {
    const tick = tickAt(run, t / 10);
    const scene = explain({ definition, run, state: at(run, tick), unit: 'tenth', speed: null }).scene;
    if (scene.growth === 'lasting') keep(out.lasting, Math.abs(scene.share - 1), `${name} @${t / 10} ${scene.share.toFixed(3)}`);
    if (scene.growth === 'rising') { keep(out.risingHigh, scene.share, `${name} @${t / 10}`); if (before !== null && scene.share < before * 0.98) keep(out.falling, before / scene.share, `${name} @${t / 10} ${before.toExponential(1)} → ${scene.share.toExponential(1)}`); }
    before = scene.share;
  }
  const { reach } = explain({ definition, run, state: at(run, 1), unit: 'eighth', speed: null }).scene;
  if (reach && overtone > 1) keep(out.push, push(reach.first) - push(reach.share), name);
  // 吹き終わりの後の、次に着く端と時間
  for (let k = 2; k < 18; k++) {
    const tick = run.blowEnd + k * 10 + 3;
    const scene = explain({ definition, run, state: at(run, tick), unit: 'eighth', speed: null }).scene;
    if (scene.kind !== 'travelling') { out.heads[scene.kind] = (out.heads[scene.kind] ?? 0) + 1; continue; }
    out.heads[scene.heads.length] = (out.heads[scene.heads.length] ?? 0) + 1;
    const [first] = arrivalsOf(run, tick, tick + run.roundTrip * 2);
    if (!first) { keep(out.next, 999, `${name} +${k} 着かない`); continue; }
    const off = Math.abs((first.tick - tick) - scene.next.time / run.tickSeconds);
    keep(out.next, off + (scene.next.end !== 'both' && scene.next.end !== first.end && off > 1 ? 100 : 0), `${name} +${k} n${overtone} ${scene.next.end}/${first.end}`);
  }
}
console.log(JSON.stringify(out));
