// 輪を、倍音の成分に分ける（設計書 3.4「倍音の成分」）。
import type { Body } from './definition/compile';

/** n 倍音の成分。輪の s 番目での値は `cosine·cos(phase·(s + ½)) + sine·sin(phase·(s + ½))` */
export interface Part {
  readonly cosine: number;
  readonly sine: number;
  /** 1 マスあたりの位相 */
  readonly phase: number;
}

/**
 * 輪を 1 周期ぶんの波とみて、n 倍音の成分を取り出す。n = 0 は、開管を通り抜ける一定の流れ。
 * 1 周期は、弦と開管では輪の 1 周、閉管では、正負が逆の 2 周目を足した 2 周。閉管の偶数倍音は、2 周目が打ち消すので、計算の結果として消える。
 */
export function partOf({ turnSign }: Body, ring: Float64Array, n: number): Part {
  const size = ring.length;
  const turns = turnSign === 1 ? 1 : 2;
  const phase = (2 * Math.PI * n) / (turns * size);
  let cosine = 0;
  let sine = 0;
  for (let turn = 0; turn < turns; turn++) {
    for (let place = 0; place < size; place++) {
      const value = turn === 0 ? ring[place]! : turnSign * ring[place]!;
      const angle = phase * (turn * size + place + 0.5);
      cosine += value * Math.cos(angle);
      sine += value * Math.sin(angle);
    }
  }
  const scale = (n === 0 ? 1 : 2) / (turns * size);
  return { cosine: scale * cosine, sine: scale * sine, phase };
}
