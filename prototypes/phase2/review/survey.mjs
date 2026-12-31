// 長さ 7・減り方 5・強さ 17・気温などの組 3 を、開管と閉管で吹いた値を、一時フォルダーに書き出す。引数: open|closed mid|cold|hot。6 つとも動かしてから ana.mjs と change.mjs で読む
import { appendFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os';
import { run, pitch, rms, peak, energy, push, tauOf } from './common.mjs';
const [, , left, set] = process.argv, out = `${tmpdir()}/acoustic-lens-survey-${left}-${set}.jsonl`; writeFileSync(out, '');
const extra = { mid: {}, cold: { celsius: -10, radius: .02, correction: true }, hot: { celsius: 40, radius: .005 } }[set];
for (const length of [.2, .3, .39, .65, 1, 1.2, 1.5]) for (const decay of [.2, .5, 2, 10, null]) {
  const p = { left, length, decay, ...extra }; let lines = '';
  for (const P of [20, 30, 40, 50, 57, 65, 80, 100, 140, 200, 300, 370, 500, 640, 800, 1000, 1200]) {
    const r = run(p, P), h = pitch(r), W = 8 * h.n / h.f, z = rms(r, 1.98 - W, 1.98), z0 = rms(r, 1.78 - W, 1.78), S = Math.PI * (extra.radius ?? .01) ** 2, e = energy(r, S, 60), U = Math.sqrt(2 * P / r.rho), T = .004 / .4 / U;
    lines += JSON.stringify({ left, set, length, decay, P, n: h.n, f: h.f, f1: r.b.f1, z, z0, peak: peak(r, S), ...e, T, own: push(h.f, T), first: push(r.b.f1, T) }) + '\n';
  }
  appendFileSync(out, lines);
}
console.log(left, set, 'done');
