// 弦と管の中に残っているエネルギーと、倍音ごとの割合（PHY-07・PHY-10、AD-09）。
import { partOf } from './parts';
import { snapshotOf, type State } from './run';

export interface Energy {
  /** 残っているエネルギー（J） */
  readonly total: number;
  /** 全体を 1 とした割合。まだ波が無い管では `null` */
  readonly shares: {
    /** 1〜8 倍音 */
    readonly harmonics: readonly number[];
    /** 開管を通り抜ける一定の流れ。弦と閉管では 0 */
    readonly through: number;
    /** それ以外（9 倍音から上） */
    readonly rest: number;
  } | null;
}

/** 割合を出す倍音の数 */
const HARMONICS = 8;

export function energyOf(state: State, index: number): Energy {
  const { body, ring } = snapshotOf(state, index);
  const squares = ring.reduce((sum, value) => sum + value * value, 0);
  const total = body.stiffness * (body.length / body.cells) * squares;
  if (squares === 0) return { total, shares: null };

  const shareOf = (n: number): number => {
    const { cosine, sine } = partOf(body, ring, n);
    return ((cosine ** 2 + sine ** 2) * (n === 0 ? 1 : 0.5) * ring.length) / squares;
  };
  const harmonics = Array.from({ length: HARMONICS }, (_, i) => shareOf(i + 1));
  const through = body.type === 'pipe' && body.turnSign === 1 ? shareOf(0) : 0;
  // 引き算の丸め誤差で、わずかに負になることがある
  const rest = Math.max(0, 1 - through - harmonics.reduce((sum, share) => sum + share, 0));
  return { total, shares: { harmonics, through, rest } };
}
