// 吹いても鳴らないときの、何を変えると鳴るか（UI-20、2B-08、docs/architecture.md 7.9）。
import { type BlownPipeDefinition, createRun, type InstrumentDefinition, parseInstrument, steadyOf } from '../engine';

/** 1 つだけ変える値。単位は、定義と同じ（Pa、m、秒） */
export interface Change {
  readonly key: 'blow' | 'length' | 'decay';
  readonly value: number;
}
/** 変えると、管の何倍音で鳴るか。どれでも鳴らなければ、`change` は `null` */
export type Remedy = { readonly change: Change; readonly number: number } | { readonly change: null };

/** 試す値と、順 */
const STRENGTHS = [100, 300, 1200];
const LENGTH = 0.39;
const DECAYS = [2, 10];

/** 試す変え方。いまの値がもうそこにあるか、越えているものは飛ばす */
export function changesFor({ blow, length, decay }: BlownPipeDefinition): readonly Change[] {
  return [
    ...STRENGTHS.filter((value) => value > blow.pressure).map((value) => ({ key: 'blow', value }) as const),
    ...(length > LENGTH ? [{ key: 'length', value: LENGTH } as const] : []),
    ...DECAYS.filter((value) => decay !== null && value > decay).map((value) => ({ key: 'decay', value }) as const),
  ];
}
export const changed = (body: BlownPipeDefinition, { key, value }: Change): BlownPipeDefinition => (key === 'blow' ? { ...body, blow: { ...body.blow, pressure: value } } : { ...body, [key]: value });

/**
 * 変え方を順に試す。1 つ試すごとに `null` を返し、決まったら、それを返して終わる。
 * 1 つに 2 秒ぶんの計算が要るので、呼ぶ側が、間を空けて進め、要らなくなったらやめる
 */
export function* findRemedy(definition: InstrumentDefinition): Generator<null, Remedy> {
  const [body] = definition.bodies;
  if (body.type !== 'pipe' || !body.blow) return { change: null };
  for (const change of changesFor(body)) {
    const result = parseInstrument({ ...definition, bodies: [changed(body, change)] });
    const sound = result.ok ? steadyOf(createRun(result.instrument))!.sound : null;
    if (sound !== null) return { change, number: sound.overtone };
    yield null;
  }
  return { change: null };
}
