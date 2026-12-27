// 並びの見本（layout.html）に使う値を、製品の計算から書き出す。使い方: node --import ./prototypes/phase1/hooks.mjs prototypes/phase1/write-layout.mjs
import { writeFileSync } from 'node:fs';
import { createRun, energyOf, harmonicsOf, parseInstrument, pressureOf, renderSound, shapeOf, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const short = (v, k = 1, d = 4) => Array.from(v, (x) => +(x * k).toPrecision(d));
function side(id, tick, moving) {
  const definition = SAMPLES[id]; const run = createRun(parseInstrument(definition).instrument); const body = definition.bodies[0]; const pipe = body.type === 'pipe'; const period = run.roundTrip * (body.left === 'closed' ? 2 : 1);
  const at = Math.min(run.end, tick < 0 ? run.end : Math.round(tick * run.roundTrip / 16)); const { state } = stateAt(run, at); const every = Math.ceil(period / 32);
  const f = Math.min(...run.bodies.map((b) => b.fundamental)); const from = Math.max(0, Math.floor(state.seconds * f) / f);
  return {
    id, pipe, closed: body.left === 'closed', moving, seconds: state.seconds, end: run.end * run.tickSeconds, bodies: definition.bodies, fundamentals: run.bodies.map((b) => b.fundamental), speed: run.bodies.map((b) => b.waveSpeed),
    shapes: definition.bodies.map((_, k) => { const s = shapeOf(state, k); let low = null, high = null; if (moving) for (let i = 0; i < period; i += every) { const v = shapeOf(stateAt(run, at - i).state, k).total; low = low ? low.map((x, j) => Math.min(x, v[j])) : v.slice(); high = high ? high.map((x, j) => Math.max(x, v[j])) : v.slice(); } return { forward: short(s.forward, 1000), backward: short(s.backward, 1000), total: short(s.total, 1000), through: (s.through?.distance ?? 0) * 1000, low: low && short(low, 1000), high: high && short(high, 1000) }; }),
    pressure: pipe ? (({ forward, backward, total }) => ({ forward: short(forward, 1, 3), backward: short(backward, 1, 3), total: short(total, 1, 3) }))(pressureOf(state, 0)) : null,
    harmonics: harmonicsOf(state), energy: definition.bodies.reduce((sum, _, k) => sum + energyOf(state, k).total, 0), modes: energyOf(state, 0),
    wave: { from, span: 3 / f, values: short(renderSound(run, Math.round(from * 48000), Math.ceil(3 / f * 48000)), 1, 3) },
    second: (() => { const all = renderSound(run, 0, 48000), step = 160; return Array.from({ length: 300 }, (_, i) => { const p = all.slice(i * step, (i + 1) * step); return [+Math.min(...p).toPrecision(3), +Math.max(...p).toPrecision(3)]; }); })(),
  };
}
const DATA = { string: { now: side('string-1', 5) }, stringPlay: { now: side('string-1', 1600, true) }, pipes: { before: side('open-pipe-1', 6), now: side('closed-pipe-1', 6) }, open: { before: side('closed-pipe-1', 12), now: side('open-pipe-1', 12) }, pluck: { before: side('pluck-end-1', 3), now: side('pluck-middle-1', 3) }, beats: { now: side('beats-1', 1173.3 * 0.5 * 12, true) } };
writeFileSync(new URL('./layout-data.js', import.meta.url), `const DATA=${JSON.stringify(DATA)};\n`);
for (const [k, v] of Object.entries(DATA)) console.log(k, (v.now.seconds * 1000).toFixed(3), 'ms', v.now.energy.toPrecision(4), JSON.stringify(v.now.modes).slice(0, 160), v.now.harmonics.centroid.toFixed(0));
