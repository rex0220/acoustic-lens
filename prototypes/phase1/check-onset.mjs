// 弦の音が時刻 0 で始まるときの段と、鳴っている間に毎周期ある段の比（5.4）。1x の描き替え 1 回で、開管の流れが進む距離（5.7）
import { createRun, parseInstrument, renderSound, shapeOf, stateAt } from '../../src/engine/index.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const S = SAMPLES['string-1'].bodies[0]; let worst = 0;
for (const length of [0.2, 0.65, 1.5]) for (const at of [5, 10, 23, 37, 50]) for (const tension of [20, 150]) { const run = createRun(parseInstrument({ ...SAMPLES['string-1'], bodies: [{ ...S, length, tension, pluck: { ...S.pluck, at } }] }).instrument); const f = run.bodies[0].fundamental; const v = renderSound(run, 0, Math.ceil(1.05 / f * 48000)); const flat = (from) => v[Math.round(from / f * 48000)]; const high = flat(at / 500), low = flat(0.5); worst = Math.max(worst, Math.abs(high) / Math.abs(high - low)); }
console.log('時刻 0 の段 ÷ 毎周期の段 の最大', worst.toFixed(3));
const run = createRun(parseInstrument(SAMPLES['open-pipe-1']).instrument); const d = (t) => shapeOf(stateAt(run, t).state, 0).through.distance; const frame = Math.round(1 / 60 / run.tickSeconds); console.log('1x の描き替え 1 回で流れが進む', ((d(1000 + frame) - d(1000)) * 300 / 0.39).toFixed(2), '管の長さぶん（300 倍）');
