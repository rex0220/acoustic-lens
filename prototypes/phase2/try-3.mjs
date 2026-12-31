// 収支・倍音の棒・止めた後・たたく音との大きさの比
import { compile, PIPE, part, raw, harmonics } from '../phase0/model.mjs';
import { blow, describe, line, sound, tone, refine, cents, rms } from './blow.mjs';
const dB = a => { const m = Math.max(...a); return a.map(v => Math.round(20 * Math.log10(Math.max(v / m, 1e-6)))).join(' '); };
for (const [left, P] of [['open', 100], ['open', 200], ['open', 500], ['closed', 60], ['closed', 100], ['closed', 300], ['closed', 500]]) {
  const r = blow({ left }, P), { b, dt } = r, { L } = b, d = describe(r); console.log(`\n${left} ${P} Pa`, line(d));
  // 息が届くまでの時間 ÷ 周期
  console.log('  届く時間 × 高さ', (4e-3 / .4 / r.U * d.f).toFixed(2));
  // 倍音の棒: いまの波(輪)を、管の倍音に分けたもの。0 番を口にした輪でも、大きさは同じ
  const m = Math.round(1.6 / dt / L), one = Array.from({ length: 12 }, (_, i) => { const { re, im, w } = part(b, r.rings[m], i + 1); return 2 * Math.sin(w / 2) * Math.hypot(re, im); });
  console.log('  輪から  ', dB(one)); console.log('  音から  ', d.dB.join(' '));
  // 収支(1.2〜1.8 秒の平均): 息が足す仕事 と、輪の中で失われる分
  const E = W => { let s = 0; for (const v of W) s += v * v; return b.stiff * b.dx * s; }, m0 = Math.round(1.2 / dt / L), m1 = Math.round(1.8 / dt / L);
  let inp = 0; for (let t = m0 * L; t < m1 * L; t++) inp += r.power[t] * dt; const T = (m1 - m0) * L * dt;
  // 失われる分: 1 往復の間に息を止めたら減る分(輪をならした後との差)
  console.log('  エネルギー', (E(r.rings[m0]) * 1e6).toFixed(2), 'µJ → ', (E(r.rings[m1]) * 1e6).toFixed(2), 'µJ、息が足す', (inp / T * 1e6).toFixed(1), 'µW、式どおりなら基音の減り 2σE =', (2 * b.sigma * E(r.rings[m0]) * 1e6).toFixed(1), 'µW');
  // 止めた後
  const x = sound(r), f = refine(r.v, dt, d.n * b.f1, 2.05, .1), k = s => Math.round(s / dt); console.log('  止めた後の高さ', f.toFixed(1), '（吹いている間との差', cents(f / d.f).toFixed(0), 'c）、2.05→2.25 秒の減り', (20 * Math.log10(rms(x, k(2.25), k(.02)) / rms(x, k(2.05), k(.02)))).toFixed(0), 'dB');
  const tb = compile({ ...PIPE, left }); let peak = 0; for (let t = 0; t < 4 * L; t++) peak = Math.max(peak, Math.abs(raw(tb, t))); console.log('  たたく音の頭', peak.toFixed(2), 'Pa、吹く音の頭', d.peak.toFixed(3), 'Pa');
}
