// 動いた範囲の求め方（D.3）。全部の刻みで求めた範囲との差と、時間。管は音圧で比べる。使い方: node check-range.mjs [調べる番号を , でつなぐ]
import { createRun, parseInstrument } from '../../src/engine/index.ts';
import { voicesIn } from '../../src/engine/run.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { exactOf, missOf, periodOf, rangeOf } from './range.mjs';
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0], at = (body, x) => ({ ...body, pluck: { ...body.pluck, at: x } });
const cases = { '標準の弦': [S], '弾く位置 5%': [at(S, 5)], '1.5 m・5%・20 N・1 秒': [at({ ...S, length: 1.5, tension: 20, decay: 1 }, 5)], '1.5 m・80 N・10 秒': [{ ...S, length: 1.5, tension: 80, decay: 10 }], 'うなり': SAMPLES['beats-1'].bodies, '高さが 2 倍違う弦 2 本': [{ ...S, length: 1.5, tension: 80 }, { ...S, length: 1.5, tension: 20 }], '標準の開管': [P], '標準の閉管': [{ ...P, left: 'closed' }], '開管 1.5 m・0.2 秒': [{ ...P, length: 1.5, decay: 0.2 }], '閉管 1.5 m・0.2 秒': [{ ...P, length: 1.5, decay: 0.2, left: 'closed' }], '閉管 1.5 m・減らない': [{ ...P, length: 1.5, decay: null, left: 'closed' }] };
const only = process.argv[2]?.split(',').map(Number);
for (const [number, [name, bodies]] of Object.entries(cases).entries()) {
  if (only && !only.includes(number)) continue;
  const run = createRun(parseInstrument({ ...SAMPLES['string-1'], bodies }).instrument), all = bodies.map((_, i) => i), period = Math.round(Math.max(...voicesIn(run).map(({ body }) => periodOf(body) * body.tickSeconds)) / run.tickSeconds), worst = (times) => { let top = 0, when = 0; for (const t of times) for (const i of all) { const miss = missOf(exactOf(run, t, i), rangeOf(run, t, i)); if (miss > top) [top, when] = [miss, t]; } return `${top.toFixed(2)}%（${when}）`; };
  const list = (from, to, count) => Array.from({ length: count }, (_, k) => Math.min(run.end, Math.round(from + (to - from) * k / count))), clock = (times) => { const spent = times.map((t) => { const from = performance.now(); all.forEach((i) => rangeOf(run, t, i)); return performance.now() - from; }).sort((a, b) => a - b); return `${spent[spent.length >> 1].toFixed(1)}・最大 ${spent.at(-1).toFixed(1)}`; };
  console.log(name.padEnd(20), `差の最大（刻み） 1 刻め ${worst([0, 1])}、2〜60 刻め ${worst(list(2, 61, 59))}、1.3 周期まで ${worst(list(61, 1.3 * period, 60))}、その後 ${worst([2.3, 4.1, 6].map((k) => Math.min(run.end, Math.round(k * period))))}`, `| 時間 1 周期まで ${clock(list(run.tapEnd, period, 40))}、その後 ${clock(list(period + run.tapEnd, 3 * period, 40))} ms`);
}
