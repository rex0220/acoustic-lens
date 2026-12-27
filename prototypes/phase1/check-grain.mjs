// 粒の倍率の上限（5.7）。粒 60 個の、動きの頭と、隣の粒との間隔の縮み。初めの 2 周期の全部の刻みで調べる
import { createRun, parseInstrument, shapeOf, stateAt } from '../../src/engine/index.ts';
import { AIR_STIFFNESS } from '../../src/engine/constants.ts';
import { voicesIn } from '../../src/engine/run.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const P = SAMPLES['open-pipe-1'].bodies[0], STEPS = [1, 10, 100, 1000].flatMap((k) => [1, 1.5, 2, 3, 4, 5, 6, 8].map((v) => v * k)), list = []; let tight = 9, rough = 1, over = 0;
for (const length of [0.2, 0.39, 0.8, 1.5]) for (const left of ['open', 'closed']) for (const decay of [0.2, 0.5, null]) list.push({ ...P, length, left, decay }); for (const left of ['open', 'closed']) for (const temperature of [-10, 40]) list.push({ ...P, length: 1.5, left, temperature, radius: 20, endCorrection: true, decay: null });
for (const b of list) {
  const run = createRun(parseInstrument({ ...SAMPLES['string-1'], bodies: [b] }).instrument), closed = b.left === 'closed', period = run.roundTrip * (closed ? 2 : 1), { length } = voicesIn(run)[0].body; let head = 0, coarse = 0, squeeze = 0; const every = Math.ceil(period / 16);
  for (let t = 0; t <= 2 * period; t++) { const v = shapeOf(stateAt(run, t).state, 0).total, at = (i) => { const x = (i + 0.5) / 60 * (v.length - 1), k = Math.floor(x); return v[k] + (v[k + 1] - v[k]) * (x - k); }; const top = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0); head = Math.max(head, top); if (t % every === 0 && t <= period) coarse = Math.max(coarse, top); for (let i = 0; i < 59; i++) squeeze = Math.max(squeeze, (at(i) - at(i + 1)) / (length / 60)); }
  const limit = b.tap.pressure / AIR_STIFFNESS * (closed ? 2 : 1), byHead = STEPS.filter((s) => s * coarse <= 0.1 * length).at(-1), both = STEPS.filter((s) => s * coarse <= 0.1 * length && s * limit <= 0.7).at(-1); tight = Math.min(tight, 1 - both * squeeze); rough = Math.min(rough, coarse / head); over = Math.max(over, squeeze / limit);
  console.log(`${b.length} m ${closed ? '閉管' : '開管'} ${b.decay ?? '減らない'} ${b.temperature}℃`.padEnd(22), `動きの頭 ${(head * 1e6).toFixed(1)} µm、縮み ${squeeze.toExponential(2)}（上限の式 ${limit.toExponential(2)}） | 頭だけで決めると ${byHead} 倍、間隔 ${(1 - byHead * squeeze).toFixed(2)} | 決めた倍率 ${both} 倍、間隔 ${(1 - both * squeeze).toFixed(2)}`);
}
console.log(`決めた倍率での間隔の最小 ${tight.toFixed(2)}、縮み ÷ 上限の式 の最大 ${over.toFixed(3)}、16 分けの頭 ÷ 本当の頭 の最小 ${rough.toFixed(3)}`);
