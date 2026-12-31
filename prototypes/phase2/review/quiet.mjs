// 2A-06: 半径 20 mm（いちばん大きく聴こえる管）で、2 桁の強さを順に吹き、鳴らないものの音の頭の最大を探す
import { run, pitch, rms, peak } from './common.mjs';
const [, , left, part] = process.argv, two = []; for (let d = 20; d < 100; d += 1) two.push(d); for (let d = 100; d <= 700; d += 10) two.push(d);
const lengths = part === 'a' ? [.2, .3, .39] : part === 'b' ? [.5, .65, .8] : [1, 1.2, 1.5]; let off = [], n = 0;
for (const length of lengths) for (const decay of [.5, 2]) { let done = 0; for (const P of two) { if (done > 3) break; const r = run({ left, length, decay, radius: .02 }, P), h = pitch(r), W = 8 * h.n / h.f, z = rms(r, 1.98 - W, 1.98); n++; if (z < .01) { off.push({ id: `${length}m ${decay}s ${P}Pa n${h.n}`, z, p: peak(r, Math.PI * 4e-4), g: z / rms(r, 1.78 - W, 1.78) }); done = 0; } else done++; } }
off.sort((a, b) => b.p - a.p); console.log(left, part, n, '鳴らない', off.length, off.slice(0, 4).map(x => `${x.id} ${(x.z * 1e3).toFixed(1)}mm/s 頭 ${x.p.toFixed(4)} ×${x.g.toFixed(2)}`).join('、'));
