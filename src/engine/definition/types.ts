// 定義の JSON の形と、検査の知らせ（設計書 3.2）。値は JSON の単位のまま（m、N、g/m、℃、mm、%、ミリ秒、Pa、秒）。

export interface StringDefinition {
  readonly type: 'string';
  /** 長さ（m） */
  readonly length: number;
  /** 張力（N） */
  readonly tension: number;
  /** 線密度（g/m） */
  readonly density: number;
  /** 基音が 60 dB 小さくなるまでの時間（秒）。`null` は「減らない」 */
  readonly decay: number | null;
  /** 高い成分の減りやすさ（設計書 3.3 の `r`） */
  readonly damping: number;
  /** 弾く位置（左の端から、長さの %）と、引っぱる高さ（mm） */
  readonly pluck: { readonly at: number; readonly height: number };
}

export interface PipeDefinition {
  readonly type: 'pipe';
  /** 長さ（m） */
  readonly length: number;
  /** 左の端。右の端は、いつも開いている（DEF-03） */
  readonly left: 'open' | 'closed';
  /** 気温（℃） */
  readonly temperature: number;
  /** 管の半径（mm） */
  readonly radius: number;
  /** 開口端補正を入れるか */
  readonly endCorrection: boolean;
  /** 基音が 60 dB 小さくなるまでの時間（秒）。`null` は「減らない」 */
  readonly decay: number | null;
  /** 高い成分の減りやすさ（設計書 3.3 の `r`） */
  readonly damping: number;
  /** たたく波の長さ（ミリ秒）と、頭の音圧（Pa） */
  readonly tap: { readonly duration: number; readonly pressure: number };
}

export interface InstrumentDefinition {
  readonly format: 'acoustic-lens-instrument';
  readonly version: 1;
  readonly name: string;
  /** 弦 1 本、弦 2 本、管 1 本のどれか（DEF-01） */
  readonly bodies: readonly [StringDefinition] | readonly [StringDefinition, StringDefinition] | readonly [PipeDefinition];
}

/**
 * 知らせの種類（設計書 3.2）。`unsupported` は、書き方は正しいが、まだ鳴らせないもの（DEF-06）。ほかは書き誤り。
 * `fixed` は、標準の値に固定した項目に、ほかの値を書いたこと。
 */
export type DiagnosticKind = 'format' | 'version' | 'unknown' | 'missing' | 'type' | 'value' | 'fixed' | 'range' | 'unsupported';

/** 検査で見つかったこと。1 つの場所に 1 件まで */
export interface Diagnostic {
  /** JSON の経路（`bodies[0].pluck.at`）。全体のことなら空 */
  readonly where: string;
  readonly kind: DiagnosticKind;
  /** 理由 */
  readonly message: string;
}
