// 聴くページと、自動の確かめで使う音
import { createRun, type InstrumentDefinition, parseInstrument, peakOf, type Run } from '../../../src/engine/index';
import { SAMPLES } from '../../../src/samples/index';
import { gainOf, type Loudness } from '../../../src/audio/level';
import type { Sound } from '../../../src/audio/output';

export const runOf = (definition: InstrumentDefinition): Run => { const parsed = parseInstrument(definition); if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics)); return createRun(parsed.instrument); };
const of = (...bodies: object[]): InstrumentDefinition => ({ ...SAMPLES['string-1'], bodies }) as unknown as InstrumentDefinition;
const S = SAMPLES['string-1'].bodies[0]!, P = SAMPLES['open-pipe-1'].bodies[0]!, sample = (id: keyof typeof SAMPLES) => SAMPLES[id] as unknown as InstrumentDefinition;
export const DEFINITIONS = {
  string: sample('string-1'), open: sample('open-pipe-1'), closed: sample('closed-pipe-1'), end: sample('pluck-end-1'), middle: sample('pluck-middle-1'), beats: sample('beats-1'),
  sharp: of({ ...S, length: 1.5, tension: 20, decay: 1, pluck: { ...S.pluck, at: 5 } }), high: of({ ...S, length: 0.2, tension: 150, pluck: { ...S.pluck, at: 5 } }), low: of({ ...S, length: 1.5, tension: 20, pluck: { ...S.pluck, at: 50 } }), endless: of({ ...S, decay: null }),
  short: of({ ...P, length: 0.2, left: 'open' }), long: of({ ...P, length: 1.5, left: 'closed', decay: 2 }), heavy: of({ ...S, length: 1.5, tension: 80, decay: 1 }, { ...S, length: 1.5, tension: 80, decay: 10 }),
};
export type Name = keyof typeof DEFINITIONS;
const loudness = (name: Name): Loudness => ({ type: DEFINITIONS[name].bodies[0].type, peak: peakOf(runOf(DEFINITIONS[name])) });
/** 鳴らす音。other は、聴き比べる相手（倍率をそろえる） */
export const soundOf = (name: Name, other: Name | null = null, tick = 0): Sound => ({ definition: DEFINITIONS[name], run: runOf(DEFINITIONS[name]), tick, gain: gainOf(loudness(name), other && loudness(other)) });
