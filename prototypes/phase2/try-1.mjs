import { blow, describe, line } from './blow.mjs';
for (const left of ['open', 'closed']) for (const P of [20, 40, 60, 80, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500]) {
  const t = performance.now(), r = blow({ left }, P, {}, 2.1), ms = performance.now() - t;
  console.log(left.padEnd(6), String(P).padStart(5), line(describe(r)), ms.toFixed(0) + 'ms');
}
