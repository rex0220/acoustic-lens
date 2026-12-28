// 高さの呼び方: 音名と、2 本の弦の高さの違い（UI-09、P17、docs/architecture.md 5.10）。

/** 平均律の音名と、そこからのずれ */
export interface Note {
  /** ド（C）を 0 とした、半音の番号（0〜11） */
  readonly step: number;
  /** 国際式のオクターブの番号。A4 が 440 Hz */
  readonly octave: number;
  /** ずれ（セント）。−50〜50 */
  readonly cents: number;
}
/** A4 の高さ（Hz）と、鍵盤の番号 */
const A4 = 440;
const A4_KEY = 69;

export function noteOf(frequency: number): Note {
  const keys = A4_KEY + 12 * Math.log2(frequency / A4);
  const key = Math.round(keys);
  return { step: ((key % 12) + 12) % 12, octave: Math.floor(key / 12) - 1, cents: (keys - key) * 100 };
}

/**
 * 2 本の弦の、高さの違い。`same` はまったく同じ高さ、`near` はほぼ同じで、鳴っている間に 1 回もうなり終わらない、
 * `beat` はうなりに聴こえる、`apart` は 2 つの音に聴こえるとみなすもの（P17・P20）。
 * hertz は、どちらが高くても正の数
 */
export interface Gap {
  readonly kind: 'same' | 'near' | 'beat' | 'apart';
  readonly hertz: number;
}
/** これより小さい差は、書く桁で 0 になる（Hz） */
const LEAST = 0.05;
/** うなりと呼ぶ、いちばん広い差（セント）。仮の値。ちょうど 100 を、計算の丸めで外さないように、余裕を足す（1R-09） */
const WIDEST = 100 + 1e-6;

export function gapOf(one: number, other: number): Gap {
  const hertz = Math.abs(other - one);
  const cents = Math.abs(1200 * Math.log2(other / one));
  return { kind: hertz === 0 ? 'same' : hertz < LEAST ? 'near' : cents <= WIDEST ? 'beat' : 'apart', hertz };
}
