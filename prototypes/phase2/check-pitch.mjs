// 高さの測り方の確かめ: 位相の進み(pitch)と、波形の山を細かく探す測り方(blow.mjs の refine とは別に、ここで探す)が合うか
import { blow, cents, pitch, tone } from './breath.mjs';
for (const [left, P] of [['open', 100], ['open', 200], ['open', 500], ['open', 1200], ['closed', 60], ['closed', 100], ['closed', 500], ['closed', 1200]]) {
  const r = blow({ left, length: .39, decay: .5 }, P), { n, f } = pitch(r); let lo = f * .97, hi = f * 1.03; const g = x => tone(r, x, 1.98, .3);
  let best = lo; for (let k = 0; k <= 120; k++) { const x = lo + (hi - lo) * k / 120; if (g(x) > g(best)) best = x; } let w = (hi - lo) / 120; for (let k = 0; k < 40; k++) { for (const x of [best - w, best + w]) if (g(x) > g(best)) best = x; w *= .7; }
  console.log(left, P, `${n} 倍音 位相 ${f.toFixed(2)} Hz、山 ${best.toFixed(2)} Hz、差 ${cents(f / best).toFixed(2)} セント、管の倍音から ${cents(f / (n * r.b.f1)).toFixed(0)}`);
}
