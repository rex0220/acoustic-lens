// 実装レビュー 3D-01 の測り直し（設計書 付録 B.16・G.13）。枠線の棒が、自分の説明が出ない範囲にどれだけはみ出すか。1 か所に何本並ぶか。「直す前」は、枠線を、真ん中のある範囲だけに入れたとき。
// 使い方: cd prototypes/phase1; node --import ./hooks.mjs ../phase3/review/zones.mjs
import { harmonicsOf, stateAt } from '../../../src/engine/index.ts';
import { isSilent } from '../../../src/explain/index.ts';
import { SAMPLES } from '../../../src/samples/index.ts';
import { sourceOf } from '../../../src/ui/model/source.ts';
import { placedIn, slotsFor, zonesOf } from '../../../src/ui/model/spread.ts';
import { outlineFor } from '../../../src/ui/model/bars.ts';
for (const [before, after] of [['thick-string-1', 'stiff-string-1'], ['stiff-long-1', 'stiff-short-1']]) for (const isFlipped of [false, true]) for (const width of [270, 446, 600, 900]) {
  const [own, its] = (isFlipped ? [before, after] : [after, before]).map((id) => sourceOf(SAMPLES[id], id)), slots = slotsFor(own.run, its.run);
  const [mine, others] = [own, its].map((s) => placedIn(s, harmonicsOf(stateAt(s.run, 0).state).bodies[0], slots));
  const each = width / slots, half = outlineFor(each).width / 2 / each;
  for (const [name, reach] of [['直す前', 0], ['いま', half]]) {
  const zones = zonesOf(mine, others, slots, reach);
  let [off, most, where] = [0, 0, null];
  for (const zone of zones) for (const o of others) {
    const shared = Math.min(zone.to, o.multiple + half) - Math.max(zone.from, o.multiple - half);
    if (shared > 0 && !zone.others.includes(o)) { off++; if (shared * each > most) { most = shared * each; where = `枠線の ${o.n} が、塗った ${zone.own.n} の範囲に`; } }
  }
  console.log(`${name}: ${isFlipped ? before : after} 幅 ${width}: 枠線の幅 ${(half * 2 * each).toFixed(1)}、自分の説明が出ない所がある組 ${off}、いちばん広くて ${most.toFixed(1)} px${where === null ? '' : `（${where}）`}。並ぶのは ${zones.map((z) => z.others.length).join(' ')} 本`);
  }
}
