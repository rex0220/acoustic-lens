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

/** 頭とみなす、いちばん大きい値に対する割合と、比べる幅（マスの数の、何分の 1）。端に着いた波の数え方（engine/arrivals.ts）と同じ */
const LOUD = 0.3;
const WIDTH = 1 / 16;
/** 吹く管の、行きと帰りの波の、先に端に着く頭。上の倍音で鳴る管では、山と谷がいくつも並ぶので、向きごとに 1 つだけ選ぶ */
export function nextHeadsOf(run: Run, state: State, length: number): Head[] {
  const { positions, forward, backward } = pressureOf(state, 0)!;
  const { length: reached, waveSpeed } = run.bodies[0]!;
  const top = [forward, backward].flatMap((wave) => Array.from(wave, Math.abs)).reduce((a, b) => Math.max(a, b), 0);
  const isHead = (wave: Float64Array, place: number): boolean => {
    const [value, near] = [wave[place]!, Math.floor(wave.length * WIDTH)];
    return Math.abs(value) >= LOUD * top && wave.subarray(Math.max(0, place - near), place + near + 1).every((other) => other * Math.sign(value) <= Math.abs(value));
  };
  return ([['right', forward], ['left', backward]] as const).flatMap(([way, wave]): Head[] => {
    const places = Array.from(wave, (_, place) => place).filter((place) => place > 0 && place < wave.length - 1 && isHead(wave, place));
    const place = way === 'right' ? places.at(-1) : places[0];
    if (place === undefined) return [];
    const share = (place + 0.5) / wave.length;
    return [{ index: 0, way, value: wave[place]!, place: Math.min(Math.max(positions[place]!, 0), length), time: ((way === 'right' ? 1 - share : share) * reached) / waveSpeed }];
  });
}
