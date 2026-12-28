// 波の頭が、いまどこにあるか（docs/architecture.md 5.9 の場面 9）。
import { pressureOf, type Run, shapeOf, type State } from '../engine';

/** 波の頭。`value` は、弦では変位（m）、管では音圧（Pa）。正なら山、負なら谷 */
export interface Head {
  /** 共鳴体の番号 */
  readonly index: number;
  /** 右へ進む（行きの波）か、左へ進む（帰りの波）か */
  readonly way: 'right' | 'left';
  readonly value: number;
  /** 左の端からの長さ（m） */
  readonly place: number;
  /** 進む先の端に着くまでの時間（秒） */
  readonly time: number;
}

/** 頭が 1 つも見つからないとき、頭がある端。行きの波の、大きいほうの端 */
export function turningEndOf(state: State): 'left' | 'right' {
  const { forward } = pressureOf(state, 0) ?? shapeOf(state, 0);
  return Math.abs(forward.at(-1)!) > Math.abs(forward[0]!) ? 'right' : 'left';
}

/** 行きと帰りの波の、それぞれの山と谷。いちばん大きい所が端にあるものは、頭がこちら側に無いので、入れない */
export function headsOf(run: Run, state: State, lengths: readonly number[]): Head[] {
  return run.bodies.flatMap(({ length, waveSpeed }, index) => {
    const pressure = pressureOf(state, index);
    const { positions, forward, backward } = pressure ?? shapeOf(state, index);
    // 音圧の場所はマスの真ん中なので、両端に半マスずつ残る
    const margin = pressure === null ? 0 : 0.5;
    const cells = positions.length - 1 + 2 * margin;
    return ([['right', forward], ['left', backward]] as const).flatMap(([way, wave]) =>
      [1, -1].flatMap((sign): Head[] => {
        const place = wave.reduce((best, value, i) => (value * sign > wave[best]! * sign ? i : best), 0);
        const value = wave[place]!;
        if (value * sign <= 0 || place === 0 || place === wave.length - 1) return [];
        const share = (place + margin) / cells;
        return [{ index, way, value, place: Math.min(Math.max(positions[place]!, 0), lengths[index]!), time: ((way === 'right' ? 1 - share : share) * length) / waveSpeed }];
      }),
    );
  });
}
