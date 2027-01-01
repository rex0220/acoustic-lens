// 実験を選んだときに開くものと、実験の定義のままかどうか（UI-16〜18、docs/architecture.md 6.3・6.4・7.6・8.5）。
import type { InstrumentDefinition, StepUnit } from '../engine';
import { type Experiment, EXPERIMENTS, type SampleId, SAMPLES } from '../samples';
import { FIRST_LOOK, FIRST_UNIT, type Look } from './look';
import { isSameInstrument } from './settings';
import type { Shared, SharedInstrument } from './url';

export type ExperimentId = Experiment['id'];

/** 実験ごとの、初めの見え方（要件 8.2〜8.4）。`look` に無いものは、`FIRST_LOOK` のまま */
const VIEWS: Readonly<Record<ExperimentId, { readonly look: Partial<Look>; readonly unit: StepUnit }>> = {
  string: { look: {}, unit: FIRST_UNIT },
  'open-closed': { look: { tab: 'compare' }, unit: FIRST_UNIT },
  pluck: { look: { figure: 'bars', tab: 'compare' }, unit: FIRST_UNIT },
  beats: { look: { figure: 'wave', span: 'long' }, unit: 'tenth' },
  blow: { look: { figure: 'wave', span: 'long', tab: 'compare' }, unit: 'tenth' },
  'overblow-open': { look: { figure: 'bars', tab: 'compare' }, unit: FIRST_UNIT },
  'overblow-closed': { look: { figure: 'bars', tab: 'compare' }, unit: FIRST_UNIT },
  stiff: { look: { tab: 'compare' }, unit: FIRST_UNIT },
  'stiff-length': { look: { figure: 'bars', tab: 'compare' }, unit: FIRST_UNIT },
};
const madeOf = (base: SampleId): SharedInstrument => ({ base, definition: SAMPLES[base] as unknown as InstrumentDefinition });

/** その名前の定義を使う実験。2 つの実験が使う定義もあるので、「後」に使うものを先に探し、無ければ「前」に使うものを、画面の順に探す */
export const experimentWith = (sample: SampleId): Experiment => (EXPERIMENTS.find(({ after }) => after === sample) ?? EXPERIMENTS.find(({ before }) => before === sample))!;

/**
 * 実験を選んだときに開くもの。共有 URL を読んだ結果と、同じ形（AD-23）。
 * 呼ぶたびに新しく作る。使い回すと、同じ実験を選び直したことに気づかず、アドレスの `#` の後ろが残る
 */
export function openingOf(id: ExperimentId): Shared {
  const { before, after } = EXPERIMENTS.find((experiment) => experiment.id === id)!;
  const { look, unit } = VIEWS[id];
  return { after: madeOf(after), before: before && madeOf(before), side: 'after', seconds: 0, look: { ...FIRST_LOOK, ...look }, unit };
}

/** 「前」と「後」が、どちらも実験の定義のままなら、その実験。「前」の有る無しも比べる */
export function untouchedIn({ before, after }: Pick<Shared, 'before' | 'after'>): ExperimentId | null {
  const { id, before: from, after: to } = experimentWith(after.base);
  const isSame = (own: SharedInstrument | null, base: SampleId | null): boolean =>
    own === null || base === null ? own === base : own.base === base && isSameInstrument(own.definition, madeOf(base).definition);
  return isSame(before, from) && isSame(after, to) ? id : null;
}

/**
 * 見どころのとおりに押しても、聴こえない・見えないわけ（P34・P37）。
 * `unit` は、1 区間が 1/8 でない。`body` は、弦の形を大きく見ていない。`wave` は、1 秒の波形を大きく見ていない。`bars` は、倍音の図を大きく見ていない。`slow` は、音の出ない速さ。`muted` は、消音中。`silent` は、その両方
 */
export type Lack = 'unit' | 'body' | 'wave' | 'bars' | 'slow' | 'muted' | 'silent';
/** 強く吹いて、上の倍音へ跳んだこと（要件 8.3）。どれも、計算の値から */
export interface Leap {
  /** 跳んだ先の、管の倍音の番号 */
  readonly overtone: number;
  /** 高さの差。`octave` は、ほぼ 1 オクターブ、`twelfth` は、ほぼ 1 オクターブと 5 度 */
  readonly interval: 'octave' | 'twelfth';
  /** 1〜6 倍音のうち、弱く吹くと鳴っていて、強く吹くと無くなるもの */
  readonly gone: readonly number[];
  /** 1〜6 倍音のうち、強く吹いても鳴っているもの */
  readonly left: readonly number[];
}
/** 硬い弦の倍音の、整数倍からのずれ（要件 8.4）。どれも、計算の値から */
export interface Shift {
  /** 1/8 の `Step` で、1 倍音の波が 1 往復する回数 */
  readonly steps: number;
  /** 例に出す倍音の番号 */
  readonly number: number;
  /** 「前」と「後」の、その倍音のずれ（セント）。硬さの無い弦は 0 */
  readonly cents: readonly [number, number];
  /** 音の頭の、「前」から「後」への差（dB） */
  readonly louder: number;
}
/** 実験の見どころに書くこと（UI-16） */
export interface Guide {
  readonly id: ExperimentId;
  /** 「前」と「後」の、弾く位置（%）。管では空 */
  readonly plucks: readonly number[];
  /** 2 本の弦の、高さの差（Hz）。1 本なら 0 */
  readonly gap: number;
  /** 「前」と「後」の、吹く強さ（Pa）。吹かないものは、入れない */
  readonly pressures: readonly number[];
  /** 跳ばない実験では `null` */
  readonly leap: Leap | null;
  /** 「前」と「後」の、どちらも硬い弦でなければ `null` */
  readonly shift: Shift | null;
  /** 書く順 */
  readonly lacks: readonly Lack[];
}
