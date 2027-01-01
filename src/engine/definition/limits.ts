/** 値の範囲。端の値を含む。単位は、定義の JSON のまま */
export interface Limit {
  readonly min: number;
  readonly max: number;
}

/** 弦の、1 つだけ選べる値。太さ 0.4 mm で硬さの無い弦は、線密度だけを書く（P74） */
export const STRINGS = { plainDiameter: 0.4, plainDensity: 0.986, steel: 207 } as const;

/** 画面で変えられる値の範囲（DEF-07）。定義の検査と、画面のスライダーと数の欄が、同じものを使う */
export const LIMITS = {
  string: {
    length: { min: 0.2, max: 1.5 },
    tension: { min: 20, max: 150 },
    /** 弾く位置 */
    at: { min: 5, max: 50 },
    decay: { min: 1, max: 10 },
    /** 太さ（mm） */
    diameter: { min: STRINGS.plainDiameter, max: 1.2 },
  },
  pipe: {
    length: { min: 0.2, max: 1.5 },
    temperature: { min: -10, max: 40 },
    radius: { min: 5, max: 20 },
    decay: { min: 0.2, max: 10 },
    /** 吹く強さ */
    blow: { min: 20, max: 1200 },
  },
} as const satisfies Readonly<Record<'string' | 'pipe', Readonly<Record<string, Limit>>>>;
