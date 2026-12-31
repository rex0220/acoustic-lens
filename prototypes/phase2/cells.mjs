// マスの数の上限を 256 にしても、鳴る倍音・高さ・強さが変わらないか。長い管(512 まで使う)で比べる
import { blow, cents, dB, levels, pitch, rms } from './breath.mjs';
let bad = 0, worst = 0, soft = 0, n0 = 0;
for (const left of ['open', 'closed']) for (const [length, decay] of [[1, .5], [1, null], [1.25, 1], [1.5, 2], [1.5, null]]) for (const P of [30, 60, 100, 300, 700, 1200]) {
  const [a, b] = [512, 256].map(cells => { const r = blow({ left, length, decay }, P, { cells }); return { ...pitch(r), z: rms(r, 1.9, 1.98), N: r.b.N, g: rms(r, 1.9, 1.98) / rms(r, 1.5, 1.7) }; });
  if (Math.max(a.z, b.z) < 1e-3) continue; n0++;
  const d = cents(b.f / a.f), e = 20 * Math.log10(b.z / a.z); if (a.n !== b.n) { bad++; console.log('倍音が違う', left, length, decay, P, a.n, b.n, 'その強さ', a.z.toFixed(4), b.z.toFixed(4), '育ち', a.g.toFixed(2), b.g.toFixed(2)); continue; }
  worst = Math.max(worst, Math.abs(d)); if (a.g < 1.05) soft = Math.max(soft, Math.abs(e));
}
console.log(`比べた ${n0} とおり、倍音が違う ${bad}、高さの差の最大 ${worst.toFixed(2)} セント、強さの差の最大(落ち着いたもの) ${soft.toFixed(2)} dB`);
