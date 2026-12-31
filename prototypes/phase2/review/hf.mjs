// 2A-09: いちばん遅い刻みで吹いた音の、高い音の強さと、倍音の間にある成分を、4 倍細かい刻みと比べる
import { run, cells, pitch, tone, rms } from './common.mjs';
const p = { length: 1.5, celsius: -10, radius: .02, correction: true };
for (const left of ['open', 'closed']) for (const [decay, P] of [[2, 500], [2, 1200], [10, 1200], [10, 100]]) { const q = { ...p, left, decay }; console.log(left, decay, P, [256, 1024].map(N => { const r = run(q, P, N), h = pitch(r), all = []; for (let k = 1; k * h.f < 20000; k++) all.push([k * h.f, tone(r, k * h.f, 1.98, 24 / h.f) * k]); const m = Math.max(...all.map(x => x[1])), band = (a, b) => (10 * Math.log10(all.filter(([f]) => f >= a && f < b).reduce((s, [, v]) => s + (v / m) ** 2, 0) || 1e-30)).toFixed(0);
  // 倍音の間にある音（折り返しなどの、倍音でない成分）を、間の周波数で
  let between = 0; for (let k = 1; (k + .5) * h.f < 20000; k++) between = Math.max(between, tone(r, (k + .37) * h.f, 1.98, 24 / h.f) * (k + .37)); return `N ${N} n${h.n} ${h.f.toFixed(1)} Hz 口 ${(1e3 * rms(r, 1.9, 1.98)).toFixed(0)} mm/s 5〜10 kHz ${band(5e3, 1e4)} 10〜20 kHz ${band(1e4, 2e4)} 間の成分 ${(20 * Math.log10(between / m)).toFixed(0)} dB`; }).join(' ｜ ')); }
