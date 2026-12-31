// 鳴る倍音の地図。引数: 管の種類、散らばり方。印: 小文字の ~ は、まだ育っている途中
import { blow, cents, pitch, rms } from './breath.mjs';
const [left, shape] = process.argv.slice(2), Ps = [20, 30, 50, 80, 120, 150, 180, 270, 400, 600, 900, 1200]; let falls = [];
console.log(left, shape, ' '.repeat(12), Ps.map(p => String(p).padStart(5)).join(''));
for (const length of [.2, .25, .3, .39, .65, 1, 1.5]) for (const decay of [.2, .5, 2, 10, null]) {
  let last = 0; const out = Ps.map(P => { const r = blow({ left, length, decay }, P, { shape }), a = rms(r, 1.5, 1.7), z = rms(r, 1.78, 1.98); if (z < 1e-2) return '    -'; const { n } = pitch(r); const grow = z / a > 1.05 ? '~' : ''; if (!grow) { if (n < last) falls.push(`${length} m ${decay} 秒 ${P} Pa: ${last}→${n}`); last = n; } if (left === 'closed' && n % 2 === 0) falls.push('偶数!'); return (n + grow).padStart(5); });
  console.log(String(length).padEnd(5), String(decay).padEnd(5), ' '.repeat(12), out.join(''));
}
console.log('強くしたのに下がった所:', falls.length ? falls.join('、') : '無い');
