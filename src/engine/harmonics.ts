// 聴く音の、1〜12 倍音の大きさと、スペクトルの重心（PHY-10、AD-11）。
import type { Body } from './definition/compile';
import { partOf } from './parts';
import { snapshotsIn, type State } from './run';
import { pipeGain } from './sound';
import { toDecibels } from './units';

export interface Harmonics {
  /** 値を求めた刻み。たたき終わりより前なら、たたき終わり */
  readonly tick: number;
  /** 共鳴体ごとの倍音。弦が 2 本でも、足し合わせない（R4） */
  readonly bodies: readonly BodyHarmonics[];
  /** 全部の倍音の、大きさの 2 乗で平均した周波数（Hz） */
  readonly centroid: number;
}
export interface BodyHarmonics {
  /** 1〜12 倍音の大きさ（dB）。いちばん大きい倍音（弦が 2 本なら、2 本の中で）が 0。下は −180 で止める */
  readonly levels: readonly number[];
  /** 1〜12 倍音の周波数（Hz） */
  readonly frequencies: readonly number[];
}

const HARMONICS = 12;
const FLOOR = -180;

/** いまの波に含まれる倍音。これから端に着く 1 周期ぶんの波から求める。この先の減りは含まない（R3） */
export function harmonicsOf(state: State): Harmonics {
  const snapshots = snapshotsIn(state);
  const found = snapshots.map(({ body, struck }) =>
    Array.from({ length: HARMONICS }, (_, i) => ({ size: heardSize(body, struck, i + 1), frequency: (i + 1) * body.fundamental })));
  const all = found.flat();
  const top = Math.max(...all.map(({ size }) => size));
  const power = all.reduce((sum, { size }) => sum + size ** 2, 0);
  return {
    tick: Math.max(state.tick, snapshots[0]!.body.tap.length),
    bodies: found.map((list) => ({ levels: list.map(({ size }) => Math.max(FLOOR, toDecibels(size / top))), frequencies: list.map(({ frequency }) => frequency) })),
    centroid: all.reduce((sum, { size, frequency }) => sum + size ** 2 * frequency, 0) / power,
  };
}

/** n 倍音の、聴く音（sound.ts の刻みごとの値）での大きさ */
function heardSize(body: Body, ring: Float64Array, n: number): number {
  const { cosine, sine, phase } = partOf(body, ring, n);
  // 管の音は、1 刻みごとの差なので、位相の進みの分だけ大きさが変わる
  return (body.type === 'string' ? 2 * body.stiffness : pipeGain(body) * 2 * Math.sin(phase / 2)) * Math.hypot(cosine, sine);
}
