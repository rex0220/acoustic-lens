// 共有 URL で開いた弦や管の、画面に出る値。CPU をまたいで比べる（docs/architecture.md 5.15、TST-04）。
// tests/urls.test.ts と scripts/write-urls.mjs の両方が使う。
import { energyOf, harmonicsOf, isStiff, peakOf, shapeOf, steadyOf } from '../src/engine';
import { isSilent } from '../src/explain';
import type { Player } from '../src/ui/model/player';

export interface Readings {
  readonly tick: number;
  /** 鳴り終わりの刻み、共鳴体ごとの基音と波の速さ、スペクトルの重心、共鳴体ごとのエネルギーと形の頭、聴く音の頭。吹く管は、続いている音の高さと倍音の番号（鳴らなければ 0）も。硬い弦は、12 倍音までの高さも */
  readonly values: readonly number[];
  /** 倍音の大きさ（dB）。「ほぼ 0」なら `null`。無いはずの倍音の、ごく小さい残りは、CPU で変わる */
  readonly levels: readonly (number | null)[];
}
/** いま見ている側と時刻の値 */
export function readingsIn({ source: { run, definition }, state }: Player): Readings {
  const { bodies, centroid } = harmonicsOf(state);
  const steady = steadyOf(run);
  return {
    tick: state.tick,
    values: [
      run.end,
      ...run.bodies.flatMap(({ fundamental, waveSpeed }) => [fundamental, waveSpeed]),
      centroid ?? 0, // 吹いても鳴らない管には無い
      ...run.bodies.flatMap((_, i) => [energyOf(state, i).total, shapeOf(state, i).total.reduce((most, each) => Math.max(most, Math.abs(each)), 0)]),
      peakOf(run),
      ...(steady === null ? [] : [steady.sound?.pitch ?? 0, steady.sound?.overtone ?? 0]),
      ...(isStiff(definition) ? bodies.flatMap(({ frequencies }) => frequencies) : []),
    ],
    levels: bodies.flatMap(({ levels }) => levels.map((level) => (isSilent(level) ? null : level))),
  };
}
