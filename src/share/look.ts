// 図の見え方の値と、1 区間の長さ（docs/architecture.md 5.6・5.12）。
import type { StepUnit } from '../engine';

/** 図の種類。画面で選ぶ順 */
export const FIGURES = ['body', 'wave', 'bars'] as const;
/** `body` は弦と管、`wave` は波形、`bars` は倍音 */
export type Figure = (typeof FIGURES)[number];
/** 波形の長さ。`short` は 3 周期、`long` は 1 秒（UI-07） */
export const SPANS = ['short', 'long'] as const;
export type Span = (typeof SPANS)[number];
/** 1 つだけの形を重ねられる倍音（UI-05） */
export const OVERTONES = [1, 2, 3, 4, 5] as const;
export type Overtone = (typeof OVERTONES)[number];
/** 値の欄（UI-11） */
export const TABS = ['values', 'rebuild', 'compare'] as const;
export type Tab = (typeof TABS)[number];

export interface Look {
  /** 大きく見る図 */
  readonly figure: Figure;
  readonly span: Span;
  /** 図に重ねる倍音。選んでいなければ `null` */
  readonly overtone: Overtone | null;
  readonly tab: Tab;
}
export const FIRST_LOOK: Look = { figure: 'body', span: 'short', overtone: null, tab: 'values' };

/** `Step` の 1 区間の長さ。画面で選ぶ順 */
export const UNITS = ['eighth', 'round-trip', 'tenth'] as const satisfies readonly StepUnit[];
export const FIRST_UNIT: StepUnit = 'eighth';
