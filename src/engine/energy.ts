// 弦と管の中に残っているエネルギーと、倍音ごとの割合（PHY-07・PHY-10、AD-09）。
import type { Body, Wire } from './definition/compile';
import { partOf } from './parts';
import { snapshotOf, type State } from './run';
import { bentBy, lossOf, sizeOf } from './wire';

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
  const { body, tick, ring } = snapshotOf(state, index);
  if (body.wire) return wireEnergy(body, body.wire, tick * body.tickSeconds);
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

/** 太さを書いた弦のエネルギー。動き・張力・曲げの分を合わせたものを、倍音の大きさから直に求める。輪の値の 2 乗には、曲げの分が入らない（設計書 8.3） */
function wireEnergy(body: Body, wire: Wire, seconds: number): Energy {
  const parts = Array.from({ length: body.cells - 1 }, (_, i) => {
    const n = i + 1;
    const slope = ((n * Math.PI) / body.length) * sizeOf(wire, n) * Math.exp(-lossOf(body, n) * seconds);
    return 0.25 * body.stiffness * body.length * bentBy(wire, n) * slope ** 2;
  });
  const sumFrom = (first: number): number => parts.reduceRight((sum, part, i) => (i < first ? sum : sum + part), 0);
  const total = sumFrom(0);
  return { total, shares: total === 0 ? null : { harmonics: parts.slice(0, HARMONICS).map((part) => part / total), through: 0, rest: sumFrom(HARMONICS) / total } };
}
