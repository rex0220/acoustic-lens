// 図の見え方の値（docs/architecture.md 5.6・5.12）。

/** 図の種類。画面で選ぶ順 */
export const FIGURES = ['body', 'wave', 'bars'] as const;
/** `body` は弦と管、`wave` は波形、`bars` は倍音 */
export type Figure = (typeof FIGURES)[number];

export interface Look {
  /** 大きく見る図 */
  readonly figure: Figure;
}
export const FIRST_LOOK: Look = { figure: 'body' };
