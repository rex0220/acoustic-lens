// P1 の後の範囲での M/N の最大と、基音の高さのずれの最大
import { STRING, PIPE, compile, tone, cents } from './model.mjs';
let m = [0], w = [0]; const list = [];
for (const length of [.2, 1.5]) for (const tension of [20, 150]) for (const decay of [1, 10]) list.push({ ...STRING, length, tension, decay });
for (const length of [.2, 1.5]) for (const celsius of [-10, 40]) for (const radius of [.005, .02]) for (const correction of [true, false]) for (const left of ['open', 'closed']) for (const decay of [.2, 10]) list.push({ ...PIPE, length, celsius, radius, correction, left, decay });
for (const d of list) {
  const b = compile(d), W = 32 * b.tau, D = 2 * b.tau * (b.closed ? 2 : 1), a = 4 * b.tau, name = `${d.kind} ${d.left ?? ''} ${d.length}m ${d.tension ?? d.celsius} ${d.decay}秒 ${d.correction ?? ''}`; if (b.M / b.N > m[0]) m = [b.M / b.N, name];
  const p = tone([b], b.f1, a, a + W), q = tone([b], b.f1, a + D, a + D + W); let h = q.phase - p.phase; h -= 2 * Math.PI * Math.round(h / 2 / Math.PI); const c = Math.abs(cents(1 + h / (2 * Math.PI * b.f1 * D))); if (c > w[0]) w = [c, name];
}
console.log(list.length + '通り M/N の最大', m, '基音のずれの最大(セント)', w);
