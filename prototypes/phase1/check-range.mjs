// 動いた範囲の求め方（D.3）。全部の刻みで求めた範囲との差と、時間。管は音圧で比べる
import { createRun, parseInstrument } from '../../src/engine/index.ts';
import { voicesIn } from '../../src/engine/run.ts';
import { SAMPLES } from '../../src/samples/index.ts';
import { exactOf, missOf, periodOf, rangeOf } from './range.mjs';
const S = SAMPLES['string-1'].bodies[0], P = SAMPLES['open-pipe-1'].bodies[0], at = (body, x) => ({ ...body, pluck: { ...body.pluck, at: x } });
const cases = { '標準の弦': [S], '弾く位置 5%': [at(S, 5)], '1.5 m・5%・20 N・1 秒': [at({ ...S, length: 1.5, tension: 20, decay: 1 }, 5)], '1.5 m・80 N・10 秒': [{ ...S, length: 1.5, tension: 80, decay: 10 }], 'うなり': SAMPLES['beats-1'].bodies, '高さが 2 倍違う弦 2 本': [{ ...S, length: 1.5, tension: 80 }, { ...S, length: 1.5, tension: 20 }], '標準の開管': [P], '標準の閉管': [{ ...P, left: 'closed' }], '開管 1.5 m・0.2 秒': [{ ...P, length: 1.5, decay: 0.2 }], '閉管 1.5 m・0.2 秒': [{ ...P, length: 1.5, decay: 0.2, left: 'closed' }], '閉管 1.5 m・減らない': [{ ...P, length: 1.5, decay: null, left: 'closed' }] };
for (const [name, bodies] of Object.entries(cases)) {
  const run = createRun(parseInstrument({ ...SAMPLES['string-1'], bodies }).instrument), all = bodies.map((_, i) => i), period = Math.max(...voicesIn(run).map(({ body }) => periodOf(body) * body.tickSeconds)) / run.tickSeconds, times = [0.4, 1, 2.3, 6].map((k) => Math.min(run.end, Math.round(k * period)));
  const miss = (parts) => `${Math.max(...times.flatMap((t) => all.map((i) => missOf(exactOf(run, t, i), rangeOf(run, t, i, parts))))).toFixed(1)}%`; const spent = []; for (let i = 0; i < 30; i++) { const t = performance.now(); all.forEach((k) => rangeOf(run, Math.min(run.end, Math.round(period) + i * 977), k)); spent.push(performance.now() - t); } spent.sort((a, b) => a - b);
  console.log(name.padEnd(20), `差 8 分け ${miss(8)}、16 分け ${miss(16)}、32 分け ${miss(32)}`, `| 16 分けの時間 中央値 ${spent[15].toFixed(2)}、最大 ${spent[29].toFixed(1)} ms`);
}
