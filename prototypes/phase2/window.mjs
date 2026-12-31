// 倍音の測り方: 窓の周期の数・窓の位置で、棒の値が動かないか。閉管の偶数の倍音が出ない(本当の値は計算の丸め)か
import { blow, dB, levels, pitch } from './breath.mjs';
for (const [left, P, own] of [['open', 100], ['open', 500], ['open', 1200], ['closed', 100], ['closed', 500], ['closed', 1200], ['open', 100, { length: 1.5, decay: 2 }], ['open', 60, { length: .39, decay: .5 }]]) {
  const r = blow({ left, length: .39, decay: .5, ...own }, P), { n, f } = pitch(r), base = f / n;
  console.log(`${left} ${P} Pa ${JSON.stringify(own ?? {})} 倍音 ${n}、${f.toFixed(2)} Hz`);
  for (const [turns, end] of [[4, 1.98], [8, 1.98], [16, 1.98], [8, 1.8]]) console.log(`  ${turns} 周期 〜${end} 秒`.padEnd(20), dB(levels(r, base, end, turns)).map(x => String(x).padStart(5)).join(''));
}
