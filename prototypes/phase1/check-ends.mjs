// 解説のための「端に着いた波」: 区間の間に端を通った行きと帰りの波の、山と谷。4 つの実験の、初めの 2 往復を 1/8 ずつ
import { createRun, parseInstrument, pressureOf, shapeOf, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
for (const id of ['string-1', 'open-pipe-1', 'closed-pipe-1', 'pluck-end-1', 'pluck-middle-1']) {
  const definition = SAMPLES[id]; const run = createRun(parseInstrument(definition).instrument); const pipe = definition.bodies[0].type === 'pipe';
  const step = run.roundTrip / 16; const series = { left: { in: [], out: [] }, right: { in: [], out: [] } };
  for (let t = 0; t <= run.roundTrip * 2 + 1; t++) { const { state } = stateAt(run, t); const { forward: f, backward: b } = pipe ? pressureOf(state, 0) : shapeOf(state, 0); series.left.in.push(b[0]); series.left.out.push(f[0]); series.right.in.push(f.at(-1)); series.right.out.push(b.at(-1)); }
  const top = Math.max(...series.right.in.map(Math.abs)); const unit = pipe ? 1 : 1000; const lines = [];
  for (let k = 0; k < 32; k++) { const found = []; for (const end of ['left', 'right']) { const v = series[end].in; for (let t = k * step + 1; t <= (k + 1) * step; t++) { const a = Math.abs(v[t]); if (a > top * 0.3 && a >= Math.abs(v[t - 1]) && a > Math.abs(v[t + 1]) && Math.sign(v[t]) === Math.sign(v[t - 1] || v[t])) found.push(`${end === 'left' ? '左' : '右'}:${(v[t] * unit).toFixed(2)}→${(Math.max(...[-2, -1, 0, 1, 2].map((d) => series[end].out[t + d] ?? 0).map((x) => x * -Math.sign(v[t]))) * -Math.sign(v[t]) * unit).toFixed(2)}`); } } lines.push(`${k + 1}${found.length ? '[' + found.join(' ') + ']' : ''}`); }
  console.log(id, lines.join(' '));
}
