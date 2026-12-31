// 弱い息で上の倍音が鳴る所(例外)の強さ。口の流れの実効値(m/s)と、聴く音の強さ(流れ×周波数、100 Pa の標準の開管 = 0 dB)
import { blow, pitch, rms } from './breath.mjs';
const [left, shape] = process.argv.slice(2), ref = (() => { const r = blow({ left: 'open', length: .39, decay: .5 }, 100, { shape }); return rms(r, 1.78, 1.98) * pitch(r).f; })();
const Ps = [20, 30, 50, 80, 100, 120, 150, 180, 220, 270, 400, 600, 1200], all = [];
console.log(left, shape, '値: 倍音 / dB(1.78〜1.98 秒)。~ は育っている途中'); console.log(' '.repeat(12), Ps.map(p => String(p).padStart(8)).join(''));
for (const length of [.2, .25, .3, .39, .65, 1.5]) for (const decay of [.5, 2, 10, null]) {
  const rows = Ps.map(P => { const r = blow({ left, length, decay }, P, { shape }), a = rms(r, 1.5, 1.7), z = rms(r, 1.78, 1.98); if (!(z > 1e-12)) return { s: '      -' }; const { n, f } = pitch(r), d = 20 * Math.log10(z * f / ref); all.push({ length, decay, P, n, d, grow: z / a }); return { s: `${n}/${d.toFixed(0)}${z / a > 1.05 ? '~' : z / a < .95 ? '↓' : ''}` }; });
  console.log(String(length).padEnd(5), String(decay).padEnd(6), rows.map(r => r.s.padStart(8)).join(''));
}
const steady = all.filter(x => Math.abs(x.grow - 1) < .02).map(x => x.d).sort((a, b) => a - b); console.log('落ち着いた音の小さいほうから:', steady.slice(0, 24).map(x => x.toFixed(0)).join(' '));
