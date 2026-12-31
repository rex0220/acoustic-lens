// 2B-08: 鳴らない組み合わせで、1 つだけ変えて鳴るか。候補と順を決めたときに、いつも見つかるか
import { readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { run, pitch, rms } from './common.mjs';
const [, , left, set] = process.argv, extra = { mid: {}, cold: { celsius: -10, radius: .02, correction: true }, hot: { celsius: 40, radius: .005 } }[set];
const off = readFileSync(`${tmpdir()}/acoustic-lens-survey-${left}-${set}.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(x => x.z < .01), rings = (p, P) => { const r = run({ left, ...extra, ...p }, P), h = pitch(r); return rms(r, 1.98 - 8 * h.n / h.f, 1.98) >= .01; };
const kept = new Map(), on = (length, decay, P) => { const k = `${length} ${decay} ${P}`; if (!kept.has(k)) kept.set(k, rings({ length, decay }, P)); return kept.get(k); };
const longer = d => d === null ? null : d < .5 ? .5 : d < 2 ? 2 : d < 10 ? 10 : null, tally = {}, none = [];
const add = k => { tally[k] = (tally[k] ?? 0) + 1; };
for (const { length, decay, P } of off) {
  const tries = [['強さ 100', P < 100 && [length, decay, 100]], ['強さ 300', P < 300 && [length, decay, 300]], ['強さ 1200', P < 1200 && [length, decay, 1200]], ['長さ 0.39', length > .39 && [.39, decay, P]], ['減り方 2', decay !== null && decay < 2 && [length, 2, P]], ['減り方 10', decay !== null && decay < 10 && [length, 10, P]]].filter(x => x[1]);
  const hit = tries.find(([, a]) => on(...a)); add(hit ? hit[0] : '無し'); if (!hit) none.push(`${length}m ${decay}s ${P}Pa ${on(.39, .5, 100) ? '標準なら鳴る' : '標準でも鳴らない'}`);
  // 標準へ 1 つずつだけ
  const std = [P !== 100 && [length, decay, 100], length !== .39 && [.39, decay, P], decay !== .5 && [length, .5, P]].filter(Boolean); add(std.some(a => on(...a)) ? '（標準へ 1 つで鳴る）' : '（標準へ 1 つでは鳴らない）');
}
console.log(left, set, `鳴らない ${off.length}`, JSON.stringify(tally), '見つからない', none.join('、') || '無し');
