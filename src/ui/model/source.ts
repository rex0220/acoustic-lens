// 鳴らすもの（docs/architecture.md 5.5）。定義と、同じ定義の計算を、いつも一緒に持つ。
import { createRun, type InstrumentDefinition, kindOf, parseInstrument, type Run } from '../../engine';
import { BASES, type SampleId } from '../../share/settings';

export interface Source {
  readonly definition: InstrumentDefinition;
  readonly run: Run;
  /** もとにした定義の名前。値を組み替えても変えず、種類を替えたら替える（5.12） */
  readonly base: SampleId;
}
/** 検査の済んだ定義から作る。実験の定義は、どれも通ることを、テストで確かめてある */
export function sourceOf(input: unknown, base?: SampleId): Source {
  const result = parseInstrument(input);
  if (!result.ok) throw new Error(`定義を読めません: ${result.diagnostics.map(({ where, message }) => `${where} ${message}`).join('、')}`);
  const definition = input as InstrumentDefinition;
  return { definition, run: createRun(result.instrument), base: base ?? BASES[kindOf(definition)] };
}
