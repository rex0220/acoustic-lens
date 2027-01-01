// 定義の JSON の形と、検査の知らせ（設計書 3.2）。値は JSON の単位のまま（m、N、g/m、℃、mm、%、ミリ秒、Pa、秒）。

/** 弦の項目のうち、2 つの書き方に共通なもの */
export interface StringItems {
  readonly type: 'string';
  /** 長さ（m） */
  readonly length: number;
  /** 張力（N） */
  readonly tension: number;
  /** 基音が 60 dB 小さくなるまでの時間（秒）。`null` は「減らない」 */
  readonly decay: number | null;
  /** 高い成分の減りやすさ（設計書 3.3 の `r`） */
  readonly damping: number;
  /** 弾く位置（左の端から、長さの %）と、引っぱる高さ（mm） */
  readonly pluck: { readonly at: number; readonly height: number };
}
/** 太さ 0.4 mm で、硬さの無い弦 */
export interface PlainStringDefinition extends StringItems {
  /** 線密度（g/m） */
  readonly density: number;
  readonly diameter?: undefined;
  readonly stiffness?: undefined;
}
/** 太さと硬さを書く弦（P74、設計書 8.5）。線密度は、太さから計算する */
export interface WireDefinition extends StringItems {
  /** 太さ（mm） */
  readonly diameter: number;
  /** ヤング率（GPa）。`null` は「硬さ無し」 */
  readonly stiffness: number | null;
  readonly density?: undefined;
}
export type StringDefinition = PlainStringDefinition | WireDefinition;

/** 管の項目のうち、鳴らし方によらないもの */
export interface PipeItems {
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
}
/** 左の端を 1 回たたく管 */
export interface TappedPipeDefinition extends PipeItems {
  /** たたく波の長さ（ミリ秒）と、頭の音圧（Pa） */
  readonly tap: { readonly duration: number; readonly pressure: number };
  readonly blow?: undefined;
}
/** 右の開いた端に、息を当て続ける管（PHY-13、設計書 7.6） */
export interface BlownPipeDefinition extends PipeItems {
  readonly blow: {
    /** 吹く強さ（Pa） */
    readonly pressure: number;
    /** 吹く長さ（秒） */
    readonly duration: number;
    /** 息の出口からエッジまでの長さ、息の厚さ、エッジのずれ（mm） */
    readonly distance: number;
    readonly thickness: number;
    readonly offset: number;
    /** 管の太さは、口の何倍か */
    readonly ratio: number;
  };
  readonly tap?: undefined;
}
/** 管は、`tap` と `blow` の、どちらか 1 つだけを持つ */
export type PipeDefinition = TappedPipeDefinition | BlownPipeDefinition;

export interface InstrumentDefinition {
  readonly format: 'acoustic-lens-instrument';
  readonly version: 1;
  readonly name: string;
  /** 弦 1 本、弦 2 本、管 1 本のどれか（DEF-01）。弦 2 本では、太さと硬さを書けない（P64） */
  readonly bodies: readonly [StringDefinition] | readonly [PlainStringDefinition, PlainStringDefinition] | readonly [PipeDefinition];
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
