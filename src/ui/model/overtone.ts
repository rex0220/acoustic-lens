// 倍音 1 つだけの形（UI-05、P15、docs/architecture.md 5.7・7.8）。
import { harmonicShapeOf, harmonicsOf, type Run, type State, stateAt, steadyOf } from '../../engine';
import { isSilent } from '../../explain';
import type { Overtone } from '../../share/look';
import { reachOf, timesFor } from './plot';

/** 倍音の 1 周期を、いくつに分けて頭を求めるか。本当の頭より、2% まで小さく出る */
const PARTS = 16;
const SHORT = 0.98;

/** たたき終わり（弦では時刻 0、吹く管では、続いている音の終わりの 1 周期前）からの、その倍音のいちばん大きい変位（m）。弦が 2 本なら、大きいほう */
const heads = new WeakMap<Run, Map<Overtone, number>>();
export function headOf(run: Run, n: Overtone): number {
  const kept = heads.get(run) ?? new Map<Overtone, number>();
  heads.set(run, kept);
  const known = kept.get(n);
  if (known !== undefined) return known;
  let head = 0;
  const steady = steadyOf(run);
  const sound = steady?.sound;
  run.bodies.forEach(({ fundamental }, index) => {
    // 吹いた音の高さは、管の倍音から少しずれる。1 周期を、鳴っている高さで分けないと、頭を取りこぼす
    const period = 1 / (n * (sound ? sound.pitch / sound.overtone : fundamental) * run.tickSeconds);
    const from = steady === null ? run.tapEnd : Math.round(steady.tick - period);
    for (let part = 0; part < PARTS; part++) {
      const result = stateAt(run, Math.min(from + Math.round((period * part) / PARTS), run.end));
      const single = result.ok ? harmonicShapeOf(result.state, index, n) : null;
      if (single) head = Math.max(head, reachOf(single.shape));
    }
  });
  kept.set(n, head);
  return head;
}
/** 倍率の上限。「ほぼ 0」でない倍音は、これより小さい倍率で見える。計算の丸めだけが残った倍音から、途方もない数を作らない */
const MOST = 1e7;
/** 何倍に大きく描くか。`room` は使える高さ（ピクセル）、`across` は横の 1 m のピクセル */
export const overtoneTimes = (run: Run, n: Overtone, room: number, across: number): number => Math.min(MOST, timesFor((room * SHORT) / (headOf(run, n) * across)));

/**
 * いまの、その倍音。`absent` は、この管には無い（閉管の偶数倍音）。`silent` は、鳴っていない（「ほぼ 0」）。
 * `tapping` は、まだたたいている途中。`drawn` は、図に描いている状態を、共鳴体の順に並べたもの（1S-03）
 */
export type OvertoneState = 'absent' | 'silent' | 'tapping' | 'sounding';
const isSilentIn = (state: State, index: number, n: Overtone): boolean => isSilent(harmonicsOf(state).bodies[index]!.levels[n - 1]!);
export function overtoneStateOf(run: Run, drawn: readonly State[], n: Overtone): OvertoneState {
  if (harmonicShapeOf(drawn[0]!, 0, n) === null) return 'absent';
  if (drawn.every((state, index) => isSilentIn(state, index, n))) return 'silent';
  return drawn[0]!.tick < run.tapEnd ? 'tapping' : 'sounding';
}

/** 時刻が進むと替わりうる様子。説明の文の場所を、先に取っておくために使う */
export const overtoneStatesOf = (run: Run, now: OvertoneState): readonly OvertoneState[] => (now === 'absent' ? ['absent'] : ['sounding', 'silent', ...(run.tapEnd > 0 ? (['tapping'] as const) : [])]);

export interface Single {
  readonly positions: Float64Array;
  /** たたいている途中か、「ほぼ 0」なら `null`。線を引かない */
  readonly shape: Float64Array | null;
  readonly nodes: readonly number[];
  readonly antinodes: readonly number[];
}
/**
 * 描くもの。この管に無い倍音なら `null`。
 * たたいている途中の形は、続いて入る波と打ち消し合う前なので、後よりずっと大きいことがあり、同じ倍率では描けない（P19）
 */
export function singleOf(run: Run, state: State, index: number, n: Overtone): Single | null {
  const single = harmonicShapeOf(state, index, n);
  return single && { ...single, shape: state.tick < run.tapEnd || isSilentIn(state, index, n) ? null : single.shape };
}
