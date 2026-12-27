// 音の倍率と音量（AUD-01〜03、P9、設計書 5.4）。ブラウザーの API は使わない。

/** 出口の頭の大きさ。1 で切れるので、2 倍の余裕を取る。頭の求め方で、最大 6% 上回ることがあるため */
const TOP = 0.5;

/** 聴く音の頭。弦は N、管は Pa で、比べられない */
export interface Loudness {
  readonly type: 'string' | 'pipe';
  /** エンジンの `peakOf` の値 */
  readonly peak: number;
}

/** 聴く音から出口への倍率。「前」と「後」が同じ種類なら、大きいほうの頭で決めて、2 つに同じ倍率を使う。どちらを先に渡しても同じ */
export function gainOf(own: Loudness, other: Loudness | null = null): number {
  const peak = other?.type === own.type ? Math.max(own.peak, other.peak) : own.peak;
  return peak > 0 ? TOP / peak : 0; // 音が無いなら 0。無限大の倍率を作らない
}

/** 音量のスライダーの範囲と、初めの値（dB）。初めの値は、覚えない */
export const VOLUME = { min: -40, max: 0, initial: -12 } as const;
/** 音量を、値に掛ける数にする */
export const volumeOf = (decibels: number, muted: boolean): number => (muted ? 0 : 10 ** (decibels / 20));
