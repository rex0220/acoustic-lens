// edge.mjs の中の、ほとんど消えた揺れを、1 刻みずつの計算と比べる（2C-01、付録 F.8）。時間で打ち切る。1 分ほど。
// 使い方（prototypes/phase1 で、4 つを同時に）: node --import ./hooks.mjs ../phase2/edge-tiny.mjs 置き場所 0 4
import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import { createRun, parseInstrument, steadyOf } from '../../src/engine/index.ts';
import { voicesIn } from '../../src/engine/run.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { naiveBlown, spreadOf } from '../../tests/naive.ts';
const [folder, part, parts] = process.argv.slice(2), sample = SAMPLES['blow-open-1'], [own] = sample.bodies, limit = Date.now() + 55_000;
const sizeOf = (flow, to, width) => Math.sqrt(flow.subarray(to - width, to).reduce((sum, value) => sum + value * value, 0) / width);
const rows = readdirSync(folder).filter((name) => /^edge-\d+\.jsonl$/.test(name)).flatMap((name) => readFileSync(join(folder, name), 'utf8').trim().split('\n').map((line) => JSON.parse(line)));
const list = rows.filter((row) => !row.sounds && row.speed < 1e-7 && row.speed > 1e-14 && (row.fed > row.lost || row.trend === 'growing')).sort((a, b) => b.speed - a.speed);
if (part === '0') console.log('全部で', list.length);
for (const { o, p, speed } of list.filter((_, i) => i % Number(parts) === Number(part))) {
  if (Date.now() > limit) break;
  const run = createRun(parseInstrument({ ...sample, bodies: [{ ...own, ...o, blow: { ...own.blow, pressure: p } }] }).instrument), { body, blown } = voicesIn(run)[0], { tick } = steadyOf(run);
  const [width, back] = [16 * body.cells, Math.round(0.2 / run.tickSeconds)], flow = naiveBlown(body, spreadOf(body.blow.delay), tick).flow, made = blown.breathing().flow;
  const told = (values) => `${sizeOf(values, tick - back, width).toExponential(2)} → ${sizeOf(values, tick, width).toExponential(2)}`;
  console.log(speed.toExponential(1), '製品', told(made), ' 1 刻みずつ', told(flow), `（${(sizeOf(flow, tick, width) / sizeOf(flow, tick - back, width)).toFixed(3)} 倍）`, p, JSON.stringify(o));
}
