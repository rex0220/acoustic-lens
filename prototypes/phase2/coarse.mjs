// 刻みの速さ(1 秒に何回か)の下限を変えて、鳴る倍音・高さ・棒・大きさが変わらないかを、細かい刻み(192 kHz)と比べる
import { blow, cents, dB, levels, pitch, rms } from './breath.mjs'; import { compile, PIPE } from '../phase0/model.mjs';
const rates = [48000, 56000, 72000, 96000], part = process.argv[2], stat = new Map(rates.map(r => [r, { n: 0, reg: [], cent: 0, bar: 0, loud: 0 }]));
const cellsFor = (pipe, rate, low) => { const b = compile({ ...PIPE, ...pipe }); return Math.min(256, Math.max(low, Math.ceil(b.tau * rate))); };
for (const length of [.2, .3, .39, .65, 1.1]) for (const decay of [.5, 2]) for (const P of [60, 100, 160, 300, 600, 1200]) {
  const pipe = { left: part, length, decay }, a = blow(pipe, P, { cells: cellsFor(pipe, 192000, 48), exact: true }), z = rms(a, 1.8, 1.98), g = z / rms(a, 1.5, 1.7); if (z < 1e-3 || g > 1.02) continue; const p = pitch(a), la = dB(levels(a, p.f / p.n));
  for (const rate of rates) { const b = blow(pipe, P, { cells: cellsFor(pipe, rate, 48), exact: true }), q = pitch(b), s = stat.get(rate); s.n++; if (q.n !== p.n) { s.reg.push(`${length} m ${decay} 秒 ${P} Pa ${p.n}→${q.n}`); continue; }
    s.cent = Math.max(s.cent, Math.abs(cents(q.f / p.f))); s.loud = Math.max(s.loud, Math.abs(20 * Math.log10(rms(b, 1.8, 1.98) / z))); const lb = dB(levels(b, q.f / q.n)); la.forEach((x, i) => { if (x > -40) s.bar = Math.max(s.bar, Math.abs(lb[i] - x)); }); }
}
for (const [rate, s] of stat) console.log(part, rate, `${s.n} とおり、倍音が違う ${s.reg.length}(${s.reg.join('、')})、高さ ${s.cent.toFixed(2)} セント、強さ ${s.loud.toFixed(2)} dB、棒(−40 dB より上) ${s.bar} dB`);
