// 0.39 m の境目の強さ(2 Pa きざみの二分)と、「減らない」
import { blow, describe, line } from './blow.mjs';
const n = (pipe, P) => { const d = describe(blow(pipe, P, {}, 2.03)); return d.silent ? 0 : d.n; };
for (const left of ['open', 'closed']) {
  const out = []; let last = n({ left }, 20), P = 20; out.push(`20 Pa: ${last}`);
  for (const next of [30, 45, 60, 90, 130, 180, 250, 350, 500, 700, 900, 1200, 1500]) { const m = n({ left }, next); if (m !== last) { let a = P, b = next; while (b - a > 3) { const c = (a + b) / 2; if (n({ left }, c) === last) a = c; else b = c; } out.push(`${last}→${m}: ${b.toFixed(0)} Pa`); } last = m; P = next; }
  console.log(left, '減り 0.5 秒', out.join('、'));
}
for (const left of ['open', 'closed']) for (const P of [100, 500]) console.log(left, P, '減らない', line(describe(blow({ left, decay: null }, P, {}, 2.03))));
for (const left of ['open', 'closed']) for (const P of [100, 500]) for (const celsius of [-10, 40]) { const d = describe(blow({ left, celsius }, P, {}, 2.03)); console.log(left, P, celsius + ' ℃', d.n, d.f.toFixed(1)); }
