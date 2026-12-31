// 弦とたたく管の値が、v1.1.0 とビットまで同じかを、2 つのソースを並べて比べる（TST-07）。
// 使い方（prototypes/phase1 で）: git archive v1.1.0 src | tar -x -C 空のフォルダー; node --import ./hooks.mjs ../phase2/unchanged.mjs そのフォルダー
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const here = resolve(import.meta.dirname, '../..'), old = resolve(process.argv[2]);
const [a, b] = await Promise.all([old, here].map((root) => import(join(root, 'src/engine/index.ts'))));
const samples = readdirSync(join(old, 'src/samples')).filter((name) => name.endsWith('.json')).map((name) => JSON.parse(readFileSync(join(old, 'src/samples', name), 'utf8')));
const string = (o) => ({ type: 'string', length: 0.65, tension: 80.65, density: 0.986, decay: 4, damping: 0.06, pluck: { at: 23, height: 3 }, ...o });
const pipe = (o) => ({ type: 'pipe', length: 0.39, left: 'open', temperature: 20, radius: 10, endCorrection: false, decay: 0.5, damping: 0.1, tap: { duration: 0.5, pressure: 100 }, ...o });
const product = (choices) => Object.entries(choices).reduce((list, [key, values]) => list.flatMap((x) => values.map((value) => ({ ...x, [key]: value }))), [{}]);
const define = (...bodies) => ({ format: 'acoustic-lens-instrument', version: 1, name: 'x', bodies });
const all = [...samples,
  ...product({ length: [0.2, 0.65, 1.5], tension: [20, 80.65, 150], decay: [1, 10, null], pluck: [5, 23, 50].map((at) => ({ at, height: 3 })) }).map((o) => define(string(o))),
  ...product({ length: [0.2, 0.39, 1.5], temperature: [-10, 20, 40], radius: [5, 20], endCorrection: [true, false], left: ['open', 'closed'], decay: [0.2, 0.5, null] }).map((o) => define(pipe(o))),
  define(string({}), string({ tension: 82, decay: 7 })), define(string({ length: 1.5, decay: null }), string({ length: 0.2, tension: 150 }))];
let count = 0, bad = 0; const where = new Set();
const view = new DataView(new ArrayBuffer(16));
const same = (x, y) => { view.setFloat64(0, x); view.setFloat64(8, y); return view.getBigUint64(0) === view.getBigUint64(8); };
function compare(x, y, name) {
  if (typeof x === 'number') { count++; if (!same(x, y)) { bad++; where.add(name); } return; }
  if (x === null || typeof x !== 'object') { count++; if (x !== y) { bad++; where.add(name); } return; }
  if (x.length !== y?.length) { bad++; where.add(`${name}.length`); return; }
  for (const key of ArrayBuffer.isView(x) ? x.keys() : Object.keys(x)) compare(x[key], y[key], ArrayBuffer.isView(x) ? name : `${name}.${key}`.replace(/\.\d+/g, ''));
}
const read = (e, json) => {
  const made = e.parseInstrument(json); if (!made.ok) throw new Error(JSON.stringify(made)); const run = e.createRun(made.instrument), n = made.instrument.bodies.length, out = { run: { end: run.end, tickSeconds: run.tickSeconds, roundTrip: run.roundTrip, tapEnd: run.tapEnd, bodies: run.bodies }, peak: e.peakOf(run) };
  const ticks = [0, 7, 50, run.tapEnd, run.roundTrip + 3, Math.round(run.end * 0.31), run.end];
  out.states = ticks.map((t) => { const { state } = e.stateAt(run, t); return { tick: state.tick, seconds: state.seconds, harmonics: e.harmonicsOf(state), bodies: Array.from({ length: n }, (_, i) => ({ shape: e.shapeOf(state, i), pressure: e.pressureOf(state, i), energy: e.energyOf(state, i), single: [1, 2, 3, 12].map((k) => e.harmonicShapeOf(state, i, k)), range: e.rangeOf(run, t, i) })) }; });
  out.arrivals = e.arrivalsOf(run, 0, 2 * run.roundTrip); out.sound = [e.renderSound(run, 0, 1500), e.renderSound(run, Math.round(0.4 * run.end * run.tickSeconds * 48000), 300)];
  out.marks = ['eighth', 'round-trip', 'tenth'].map((unit) => [e.nextMark(run, 0, unit), e.nextMark(run, 777, unit), e.previousMark(run, 777, unit), e.previousMark(run, run.end, unit)]);
  return out;
};
all.forEach((json) => compare(read(a, json), read(b, json), ''));
console.log(`定義 ${all.length} とおり、値 ${count} 個のうち、違うもの ${bad}`, [...where].join(' '));
