// 聴く音の、1〜12 倍音の大きさと、スペクトルの重心（PHY-10、AD-11）。
import type { Body } from './definition/compile';
import { partOf } from './parts';
import { type Snapshot, snapshotsIn, type State } from './run';
import { pipeGain } from './sound';
import { centroidOf, FLOOR, HARMONICS, heardNumbers, levelsOf, steadyIn, strongestOf } from './steady';
import { toDecibels } from './units';
import { bentBy, pitchOf } from './wire';

export interface Harmonics {
  /** 値を求めた刻み。たたき終わりより前なら、たたき終わり。吹いている間は、吹き終わり */
  readonly tick: number;
  /** 共鳴体ごとの倍音。弦が 2 本でも、足し合わせない（R4） */
  readonly bodies: readonly BodyHarmonics[];
  /** 全部の倍音の、大きさの 2 乗で平均した周波数（Hz）。吹いても鳴らない管では `null` */
  readonly centroid: number | null;
}
export interface BodyHarmonics {
  /** 1〜12 倍音の大きさ（dB）。いちばん大きい倍音（弦が 2 本なら、2 本の中で）が 0。下は −180 で止める */
  readonly levels: readonly number[];
  /** 1〜12 倍音の周波数（Hz） */
  readonly frequencies: readonly number[];
}

/** いまの波に含まれる倍音。これから端に着く 1 周期ぶんの波から求める。この先の減りは含まない（R3） */
export function harmonicsOf(state: State): Harmonics {
  const snapshots = snapshotsIn(state);
  if (snapshots[0]!.voice.blown) return blownHarmonics(snapshots[0]!, state.tick);
  const found = snapshots.map(({ body, struck }) =>
    Array.from({ length: HARMONICS }, (_, i) => ({ size: heardSize(body, struck, i + 1), frequency: body.wire ? pitchOf(body.wire, i + 1) : (i + 1) * body.fundamental })));
  const all = found.flat();
  const top = Math.max(...all.map(({ size }) => size));
  const power = all.reduce((sum, { size }) => sum + size ** 2, 0);
  return {
    tick: Math.max(state.tick, snapshots[0]!.body.tap.length),
    bodies: found.map((list) => ({ levels: list.map(({ size }) => Math.max(FLOOR, toDecibels(size / top))), frequencies: list.map(({ frequency }) => frequency) })),
    centroid: all.reduce((sum, { size, frequency }) => sum + size ** 2 * frequency, 0) / power,
  };
}

/** 吹く管の倍音。吹いている間は、続いている音の値（AD-29）。後は、その時刻の輪から。鳴らなかったら、鳴り終わりまで、どの倍音も下限の値 */
function blownHarmonics({ voice, body, tick, ring }: Snapshot, shown: number): Harmonics {
  const { sound } = steadyIn(voice)!;
  const { ticks } = body.blow!;
  const at = { tick: Math.max(shown, ticks) };
  if (!sound) return { ...at, bodies: [{ levels: Array.from({ length: HARMONICS }, () => FLOOR), frequencies: Array.from({ length: HARMONICS }, (_, i) => (i + 1) * body.fundamental) }], centroid: null };
  if (tick < ticks) return { ...at, bodies: [{ levels: [...sound.levels], frequencies: [...sound.frequencies] }], centroid: sound.centroid };
  const parts = heardNumbers(strongestOf(body, ring)).map((n) => ({ size: heardSize(body, ring, n), frequency: n * body.fundamental }));
  const top = Math.max(...parts.map(({ size }) => size));
  const bars = parts.slice(0, HARMONICS);
  return { ...at, bodies: [{ levels: levelsOf(bars.map(({ size }) => size), top), frequencies: bars.map(({ frequency }) => frequency) }], centroid: centroidOf(parts) };
}

/** n 倍音の、聴く音（sound.ts の刻みごとの値）での大きさ */
function heardSize(body: Body, ring: Float64Array, n: number): number {
  const { cosine, sine, phase } = partOf(body, ring, n);
  // 太さを書いた弦の音は、輪を通さずに作る（AD-32）。輪の値は、傾きをマスごとに平均したものなので、その分を戻し、曲げの分を足す
  if (body.wire) return 2 * body.stiffness * bentBy(body.wire, n) * (phase / 2 / Math.sin(phase / 2)) * Math.hypot(cosine, sine);
  // 管の音は、1 刻みごとの差なので、位相の進みの分だけ大きさが変わる
  return (body.type === 'string' ? 2 * body.stiffness : pipeGain(body) * 2 * Math.sin(phase / 2)) * Math.hypot(cosine, sine);
}
