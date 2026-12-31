// 1 つずつの指摘（2A-04〜08・11）を、同じ条件で計算し直す
import { run, pitch, rms, levels, dB, energy, ringAt, tone, G, cells, peak } from './common.mjs';
const S = Math.PI * 1e-4;
// 2A-08: 吹き終わりの刻みと、v[t] と輪の関係
{ const r = run({}, 100), { b, stop } = r; console.log('2A-08 L', b.L, 'stop', stop, 'stop%L', stop % b.L, 'laps', r.laps);
  // 往復の初め t0 の輪の最後の値と、v[t0]（吹き終わりの後。最後の控えの輪は n 刻み）。途中の比べは、吹いている間の初めの刻みで: v = c(2A+q)
  let worst = 0; for (let m = 100; m < 880; m += 50) { const A = b.R * ringAt(r, m)[b.L - 1], t = m * b.L, a = (r.v[t] / b.c - r.q[t]) / 2; worst = Math.max(worst, Math.abs(a - A) / Math.max(...ringAt(r, m).map(Math.abs))); } console.log('  v[t] の中の A と、時刻 t の輪の最後の値の差（頭との比）', worst.toExponential(2)); }
// 2A-04: 窓
for (const [left, P, ks] of [['open', 500, [1, 2, 3, 4]], ['closed', 500, [1, 2, 3, 4]], ['open', 100, [1, 2, 3]]]) { const r = run({ left }, P), p = pitch(r), base = p.f / p.n; const w = W => { const s = Array.from({ length: 12 }, (_, i) => tone(r, base * (i + 1), 1.98, W) * (i + 1)), m = Math.max(...s); return ks.map(k => (20 * Math.log10(s[k - 1] / m)).toFixed(0)); }; console.log('2A-04', left, P, '試作の窓', w(8 / base).join(' '), '管の基音の窓', w(8 / r.b.f1).join(' ')); }
// 2A-05
for (const [left, P] of [['open', 100], ['open', 500], ['closed', 100], ['closed', 500]]) { const r = run({ left }, P), a = energy(r, S, 60), turns = Math.round(8 / r.b.f1 / (r.b.L * r.dt)), c = energy(r, S, turns), f = x => (x * 1e6).toFixed(1);
  // 別の道で求めた管の中の損失: 1 往復ごとの輪を倍音に分け、1 往復の減りの式を当てる
  const { b } = r, N = b.L; let lost = 0; const hi = Math.floor(1.98 / r.dt / b.L), lo = hi - 60; for (let m = lo; m < hi; m += 1) { const w = ringAt(r, m); for (let k = 0; k < N; k++) { let re = 0, im = 0; const g = b.closed ? Math.PI * (2 * k + 1) / N : 2 * Math.PI * k / N; if (k > 40 && k < N - 41) continue; for (let i = 0; i < N; i++) { re += w[i] * Math.cos(g * i); im -= w[i] * Math.sin(g * i); } const pow = (re * re + im * im) / N; lost += pow * (1 - Math.exp(2 * (b.lng - b.V * (1 - Math.cos(g))))) ; } }
  console.log('2A-05', left, P, `60 往復: 足す ${f(a.fed)} 失う ${f(a.lost)} 口の渦 ${f(a.vort)} | 8 周期(${turns} 往復): 足す ${f(c.fed)} 失う ${f(c.lost)} | 倍音ごとの減りの式から ${f(lost * G * S * b.dx / a.sec)}`); }
// 2A-06・2B-02
for (const [pipe, Ps] of [[{}, [56, 57, 57.1, 58]], [{ radius: .02 }, [57, 57.05, 57.08, 58]]]) for (const P of Ps) { const r = run(pipe, P), h = pitch(r), W = 8 * h.n / h.f, SS = Math.PI * (pipe.radius ?? .01) ** 2; console.log('2A-06', JSON.stringify(pipe), P, 'Pa 口', (1e3 * rms(r, 1.98 - W, 1.98)).toFixed(2), 'mm/s 0.2 秒前', (1e3 * rms(r, 1.78 - W, 1.78)).toFixed(2), '頭', peak(r, SS).toFixed(5), 'Pa'); }
// 2A-07
for (const P of [369.0401033712, 369.0401033713, 369.04, 369.041]) { const h = pitch(run({}, P)); console.log('2A-07', P, h.n, h.f.toFixed(3)); }
// 2A-11
for (const [left, Ps] of [['open', [57, 58, 1021, 1022, 369, 370]], ['closed', [148, 149, 643, 644]]]) console.log('2A-11', left, Ps.map(P => { const r = run({ left }, P), h = pitch(r); return `${P}:${rms(r, 1.98 - 8 * h.n / h.f, 1.98) < .01 ? 0 : h.n}`; }).join(' '));
