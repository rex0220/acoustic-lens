// 倍率を決めるのに使う「音の頭の上限」: 1 本ずつの、初めの 1 周期の頭を足したもの。全部の標本の頭が、これを超えないか、どれだけ余裕が出るか
import { createRun, parseInstrument, renderSound } from '../../src/engine/index.ts';
import { heardAt } from '../../src/engine/sound.ts';
import { voicesIn } from '../../src/engine/run.ts';
import { SAMPLES } from '../../src/samples/index.ts';
const open = (d) => { const p = parseInstrument(d); if (!p.ok) throw new Error(JSON.stringify(p)); return createRun(p.instrument); };
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0];
const of = (...bodies) => ({ ...SAMPLES['string-1'], bodies });
const list = Object.entries(SAMPLES);
for (const length of [0.2, 0.65, 1.5]) for (const tension of [20, 150]) for (const at of [5, 23, 50]) for (const decay of [1, 10]) list.push([`弦 ${length} ${tension} ${at} ${decay}`, of({ ...S, length, tension, decay, pluck: { ...S.pluck, at } })]);
for (const length of [0.2, 1.5]) for (const left of ['open', 'closed']) for (const temperature of [-10, 40]) for (const radius of [5, 20]) for (const endCorrection of [false, true]) for (const decay of [0.2, 10]) list.push([`管 ${length} ${left} ${temperature} ${radius} ${endCorrection} ${decay}`, of({ ...P, length, left, temperature, radius, endCorrection, decay })]);
for (const ratio of [0.5, 0.9, 1.01, 1.5]) list.push([`弦 2 本 ${ratio}`, of({ ...S, tension: 75 }, { ...S, tension: 75 * ratio })]);
let low = 9, high = 0, slowest = 0, late = 0;
for (const [name, definition] of list) {
  const run = open(definition); const t = performance.now();
  const bound = voicesIn(run).reduce((sum, voice) => { let top = 0; const turns = voice.body.turnSign === 1 ? 2 : 4; for (let i = 0; i < turns * voice.body.cells; i++) top = Math.max(top, Math.abs(heardAt(voice, i))); return sum + top; }, 0);
  slowest = Math.max(slowest, performance.now() - t);
  let top = 0, where = 0; const count = Math.min(48_000 * 1, Math.ceil(run.end * run.tickSeconds * 48_000)); renderSound(run, 0, count).forEach((v, i) => { if (Math.abs(v) > top) { top = Math.abs(v); where = i / 48_000; } });
  const ratio = top / bound; if (ratio < low) low = ratio; if (ratio > high) { high = ratio; } late = Math.max(late, where);
  if (SAMPLES[name]) console.log(name, 'かたまりの頭', bound.toPrecision(4), '標本の頭 ÷ 上限', ratio.toFixed(3));
}
console.log(`${list.length} 件: 標本の頭 ÷ 上限 = ${low.toFixed(3)}〜${high.toFixed(3)}、頭の時刻の最大 ${late.toFixed(3)} 秒、上限を求める時間の最大 ${slowest.toFixed(1)} ms`);
